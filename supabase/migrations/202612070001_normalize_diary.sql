begin;

-- Freeze legacy writes while moving the original documents out of the Data API.
lock table public.diary_snapshots in access exclusive mode;
create schema diary_internal;
revoke all on schema diary_internal from public, anon, authenticated;
alter table public.diary_snapshots set schema diary_internal;
alter table diary_internal.diary_snapshots rename to legacy_snapshots;
revoke all on diary_internal.legacy_snapshots from public, anon, authenticated, service_role;

create type public.diary_focus_category as enum ('personal', 'dutch', 'english', 'content', 'study', 'blog');

create table public.diary_sync_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  change_id text not null
);

create table public.diary_lists (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  kind text not null,
  plan_mode text,
  deadline date,
  primary key (owner_id, id)
  , unique (owner_id, id, kind)
  , check ((kind = 'tasks' and plan_mode is not null and plan_mode in ('manual', 'deadline', 'off'))
       or (kind = 'shopping' and plan_mode is null and deadline is null))
);

create table public.diary_tasks (
  owner_id uuid not null,
  id text not null,
  position integer not null,
  title text not null,
  time text not null,
  day date not null,
  done boolean not null,
  list_id text not null,
  skip_auto_plan_on date,
  created_on date,
  completed_on date,
  completion_kind text,
  focus_minutes bigint,
  schedule_kind text,
  schedule_day date,
  transferred_to text,
  source_kind text,
  source_id text,
  primary key (owner_id, id),
  list_kind text generated always as ('tasks'::text) stored,
  foreign key (owner_id, list_id, list_kind) references public.diary_lists (owner_id, id, kind) on delete cascade
  , check (completion_kind is null and focus_minutes is null
      or completion_kind is not null and (completion_kind = 'manual' and focus_minutes is null
      or completion_kind = 'focus' and focus_minutes is not null and focus_minutes > 0))
  , check (schedule_kind is null and schedule_day is null
      or schedule_kind is not null and schedule_kind in ('date', 'deadline') and schedule_day is not null)
  , check (source_kind is null and source_id is null
      or source_kind is not null and source_kind in ('gmail', 'google-calendar', 'content') and source_id is not null)
);

create table public.diary_day_tasks (
  owner_id uuid not null,
  task_id text not null,
  day date not null,
  primary key (owner_id, task_id),
  foreign key (owner_id, task_id) references public.diary_tasks (owner_id, id) on delete cascade
);

create table public.diary_shopping_items (
  owner_id uuid not null,
  id text not null,
  position integer not null,
  title text not null,
  list_id text not null,
  needed boolean not null,
  primary key (owner_id, id),
  list_kind text generated always as ('shopping'::text) stored,
  foreign key (owner_id, list_id, list_kind) references public.diary_lists (owner_id, id, kind) on delete cascade
);

create table public.diary_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  main_task_id text,
  energy smallint,
  mood smallint,
  priority text,
  reflection text,
  word text,
  wins text[],
  closed boolean,
  primary key (owner_id, day), check (energy between 1 and 5), check (mood between 1 and 5), check (cardinality(wins) <= 3)
);

create table public.diary_habits (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  anchor text,
  icon text,
  created_on date,
  archived_on date,
  primary key (owner_id, id)
);

create table public.diary_habit_checks (
  owner_id uuid not null,
  habit_id text not null,
  day date not null,
  position integer not null,
  primary key (owner_id, habit_id, day),
  foreign key (owner_id, habit_id) references public.diary_habits (owner_id, id) on delete cascade
);

create table public.diary_rewards (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  cost bigint not null,
  redeemed boolean not null,
  primary key (owner_id, id), check (cost > 0)
);

create table public.diary_focus_daily (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  minutes bigint not null,
  primary key (owner_id, day), check (minutes >= 0)
);

create table public.diary_focus_sessions (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null,
  day date not null,
  minutes bigint not null,
  category public.diary_focus_category not null,
  task_id text,
  source text,
  primary key (owner_id, id), check (minutes > 0), check (source in ('timer','manual'))
);

