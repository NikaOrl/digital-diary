create table public.diary_snapshots (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  diary jsonb not null check (jsonb_typeof(diary) = 'object' and diary @> '{"version": 1}'),
  change_id text not null
);

alter table public.diary_snapshots enable row level security;

revoke all on public.diary_snapshots from public, anon, authenticated;
grant select, insert, update on public.diary_snapshots to authenticated;

create policy "Read own diary" on public.diary_snapshots for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy "Create own diary" on public.diary_snapshots for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy "Update own diary" on public.diary_snapshots for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create function public.save_diary(expected_revision integer, contents jsonb, change_key text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner uuid := auth.uid();
begin
  if expected_revision = 0 then
    insert into public.diary_snapshots (owner_id, revision, diary, change_id)
      values (owner, 1, contents, change_key)
      on conflict (owner_id) do nothing;
  else
    update public.diary_snapshots
      set diary = contents, revision = revision + 1, change_id = change_key
      where owner_id = owner and revision = expected_revision;
  end if;

  return found or exists (
    select 1 from public.diary_snapshots
    where owner_id = owner and change_id = change_key
  );
end;
$$;

revoke all on function public.save_diary(integer, jsonb, text) from public, anon;
grant execute on function public.save_diary(integer, jsonb, text) to authenticated;
