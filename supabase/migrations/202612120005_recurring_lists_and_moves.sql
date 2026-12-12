begin;

alter table public.diary_lists drop constraint diary_lists_check;
alter table public.diary_lists add constraint diary_lists_check check (
  (kind = 'tasks' and plan_mode is not null and plan_mode in ('manual', 'deadline', 'off'))
  or (kind in ('shopping', 'recurring') and plan_mode is null and deadline is null)
);

create table public.diary_recurring_tasks (
  owner_id uuid not null,
  id text not null,
  title text not null,
  list_id text not null,
  list_kind text generated always as ('recurring'::text) stored,
  repeat_every integer not null check (repeat_every between 1 and 999),
  repeat_unit text not null check (repeat_unit in ('days', 'weeks', 'months', 'years')),
  completed_on date,
  primary key (owner_id, id),
  foreign key (owner_id, list_id, list_kind)
    references public.diary_lists (owner_id, id, kind) on delete cascade
);
create index diary_recurring_tasks_by_list on public.diary_recurring_tasks (owner_id, list_id);
alter table public.diary_recurring_tasks enable row level security;
revoke all on public.diary_recurring_tasks from public, anon, authenticated;
grant select, insert, update, delete on public.diary_recurring_tasks to authenticated;
create policy recurring_task_owner on public.diary_recurring_tasks for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- Extend the normalized writer after it has synchronized the list catalog.
do $$
declare
  definition text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  anchor text := 'perform diary_internal.sync_rows(''public.diary_shopping_items'', diary_owner, (';
  mapping text := $mapping$
if contents ? 'recurringTasks' then
  perform diary_internal.sync_rows('public.diary_recurring_tasks', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'list_id', value->'listId',
      'title', value->'title',
      'repeat_every', value->'interval',
      'repeat_unit', value->'unit',
      'completed_on', value->'completedOn'
    )), '[]'::jsonb)
    from jsonb_array_elements(contents->'recurringTasks') as item(value)
  ), array['id']::text[]);
end if;

$mapping$;
begin
  if strpos(definition, anchor) = 0 then
    raise exception 'Expected shopping item mapping missing';
  end if;
  execute replace(definition, anchor, mapping || anchor);
end;
$$;

alter function diary_internal.read_diary(uuid) rename to read_diary_with_catalog;
create function diary_internal.read_diary(diary_owner uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select diary_internal.read_diary_with_catalog(diary_owner)
    || jsonb_build_object('recurringTasks', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', id, 'title', title, 'listId', list_id, 'interval', repeat_every,
      'unit', repeat_unit, 'completedOn', completed_on
    )) order by id), '[]'::jsonb))
  from public.diary_recurring_tasks where owner_id = diary_owner;
$$;

revoke all on function diary_internal.read_diary(uuid) from public, anon, service_role;
grant execute on function diary_internal.read_diary(uuid) to authenticated;

create or replace view public.diary_snapshots with (security_invoker = true) as
select owner_id, revision, diary_internal.read_diary(owner_id) as diary, change_id
from public.diary_sync_state;

create function public.move_diary_list_task(task_id uuid, source_list text, target_list text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  household uuid := diary_internal.household_for_current_user();
  target_plan text;
begin
  if household is null or source_list = target_list then return false; end if;
  select plan_mode into target_plan
  from public.diary_lists
  where owner_id = auth.uid() and id = target_list and kind = 'tasks'
  for key share;
  if not found then
    if target_list is distinct from 'inbox' or exists (
      select 1 from public.diary_lists where owner_id = auth.uid() and id = target_list
    ) then return false; end if;
    target_plan := 'manual';
  end if;

  update public.diary_household_tasks as task
  set list_id = target_list, auto_plan = target_plan <> 'off'
  where task.id = task_id and task.household_id = household
    and task.list_id = source_list and task.deleted_at is null;
  return found;
end;
$$;

revoke all on function public.move_diary_list_task(uuid,text,text) from public, anon;
grant execute on function public.move_diary_list_task(uuid,text,text) to authenticated;

commit;
