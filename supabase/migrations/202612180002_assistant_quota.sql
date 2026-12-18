begin;

create table diary_internal.assistant_usage (
  household_id uuid not null references public.diary_households(id) on delete cascade,
  day date not null,
  operation text not null check (operation in ('message', 'transcribe')),
  requests integer not null check (requests between 1 and 40),
  primary key (household_id, day, operation)
);

create function public.reserve_diary_assistant(operation_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  household uuid := diary_internal.household_for_current_user();
  usage_day date := (now() at time zone 'UTC')::date;
begin
  if household is null then return 'forbidden'; end if;
  if operation_name = 'status' then return 'ok'; end if;
  if operation_name is null or operation_name not in ('message', 'transcribe')
    then return 'forbidden'; end if;

  insert into diary_internal.assistant_usage as usage (household_id, day, operation, requests)
  values (household, usage_day, operation_name, 1)
  on conflict (household_id, day, operation) do update
    set requests = usage.requests + 1
    where usage.requests < 40;
  return case when found then 'ok' else 'quota' end;
end;
$$;
revoke all on function public.reserve_diary_assistant(text) from public, anon;
grant execute on function public.reserve_diary_assistant(text) to authenticated;

commit;
