begin;

-- An item can leave a daily plan without changing its completion or actor.
do $$
declare
  definition text := pg_get_functiondef('public.plan_diary_list_task(uuid,date,boolean)'::regprocedure);
  anchor text := 'and task.claimed_by = member and task.claimed_day = plan_day and task.completed_on is null and task.deleted_at is null';
begin
  if strpos(definition, anchor) = 0 then raise exception 'Expected plan removal rule missing'; end if;
  execute replace(definition, anchor,
    'and task.claimed_by = member and task.claimed_day = plan_day and task.deleted_at is null');
end;
$$;

commit;
