begin;

alter table public.diary_household_tasks
  add column list_id text not null default 'inbox',
  add column origin_owner_id uuid references auth.users(id) on delete set null,
  add column origin_task_id text,
  add column auto_plan boolean not null default true,
  add column skipped_by uuid references auth.users(id) on delete set null,
  add column skipped_day date,
  add unique (household_id, origin_owner_id, origin_task_id);

do $$
declare
  definition text := pg_get_functiondef('public.claim_diary_household_tasks(date,integer,jsonb)'::regprocedure);
  before_change text := $sql$where task.household_id = household and task.completed_on is null$sql$;
begin
  if strpos(definition, before_change) = 0 then raise exception 'Missing claim eligibility rule'; end if;
  execute replace(definition, before_change,
    before_change || $sql$
      and task.auto_plan
      and (task.skipped_by, task.skipped_day) is distinct from (member, plan_day)$sql$);
end;
$$;

create function public.save_diary_list_task(
  task_id uuid, task_title text, due_kind text, due_date date, assignee uuid,
  target_list text, auto_schedule boolean, original_id text
)
returns public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  household uuid := diary_internal.household_for_current_user();
  member uuid := auth.uid();
  saved public.diary_household_tasks;
begin
  if household is null then raise insufficient_privilege; end if;
  perform 1 from public.diary_households where id = household for update;

  if not exists (
    select 1 from public.diary_lists
    where owner_id = member and id = target_list and kind = 'tasks'
  ) and target_list <> 'inbox' then
    raise exception 'Task list unavailable';
  end if;

  if task_id is null then
    insert into public.diary_household_tasks
      (household_id,title,schedule_kind,schedule_date,assignee_id,list_id,auto_plan,origin_owner_id,origin_task_id)
    values (household,btrim(task_title),due_kind,due_date,assignee,target_list,auto_schedule,member,original_id)
    on conflict (household_id, origin_owner_id, origin_task_id) do update
      set title = excluded.title
    returning * into saved;
  else
    update public.diary_household_tasks
    set title = btrim(task_title), schedule_kind = due_kind, schedule_date = due_date,
        assignee_id = assignee,
        claimed_day = case when assignee is null or assignee = claimed_by then claimed_day end,
        claimed_by = case when assignee is null or assignee = claimed_by then claimed_by end
    where id = task_id and household_id = household
    returning * into saved;
    if not found then raise exception 'Shared task unavailable'; end if;
  end if;

  return saved;
end;
$$;

create function public.plan_diary_list_task(task_id uuid, plan_day date, add_to_plan boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  member uuid := auth.uid();
  household uuid := diary_internal.household_for_current_user();
begin
  if household is null or plan_day is null then return false; end if;
  perform 1 from public.diary_households where id = household for update;
  if add_to_plan then
    if (
      select count(*) from public.diary_household_tasks
      where household_id = household and claimed_by = member and claimed_day = plan_day
    ) >= 5 then return false; end if;
    update public.diary_household_tasks as task
    set claimed_by = member, claimed_day = plan_day, skipped_by = null, skipped_day = null
    where task.id = task_id and task.household_id = household and task.completed_on is null
      and (task.assignee_id is null or task.assignee_id = member)
      and (task.claimed_by is null or task.claimed_by = member)
      and (task.schedule_kind is distinct from 'date' or task.schedule_date <= plan_day);
  else
    update public.diary_household_tasks as task
    set claimed_by = null, claimed_day = null, skipped_by = member, skipped_day = plan_day
    where task.id = task_id and task.household_id = household
      and task.claimed_by = member and task.claimed_day = plan_day and task.completed_on is null;
  end if;
  return found;
end;
$$;

create function public.delete_diary_list_task(task_id uuid)
returns boolean language sql security definer set search_path = '' as $$
  with deleted as (
    delete from public.diary_household_tasks as task
    where task.id = task_id and task.household_id = diary_internal.household_for_current_user()
    returning 1
  )
  select exists (select 1 from deleted);
$$;

revoke all on function public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text),
  public.plan_diary_list_task(uuid,date,boolean), public.delete_diary_list_task(uuid) from public, anon;
grant execute on function public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text),
  public.plan_diary_list_task(uuid,date,boolean), public.delete_diary_list_task(uuid) to authenticated;

commit;
