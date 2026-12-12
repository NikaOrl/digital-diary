begin;

alter table public.diary_days add column plan_generated boolean;
update public.diary_days
set plan_generated = true
where energy is not null and mood is not null and main_task_id is not null;

do $$
declare
  writer text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  reader text := pg_get_functiondef('diary_internal.read_diary_with_legacy_lists(uuid)'::regprocedure);
  write_anchor text := '''main_task_id'', value->''mainTaskId''';
  read_anchor text := '''mainTaskId'', t.main_task_id';
begin
  if strpos(writer, write_anchor) = 0 or strpos(reader, read_anchor) = 0 then
    raise exception 'Expected diary day mapping missing';
  end if;
  execute replace(writer, write_anchor, write_anchor || $mapping$,
      'plan_generated', coalesce(value->'planGenerated', (
        select to_jsonb(existing.plan_generated)
        from public.diary_days existing
        where existing.owner_id = diary_owner and existing.day = key::date
      ))$mapping$);
  execute replace(reader, read_anchor, read_anchor || ', ''planGenerated'', t.plan_generated');
end;
$$;

-- Record the reservation separately so a retry after a lost response never
-- fills newly freed places or depends on client snapshot sync finishing first.
create table diary_internal.generated_household_plans (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (owner_id, day)
);
revoke all on diary_internal.generated_household_plans from public, anon, authenticated;

alter function public.claim_diary_household_tasks(date,integer,jsonb) set schema diary_internal;
revoke all on function diary_internal.claim_diary_household_tasks(date,integer,jsonb) from public, anon, authenticated;

create function public.claim_diary_household_tasks(plan_day date, max_tasks integer, private_tasks jsonb default '[]')
returns setof public.diary_household_tasks
language plpgsql security definer set search_path = '' as $$
declare
  member uuid := auth.uid();
  household uuid := diary_internal.household_for_current_user();
begin
  if household is null then return; end if;
  perform 1 from public.diary_households where id = household for update;

  if exists (select 1 from diary_internal.generated_household_plans
    where owner_id = member and day = plan_day) then
    return query select task.* from public.diary_household_tasks task
      where household_id = household and claimed_by = member and claimed_day = plan_day
        and deleted_at is null;
  else
    return query select * from diary_internal.claim_diary_household_tasks(plan_day, max_tasks, private_tasks);
  end if;
end;
$$;

create function public.generate_diary_household_plan(
  plan_day date, max_tasks integer, private_tasks jsonb, main_task uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  member uuid := auth.uid();
  household uuid := diary_internal.household_for_current_user();
begin
  if household is null then return null; end if;
  if plan_day is null or max_tasks is null or max_tasks not between 0 and 5 then
    raise exception 'Invalid daily plan' using errcode = '22023';
  end if;
  perform 1 from public.diary_households where id = household for update;

  if not exists (select 1 from diary_internal.generated_household_plans
    where owner_id = member and day = plan_day) then
    if main_task is not null and not exists (
      select 1 from public.diary_household_tasks
      where id = main_task and household_id = household and claimed_by = member
        and claimed_day = plan_day and deleted_at is null
    ) then
      if (select count(*) from public.diary_household_tasks
        where household_id = household and claimed_by = member and claimed_day = plan_day
          and deleted_at is null) >= max_tasks
        or not public.plan_diary_list_task(main_task, plan_day, true) then
        return null;
      end if;
    end if;
    perform 1 from diary_internal.claim_diary_household_tasks(plan_day, max_tasks, private_tasks);
    insert into diary_internal.generated_household_plans (owner_id, day) values (member, plan_day);
  end if;

  return coalesce((
    select jsonb_agg(to_jsonb(task) order by task.created_at, task.id)
    from public.diary_household_tasks task
    where household_id = household and claimed_by = member and claimed_day = plan_day
      and deleted_at is null
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.generate_diary_household_plan(date,integer,jsonb,uuid),
  public.claim_diary_household_tasks(date,integer,jsonb) from public, anon;
grant execute on function public.generate_diary_household_plan(date,integer,jsonb,uuid),
  public.claim_diary_household_tasks(date,integer,jsonb) to authenticated;

commit;