create table public.diary_focus_timer (
  owner_id uuid not null references auth.users(id) on delete cascade,
  ends_at_ms bigint,
  minutes bigint,
  remaining_ms bigint,
  category public.diary_focus_category,
  task_id text,
  day date,
  primary key (owner_id)
);

create table public.diary_trips (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  created_on date not null,
  trip_date date,
  primary key (owner_id, id)
);

create table public.diary_trip_notes (
  owner_id uuid not null,
  trip_id text not null,
  channel text not null,
  note text not null,
  primary key (owner_id, trip_id, channel),
  foreign key (owner_id, trip_id) references public.diary_trips (owner_id, id) on delete cascade
);

create table public.diary_workouts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  day date not null,
  time time without time zone not null,
  minutes bigint not null,
  primary key (owner_id, id), check (minutes > 0)
);

create table public.diary_workout_timer (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  title text not null,
  day date not null,
  time time without time zone not null,
  started_at_ms bigint not null,
  primary key (owner_id)
);

create table public.diary_languages (
  owner_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  text text,
  primary key (owner_id, code), check (code in ('dutch', 'english', 'legacy'))
);

create table public.diary_words (
  owner_id uuid not null,
  code text not null,
  id text not null,
  position integer not null,
  term text not null,
  translation text not null,
  emoji text not null,
  primary key (owner_id, code, id),
  foreign key (owner_id, code) references public.diary_languages (owner_id, code) on delete cascade
);

create table public.diary_publications (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  channel text not null,
  day date not null,
  published boolean not null,
  primary key (owner_id, id), check (channel in ('Instagram','YouTube','Telegram'))
);

create table public.diary_ideas (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null,
  link text not null,
  notes text not null,
  primary key (owner_id, id)
);

create table public.diary_health_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  water bigint,
  meals text,
  sleep text,
  symptoms text,
  workout text,
  period_start boolean,
  primary key (owner_id, day), check (water >= 0)
);

create table public.diary_week_goals (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  goal text not null,
  primary key (owner_id, day), check (extract(isodow from day) = 1)
);

create table public.diary_season_plans (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  goals text[] not null,
  later text not null,
  primary key (owner_id, day), check (cardinality(goals) <= 3), check (extract(day from day) = 1)
);

create table public.diary_bingo_cells (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  position integer not null,
  title text not null,
  done boolean not null,
  primary key (owner_id, day, position), check (position between 1 and 16)
);

create table public.diary_rest_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  position integer not null,
  primary key (owner_id, day)
);

create table public.diary_morning_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  position integer not null,
  primary key (owner_id, day)
);

create index diary_tasks_by_list on public.diary_tasks (owner_id, list_id, position);
create index diary_tasks_by_schedule on public.diary_tasks (owner_id, schedule_day) where schedule_day is not null;
create index diary_day_tasks_by_day on public.diary_day_tasks (owner_id, day);
create index diary_shopping_items_by_list on public.diary_shopping_items (owner_id, list_id, needed, position);
create index diary_focus_sessions_by_day on public.diary_focus_sessions (owner_id, day);
create index diary_workouts_by_day on public.diary_workouts (owner_id, day);
create index diary_publications_by_day on public.diary_publications (owner_id, day);

-- Data API clients can read their rows. Changes go through save_diary.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'diary_sync_state',
    'diary_lists',
    'diary_tasks',
    'diary_day_tasks',
    'diary_shopping_items',
    'diary_days',
    'diary_habits',
    'diary_habit_checks',
    'diary_rewards',
    'diary_focus_daily',
    'diary_focus_sessions',
    'diary_focus_timer',
    'diary_trips',
    'diary_trip_notes',
    'diary_workouts',
    'diary_workout_timer',
    'diary_languages',
    'diary_words',
    'diary_publications',
    'diary_ideas',
    'diary_health_days',
    'diary_week_goals',
    'diary_season_plans',
    'diary_bingo_cells',
    'diary_rest_days',
    'diary_morning_days'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select on public.%I to authenticated', table_name);
    execute format('create policy read_own on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', table_name);
  end loop;
end;
$$;

