begin;

create table public.diary_household_lists (
  household_id uuid not null references public.diary_households(id) on delete cascade,
  id text not null,
  position integer not null,
  title text not null check (length(btrim(title)) > 0),
  kind text not null,
  plan_mode text,
  deadline date,
  primary key (household_id, id),
  unique (household_id, id, kind),
  check (
    (kind in ('tasks', 'timer') and plan_mode is not null and plan_mode in ('manual', 'deadline', 'off'))
    or (kind in ('shopping', 'recurring') and plan_mode is null and deadline is null)
  )
);

create table public.diary_household_shopping_items (
  household_id uuid not null,
  id text not null,
  list_id text not null,
  title text not null check (length(btrim(title)) > 0),
  needed boolean not null,
  list_kind text generated always as ('shopping'::text) stored,
  primary key (household_id, id),
  foreign key (household_id, list_id, list_kind)
    references public.diary_household_lists(household_id, id, kind) on delete cascade
);

create table public.diary_household_recurring_tasks (
  household_id uuid not null,
  id text not null,
  list_id text not null,
  title text not null check (length(btrim(title)) > 0),
  repeat_every integer not null check (repeat_every between 1 and 999),
  repeat_unit text not null check (repeat_unit in ('days', 'weeks', 'months', 'years')),
  assignee_id uuid,
  completed_on date,
  completed_by uuid,
  list_kind text generated always as ('recurring'::text) stored,
  primary key (household_id, id),
  foreign key (household_id, list_id, list_kind)
    references public.diary_household_lists(household_id, id, kind) on delete cascade,
  foreign key (household_id, assignee_id)
    references public.diary_household_members(household_id, owner_id) on delete set null (assignee_id),
  foreign key (household_id, completed_by)
    references public.diary_household_members(household_id, owner_id) on delete set null (completed_by)
);

alter table public.diary_household_lists enable row level security;
alter table public.diary_household_shopping_items enable row level security;
alter table public.diary_household_recurring_tasks enable row level security;

revoke all on public.diary_household_lists, public.diary_household_shopping_items,
  public.diary_household_recurring_tasks from public, anon, authenticated;
grant select on public.diary_household_lists, public.diary_household_shopping_items,
  public.diary_household_recurring_tasks to authenticated;

create policy household_lists_read on public.diary_household_lists for select to authenticated
  using (household_id = (select diary_internal.household_for_current_user()));
create policy household_shopping_read on public.diary_household_shopping_items for select to authenticated
  using (household_id = (select diary_internal.household_for_current_user()));
create policy household_recurring_read on public.diary_household_recurring_tasks for select to authenticated
  using (household_id = (select diary_internal.household_for_current_user()));

-- Prefer the catalog from the account with the most lists when starter IDs overlap.
with catalogs as (
  select member.household_id, list.owner_id, count(*) as size
  from public.diary_lists list join public.diary_household_members member using (owner_id)
  group by member.household_id, list.owner_id
)
insert into public.diary_household_lists (household_id, id, position, title, kind, plan_mode, deadline)
select distinct on (catalog.household_id, list.id)
  catalog.household_id, list.id, list.position, list.title, list.kind, list.plan_mode, list.deadline
from public.diary_lists list join catalogs catalog using (owner_id)
order by catalog.household_id, list.id, catalog.size desc, list.owner_id;

insert into public.diary_household_lists (household_id, id, position, title, kind, plan_mode)
select household.id, item.id, item.position, item.title, item.kind, item.plan_mode
from public.diary_households household cross join (values
  ('inbox', -3, 'Дела', 'tasks', 'manual'),
  ('groceries', -2, 'Продукты', 'shopping', null),
  ('home-purchases', -1, 'Покупки для дома', 'shopping', null)
) as item(id, position, title, kind, plan_mode)
on conflict (household_id, id) do nothing;

-- For duplicate groceries retain an existing item ID and keep it needed if either member needs it.
insert into public.diary_household_shopping_items (household_id, id, list_id, title, needed)
select member.household_id, min(item.id), item.list_id, min(item.title), bool_or(item.needed)
from public.diary_shopping_items item join public.diary_household_members member using (owner_id)
join public.diary_household_lists list
  on (list.household_id, list.id, list.kind) = (member.household_id, item.list_id, 'shopping')
where length(btrim(item.title)) > 0
group by member.household_id, item.list_id, lower(regexp_replace(btrim(item.title), '\s+', ' ', 'g'));

