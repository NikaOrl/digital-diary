begin;

alter table public.diary_recurring_tasks
  add column assignee_id uuid references auth.users(id) on delete set null;
create index diary_recurring_tasks_by_assignee on public.diary_recurring_tasks(assignee_id)
  where assignee_id is not null;

create function diary_internal.can_assign_recurring_task(owner uuid, assignee uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select assignee is null or exists (
    select 1 from public.diary_household_members owner_membership
    join public.diary_household_members recipient using (household_id)
    where owner_membership.owner_id = owner and recipient.owner_id = assignee
      and auth.uid() in (owner, assignee)
  );
$$;
revoke all on function diary_internal.can_assign_recurring_task(uuid,uuid) from public, anon;
grant execute on function diary_internal.can_assign_recurring_task(uuid,uuid) to authenticated;

create function diary_internal.validate_recurring_assignee()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.assignee_id is not null
    and not diary_internal.can_assign_recurring_task(new.owner_id, new.assignee_id) then
    raise exception 'Assignee must belong to the same household' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger validate_recurring_assignee before insert or update of assignee_id
on public.diary_recurring_tasks for each row execute function diary_internal.validate_recurring_assignee();

create policy recurring_task_assignee on public.diary_recurring_tasks for select to authenticated
using (assignee_id = (select auth.uid())
  and diary_internal.can_assign_recurring_task(owner_id, assignee_id));

do $$
declare
  writer text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  reader text := pg_get_functiondef('diary_internal.read_diary(uuid)'::regprocedure);
  write_anchor text := $anchor$'repeat_unit', value->'unit',$anchor$;
  read_anchor text := $anchor$'unit', repeat_unit, 'completedOn', completed_on$anchor$;
begin
  if strpos(writer, write_anchor) = 0 or strpos(reader, read_anchor) = 0 then
    raise exception 'Expected recurring task mapping missing';
  end if;
  execute replace(writer, write_anchor, write_anchor || $mapping$
      'assignee_id', value->'assigneeId',$mapping$);
  execute replace(reader, read_anchor, read_anchor || ', ''assigneeId'', assignee_id');
end;
$$;

create function public.check_assigned_recurring_task(
  task_owner uuid, task_id text, previous_date date, completion_date date
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(task_owner::text, 0));
  update public.diary_recurring_tasks
  set completed_on = completion_date
  where owner_id = task_owner and id = task_id and assignee_id = auth.uid()
    and diary_internal.can_assign_recurring_task(owner_id, assignee_id)
    and completed_on is not distinct from previous_date;
  if not found then return false; end if;
  update public.diary_sync_state set revision = revision + 1
    where owner_id = task_owner;
  return true;
end;
$$;
revoke all on function public.check_assigned_recurring_task(uuid,text,date,date) from public, anon;
grant execute on function public.check_assigned_recurring_task(uuid,text,date,date) to authenticated;

commit;
