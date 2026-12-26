begin;

-- Keep the manual archive date separate from the inclusive deadline.
alter table public.diary_lists add column archived_on date;
alter table public.diary_household_lists add column archived_on date;

do $$
declare
  routine regprocedure;
  definition text;
  mapping text;
  replacement text;
  household_writer text := pg_get_functiondef('diary_internal.write_household_lists(uuid,jsonb)'::regprocedure);
  active_list text := ' and (l.archived_on is null or l.archived_on > plan_day)
    and (l.deadline is null or l.deadline >= plan_day)';
  claimed_list text := ' and exists (select 1 from public.diary_household_lists l
    where l.household_id = household and l.id = list_id' || active_list || ')';
begin
  for routine, mapping, replacement in
    select * from (values
      ('diary_internal.write_diary(uuid,jsonb)'::regprocedure,
        $s$'available_from', value->'startsOn'$s$, $s$, 'archived_on', value->'archivedOn'$s$),
      ('diary_internal.read_diary_with_legacy_lists(uuid)'::regprocedure,
        $s$'deadline', t.deadline, 'startsOn', t.available_from$s$, $s$, 'archivedOn', t.archived_on$s$),
      ('diary_internal.read_diary_with_catalog(uuid)'::regprocedure,
        $s$'startsOn', available_from$s$, $s$, 'archivedOn', archived_on$s$),
      ('diary_internal.read_household_lists(uuid)'::regprocedure,
        $s$'startsOn', available_from$s$, $s$, 'archivedOn', archived_on$s$),
      ('public.save_diary(integer,jsonb,text)'::regprocedure,
        $s$'startsOn', available_from$s$, $s$, 'archivedOn', archived_on$s$),
      ('public.plan_diary_list_task(uuid,date,boolean)'::regprocedure,
        'claimed_by = member and claimed_day = plan_day', claimed_list),
      ('public.generate_diary_household_plan(date,integer,jsonb,uuid)'::regprocedure,
        'claimed_day = plan_day', claimed_list),
      ('public.claim_diary_household_tasks(date,integer,jsonb)'::regprocedure,
        'claimed_day = plan_day', claimed_list),
      ('public.plan_diary_list_task(uuid,date,boolean)'::regprocedure,
        $s$l.plan_mode <> 'off'$s$, active_list),
      ('diary_internal.claim_diary_household_tasks(date,integer,jsonb)'::regprocedure,
        $s$l.plan_mode <> 'off'$s$, active_list),
      ('diary_internal.claim_diary_household_tasks(date,integer,jsonb)'::regprocedure,
        'task.claimed_day = plan_day and task.deleted_at is null',
        ' and exists (select 1 from public.diary_household_lists l
          where (l.household_id,l.id)=(task.household_id,task.list_id)' || active_list || ')')
    ) as mappings(signature, anchor, suffix)
  loop
    definition := pg_get_functiondef(routine);
    if strpos(definition, mapping) = 0 then
      raise exception 'Missing archive mapping in %', routine;
    end if;
    execute replace(definition, mapping, mapping || replacement);
  end loop;

  household_writer := replace(household_writer, 'plan_mode, deadline, available_from)',
    'plan_mode, deadline, available_from, archived_on)');
  household_writer := replace(household_writer, $s$(item->>'startsOn')::date$s$,
    $s$(item->>'startsOn')::date, (item->>'archivedOn')::date$s$);
  household_writer := replace(household_writer, 'available_from = excluded.available_from',
    'available_from = excluded.available_from, archived_on = excluded.archived_on');
  household_writer := replace(household_writer, 'list.deadline, list.available_from)',
    'list.deadline, list.available_from, list.archived_on)');
  household_writer := replace(household_writer, 'excluded.deadline, excluded.available_from)',
    'excluded.deadline, excluded.available_from, excluded.archived_on)');
  if regexp_count(household_writer, 'archived_on') <> 5 then
    raise exception 'Missing household archive mapping';
  end if;
  execute household_writer;
end;
$$;

commit;