create function diary_internal.focus_code(value text)
returns text language sql immutable set search_path = '' as $$
  select case value
    when 'Личное' then 'personal'
    when 'Нидерландский' then 'dutch'
    when 'Английский' then 'english'
    when 'Контент' then 'content'
    when 'Учёба' then 'study'
    when 'Блог' then 'blog'
    else value
  end;
$$;

create function diary_internal.language_entries(contents jsonb)
returns table (code text, entry jsonb) language sql immutable set search_path = '' as $$
  with language_keys(code, old_key) as (
    values ('dutch', 'Нидерландский'), ('english', 'Английский')
  ), pairs as (
    select code,
           contents->'languages'->code as current_entry,
           contents->'languages'->old_key as old_entry
    from language_keys
  )
  select code, jsonb_build_object(
    'text', coalesce(current_entry->'text', old_entry->'text'),
    'words', coalesce(current_entry->'words', '[]'::jsonb) || coalesce((
      select jsonb_agg(older.word order by older.position)
      from jsonb_array_elements(old_entry->'words') with ordinality as older(word, position)
      where not exists (
        select 1 from jsonb_array_elements(current_entry->'words') as newer(word)
        where newer.word->>'id' = older.word->>'id'
      )
    ), '[]'::jsonb)
  )
  from pairs
  where current_entry is not null or old_entry is not null
  union all
  select 'legacy', jsonb_build_object(
    'text', contents->'languageText',
    'words', coalesce(contents->'words', '[]'::jsonb)
  )
  where contents ? 'words' or contents ? 'languageText';
$$;

-- The input is a transport payload. Merge into typed rows and skip unchanged data.
-- This helper is private and only receives table and key names from write_diary.
create function diary_internal.sync_rows(
  target regclass, diary_owner uuid, payload jsonb, key_columns text[]
)
returns void language plpgsql set search_path = '' as $$
declare
  all_columns text;
  incoming_columns text;
  conflict_columns text;
  assignments text;
  stored_values text;
  incoming_values text;
  key_match text;
  on_conflict text;
begin
  select string_agg(format('%I', attname), ', ' order by attnum),
         string_agg(format('src.%I', attname), ', ' order by attnum),
         string_agg(format('%I = excluded.%I', attname, attname), ', ' order by attnum)
           filter (where not attname = any(key_columns)),
         string_agg(format('dst.%I', attname), ', ' order by attnum)
           filter (where not attname = any(key_columns)),
         string_agg(format('excluded.%I', attname), ', ' order by attnum)
           filter (where not attname = any(key_columns))
    into all_columns, incoming_columns, assignments, stored_values, incoming_values
  from pg_attribute
  where attrelid = target and attnum > 0 and not attisdropped
    and attgenerated = '' and attname <> 'owner_id';

  select string_agg(format(', %I', column_name), ''),
         string_agg(format('src.%I = dst.%I', column_name, column_name), ' and ')
    into conflict_columns, key_match
  from unnest(key_columns) as keys(column_name);

  on_conflict := case when assignments is null then 'do nothing' else
    format('do update set %s where row(%s) is distinct from row(%s)',
      assignments, stored_values, incoming_values) end;

  execute format(
    'with incoming as materialized (select * from jsonb_populate_recordset(null::%1$s, $2)),
     merged as (
       insert into %1$s as dst (owner_id, %2$s)
       select $1, %3$s from incoming as src
       on conflict (owner_id%4$s) %5$s
     )
     delete from %1$s as dst where owner_id = $1
       and not exists (select 1 from incoming as src where %6$s)',
    target, all_columns, incoming_columns, coalesce(conflict_columns, ''),
    on_conflict, coalesce(key_match, 'true')
  ) using diary_owner, payload;
end;
$$;

create function diary_internal.write_diary(diary_owner uuid, contents jsonb)
returns void language plpgsql set search_path = '' as $$
begin

perform diary_internal.sync_rows('public.diary_lists', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'kind', value->'kind',
      'plan_mode', value->'planMode',
      'deadline', value->'deadline'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'lists', '[]')) with ordinality as item(value, position)
  ) || '[
      {"id":"inbox","position":-3,"title":"Дела","kind":"tasks","plan_mode":"manual"},
      {"id":"groceries","position":-2,"title":"Продукты","kind":"shopping"},
      {"id":"home-purchases","position":-1,"title":"Покупки для дома","kind":"shopping"}
    ]'::jsonb, array['id']::text[]);