insert into public.diary_household_recurring_tasks
  (household_id, id, list_id, title, repeat_every, repeat_unit, assignee_id, completed_on)
select distinct on (member.household_id, item.id)
  member.household_id, item.id, item.list_id, item.title, item.repeat_every, item.repeat_unit,
  recipient.owner_id, item.completed_on
from public.diary_recurring_tasks item join public.diary_household_members member using (owner_id)
join public.diary_household_lists list
  on (list.household_id, list.id, list.kind) = (member.household_id, item.list_id, 'recurring')
left join public.diary_household_members recipient
  on (recipient.household_id, recipient.owner_id) = (member.household_id, item.assignee_id)
where length(btrim(item.title)) > 0
order by member.household_id, item.id, item.completed_on desc nulls last, item.owner_id;

-- Keep personal day history and use origin markers to suppress duplicate list rows.
insert into public.diary_household_tasks (
  household_id, title, created_at, schedule_kind, schedule_date, list_id,
  origin_owner_id, origin_task_id, auto_plan, claimed_by, claimed_day, completed_on, completed_by, focus_minutes
)
select member.household_id, task.title,
  coalesce(task.created_on, task.unplanned_reference_day, plan.day, current_date)::timestamp at time zone 'UTC',
  coalesce(task.schedule_kind, case when list.deadline is not null then 'deadline' end),
  coalesce(task.schedule_date, list.deadline),
  task.list_id, task.owner_id, task.id, list.plan_mode <> 'off',
  case when plan.day >= current_date then task.owner_id end,
  case when plan.day >= current_date then plan.day end,
  case when task.done then coalesce(task.completed_on, plan.day, task.created_on, current_date) end,
  case when task.done then task.owner_id end,
  case when list.kind = 'timer' then least(task.focus_minutes, 1440)::integer end
from public.diary_tasks task
join public.diary_household_members member using (owner_id)
join public.diary_household_lists list on (list.household_id, list.id) = (member.household_id, task.list_id)
left join public.diary_day_tasks plan on (plan.owner_id, plan.task_id) = (task.owner_id, task.id)
where list.kind in ('tasks', 'timer') and task.source_kind is distinct from 'content'
  and task.transferred_to_task_id is null and task.id not like 'household:%'
  and task.id not like 'recurring:%' and task.id not like 'timed:%'
  and length(btrim(task.title)) > 0
on conflict (household_id, origin_owner_id, origin_task_id) do nothing;

create function diary_internal.read_household_lists(group_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'listCatalog', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', id, 'title', title, 'kind', kind, 'planMode', plan_mode, 'deadline', deadline
    )) order by position, id), '[]'::jsonb) from public.diary_household_lists where household_id = group_id),
    'lists', '[]'::jsonb,
    'shoppingItems', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'listId', list_id, 'title', title, 'needed', needed
    ) order by id), '[]'::jsonb) from public.diary_household_shopping_items where household_id = group_id),
    'recurringTasks', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', id, 'listId', list_id, 'title', title, 'interval', repeat_every, 'unit', repeat_unit,
      'assigneeId', assignee_id, 'completedOn', completed_on
    )) order by id), '[]'::jsonb) from public.diary_household_recurring_tasks where household_id = group_id)
  );
$$;

