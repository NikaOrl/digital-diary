begin;

create or replace function diary_internal.claim_diary_household_tasks(
  plan_day date, max_tasks integer, private_tasks jsonb default '[]'
)
returns setof public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  member uuid := auth.uid();
  household uuid := diary_internal.household_for_current_user();
  occupied integer;
  shared_timer_planned boolean;
  local_timer_planned boolean;
begin
  if household is null then return; end if;
  if plan_day is null or max_tasks is null or max_tasks not between 0 and 5 then
    raise exception 'Invalid daily plan' using errcode = '22023';
  end if;
  perform 1 from public.diary_households where id = household for update;

  select count(*), coalesce(bool_or(task.focus_minutes > 0), false)
  into occupied, shared_timer_planned
  from public.diary_household_tasks task
  where task.household_id = household and task.claimed_by = member
    and task.claimed_day = plan_day and task.deleted_at is null;

  -- A boolean option marks clients using the updated ranking. Older clients
  -- still send just the private candidates and keep their original ordering.
  select bool_or(item.timer_already_planned) into local_timer_planned
  from jsonb_to_recordset(private_tasks) as item(timer_already_planned boolean);

  with shared as (
    select task.id,
      case when task.schedule_kind = 'date' and task.schedule_date = plan_day
           then case when local_timer_planned is null then 0 else 1 end
           when task.schedule_date is not null then 2 else 3 end as priority,
      task.schedule_date as due_on, task.created_at::date as created_on,
      coalesce(task.focus_minutes > 0, false) as timed
    from public.diary_household_tasks task
    where task.household_id = household and task.completed_on is null
      and task.deleted_at is null and task.auto_plan
      and (task.skipped_by, task.skipped_day) is distinct from (member, plan_day)
      and (task.assignee_id is null or task.assignee_id = member)
      and (task.claimed_by is null or task.claimed_by = member)
      and (task.claimed_by is null or task.claimed_day < plan_day)
      and (task.schedule_kind is distinct from 'date' or task.schedule_date <= plan_day)
  ), pool as (
    select * from shared
    union all
    select null::uuid, coalesce(item.priority, case when item.due_on is null then 3 else 2 end),
      item.due_on, item.created_on, coalesce(item.timed, false)
    from jsonb_to_recordset(private_tasks) as item(
      priority integer, due_on date, created_on date, timed boolean,
      timer_already_planned boolean
    )
    where item.timer_already_planned is null
  ), ranked as (
    select *, row_number() over (
      partition by timed
      order by priority, due_on nulls last, created_on, id nulls first
    ) as position
    from pool
  ), candidates as (
    select id from ranked
    where local_timer_planned is null or not timed
      or (not local_timer_planned and not shared_timer_planned and position = 1)
    order by case when local_timer_planned = false and not shared_timer_planned
                  and timed and position = 1 then 0 else 1 end,
      priority, due_on nulls last, created_on, id nulls first
    limit greatest(max_tasks - occupied, 0)
  )
  update public.diary_household_tasks as task
  set claimed_by = member, claimed_day = plan_day
  from candidates
  where task.id = candidates.id;

  return query
    select task.* from public.diary_household_tasks task
    where task.household_id = household and task.claimed_by = member
      and task.claimed_day = plan_day and task.deleted_at is null
    order by task.created_at, task.id;
end;
$$;

commit;
