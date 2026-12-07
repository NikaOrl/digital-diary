begin;

-- Keep the existing client payload while making column names and ownership of dates explicit.
alter table public.diary_tasks rename column time to planned_time;
alter table public.diary_tasks rename column day to unplanned_reference_day;
alter table public.diary_tasks rename column schedule_day to schedule_date;
alter table public.diary_tasks rename column transferred_to to transferred_to_task_id;
alter table public.diary_tasks rename column source_id to source_external_id;
alter table public.diary_days rename column priority to main_task_note;
alter table public.diary_tasks alter column unplanned_reference_day drop not null;

update public.diary_tasks as task
set unplanned_reference_day = null
from public.diary_day_tasks as plan
where (task.owner_id, task.id) = (plan.owner_id, plan.task_id);

drop index public.diary_shopping_items_by_list;
alter table public.diary_shopping_items drop column position;
create index diary_shopping_items_by_list on public.diary_shopping_items (owner_id, list_id, needed);

-- Update the affected transport mappings without copying all other entity mappings.
do $$
declare
  definition text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  previous_definition text;
  mapping record;
begin
  for mapping in
    select * from (values
      ($m$'time', value->'time',
      'day', value->'date',$m$,
       $m$'planned_time', value->'time',
      'unplanned_reference_day', case when (value->>'inPlan')::boolean is false then value->'date' end,$m$),
      ($m$'schedule_day', value->'schedule'->'date'$m$, $m$'schedule_date', value->'schedule'->'date'$m$),
      ($m$'transferred_to', value->'transferredTo'$m$, $m$'transferred_to_task_id', value->'transferredTo'$m$),
      ($m$'source_id', value->'source'->'externalId'$m$, $m$'source_external_id', value->'source'->'externalId'$m$),
      ($m$'priority', value->'priority'$m$, $m$'main_task_note', value->'priority'$m$),
      ($m$perform diary_internal.sync_rows('public.diary_shopping_items', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,$m$,
       $m$perform diary_internal.sync_rows('public.diary_shopping_items', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',$m$),
      ($m$from jsonb_array_elements(coalesce(contents->'shoppingItems', '[]')) with ordinality as item(value, position)$m$,
       $m$from jsonb_array_elements(coalesce(contents->'shoppingItems', '[]')) as item(value)$m$)
    ) as mappings(old_code, new_code)
  loop
    previous_definition := definition;
    definition := replace(definition, mapping.old_code, mapping.new_code);
    if definition = previous_definition then
      raise exception 'Expected diary transport mapping missing: %', mapping.old_code;
    end if;
  end loop;

  execute definition;
end;
$$;

create or replace function diary_internal.read_diary(diary_owner uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'version', 1,
    'lists', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'kind', t.kind, 'planMode', t.plan_mode, 'deadline', t.deadline)) order by t.position), '[]'::jsonb)
      from public.diary_lists as t where t.owner_id = diary_owner and t.position > 0),
    'tasks', (
      select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', t.id,
        'title', t.title,
        'time', t.planned_time,
        'date', coalesce(plan.day, t.unplanned_reference_day),
        'done', t.done,
        'listId', nullif(t.list_id, 'inbox'),
        'skipAutoPlanOn', t.skip_auto_plan_on,
        'createdOn', t.created_on,
        'completedOn', t.completed_on,
        'transferredTo', t.transferred_to_task_id,
        'inPlan', plan.task_id is not null,
        'completion', case when t.completion_kind is not null
          then jsonb_build_object('kind', t.completion_kind, 'minutes', t.focus_minutes) end,
        'schedule', case when t.schedule_kind is not null
          then jsonb_build_object('kind', t.schedule_kind, 'date', t.schedule_date) end,
        'source', case when t.source_kind is not null
          then jsonb_build_object('kind', t.source_kind, 'externalId', t.source_external_id) end
      )) order by t.position), '[]'::jsonb)
      from public.diary_tasks as t
      left join public.diary_day_tasks as plan on (plan.owner_id, plan.task_id) = (t.owner_id, t.id)
      where t.owner_id = diary_owner
    ),
    'shoppingItems', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'listId', t.list_id, 'needed', t.needed)) order by t.list_id, lower(t.title), t.id), '[]'::jsonb)
      from public.diary_shopping_items as t where t.owner_id = diary_owner),
    'days', (select coalesce(jsonb_object_agg(t.day::text, jsonb_strip_nulls(jsonb_build_object('mainTaskId', t.main_task_id, 'energy', t.energy, 'mood', t.mood, 'priority', t.main_task_note, 'reflection', t.reflection, 'word', t.word, 'wins', t.wins, 'closed', t.closed))), '{}'::jsonb)
      from public.diary_days as t where t.owner_id = diary_owner),
    'habits', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'anchor', t.anchor, 'icon', t.icon, 'createdOn', t.created_on, 'archivedOn', t.archived_on, 'dates', (select coalesce(jsonb_agg(child.day order by position), '[]'::jsonb) from public.diary_habit_checks as child where child.owner_id = t.owner_id and child.habit_id = t.id))) order by t.position), '[]'::jsonb)
      from public.diary_habits as t where t.owner_id = diary_owner),
    'rewards', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'cost', t.cost, 'redeemed', t.redeemed)) order by t.position), '[]'::jsonb)
      from public.diary_rewards as t where t.owner_id = diary_owner),
    'focus', (select coalesce(jsonb_object_agg(t.day::text, t.minutes), '{}'::jsonb)
      from public.diary_focus_daily as t where t.owner_id = diary_owner),
    'focusLog', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'date', t.day, 'minutes', t.minutes, 'category', t.category, 'taskId', t.task_id, 'source', t.source)) order by t.position), '[]'::jsonb)
      from public.diary_focus_sessions as t where t.owner_id = diary_owner),
    'trips', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'createdOn', t.created_on, 'tripDate', t.trip_date, 'notes', (select coalesce(jsonb_object_agg(child.channel, child.note), '{}'::jsonb) from public.diary_trip_notes as child where child.owner_id = t.owner_id and child.trip_id = t.id))) order by t.position), '[]'::jsonb)
      from public.diary_trips as t where t.owner_id = diary_owner),
    'workouts', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'date', t.day, 'time', to_char(t.time, 'HH24:MI'), 'minutes', t.minutes)) order by t.position), '[]'::jsonb)
      from public.diary_workouts as t where t.owner_id = diary_owner),
    'workoutTimer', (select jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'date', t.day, 'time', to_char(t.time, 'HH24:MI'), 'startedAt', t.started_at_ms))
      from public.diary_workout_timer as t where t.owner_id = diary_owner),
    'languages', (select coalesce(jsonb_object_agg(t.code, jsonb_strip_nulls(jsonb_build_object('text', t.text, 'words', (select coalesce(jsonb_agg(jsonb_build_object('id', child.id, 'term', child.term, 'translation', child.translation, 'emoji', child.emoji) order by position), '[]'::jsonb) from public.diary_words as child where child.owner_id = t.owner_id and child.code = t.code)))), '{}'::jsonb)
      from public.diary_languages as t where t.owner_id = diary_owner and t.code <> 'legacy'),
    'languageText', (select t.text
      from public.diary_languages as t where t.owner_id = diary_owner and t.code = 'legacy'),
    'words', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'term', t.term, 'translation', t.translation, 'emoji', t.emoji)) order by t.position), '[]'::jsonb)
      from public.diary_words as t where t.owner_id = diary_owner and t.code = 'legacy'),
    'publications', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'channel', t.channel, 'date', t.day, 'published', t.published)) order by t.position), '[]'::jsonb)
      from public.diary_publications as t where t.owner_id = diary_owner),
    'ideas', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'link', t.link, 'notes', t.notes)) order by t.position), '[]'::jsonb)
      from public.diary_ideas as t where t.owner_id = diary_owner),
    'health', (select coalesce(jsonb_object_agg(t.day::text, jsonb_strip_nulls(jsonb_build_object('water', t.water, 'meals', t.meals, 'sleep', t.sleep, 'symptoms', t.symptoms, 'workout', t.workout, 'periodStart', t.period_start))), '{}'::jsonb)
      from public.diary_health_days as t where t.owner_id = diary_owner),
    'weekGoals', (select coalesce(jsonb_object_agg(t.day::text, t.goal), '{}'::jsonb)
      from public.diary_week_goals as t where t.owner_id = diary_owner),
    'seasonPlans', (select coalesce(jsonb_object_agg(to_char(t.day, 'YYYY-MM'), jsonb_strip_nulls(jsonb_build_object('goals', t.goals, 'later', t.later))), '{}'::jsonb)
      from public.diary_season_plans as t where t.owner_id = diary_owner),
    'monthlyBingo', (select coalesce(jsonb_object_agg(to_char(month.day, 'YYYY-MM'), month.cells), '{}'::jsonb)
      from (
        select day, jsonb_agg(jsonb_build_object('title', title, 'done', done) order by position) as cells
        from public.diary_bingo_cells where owner_id = diary_owner group by day
      ) as month),
    'restDays', (select coalesce(jsonb_agg(t.day order by t.position), '[]'::jsonb)
      from public.diary_rest_days as t where t.owner_id = diary_owner),
    'morningDays', (select coalesce(jsonb_agg(t.day order by t.position), '[]'::jsonb)
      from public.diary_morning_days as t where t.owner_id = diary_owner)

)) || coalesce((select jsonb_strip_nulls(jsonb_build_object('timerMinutes', t.minutes, 'timerRemaining', t.remaining_ms, 'focusCategory', t.category, 'timerTaskId', t.task_id, 'timerDate', t.day))
      from public.diary_focus_timer as t where t.owner_id = diary_owner), '{}'::jsonb)
     || jsonb_build_object('timer', (select t.ends_at_ms
      from public.diary_focus_timer as t where t.owner_id = diary_owner));
$$;

comment on column public.diary_tasks.position is 'Stable client order for tasks, including ties among tasks from the same day.';
comment on column public.diary_tasks.planned_time is 'Optional local start time displayed in the calendar. Empty string means unspecified in the client.';
comment on column public.diary_tasks.unplanned_reference_day is 'Client reference date for an unassigned task. An assigned task gets its date from diary_day_tasks.';
comment on column public.diary_tasks.created_on is 'Original local creation date, carried over when transferred.';
comment on column public.diary_tasks.completed_on is 'Local date on which the task was marked complete.';
comment on column public.diary_tasks.schedule_date is 'Fixed execution date or deadline, as indicated by schedule_kind.';
comment on column public.diary_tasks.transferred_to_task_id is 'Successor task. The original remains in the historical day plan.';
comment on column public.diary_tasks.source_external_id is 'Identifier within source_kind, such as the trip and channel key of a content task.';
comment on column public.diary_days.main_task_note is 'Historical free-text note about the main task. The main task itself is identified by main_task_id.';

commit;
