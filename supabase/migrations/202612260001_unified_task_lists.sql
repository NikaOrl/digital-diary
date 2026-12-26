begin;

alter table public.diary_lists add column available_from date;
alter table public.diary_household_lists add column available_from date;

-- Remove list-kind-specific foreign keys before moving the legacy rows.
do $$
declare
  item record;
begin
  for item in
    select conrelid::regclass as relation, conname
    from pg_constraint where
      (contype = 'f' and confrelid in ('public.diary_lists'::regclass, 'public.diary_household_lists'::regclass)
        and conrelid in ('public.diary_tasks'::regclass, 'public.diary_recurring_tasks'::regclass,
          'public.diary_shopping_items'::regclass, 'public.diary_household_recurring_tasks'::regclass,
          'public.diary_household_shopping_items'::regclass))
      or (contype = 'c' and conrelid in ('public.diary_lists'::regclass, 'public.diary_household_lists'::regclass)
        and pg_get_constraintdef(oid) like '%plan_mode%')
  loop
    execute format('alter table %s drop constraint %I', item.relation, item.conname);
  end loop;
end;
$$;

alter table public.diary_tasks add foreign key (owner_id,list_id) references public.diary_lists(owner_id,id) on delete cascade;
alter table public.diary_recurring_tasks add foreign key (owner_id,list_id) references public.diary_lists(owner_id,id) on delete cascade;
alter table public.diary_shopping_items add foreign key (owner_id,list_id) references public.diary_lists(owner_id,id) on delete cascade;
alter table public.diary_household_recurring_tasks add foreign key (household_id,list_id) references public.diary_household_lists(household_id,id) on delete cascade;
alter table public.diary_household_shopping_items add foreign key (household_id,list_id) references public.diary_household_lists(household_id,id) on delete cascade;

alter table public.diary_tasks add column focus_active boolean;
alter table public.diary_household_tasks add column focus_active boolean;

-- Move the existing rows in place so focus and recurring references keep working.
update public.diary_tasks task set list_id = 'inbox'
from public.diary_lists list
where (task.owner_id, task.list_id) = (list.owner_id, list.id) and list.kind = 'timer'
  and exists (select 1 from public.diary_lists i where i.owner_id = list.owner_id and i.id = 'inbox');
update public.diary_recurring_tasks task set list_id = 'inbox'
from public.diary_lists list
where (task.owner_id, task.list_id) = (list.owner_id, list.id) and list.kind = 'recurring'
  and exists (select 1 from public.diary_lists i where i.owner_id = list.owner_id and i.id = 'inbox');
update public.diary_household_tasks task set list_id = 'inbox', auto_plan = true
from public.diary_household_lists list
where (task.household_id, task.list_id) = (list.household_id, list.id) and list.kind = 'timer'
  and exists (select 1 from public.diary_household_lists i where i.household_id = list.household_id and i.id = 'inbox');
update public.diary_household_recurring_tasks task set list_id = 'inbox'
from public.diary_household_lists list
where (task.household_id, task.list_id) = (list.household_id, list.id) and list.kind = 'recurring'
  and exists (select 1 from public.diary_household_lists i where i.household_id = list.household_id and i.id = 'inbox');

delete from public.diary_lists list where list.kind in ('timer','recurring')
  and not exists (select 1 from public.diary_tasks t where (t.owner_id,t.list_id)=(list.owner_id,list.id))
  and not exists (select 1 from public.diary_recurring_tasks t where (t.owner_id,t.list_id)=(list.owner_id,list.id))
  and not exists (select 1 from public.diary_shopping_items t where (t.owner_id,t.list_id)=(list.owner_id,list.id));
delete from public.diary_household_lists list where list.kind in ('timer','recurring')
  and not exists (select 1 from public.diary_household_tasks t where (t.household_id,t.list_id)=(list.household_id,list.id))
  and not exists (select 1 from public.diary_household_recurring_tasks t where (t.household_id,t.list_id)=(list.household_id,list.id))
  and not exists (select 1 from public.diary_household_shopping_items t where (t.household_id,t.list_id)=(list.household_id,list.id));

update public.diary_lists set plan_mode = case
  when id = 'groceries' or lower(btrim(title)) in ('продукты','рандомные товары','косметика') then 'off' else 'manual' end;
update public.diary_household_lists set plan_mode = case
  when id = 'groceries' or lower(btrim(title)) in ('продукты','рандомные товары','косметика') then 'off' else 'manual' end;
update public.diary_sync_state set revision = revision + 1;