perform diary_internal.sync_rows('public.diary_tasks', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'time', value->'time',
      'day', value->'date',
      'done', value->'done',
      'list_id', coalesce(value->>'listId', 'inbox'),
      'skip_auto_plan_on', value->'skipAutoPlanOn',
      'created_on', value->'createdOn',
      'completed_on', value->'completedOn',
      'completion_kind', value->'completion'->'kind',
      'focus_minutes', value->'completion'->'minutes',
      'schedule_kind', value->'schedule'->'kind',
      'schedule_day', value->'schedule'->'date',
      'transferred_to', value->'transferredTo',
      'source_kind', value->'source'->'kind',
      'source_id', value->'source'->'externalId'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'tasks', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_day_tasks', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'task_id', value->'id',
      'day', value->'date'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'tasks', '[]')) with ordinality as item(value, position)
    where (value->>'inPlan')::boolean is distinct from false
  ), array['task_id']::text[]);

perform diary_internal.sync_rows('public.diary_shopping_items', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'list_id', value->'listId',
      'needed', value->'needed'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'shoppingItems', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_days', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', key,
      'main_task_id', value->'mainTaskId',
      'energy', value->'energy',
      'mood', value->'mood',
      'priority', value->'priority',
      'reflection', value->'reflection',
      'word', value->'word',
      'wins', value->'wins',
      'closed', value->'closed'
    )), '[]'::jsonb)
    from jsonb_each(coalesce(contents->'days', '{}')) as item(key, value)
  ), array['day']::text[]);

perform diary_internal.sync_rows('public.diary_habits', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'anchor', value->'anchor',
      'icon', value->'icon',
      'created_on', value->'createdOn',
      'archived_on', value->'archivedOn'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'habits', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_habit_checks', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'habit_id', value->>'id',
      'day', day,
      'position', mark_position
    )), '[]'::jsonb)
    from (select distinct on (value->>'id', day) * from jsonb_array_elements(coalesce(contents->'habits', '[]')) with ordinality as item(value, position)
    cross join lateral jsonb_array_elements_text(value->'dates') with ordinality as marked(day, mark_position) order by value->>'id', day, mark_position) as marks
  ), array['habit_id', 'day']::text[]);

perform diary_internal.sync_rows('public.diary_rewards', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'cost', value->'cost',
      'redeemed', value->'redeemed'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'rewards', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_focus_daily', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', key,
      'minutes', value
    )), '[]'::jsonb)
    from jsonb_each(coalesce(contents->'focus', '{}')) as item(key, value)
  ), array['day']::text[]);

perform diary_internal.sync_rows('public.diary_focus_sessions', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'day', value->'date',
      'minutes', value->'minutes',
      'category', diary_internal.focus_code(value->>'category'),
      'task_id', value->'taskId',
      'source', value->'source'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'focusLog', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_focus_timer', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'ends_at_ms', value->'timer',
      'minutes', value->'timerMinutes',
      'remaining_ms', value->'timerRemaining',
      'category', diary_internal.focus_code(value->>'focusCategory'),
      'task_id', value->'timerTaskId',
      'day', value->'timerDate'
    )), '[]'::jsonb)
    from (select contents as value) as item
  ), array[]::text[]);

perform diary_internal.sync_rows('public.diary_trips', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'created_on', value->'createdOn',
      'trip_date', value->'tripDate'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'trips', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_trip_notes', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'trip_id', value->>'id',
      'channel', channel,
      'note', note
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'trips', '[]')) with ordinality as item(value, position)
    cross join lateral jsonb_each_text(value->'notes') as notes(channel, note)
  ), array['trip_id', 'channel']::text[]);

