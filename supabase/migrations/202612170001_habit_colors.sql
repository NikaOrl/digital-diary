begin;

alter table public.diary_habits
  add column color text check (color ~ '^#[0-9A-Fa-f]{6}$');

do $$
declare
  writer text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  reader text := pg_get_functiondef('diary_internal.read_diary_with_legacy_lists(uuid)'::regprocedure);
  write_anchor text := '''icon'', value->''icon''';
  read_anchor text := '''icon'', t.icon';
begin
  if strpos(writer, write_anchor) = 0 or strpos(reader, read_anchor) = 0 then
    raise exception 'Expected habit transport mappings';
  end if;
  execute replace(writer, write_anchor, write_anchor || $mapping$,
      'color', coalesce(value->'color', (
        select to_jsonb(existing.color)
        from public.diary_habits existing
        where existing.owner_id = diary_owner and existing.id = value->>'id'
      ))$mapping$);
  execute replace(reader, read_anchor, read_anchor || ', ''color'', t.color');
end;
$$;

commit;
