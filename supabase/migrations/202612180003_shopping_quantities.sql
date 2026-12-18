begin;

alter table public.diary_shopping_items
  add column quantity text check (length(quantity) <= 250);
alter table public.diary_household_shopping_items
  add column quantity text check (length(quantity) <= 250);

-- Preserve amounts when an older client omits the field. An empty string explicitly clears it.
do $$
declare
  personal_read text := pg_get_functiondef('diary_internal.read_diary_with_legacy_lists(uuid)'::regprocedure);
  personal_write text := pg_get_functiondef('diary_internal.write_diary(uuid,jsonb)'::regprocedure);
  shared_read text := pg_get_functiondef('diary_internal.read_household_lists(uuid)'::regprocedure);
  shared_write text := pg_get_functiondef('diary_internal.write_household_lists(uuid,jsonb)'::regprocedure);
begin
  if strpos(personal_read, '''needed'', t.needed') = 0
    or strpos(personal_write, '''needed'', value->''needed''') = 0
    or strpos(shared_read, '''needed'', needed') = 0
    or strpos(shared_write, 'stored.title, stored.needed)') = 0 then
    raise exception 'Expected shopping item mappings missing';
  end if;

  execute replace(personal_read, '''needed'', t.needed', '''needed'', t.needed, ''quantity'', t.quantity');
  execute replace(personal_write, '''needed'', value->''needed''', $mapping$'needed', value->'needed',
      'quantity', case when value ? 'quantity' then nullif(btrim(value->>'quantity'), '')
        else (select existing.quantity from public.diary_shopping_items existing
          where existing.owner_id = diary_owner and existing.id = value->>'id') end$mapping$);
  execute replace(replace(replace(shared_read,
    '''shoppingItems'', (select coalesce(jsonb_agg(jsonb_build_object(',
    '''shoppingItems'', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('),
    '''needed'', needed', '''needed'', needed, ''quantity'', quantity'),
    ') order by id), ''[]''::jsonb) from public.diary_household_shopping_items',
    ')) order by id), ''[]''::jsonb) from public.diary_household_shopping_items');
  shared_write := replace(shared_write,
    '(household_id, id, list_id, title, needed)', '(household_id, id, list_id, title, needed, quantity)');
  shared_write := replace(shared_write, '(item->>''needed'')::boolean', $mapping$(item->>'needed')::boolean,
    case when item ? 'quantity' then nullif(btrim(item->>'quantity'), '')
      else (select existing.quantity from public.diary_household_shopping_items existing
        where existing.household_id = group_id and existing.id = item->>'id') end$mapping$);
  shared_write := replace(shared_write, 'needed = excluded.needed', 'needed = excluded.needed, quantity = excluded.quantity');
  shared_write := replace(shared_write, 'stored.title, stored.needed)', 'stored.title, stored.needed, stored.quantity)');
  shared_write := replace(shared_write, 'excluded.title, excluded.needed)', 'excluded.title, excluded.needed, excluded.quantity)');
  execute shared_write;
end;
$$;

commit;