perform diary_internal.sync_rows('public.diary_workouts', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'day', value->'date',
      'time', value->'time',
      'minutes', value->'minutes'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'workouts', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_workout_timer', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'title', value->'title',
      'day', value->'date',
      'time', value->'time',
      'started_at_ms', value->'startedAt'
    )), '[]'::jsonb)
    from (select contents->'workoutTimer' as value) as item where value is not null
  ), array[]::text[]);

perform diary_internal.sync_rows('public.diary_languages', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'code', key,
      'text', value->'text'
    )), '[]'::jsonb)
    from diary_internal.language_entries(contents) as item(key, value)
  ), array['code']::text[]);

perform diary_internal.sync_rows('public.diary_words', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'code', key,
      'id', value->'id',
      'position', position,
      'term', coalesce(value->'term', value->'french'),
      'translation', value->'translation',
      'emoji', value->'emoji'
    )), '[]'::jsonb)
    from diary_internal.language_entries(contents) as language(key, entry)
    cross join lateral jsonb_array_elements(entry->'words') with ordinality as item(value, position)
  ), array['code', 'id']::text[]);

perform diary_internal.sync_rows('public.diary_publications', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'channel', value->'channel',
      'day', value->'date',
      'published', value->'published'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'publications', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_ideas', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'link', value->'link',
      'notes', value->'notes'
    )), '[]'::jsonb)
    from jsonb_array_elements(coalesce(contents->'ideas', '[]')) with ordinality as item(value, position)
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_health_days', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', key,
      'water', value->'water',
      'meals', value->'meals',
      'sleep', value->'sleep',
      'symptoms', value->'symptoms',
      'workout', value->'workout',
      'period_start', value->'periodStart'
    )), '[]'::jsonb)
    from jsonb_each(coalesce(contents->'health', '{}')) as item(key, value)
  ), array['day']::text[]);

perform diary_internal.sync_rows('public.diary_week_goals', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', key,
      'goal', value
    )), '[]'::jsonb)
    from jsonb_each(coalesce(contents->'weekGoals', '{}')) as item(key, value)
  ), array['day']::text[]);

perform diary_internal.sync_rows('public.diary_season_plans', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', key || '-01',
      'goals', value->'goals',
      'later', value->'later'
    )), '[]'::jsonb)
    from jsonb_each(coalesce(contents->'seasonPlans', '{}')) as item(key, value)
  ), array['day']::text[]);

perform diary_internal.sync_rows('public.diary_bingo_cells', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', key || '-01',
      'position', position,
      'title', value->'title',
      'done', value->'done'
    )), '[]'::jsonb)
    from jsonb_each(coalesce(contents->'monthlyBingo', '{}')) as item(key, cells)
    cross join lateral jsonb_array_elements(cells) with ordinality as cell(value, position)
  ), array['day', 'position']::text[]);

perform diary_internal.sync_rows('public.diary_rest_days', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', value,
      'position', position
    )), '[]'::jsonb)
    from (select distinct on (value) * from jsonb_array_elements(coalesce(contents->'restDays', '[]')) with ordinality as item(value, position) order by value, position) as marks
  ), array['day']::text[]);

perform diary_internal.sync_rows('public.diary_morning_days', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', value,
      'position', position
    )), '[]'::jsonb)
    from (select distinct on (value) * from jsonb_array_elements(coalesce(contents->'morningDays', '[]')) with ordinality as item(value, position) order by value, position) as marks
  ), array['day']::text[]);

end;
$$;

