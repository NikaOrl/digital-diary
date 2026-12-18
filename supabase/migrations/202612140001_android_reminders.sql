begin;

create table public.diary_push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://fcm\.googleapis\.com/[^[:space:]?#]+$'),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  morning_on date,
  evening_on date
);

alter table public.diary_push_subscriptions enable row level security;
revoke all on public.diary_push_subscriptions from public, anon, authenticated;
grant select, delete on public.diary_push_subscriptions to authenticated;
grant insert (endpoint, p256dh, auth), update (p256dh, auth)
  on public.diary_push_subscriptions to authenticated;
grant select, delete, update on public.diary_push_subscriptions to service_role;
create policy manage_own_push_subscription on public.diary_push_subscriptions
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create function public.save_diary_push_subscription(push_endpoint text, push_p256dh text, push_auth text)
returns void language sql set search_path = '' as $$
  insert into public.diary_push_subscriptions (endpoint, p256dh, auth)
  values (push_endpoint, push_p256dh, push_auth)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth
$$;

revoke all on function public.save_diary_push_subscription(text, text, text) from public, anon, authenticated;
grant execute on function public.save_diary_push_subscription(text, text, text) to authenticated;

create function diary_internal.push_focus_reference(task_id text, source_kind text, source_id text)
returns text language sql immutable set search_path = '' as $$
  select case
    when source_kind = 'content' then 'focus:content:' || source_id
    when task_id like 'household:%' then 'focus:household:' || split_part(task_id, ':', 2)
    else coalesce(substring(task_id from '^timed:(.+):[0-9]{4}-[0-9]{2}-[0-9]{2}$'), task_id)
  end
$$;

create function public.diary_reminder_summary(recipient uuid, reminder_day date)
returns table (started boolean, remaining bigint, main_done boolean)
language sql stable security definer set search_path = '' as $$
  with shared as (
    select 'household:' || id || ':' || reminder_day as id,
      origin_task_id, origin_owner_id, focus_minutes,
      completed_by = recipient and completed_on = reminder_day as done
    from public.diary_household_tasks
    where claimed_by = recipient and claimed_day = reminder_day and deleted_at is null
  ), planned as (
    select task.id, task.done, task.completed_on,
      coalesce(task.focus_minutes, case when task.source_kind = 'content' then 25 end) as goal,
      diary_internal.push_focus_reference(task.id, task.source_kind, task.source_external_id) as reference
    from public.diary_day_tasks plan
    join public.diary_tasks task on (task.owner_id, task.id) = (plan.owner_id, plan.task_id)
    where plan.owner_id = recipient and plan.day = reminder_day
      and task.transferred_to_task_id is null and task.id not like 'household:%'
      and not exists (
        select 1 from shared where (origin_owner_id, origin_task_id) = (recipient, task.id)
      )
    union all
    select id, coalesce(done, false), case when done then reminder_day end,
      focus_minutes, diary_internal.push_focus_reference(id, null, null)
    from shared
  ), focus as (
    select diary_internal.push_focus_reference(log.task_id, task.source_kind, task.source_external_id) as reference,
      sum(log.minutes) as minutes
    from public.diary_focus_sessions log
    left join public.diary_tasks task on (task.owner_id, task.id) = (log.owner_id, log.task_id)
    where log.owner_id = recipient and log.day = reminder_day and log.task_id is not null
    group by 1
  ), marks as (
    select day.energy, day.mood, day.plan_generated,
      coalesce(shared.id, day.main_task_id) as main_id
    from public.diary_days day
    left join shared on (shared.origin_owner_id, shared.origin_task_id) = (recipient, day.main_task_id)
    where day.owner_id = recipient and day.day = reminder_day
  ), results as (
    select planned.id, case
      when goal is null then done and coalesce(completed_on, reminder_day) = reminder_day
      else completed_on is not distinct from reminder_day or coalesce(focus.minutes, 0) >= goal
    end as done
    from planned left join focus using (reference)
  )
  select
    coalesce((select plan_generated or (energy is not null and mood is not null and main_id is not null) from marks), false),
    count(*) filter (where not results.done),
    case when (select main_id from marks) is not null
      then coalesce(bool_or(results.done and results.id = (select main_id from marks)), false)
    end
  from results
$$;

revoke all on function public.diary_reminder_summary(uuid, date) from public, anon, authenticated;
grant execute on function public.diary_reminder_summary(uuid, date) to service_role;

commit;
