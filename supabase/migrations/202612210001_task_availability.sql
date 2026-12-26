begin;

alter table public.diary_tasks add column available_from date;
alter table public.diary_household_tasks add column available_from date;

do $$
declare
  writer text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  reader text := pg_get_functiondef('diary_internal.read_diary_with_legacy_lists(uuid)'::regprocedure);
  write_kind text := $sql$'schedule_kind', value->'schedule'->'kind'$sql$;
  write_date text := $sql$'schedule_date', value->'schedule'->'date'$sql$;
  read_kind text := $sql$'schedule', case when t.schedule_kind is not null$sql$;
  availability_filter text := $sql$and (task.schedule_kind is distinct from 'date' or task.schedule_date <= plan_day)$sql$;
  claim_definition text := pg_get_functiondef('diary_internal.claim_diary_household_tasks(date,integer,jsonb)'::regprocedure);
  plan_definition text := pg_get_functiondef('public.plan_diary_list_task(uuid,date,boolean)'::regprocedure);
begin
  if strpos(writer, write_kind) = 0 or strpos(writer, write_date) = 0
    or strpos(reader, read_kind) = 0
    or strpos(claim_definition, availability_filter) = 0
    or strpos(plan_definition, availability_filter) = 0
  then raise exception 'Expected task schedule mappings and eligibility rules'; end if;

  writer := replace(writer, write_kind, $sql$'schedule_kind', case
    when value->'schedule'->>'kind' = 'period' then
      case when value->'schedule'->>'date' is not null then 'deadline' end
    else value->'schedule'->>'kind' end$sql$);
  execute replace(writer, write_date, write_date || $sql$,
    'available_from', value->'schedule'->'startsOn'$sql$);
  execute replace(reader, read_kind, $sql$'schedule', case
    when t.available_from is not null then jsonb_build_object(
      'kind', 'period', 'startsOn', t.available_from, 'date', t.schedule_date)
    when t.schedule_kind is not null$sql$);
  execute replace(claim_definition, availability_filter,
    availability_filter || ' and (task.available_from is null or task.available_from <= plan_day)');
  execute replace(plan_definition, availability_filter,
    availability_filter || ' and (task.available_from is null or task.available_from <= plan_day)');
end;
$$;

create function public.save_diary_list_task_with_start(
  task_id uuid, task_title text, due_kind text, due_date date, starts_on date,
  assignee uuid, target_list text, auto_schedule boolean, original_id text,
  original_created_on date, focus_minutes_per_session integer default null
)
returns public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  saved public.diary_household_tasks;
  earliest date := case when due_kind = 'date' then due_date else starts_on end;
begin
  if starts_on is not null and (due_kind = 'date' or due_date < starts_on) then
    raise exception 'Invalid task availability' using errcode = '22023';
  end if;

  if focus_minutes_per_session is null then
    saved := public.save_diary_list_task(task_id, task_title, due_kind, due_date,
      assignee, target_list, auto_schedule, original_id, original_created_on);
  else
    saved := public.save_diary_list_task(task_id, task_title, due_kind, due_date,
      assignee, target_list, auto_schedule, original_id, original_created_on,
      focus_minutes_per_session);
  end if;

  update public.diary_household_tasks as task
  set available_from = starts_on,
    claimed_by = case when task.completed_on is null and task.claimed_day < earliest then null else task.claimed_by end,
    claimed_day = case when task.completed_on is null and task.claimed_day < earliest then null else task.claimed_day end
  where task.id = saved.id
  returning task.* into saved;
  return saved;
end;
$$;

revoke all on function public.save_diary_list_task_with_start(uuid,text,text,date,date,uuid,text,boolean,text,date,integer) from public, anon;
grant execute on function public.save_diary_list_task_with_start(uuid,text,text,date,date,uuid,text,boolean,text,date,integer) to authenticated;

commit;
