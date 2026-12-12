begin;

-- Keep historical personal day rows. The shared row is the current task.
alter table public.diary_household_tasks
  add column deleted_at timestamptz;
alter table public.diary_household_tasks
  drop constraint diary_household_tasks_title_check,
  add constraint diary_household_tasks_title_check check (length(btrim(title)) > 0);

insert into public.diary_household_tasks (
  household_id, title, created_at, schedule_kind, schedule_date,
  list_id, origin_owner_id, origin_task_id, auto_plan,
  claimed_by, claimed_day, completed_on
)
select
  member.household_id,
  task.title,
  coalesce(task.created_on, task.unplanned_reference_day, plan.day, current_date)::timestamp at time zone 'UTC',
  coalesce(task.schedule_kind, case when list.deadline is not null then 'deadline' end),
  coalesce(task.schedule_date, list.deadline),
  task.list_id, task.owner_id, task.id, list.plan_mode is distinct from 'off',
  case when plan.day >= current_date then task.owner_id end,
  case when plan.day >= current_date then plan.day end,
  case when task.done then coalesce(task.completed_on, plan.day, task.created_on, current_date) end
from public.diary_tasks task
join public.diary_household_members member on member.owner_id = task.owner_id
join public.diary_lists list on (list.owner_id, list.id) = (task.owner_id, task.list_id)
left join public.diary_day_tasks plan on (plan.owner_id, plan.task_id) = (task.owner_id, task.id)
where task.source_kind is distinct from 'content'
  and task.transferred_to_task_id is null
  and task.id not like 'household:%'
  and length(btrim(task.title)) > 0
on conflict (household_id, origin_owner_id, origin_task_id) do nothing;

-- Retain only the origin marker for deleted migrated tasks, so private
-- historical copies cannot reappear in the shared list.
create or replace function public.delete_diary_list_task(task_id uuid)
returns boolean language sql security definer set search_path = '' as $$
  with deleted as (
    update public.diary_household_tasks as task
    set deleted_at = now(), title = 'Удалённое дело',
        claimed_by = null, claimed_day = null, assignee_id = null,
        schedule_kind = null, schedule_date = null, auto_plan = false
    where task.id = task_id and task.household_id = diary_internal.household_for_current_user()
      and task.deleted_at is null
    returning 1
  )
  select exists (select 1 from deleted);
$$;

do $$
declare
  definition text;
begin
  definition := pg_get_functiondef('public.plan_diary_list_task(uuid,date,boolean)'::regprocedure);
  if strpos(definition, 'task.completed_on is null') = 0 then raise exception 'Missing manual plan rule'; end if;
  execute replace(definition, 'task.completed_on is null',
    'task.completed_on is null and task.deleted_at is null');
  definition := pg_get_functiondef('public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text)'::regprocedure);
  if strpos(definition, 'where id = task_id and household_id = household') = 0 then raise exception 'Missing edit rule'; end if;
  execute replace(definition, 'where id = task_id and household_id = household',
    'where id = task_id and household_id = household and deleted_at is null');
end;
$$;

commit;