-- Compatibility projection for the existing web and mobile clients.
create function diary_internal.read_diary(diary_owner uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(

'version', 1,
    'lists', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'kind', t.kind, 'planMode', t.plan_mode, 'deadline', t.deadline)) order by t.position), '[]'::jsonb)
      from public.diary_lists as t where t.owner_id = diary_owner and t.position > 0),
    'tasks', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'time', t.time, 'date', t.day, 'done', t.done, 'listId', nullif(t.list_id, 'inbox'), 'skipAutoPlanOn', t.skip_auto_plan_on, 'createdOn', t.created_on, 'completedOn', t.completed_on, 'transferredTo', t.transferred_to, 'inPlan', exists (select 1 from public.diary_day_tasks as p where p.owner_id = t.owner_id and p.task_id = t.id), 'completion', case when t.completion_kind is not null then jsonb_build_object('kind', t.completion_kind, 'minutes', t.focus_minutes) end, 'schedule', case when t.schedule_kind is not null then jsonb_build_object('kind', t.schedule_kind, 'date', t.schedule_day) end, 'source', case when t.source_kind is not null then jsonb_build_object('kind', t.source_kind, 'externalId', t.source_id) end)) order by t.position), '[]'::jsonb)
      from public.diary_tasks as t where t.owner_id = diary_owner),
    'shoppingItems', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'listId', t.list_id, 'needed', t.needed)) order by t.position), '[]'::jsonb)
      from public.diary_shopping_items as t where t.owner_id = diary_owner),
    'days', (select coalesce(jsonb_object_agg(t.day::text, jsonb_strip_nulls(jsonb_build_object('mainTaskId', t.main_task_id, 'energy', t.energy, 'mood', t.mood, 'priority', t.priority, 'reflection', t.reflection, 'word', t.word, 'wins', t.wins, 'closed', t.closed))), '{}'::jsonb)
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

revoke all on all functions in schema diary_internal from public, anon, authenticated, service_role;
grant usage on schema diary_internal to authenticated;
grant execute on function diary_internal.read_diary(uuid) to authenticated;

insert into public.diary_sync_state (owner_id, revision, change_id)
select owner_id, revision, change_id from diary_internal.legacy_snapshots;

do $$
declare
  snapshot record;
begin
  for snapshot in select owner_id, diary from diary_internal.legacy_snapshots loop
    perform diary_internal.write_diary(snapshot.owner_id, snapshot.diary);
  end loop;
end;
$$;

create view public.diary_snapshots with (security_invoker = true) as
select owner_id, revision, diary_internal.read_diary(owner_id) as diary, change_id
from public.diary_sync_state;

revoke all on public.diary_snapshots from public, anon, authenticated;
grant select on public.diary_snapshots to authenticated;

create or replace function public.save_diary(expected_revision integer, contents jsonb, change_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  diary_owner uuid := auth.uid();
  current_revision integer;
  last_change text;
begin
  if diary_owner is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(diary_owner::text, 0));

  select revision, change_id into current_revision, last_change
  from public.diary_sync_state where owner_id = diary_owner;

  if last_change = change_key then
    return true;
  end if;
  if expected_revision is distinct from coalesce(current_revision, 0) then
    return false;
  end if;

  if change_key is null or jsonb_typeof(contents) is distinct from 'object'
      or contents->'version' is distinct from '1'::jsonb
      or jsonb_typeof(contents->'tasks') is distinct from 'array'
      or jsonb_typeof(contents->'habits') is distinct from 'array'
      or jsonb_typeof(contents->'rewards') is distinct from 'array'
      or jsonb_typeof(contents->'days') is distinct from 'object'
      or jsonb_typeof(contents->'focus') is distinct from 'object'
      or not contents ? 'timer' then
    raise exception 'Invalid diary payload' using errcode = '22023';
  end if;

  perform diary_internal.write_diary(diary_owner, contents);

  insert into public.diary_sync_state (owner_id, revision, change_id)
  values (diary_owner, coalesce(current_revision, 0) + 1, change_key)
  on conflict (owner_id) do update
    set revision = excluded.revision, change_id = excluded.change_id;
  return true;
end;
$$;

revoke all on function public.save_diary(integer, jsonb, text) from public, anon;
grant execute on function public.save_diary(integer, jsonb, text) to authenticated;

comment on table diary_internal.legacy_snapshots is 'Private pre-migration backup. Application writes go to relational tables.';
comment on view public.diary_snapshots is 'Read-only compatibility projection from the relational diary tables.';
comment on table public.diary_day_tasks is 'Tasks assigned to a date. The same day can have several tasks.';
comment on table public.diary_focus_daily is 'Daily totals including historical time recorded before session logging.';
comment on column public.diary_days.main_task_id is 'Historical identifier kept if a task is removed from the active list.';
comment on column public.diary_focus_sessions.task_id is 'Historical identifier kept if a task is removed.';
commit;
