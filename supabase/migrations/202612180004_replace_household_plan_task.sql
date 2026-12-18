begin;

create function public.replace_diary_household_plan_task(
  remove_task_id uuid, add_task_id uuid, plan_day date
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  household uuid := diary_internal.household_for_current_user();
begin
  if household is null or plan_day is null or remove_task_id is null or add_task_id is null
    or remove_task_id = add_task_id then return false; end if;
  perform 1 from public.diary_households where id = household for update;

  -- Both claim changes run in a subtransaction. A target taken meanwhile
  -- must leave the original placement intact.
  begin
    if not public.plan_diary_list_task(remove_task_id, plan_day, false) then
      return false;
    end if;
    if not public.plan_diary_list_task(add_task_id, plan_day, true) then
      raise exception using errcode = 'PZ001', message = 'Replacement unavailable';
    end if;
    return true;
  exception when sqlstate 'PZ001' then
    return false;
  end;
end;
$$;
revoke all on function public.replace_diary_household_plan_task(uuid, uuid, date) from public, anon;
grant execute on function public.replace_diary_household_plan_task(uuid, uuid, date) to authenticated;

commit;