alter function diary_internal.read_diary(uuid) rename to read_diary_with_personal_lists;
create function diary_internal.read_diary(diary_owner uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select diary_internal.read_diary_with_personal_lists(diary_owner)
    || case when membership.household_id is not null
      then diary_internal.read_household_lists(membership.household_id) else '{}'::jsonb end
  from (select diary_owner as owner_id) account
  left join public.diary_household_members membership using (owner_id);
$$;
revoke all on function diary_internal.read_diary(uuid), diary_internal.read_household_lists(uuid) from public, anon;
grant execute on function diary_internal.read_diary(uuid), diary_internal.read_household_lists(uuid) to authenticated;

create or replace view public.diary_snapshots with (security_invoker = true) as
select owner_id, revision, diary_internal.read_diary(owner_id) as diary, change_id
from public.diary_sync_state;

create function diary_internal.write_household_lists(group_id uuid, contents jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from jsonb_array_elements(contents->'listCatalog') item
    where item->>'id' = 'inbox' and item->>'kind' = 'tasks') then
    raise exception 'Missing household inbox' using errcode = '22023';
  end if;

  insert into public.diary_household_lists as list (household_id, id, position, title, kind, plan_mode, deadline)
  select group_id, item->>'id', position, item->>'title', item->>'kind', item->>'planMode', (item->>'deadline')::date
  from jsonb_array_elements(contents->'listCatalog') with ordinality as catalog(item, position)
  on conflict (household_id, id) do update set
    position = excluded.position, title = excluded.title, plan_mode = excluded.plan_mode, deadline = excluded.deadline
  where (list.position, list.title, list.plan_mode, list.deadline)
    is distinct from (excluded.position, excluded.title, excluded.plan_mode, excluded.deadline);

  insert into public.diary_household_shopping_items as stored (household_id, id, list_id, title, needed)
  select group_id, item->>'id', item->>'listId', item->>'title', (item->>'needed')::boolean
  from jsonb_array_elements(coalesce(contents->'shoppingItems', '[]')) item
  on conflict (household_id, id) do update set list_id = excluded.list_id,
    title = excluded.title, needed = excluded.needed
  where (stored.list_id, stored.title, stored.needed)
    is distinct from (excluded.list_id, excluded.title, excluded.needed);
  delete from public.diary_household_shopping_items stored where stored.household_id = group_id
    and not exists (select 1 from jsonb_array_elements(coalesce(contents->'shoppingItems', '[]')) item
      where item->>'id' = stored.id);

  insert into public.diary_household_recurring_tasks as stored
    (household_id, id, list_id, title, repeat_every, repeat_unit, assignee_id, completed_on, completed_by)
  select group_id, item->>'id', item->>'listId', item->>'title', (item->>'interval')::integer,
    item->>'unit', (item->>'assigneeId')::uuid, (item->>'completedOn')::date,
    case when item->>'completedOn' is not null then auth.uid() end
  from jsonb_array_elements(coalesce(contents->'recurringTasks', '[]')) item
  on conflict (household_id, id) do update set list_id = excluded.list_id, title = excluded.title,
    repeat_every = excluded.repeat_every, repeat_unit = excluded.repeat_unit,
    assignee_id = excluded.assignee_id, completed_on = excluded.completed_on,
    completed_by = case when stored.completed_on is distinct from excluded.completed_on
      then excluded.completed_by else stored.completed_by end
  where (stored.list_id, stored.title, stored.repeat_every, stored.repeat_unit, stored.assignee_id, stored.completed_on)
    is distinct from (excluded.list_id, excluded.title, excluded.repeat_every, excluded.repeat_unit,
      excluded.assignee_id, excluded.completed_on);
  delete from public.diary_household_recurring_tasks stored where stored.household_id = group_id
    and not exists (select 1 from jsonb_array_elements(coalesce(contents->'recurringTasks', '[]')) item
      where item->>'id' = stored.id);

  -- Retain origin markers so historical task copies cannot reappear in the inbox.
  update public.diary_household_tasks task
  set deleted_at = now(), title = 'Удалённое дело', claimed_by = null, claimed_day = null,
    assignee_id = null, schedule_kind = null, schedule_date = null, auto_plan = false
  where task.household_id = group_id and task.deleted_at is null
    and not exists (select 1 from jsonb_array_elements(contents->'listCatalog') item
      where item->>'id' = task.list_id);

  delete from public.diary_household_lists list where list.household_id = group_id
    and not exists (select 1 from jsonb_array_elements(contents->'listCatalog') item
      where item->>'id' = list.id);
end;
$$;
revoke all on function diary_internal.write_household_lists(uuid,jsonb) from public, anon, authenticated;

-- Read only recurring reservations. No other member's diary rows are exposed.
create function public.diary_household_recurring_claims(plan_day date)
returns table (task_id text, owner_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct split_part(plan.task_id, ':', 3), plan.owner_id
  from public.diary_day_tasks plan
  join public.diary_household_members member using (owner_id)
  join public.diary_household_recurring_tasks recurring
    on recurring.household_id = member.household_id
    and recurring.id = split_part(plan.task_id, ':', 3)
  where member.household_id = diary_internal.household_for_current_user()
    and plan.day = plan_day and plan.task_id like 'recurring:%';
$$;
revoke all on function public.diary_household_recurring_claims(date) from public, anon;
grant execute on function public.diary_household_recurring_claims(date) to authenticated;

-- The existing writer keeps private history and its list foreign keys.
-- Shared lists are authoritative for household members.
alter function public.save_diary(integer,jsonb,text) set schema diary_internal;
revoke all on function diary_internal.save_diary(integer,jsonb,text) from public, anon, authenticated;

create function public.save_diary(expected_revision integer, contents jsonb, change_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  member uuid := auth.uid();
  household uuid := diary_internal.household_for_current_user();
  before_lists jsonb;
  after_lists jsonb;
  history_catalog jsonb;
begin
  if household is null then
    return diary_internal.save_diary(expected_revision, contents, change_key);
  end if;

  perform 1 from public.diary_households where id = household for update;
  if exists (select 1 from public.diary_sync_state where owner_id = member and change_id = change_key) then
    return true;
  end if;
  if expected_revision is distinct from coalesce(
    (select revision from public.diary_sync_state where owner_id = member), 0
  ) then return false; end if;

  -- Concurrent requests for the same recurring occurrence serialize on the
  -- household row. Existing calendar history stays editable.
  if exists (
    select 1
    from jsonb_array_elements(contents->'tasks') item
    join public.diary_household_recurring_tasks recurring
      on recurring.household_id = household
      and recurring.id = split_part(item->>'id', ':', 3)
    where item->>'id' like 'recurring:%' and coalesce(item->>'inPlan', 'true') = 'true'
      and not exists (select 1 from public.diary_day_tasks own
        where own.owner_id = member and own.task_id = item->>'id')
      and (
        (recurring.assignee_id is not null and recurring.assignee_id <> member)
        or exists (select 1 from public.diary_household_recurring_claims((item->>'date')::date) claim
          where claim.task_id = recurring.id and claim.owner_id <> member)
      )
  ) then return false; end if;

  before_lists := diary_internal.read_household_lists(household);
  if contents ? 'listCatalog' then
    perform diary_internal.write_household_lists(household, contents);
  end if;
  after_lists := diary_internal.read_household_lists(household);

  select (after_lists->'listCatalog') || coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', id, 'title', title, 'kind', kind, 'planMode', plan_mode, 'deadline', deadline
  ))), '[]'::jsonb) into history_catalog
  from public.diary_lists list where list.owner_id = member and not exists (
    select 1 from jsonb_array_elements(after_lists->'listCatalog') item where item->>'id' = list.id
  );

  if not diary_internal.save_diary(expected_revision,
    contents || jsonb_build_object('listCatalog', history_catalog,
      'shoppingItems', '[]'::jsonb, 'recurringTasks', '[]'::jsonb), change_key)
  then raise exception 'Diary revision changed' using errcode = '40001'; end if;

  if before_lists is distinct from after_lists then
    update public.diary_sync_state state set revision = revision + 1
    from public.diary_household_members participant
    where state.owner_id = participant.owner_id
      and participant.household_id = household and participant.owner_id <> member;
  end if;
  return true;
