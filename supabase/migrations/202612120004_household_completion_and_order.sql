begin;

-- Keep the original creation day when an existing task is moved to the shared list.
update public.diary_household_tasks shared
set created_at = coalesce(task.created_on, task.unplanned_reference_day, plan.day)::timestamp at time zone 'UTC'
from public.diary_tasks task
left join public.diary_day_tasks plan on (plan.owner_id, plan.task_id) = (task.owner_id, task.id)
where (shared.origin_owner_id, shared.origin_task_id) = (task.owner_id, task.id)
  and coalesce(task.created_on, task.unplanned_reference_day, plan.day) is not null
  and coalesce(task.created_on, task.unplanned_reference_day, plan.day) < shared.created_at::date;

create function public.save_diary_list_task(
  task_id uuid, task_title text, due_kind text, due_date date, assignee uuid,
  target_list text, auto_schedule boolean, original_id text, original_created_on date
)
returns public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  saved public.diary_household_tasks;
begin
  saved := public.save_diary_list_task(task_id, task_title, due_kind, due_date,
    assignee, target_list, auto_schedule, original_id);
  if task_id is null and original_id is not null and original_created_on < saved.created_at::date then
    update public.diary_household_tasks
    set created_at = original_created_on::timestamp at time zone 'UTC'
    where id = saved.id
    returning * into saved;
  end if;
  return saved;
end;
$$;

create function public.set_diary_list_task_completion(task_id uuid, completion_day date, complete boolean)
returns boolean language sql security definer set search_path = '' as $$
  with changed as (
    update public.diary_household_tasks as task
    set completed_on = case when complete then completion_day end
    where task.id = task_id
      and task.household_id = diary_internal.household_for_current_user()
      and task.deleted_at is null and completion_day is not null and complete is not null
    returning 1
  )
  select exists (select 1 from changed);
$$;

revoke all on function public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text,date),
  public.set_diary_list_task_completion(uuid,date,boolean) from public, anon;
grant execute on function public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text,date),
  public.set_diary_list_task_completion(uuid,date,boolean) to authenticated;

commit;
