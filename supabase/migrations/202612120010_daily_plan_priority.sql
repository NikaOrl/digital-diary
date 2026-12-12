begin;

do $$
declare
  definition text := pg_get_functiondef('diary_internal.claim_diary_household_tasks(date,integer,jsonb)'::regprocedure);
  original_select text := 'select task.id, case when task.schedule_date <= plan_day then task.schedule_date end as due_on,';
  original_private text := 'select null::uuid, private.due_on, private.created_on';
  original_record text := 'as private(due_on date, created_on date)';
  original_order text := 'order by due_on nulls last, created_on, id nulls first';
begin
  if strpos(definition, original_select) = 0 or strpos(definition, original_private) = 0
    or strpos(definition, original_record) = 0 or strpos(definition, original_order) = 0 then
    raise exception 'Expected daily task ranking missing';
  end if;
  definition := replace(definition, original_select, $sql$select task.id,
      case when task.schedule_kind = 'date' and task.schedule_date = plan_day then 0
           when task.schedule_date is not null then 2 else 3 end as priority,
      task.schedule_date as due_on,$sql$);
  definition := replace(definition, original_private,
      'select null::uuid, coalesce(private.priority, case when private.due_on is null then 3 else 2 end), private.due_on, private.created_on');
  definition := replace(definition, original_record, 'as private(priority integer, due_on date, created_on date)');
  execute replace(definition, original_order, 'order by priority, due_on nulls last, created_on, id nulls first');
end;
$$;

commit;
