begin;

alter table public.diary_lists drop constraint diary_lists_check;
alter table public.diary_lists add constraint diary_lists_check check (
  (kind in ('tasks', 'timer') and plan_mode in ('manual', 'deadline', 'off') and plan_mode is not null)
  or (kind in ('shopping', 'recurring') and plan_mode is null and deadline is null)
);

-- Focus placements for shared tasks and content use the inbox for diary history.
alter table public.diary_tasks drop column list_kind;
alter table public.diary_tasks add column list_kind text generated always as (
  case when completion_kind = 'focus' and list_id <> 'inbox' then 'timer' else 'tasks' end
) stored;
alter table public.diary_tasks add foreign key (owner_id, list_id, list_kind)
  references public.diary_lists (owner_id, id, kind) on delete cascade;

alter table public.diary_household_tasks
  add column completed_by uuid references auth.users(id) on delete set null,
  add column focus_minutes integer check (focus_minutes between 1 and 1440);

-- Recover historical attribution only where a matching completion still exists.
update public.diary_household_tasks as shared
set completed_by = original.owner_id
from public.diary_tasks original
where (original.owner_id, original.id) = (shared.origin_owner_id, shared.origin_task_id)
  and original.done and original.completed_on = shared.completed_on;

create or replace function public.set_diary_list_task_completion(task_id uuid, completion_day date, complete boolean)
returns boolean language sql security definer set search_path = '' as $$
  with changed as (
    update public.diary_household_tasks as task
    set completed_on = case when complete then coalesce(task.completed_on, completion_day) end,
        completed_by = case when complete then
          case when task.completed_on is null then auth.uid() else task.completed_by end
        end
    where task.id = task_id
      and task.household_id = diary_internal.household_for_current_user()
      and task.deleted_at is null and completion_day is not null and complete is not null
    returning 1
  )
  select exists (select 1 from changed);
$$;

create or replace function public.finish_diary_household_task(task_id uuid, plan_day date, complete boolean)
returns boolean language sql security definer set search_path = '' as $$
  select case when exists (
    select 1 from public.diary_household_tasks as task
    where task.id = task_id and task.claimed_by = auth.uid() and task.claimed_day = plan_day
  ) then public.set_diary_list_task_completion(task_id, plan_day, complete)
  else false end;
$$;

do $$
declare
  definition text := pg_get_functiondef('public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text)'::regprocedure);
  anchor text := 'and kind = ''tasks''';
begin
  if strpos(definition, anchor) = 0 then raise exception 'Expected task list check missing'; end if;
  execute replace(definition, anchor, 'and kind in (''tasks'', ''timer'')');
end;
$$;

create function public.save_diary_list_task(
  task_id uuid, task_title text, due_kind text, due_date date, assignee uuid,
  target_list text, auto_schedule boolean, original_id text, original_created_on date,
  focus_minutes_per_session integer
)
returns public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  saved public.diary_household_tasks;
begin
  if focus_minutes_per_session is null or focus_minutes_per_session not between 1 and 1440
    or (task_id is null and not exists (
      select 1 from public.diary_lists where owner_id = auth.uid() and id = target_list and kind = 'timer'
    ))
    or (task_id is not null and not exists (
      select 1 from public.diary_household_tasks
      where id = task_id and household_id = diary_internal.household_for_current_user()
        and focus_minutes is not null and deleted_at is null
    ))
  then raise exception 'Timer task unavailable'; end if;

  saved := public.save_diary_list_task(task_id, task_title, due_kind, due_date,
    assignee, target_list, auto_schedule, original_id, original_created_on);
  update public.diary_household_tasks
    set focus_minutes = focus_minutes_per_session where id = saved.id returning * into saved;
  return saved;
end;
$$;

create or replace function public.move_diary_list_task(task_id uuid, source_list text, target_list text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  household uuid := diary_internal.household_for_current_user();
  target_plan text;
  target_kind text;
begin
  if household is null or source_list = target_list then return false; end if;
  select plan_mode, kind into target_plan, target_kind
  from public.diary_lists
  where owner_id = auth.uid() and id = target_list and kind in ('tasks', 'timer')
  for key share;
  if not found then
    if target_list is distinct from 'inbox' or exists (
      select 1 from public.diary_lists where owner_id = auth.uid() and id = target_list
    ) then return false; end if;
    target_plan := 'manual';
    target_kind := 'tasks';
  end if;

  update public.diary_household_tasks as task
  set list_id = target_list, auto_plan = target_plan <> 'off'
  where task.id = task_id and task.household_id = household
    and task.list_id = source_list and task.deleted_at is null
    and (task.focus_minutes is not null) = (target_kind = 'timer');
  return found;
end;
$$;

revoke all on function public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text,date,integer) from public, anon;
grant execute on function public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text,date,integer) to authenticated;

commit;
