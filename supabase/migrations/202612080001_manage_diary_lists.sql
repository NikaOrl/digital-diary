begin;

-- Catalog-aware clients send the complete list collection. Legacy imports
-- still receive starter lists from the existing snapshot writer.
do $$
declare
  definition text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  old_mapping text := $mapping$perform diary_internal.sync_rows('public.diary_lists', diary_owner, ($mapping$;
  new_mapping text := $mapping$perform diary_internal.sync_rows('public.diary_lists', diary_owner, (
  case when contents ? 'listCatalog' then
    (select coalesce(jsonb_agg(jsonb_build_object(
      'id', value->'id',
      'position', position,
      'title', value->'title',
      'kind', value->'kind',
      'plan_mode', value->'planMode',
      'deadline', value->'deadline'
    )), '[]'::jsonb)
    from jsonb_array_elements(contents->'listCatalog') with ordinality as item(value, position))
  else ($mapping$;
  old_end text := $mapping$    ]'::jsonb, array['id']::text[]);

perform diary_internal.sync_rows('public.diary_tasks'$mapping$;
  new_end text := $mapping$    ]'::jsonb end
  ), array['id']::text[]);

perform diary_internal.sync_rows('public.diary_tasks'$mapping$;
begin
  if strpos(definition, old_mapping) = 0 or strpos(definition, old_end) = 0 then
    raise exception 'Expected diary list mapping missing';
  end if;
  -- The legacy branch already opens a subquery after ELSE.
  execute replace(replace(definition, old_mapping, new_mapping), old_end, new_end);
end;
$$;

alter function diary_internal.read_diary(uuid) rename to read_diary_with_legacy_lists;
create function diary_internal.read_diary(diary_owner uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with catalog as (
    select id, position, jsonb_strip_nulls(jsonb_build_object(
      'id', id, 'title', title, 'kind', kind, 'planMode', plan_mode, 'deadline', deadline
    )) as item
    from public.diary_lists where owner_id = diary_owner
  )
  select diary_internal.read_diary_with_legacy_lists(diary_owner)
    || jsonb_build_object(
      'listCatalog', coalesce(jsonb_agg(item order by position, id), '[]'::jsonb),
      'lists', coalesce(
        jsonb_agg(item order by position, id)
          filter (where id not in ('inbox', 'groceries', 'home-purchases')),
        '[]'::jsonb
      )
    )
  from catalog;
$$;

revoke all on function diary_internal.read_diary(uuid) from public, anon, service_role;
grant execute on function diary_internal.read_diary(uuid) to authenticated;

create or replace view public.diary_snapshots with (security_invoker = true) as
select owner_id, revision, diary_internal.read_diary(owner_id) as diary, change_id
from public.diary_sync_state;

commit;