do $$
declare
  pw text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  pr text := pg_get_functiondef('diary_internal.read_diary_with_legacy_lists(uuid)'::regprocedure);
  pc text := pg_get_functiondef('diary_internal.read_diary_with_catalog(uuid)'::regprocedure);
  hw text := pg_get_functiondef('diary_internal.write_household_lists(uuid,jsonb)'::regprocedure);
  hr text := pg_get_functiondef('diary_internal.read_household_lists(uuid)'::regprocedure);
  save_diary text := pg_get_functiondef('public.save_diary(integer,jsonb,text)'::regprocedure);
  list_write text := $s$'deadline', value->'deadline'$s$;
  list_read text := $s$'kind', kind, 'planMode', plan_mode, 'deadline', deadline$s$;
  personal_read text := $s$'kind', t.kind, 'planMode', t.plan_mode, 'deadline', t.deadline$s$;
  focus_write text := $s$'focus_minutes', value->'completion'->'minutes'$s$;
  focus_read text := $s$'completion', case when t.completion_kind is not null$s$;
begin
  if strpos(pw,list_write)=0 or strpos(pw,focus_write)=0
    or strpos(pr,personal_read)=0 or strpos(pr,focus_read)=0 or strpos(pc,list_read)=0
    or strpos(hw,'title, kind, plan_mode, deadline)')=0
    or strpos(hr,list_read)=0 or strpos(save_diary,list_read)=0
  then raise exception 'Expected list and timer mappings missing'; end if;

  pw := replace(pw, $s$'kind', value->'kind',$s$, '');
  pw := replace(pw, $s$'plan_mode', value->'planMode'$s$,
    $s$'plan_mode', case when value->>'planMode' = 'off'
      or (value->>'planMode' is null and value->>'kind' = 'shopping')
      then 'off' else 'manual' end$s$);
  pw := replace(pw, '"kind":"tasks","plan_mode":"manual"', '"plan_mode":"manual"');
  pw := replace(pw, '"title":"Продукты","kind":"shopping"', '"title":"Продукты","plan_mode":"off"');
  pw := replace(pw, '"title":"Покупки для дома","kind":"shopping"', '"title":"Покупки для дома","plan_mode":"manual"');
  pw := replace(pw, list_write, list_write || $s$, 'available_from', value->'startsOn'$s$);
  execute replace(pw, focus_write, focus_write || $s$, 'focus_active', value->'focusActive'$s$);
  pr := replace(pr,personal_read,$s$'planMode', t.plan_mode, 'deadline', t.deadline, 'startsOn', t.available_from$s$);
  execute replace(pr,focus_read,$s$'focusActive', t.focus_active, $s$ || focus_read);
  execute replace(pc,list_read,$s$'planMode', plan_mode, 'deadline', deadline, 'startsOn', available_from$s$);
  execute replace(hr,list_read,$s$'planMode', plan_mode, 'deadline', deadline, 'startsOn', available_from$s$);
  execute replace(save_diary,list_read,$s$'planMode', plan_mode, 'deadline', deadline, 'startsOn', available_from$s$);

  hw := replace(hw,$s$ and item->>'kind' = 'tasks'$s$,'');
  hw := replace(hw,'title, kind, plan_mode, deadline)', 'title, plan_mode, deadline, available_from)');
  hw := replace(hw,$s$item->>'kind', item->>'planMode'$s$,
    $s$case when item->>'planMode' = 'off' or
      (item->>'planMode' is null and item->>'kind' = 'shopping') then 'off' else 'manual' end$s$);
  hw := replace(hw,$s$(item->>'deadline')::date$s$,$s$(item->>'deadline')::date, (item->>'startsOn')::date$s$);
  hw := replace(hw,'deadline = excluded.deadline','deadline = excluded.deadline, available_from = excluded.available_from');
  hw := replace(hw,'list.plan_mode, list.deadline)','list.plan_mode, list.deadline, list.available_from)');
  hw := replace(hw,'excluded.plan_mode, excluded.deadline)','excluded.plan_mode, excluded.deadline, excluded.available_from)');
  execute hw;
end;
$$;

alter table public.diary_tasks drop column list_kind;
alter table public.diary_shopping_items drop column list_kind;
alter table public.diary_recurring_tasks drop column list_kind;
alter table public.diary_household_shopping_items drop column list_kind;
alter table public.diary_household_recurring_tasks drop column list_kind;
alter table public.diary_lists drop column kind,
  alter column plan_mode set default 'manual', alter column plan_mode set not null,
  add check (plan_mode in ('manual','off')),
  add check (available_from is null or deadline is null or available_from <= deadline);
alter table public.diary_household_lists drop column kind,
  alter column plan_mode set default 'manual', alter column plan_mode set not null,
  add check (plan_mode in ('manual','off')),
  add check (available_from is null or deadline is null or available_from <= deadline);

-- Keep historical dates. Open timer tasks now use the list's period and their active flag.
update public.diary_household_tasks set schedule_kind = null, schedule_date = null, available_from = null
  where focus_minutes is not null and completed_on is null and deleted_at is null;
