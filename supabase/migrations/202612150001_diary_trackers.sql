begin;

create table public.diary_trackers (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  position integer not null check (position > 0),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  palette text not null check (palette in ('forest', 'twilight', 'ocean')),
  primary key (owner_id, id)
);

create table public.diary_tracker_options (
  owner_id uuid not null,
  tracker_id text not null,
  id text not null,
  position integer not null check (position between 1 and 6),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  primary key (owner_id, tracker_id, id),
  foreign key (owner_id, tracker_id)
    references public.diary_trackers on delete cascade
);

create table public.diary_tracker_entries (
  owner_id uuid not null,
  tracker_id text not null,
  day date not null,
  option_id text not null,
  primary key (owner_id, tracker_id, day),
  foreign key (owner_id, tracker_id, option_id)
    references public.diary_tracker_options on delete cascade
);

alter table public.diary_trackers enable row level security;
alter table public.diary_tracker_options enable row level security;
alter table public.diary_tracker_entries enable row level security;

revoke all on public.diary_trackers, public.diary_tracker_options,
  public.diary_tracker_entries from public, anon, authenticated;
grant select on public.diary_trackers, public.diary_tracker_options,
  public.diary_tracker_entries to authenticated;

create policy read_own_trackers on public.diary_trackers
  for select to authenticated using (owner_id = (select auth.uid()));
create policy read_own_tracker_options on public.diary_tracker_options
  for select to authenticated using (owner_id = (select auth.uid()));
create policy read_own_tracker_entries on public.diary_tracker_entries
  for select to authenticated using (owner_id = (select auth.uid()));

create function diary_internal.write_trackers(diary_owner uuid, trackers jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  perform diary_internal.sync_rows('public.diary_trackers', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', tracker->'id', 'position', position,
      'title', tracker->'title', 'palette', tracker->'palette'
    )), '[]'::jsonb)
    from jsonb_array_elements(trackers) with ordinality as item(tracker, position)
  ), array['id']);

  perform diary_internal.sync_rows('public.diary_tracker_options', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'tracker_id', tracker->'id', 'id', option->'id',
      'position', position, 'title', option->'title'
    )), '[]'::jsonb)
    from jsonb_array_elements(trackers) as item(tracker)
    cross join lateral jsonb_array_elements(tracker->'options')
      with ordinality as choice(option, position)
  ), array['tracker_id', 'id']);

  perform diary_internal.sync_rows('public.diary_tracker_entries', diary_owner, (
    select coalesce(jsonb_agg(jsonb_build_object(
      'tracker_id', tracker->'id', 'day', day, 'option_id', option_id
    )), '[]'::jsonb)
    from jsonb_array_elements(trackers) as item(tracker)
    cross join lateral jsonb_each_text(tracker->'entries') as entry(day, option_id)
  ), array['tracker_id', 'day']);
end;
$$;

revoke all on function diary_internal.write_trackers(uuid, jsonb) from public, anon, authenticated;

-- Older clients can continue saving diary fields without clearing trackers.
do $$
declare
  writer text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  anchor text := 'begin' || chr(10);
begin
  if strpos(writer, anchor) = 0 then
    raise exception 'Expected diary writer body';
  end if;
  execute overlay(writer placing $mapping$begin
  if contents ? 'trackers' then
    perform diary_internal.write_trackers(diary_owner, contents->'trackers');
  end if;
$mapping$ from strpos(writer, anchor) for length(anchor));
end;
$$;

alter function diary_internal.read_diary(uuid) rename to read_diary_with_recurring;
create function diary_internal.read_diary(diary_owner uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select diary_internal.read_diary_with_recurring(diary_owner)
    || jsonb_build_object('trackers', coalesce(jsonb_agg(jsonb_build_object(
      'id', tracker.id, 'title', tracker.title, 'palette', tracker.palette,
      'options', coalesce((
        select jsonb_agg(jsonb_build_object('id', opt.id, 'title', opt.title) order by opt.position)
        from public.diary_tracker_options opt
        where (opt.owner_id, opt.tracker_id) = (tracker.owner_id, tracker.id)
      ), '[]'::jsonb),
      'entries', coalesce((
        select jsonb_object_agg(entry.day::text, entry.option_id)
        from public.diary_tracker_entries entry
        where (entry.owner_id, entry.tracker_id) = (tracker.owner_id, tracker.id)
      ), '{}'::jsonb)
    ) order by tracker.position), '[]'::jsonb))
  from public.diary_trackers tracker where tracker.owner_id = diary_owner;
$$;

revoke all on function diary_internal.read_diary(uuid) from public, anon, service_role;
grant execute on function diary_internal.read_diary(uuid) to authenticated;

create or replace view public.diary_snapshots with (security_invoker = true) as
select owner_id, revision, diary_internal.read_diary(owner_id) as diary, change_id
from public.diary_sync_state;

commit;
