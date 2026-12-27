-- Older clients can still submit a snapshot containing individual timer runs.
create function diary_internal.merge_daily_focus(diary_owner uuid)
returns void language sql set search_path = '' as $$
  with entries as (
    select s.*, diary_internal.push_focus_reference(
      nullif(s.task_id, ''), t.source_kind, t.source_external_id
    ) as reference
    from public.diary_focus_sessions s
    left join public.diary_tasks t on (t.owner_id, t.id) = (s.owner_id, s.task_id)
    where s.owner_id = diary_owner
  ), ranked as materialized (
    select *, sum(minutes) over bucket as total, min(position) over bucket as first_position,
      row_number() over (bucket order by position desc, id desc) as rank
    from entries
    window bucket as (partition by day, reference, case when reference is null then category end)
  ), removed as (
    delete from public.diary_focus_sessions s using ranked r
    where s.owner_id = diary_owner and s.id = r.id and r.rank > 1
  )
  update public.diary_focus_sessions s
  set minutes = r.total, position = r.first_position, task_id = r.reference
  from ranked r
  where s.owner_id = diary_owner and s.id = r.id and r.rank = 1
    and (s.minutes <> r.total or s.task_id is distinct from r.reference);
$$;

revoke all on function diary_internal.merge_daily_focus(uuid) from public, anon, authenticated;

do $$
declare
  writer text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  anchor text := 'perform diary_internal.sync_rows(''public.diary_focus_timer''';
  account uuid;
  before_totals jsonb;
  after_totals jsonb;
begin
  if strpos(writer, anchor) = 0 then raise exception 'Missing focus timer sync'; end if;
  execute replace(writer, anchor, 'perform diary_internal.merge_daily_focus(diary_owner);' || chr(10) || anchor);

  lock table public.diary_focus_sessions in share row exclusive mode;
  for account in select distinct owner_id from public.diary_focus_sessions loop
    select jsonb_object_agg(day, total) into before_totals from (
      select day, sum(minutes) as total from public.diary_focus_sessions
      where owner_id = account group by day
    ) days;
    perform diary_internal.merge_daily_focus(account);
    select jsonb_object_agg(day, total) into after_totals from (
      select day, sum(minutes) as total from public.diary_focus_sessions
      where owner_id = account group by day
    ) days;
    if before_totals is distinct from after_totals then
      raise exception 'Daily focus totals changed during migration';
    end if;
  end loop;
end $$;