update public.diary_tasks set schedule_kind = null, schedule_date = null, available_from = null
  where completion_kind = 'focus' and not done and source_kind is distinct from 'content' and not exists (
    select 1 from public.diary_day_tasks p
    where p.owner_id = diary_tasks.owner_id and p.task_id = diary_tasks.id
  );

do $$
declare
  base_save text := pg_get_functiondef('public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text)'::regprocedure);
  timer_save text := pg_get_functiondef('public.save_diary_list_task(uuid,text,text,date,uuid,text,boolean,text,date,integer)'::regprocedure);
  daily_claim text := pg_get_functiondef('diary_internal.claim_diary_household_tasks(date,integer,jsonb)'::regprocedure);
  manual_claim text := pg_get_functiondef('public.plan_diary_list_task(uuid,date,boolean)'::regprocedure);
  start_guard text := 'and (task.available_from is null or task.available_from <= plan_day)';
  list_guard text := $s$ and task.focus_active is distinct from false and exists (
    select 1 from public.diary_household_lists l
    where (l.household_id,l.id)=(task.household_id,task.list_id)
      and l.plan_mode <> 'off'
      and (l.available_from is null or l.available_from <= plan_day)
  )$s$;
begin
  if strpos(base_save,$s$and kind in ('tasks', 'timer')$s$)=0
    or strpos(timer_save,$s$and kind = 'timer'$s$)=0
    or strpos(daily_claim,start_guard)=0 or strpos(manual_claim,start_guard)=0
  then raise exception 'Expected shared task eligibility mappings missing'; end if;
  execute replace(base_save,$s$and kind in ('tasks', 'timer')$s$,'');
  execute replace(timer_save,$s$and kind = 'timer'$s$,'');
  daily_claim := replace(daily_claim,'and task.deleted_at is null and task.auto_plan','and task.deleted_at is null');
  daily_claim := replace(daily_claim,start_guard,start_guard || list_guard);
  daily_claim := replace(daily_claim,'when task.schedule_date is not null then 2',
    'when coalesce(task.schedule_date, (select l.deadline from public.diary_household_lists l
      where (l.household_id,l.id)=(task.household_id,task.list_id))) is not null then 2');
  execute replace(daily_claim,'task.schedule_date as due_on',
    'coalesce(task.schedule_date, (select l.deadline from public.diary_household_lists l
      where (l.household_id,l.id)=(task.household_id,task.list_id))) as due_on');
  execute replace(manual_claim,start_guard,start_guard || list_guard);
end;
$$;

create or replace function public.move_diary_list_task(task_id uuid, source_list text, target_list text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  household uuid := diary_internal.household_for_current_user();
  target public.diary_household_lists;
begin
  if household is null or source_list = target_list then return false; end if;
  perform 1 from public.diary_households where id = household for update;
  select * into target from public.diary_household_lists
    where household_id = household and id = target_list;
  if not found then return false; end if;
  update public.diary_household_tasks as task set list_id = target_list,
    auto_plan = coalesce(target.plan_mode, 'manual') <> 'off',
    claimed_by = case when task.completed_on is null and task.claimed_day < target.available_from then null else task.claimed_by end,
    claimed_day = case when task.completed_on is null and task.claimed_day < target.available_from then null else task.claimed_day end
  where task.id = task_id and task.household_id = household
    and task.list_id = source_list and task.deleted_at is null
    and (task.schedule_kind is distinct from 'date' or target.available_from is null
      or task.schedule_date >= target.available_from);
  return found;
end;
$$;

create function public.save_diary_task(
  task_id uuid, task_title text, due_kind text, due_date date, starts_on date,
  assignee uuid, target_list text, auto_schedule boolean, original_id text,
  original_created_on date, timer_active boolean, focus_minutes_per_session integer default null
)
returns public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  saved public.diary_household_tasks;
begin
  if due_kind = 'date' and exists (
    select 1 from public.diary_household_lists l
    where l.household_id = diary_internal.household_for_current_user()
      and l.id = target_list and l.available_from > due_date
  ) then raise exception 'Task date precedes list availability' using errcode = '22023'; end if;

  saved := public.save_diary_list_task_with_start(task_id, task_title, due_kind,
    due_date, starts_on, assignee, target_list, auto_schedule, original_id,
    original_created_on, focus_minutes_per_session);

  if timer_active is not null and saved.focus_minutes is not null then
    update public.diary_household_tasks as task set focus_active = timer_active,
      claimed_day = case when not timer_active and task.completed_on is null then null else task.claimed_day end,
      claimed_by = case when not timer_active and task.completed_on is null then null else task.claimed_by end
    where task.id = saved.id returning task.* into saved;
  end if;
  return saved;
end;
$$;
revoke all on function public.save_diary_task(uuid,text,text,date,date,uuid,text,boolean,text,date,boolean,integer) from public, anon;
grant execute on function public.save_diary_task(uuid,text,text,date,date,uuid,text,boolean,text,date,boolean,integer) to authenticated;

commit;
