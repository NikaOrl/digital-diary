begin;

with changed_households as (
  update public.diary_household_lists
  set plan_mode = 'off'
  where lower(btrim(title)) = 'рандомные товары и косметика' and plan_mode <> 'off'
  returning household_id
), changed_owners as (
  update public.diary_lists
  set plan_mode = 'off'
  where lower(btrim(title)) = 'рандомные товары и косметика' and plan_mode <> 'off'
  returning owner_id
)
update public.diary_sync_state as state
set revision = revision + 1
where state.owner_id in (
  select member.owner_id
  from public.diary_household_members as member join changed_households using (household_id)
  union
  select owner_id from changed_owners
);

commit;
