begin;

-- Membership is provisioned explicitly by the diary administrator.
create table public.diary_households (
  id uuid primary key default gen_random_uuid()
);

create table public.diary_household_members (
  household_id uuid not null references public.diary_households(id) on delete cascade,
  owner_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 80),
  unique (household_id, owner_id)
);

create table public.diary_household_tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.diary_households(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 250),
  created_at timestamptz not null default now(),
  schedule_kind text,
  schedule_date date,
  assignee_id uuid,
  claimed_by uuid,
  claimed_day date,
  completed_on date,
  foreign key (household_id, assignee_id) references public.diary_household_members(household_id, owner_id) on delete set null (assignee_id),
  foreign key (household_id, claimed_by) references public.diary_household_members(household_id, owner_id) on delete set null (claimed_by),
  check (
    (schedule_kind is null and schedule_date is null)
    or (schedule_kind is not null and schedule_kind in ('date','deadline') and schedule_date is not null)
  ),
  check (claimed_by is null or claimed_day is not null),
  check (assignee_id is null or claimed_by is null or assignee_id = claimed_by)
);

create index diary_household_open_tasks
  on public.diary_household_tasks(household_id, created_at, id)
  where completed_on is null;

alter table public.diary_households enable row level security;
alter table public.diary_household_members enable row level security;
alter table public.diary_household_tasks enable row level security;
revoke all on public.diary_households, public.diary_household_members, public.diary_household_tasks from public, anon, authenticated;

create function diary_internal.household_for_current_user()
returns uuid language sql stable security definer set search_path = '' as $$
  select household_id from public.diary_household_members where owner_id = auth.uid();
$$;

revoke all on function diary_internal.household_for_current_user() from public, anon;
grant execute on function diary_internal.household_for_current_user() to authenticated;
grant select on public.diary_household_members, public.diary_household_tasks to authenticated;

create policy read_household_members on public.diary_household_members for select to authenticated
  using (household_id = (select diary_internal.household_for_current_user()));
create policy read_household_tasks on public.diary_household_tasks for select to authenticated
  using (household_id = (select diary_internal.household_for_current_user()));

-- Lock at the household level, including the empty-plan case. The task row
-- itself holds the reservation so an unassigned task cannot belong to two plans.
create function public.claim_diary_household_tasks(plan_day date, max_tasks integer, private_tasks jsonb default '[]')
returns setof public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  member uuid := auth.uid();
  household uuid := diary_internal.household_for_current_user();
  occupied integer;
begin
  if household is null then return; end if;
  if plan_day is null or max_tasks is null or max_tasks not between 0 and 5 then
    raise exception 'Invalid daily plan' using errcode = '22023';
  end if;
  perform 1 from public.diary_households where id = household for update;

  select count(*) into occupied
  from public.diary_household_tasks
  where household_id = household and claimed_by = member and claimed_day = plan_day;

  with eligible as (
    select task.id, case when task.schedule_date <= plan_day then task.schedule_date end as due_on,
      task.created_at::date as created_on
    from public.diary_household_tasks task
    where task.household_id = household and task.completed_on is null
      and (task.assignee_id is null or task.assignee_id = member)
      and (task.claimed_by is null or task.claimed_by = member)
      and (task.claimed_by is null or task.claimed_day < plan_day)
      and (task.schedule_kind is distinct from 'date' or task.schedule_date <= plan_day)
  ), priorities as (
    select * from eligible
    union all
    select null::uuid, private.due_on, private.created_on
    from jsonb_to_recordset(private_tasks) as private(due_on date, created_on date)
  ), candidates as (
    select id from priorities
    order by due_on nulls last, created_on, id nulls first
    limit greatest(max_tasks - occupied, 0)
  )
  update public.diary_household_tasks as task
  set claimed_by = member, claimed_day = plan_day
  from candidates
  where task.id = candidates.id;

  return query
    select task.* from public.diary_household_tasks as task
    where task.household_id = household and task.claimed_by = member
      and task.claimed_day = plan_day
    order by
      case when task.schedule_date <= plan_day then task.schedule_date end nulls last,
      task.created_at,
      task.id;
end;
$$;

revoke all on function public.claim_diary_household_tasks(date, integer, jsonb) from public, anon;
grant execute on function public.claim_diary_household_tasks(date, integer, jsonb) to authenticated;

create function public.save_diary_household_task(
  task_id uuid, task_title text, due_kind text, due_date date, assignee uuid
)
returns public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  household uuid := diary_internal.household_for_current_user();
  saved public.diary_household_tasks;
begin
  if household is null then raise insufficient_privilege; end if;
  perform 1 from public.diary_households where id = household for update;
  if task_id is null then
    insert into public.diary_household_tasks (household_id, title, schedule_kind, schedule_date, assignee_id)
    values (household, btrim(task_title), due_kind, due_date, assignee)
    returning * into saved;
  else
    update public.diary_household_tasks
    set title = btrim(task_title), schedule_kind = due_kind, schedule_date = due_date,
        assignee_id = assignee
    where id = task_id and household_id = household
      and (claimed_by is null or assignee is null or claimed_by = assignee)
    returning * into saved;
    if not found then raise exception 'Task unavailable or allocated to another user'; end if;
  end if;
  return saved;
end;
$$;

create function public.finish_diary_household_task(task_id uuid, plan_day date, complete boolean)
returns boolean language sql security definer set search_path = '' as $$
  with changed as (
    update public.diary_household_tasks as task
    set completed_on = case when complete then plan_day end
    where task.id = task_id
      and task.household_id = diary_internal.household_for_current_user()
      and task.claimed_by = auth.uid()
      and task.claimed_day = plan_day
    returning 1
  )
  select exists (select 1 from changed);
$$;

revoke all on function public.save_diary_household_task(uuid,text,text,date,uuid),
  public.finish_diary_household_task(uuid,date,boolean) from public, anon;
grant execute on function public.save_diary_household_task(uuid,text,text,date,uuid),
  public.finish_diary_household_task(uuid,date,boolean) to authenticated;

commit;