end;
$$;
revoke all on function public.save_diary(integer,jsonb,text) from public, anon;
grant execute on function public.save_diary(integer,jsonb,text) to authenticated;

-- Household task creation and moves validate the shared catalog, even before
-- the member has saved a personal diary or a mirror of that list.
do $$
declare
  definition text;
begin
  definition := pg_get_functiondef('public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text)'::regprocedure);
  execute replace(replace(definition, 'public.diary_lists', 'public.diary_household_lists'),
    'owner_id = member', 'household_id = household');
  definition := pg_get_functiondef('public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text,date,integer)'::regprocedure);
  execute replace(replace(definition, 'public.diary_lists', 'public.diary_household_lists'),
    'owner_id = auth.uid()', 'household_id = diary_internal.household_for_current_user()');
  definition := pg_get_functiondef('public.move_diary_list_task(uuid,text,text)'::regprocedure);
  execute replace(replace(definition, 'public.diary_lists', 'public.diary_household_lists'),
    'owner_id = auth.uid()', 'household_id = household');
end;
$$;

-- Legacy recurring placement IDs carry the original owner. Preserve their
-- calendar history while subsequent occurrences use the shared catalog.
delete from public.diary_recurring_tasks legacy
using public.diary_household_members member, public.diary_household_recurring_tasks shared
where legacy.owner_id = member.owner_id
  and (shared.household_id, shared.id) = (member.household_id, legacy.id);

insert into public.diary_sync_state(owner_id, revision, change_id)
select owner_id, 1, 'household-lists-v1' from public.diary_household_members
on conflict (owner_id) do update set revision = diary_sync_state.revision + 1;

commit;
