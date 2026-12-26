begin;

alter table public.diary_tasks add column description text;
alter table public.diary_recurring_tasks add column description text;
alter table public.diary_household_tasks add column description text;
alter table public.diary_household_recurring_tasks add column description text;

do $$
declare
  personal_writer text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  personal_reader text := pg_get_functiondef('diary_internal.read_diary_with_legacy_lists(uuid)'::regprocedure);
  recurring_reader text := pg_get_functiondef('diary_internal.read_diary_with_recurring(uuid)'::regprocedure);
  shared_reader text := pg_get_functiondef('diary_internal.read_household_lists(uuid)'::regprocedure);
  shared_writer text := pg_get_functiondef('diary_internal.write_household_lists(uuid,jsonb)'::regprocedure);
  task_write text := $s$'focus_active', value->'focusActive'$s$;
  recurring_write text := $s$'repeat_every', value->'interval'$s$;
  task_read text := $s$'focusActive', t.focus_active$s$;
  recurring_read text := $s$'interval', repeat_every$s$;
  shared_columns text := 'title, repeat_every, repeat_unit, assignee_id, completed_on, completed_by)';
  shared_values text := $s$item->>'title', (item->>'interval')::integer$s$;
  shared_update text := 'repeat_every = excluded.repeat_every';
  shared_compare text := '(stored.list_id, stored.title, stored.repeat_every';
  incoming_compare text := '(excluded.list_id, excluded.title, excluded.repeat_every';
begin
  if strpos(personal_writer, task_write) = 0 or strpos(personal_writer, recurring_write) = 0
    or strpos(personal_reader, task_read) = 0 or strpos(recurring_reader, recurring_read) = 0
    or strpos(shared_reader, recurring_read) = 0 or strpos(shared_writer, shared_columns) = 0
    or strpos(shared_writer, shared_values) = 0 or strpos(shared_writer, shared_update) = 0
    or strpos(shared_writer, shared_compare) = 0 or strpos(shared_writer, incoming_compare) = 0
  then raise exception 'Expected task mappings missing'; end if;

  -- Old clients omit the field. An explicit empty string clears the description.
  personal_writer := replace(personal_writer, task_write, task_write || $s$,
      'description', nullif(coalesce(value->>'description', (
        select stored.description from public.diary_tasks stored
        where stored.owner_id = diary_owner and stored.id = value->>'id'
      )), '')$s$);
  execute replace(personal_writer, recurring_write, recurring_write || $s$,
      'description', nullif(coalesce(value->>'description', (
        select stored.description from public.diary_recurring_tasks stored
        where stored.owner_id = diary_owner and stored.id = value->>'id'
      )), '')$s$);
  execute replace(personal_reader, task_read, task_read || $s$, 'description', t.description$s$);
  execute replace(recurring_reader, recurring_read, recurring_read || $s$, 'description', description$s$);
  execute replace(shared_reader, recurring_read, recurring_read || $s$, 'description', description$s$);

  shared_writer := replace(shared_writer, shared_columns,
    'title, description, repeat_every, repeat_unit, assignee_id, completed_on, completed_by)');
  shared_writer := replace(shared_writer, shared_values, $s$item->>'title',
    nullif(coalesce(item->>'description', (
      select existing.description from public.diary_household_recurring_tasks existing
      where existing.household_id = group_id and existing.id = item->>'id'
    )), ''), (item->>'interval')::integer$s$);
  shared_writer := replace(shared_writer, shared_update, 'description = excluded.description, ' || shared_update);
  shared_writer := replace(shared_writer, shared_compare, '(stored.list_id, stored.title, stored.description, stored.repeat_every');
  execute replace(shared_writer, incoming_compare, '(excluded.list_id, excluded.title, excluded.description, excluded.repeat_every');
end;
$$;

create function public.save_diary_task(
  task_id uuid, task_title text, due_kind text, due_date date, starts_on date,
  assignee uuid, target_list text, auto_schedule boolean, original_id text,
  original_created_on date, timer_active boolean, task_description text,
  focus_minutes_per_session integer default null
)
returns public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  saved public.diary_household_tasks;
begin
  saved := public.save_diary_task(task_id, task_title, due_kind, due_date, starts_on,
    assignee, target_list, auto_schedule, original_id, original_created_on, timer_active,
    focus_minutes_per_session);
  if saved.id is not null and saved.description is distinct from nullif(task_description, '') then
    update public.diary_household_tasks as task set description = nullif(task_description, '')
    where task.id = saved.id returning task.* into saved;
  end if;
  return saved;
end;
$$;

revoke all on function public.save_diary_task(uuid,text,text,date,date,uuid,text,boolean,text,date,boolean,text,integer) from public, anon;
grant execute on function public.save_diary_task(uuid,text,text,date,date,uuid,text,boolean,text,date,boolean,text,integer) to authenticated;

commit;
