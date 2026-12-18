import { createClient } from 'npm:@supabase/supabase-js@2.90.1';
import webPush from 'npm:web-push@3.6.7';

const timeZone = 'Europe/Amsterdam';
const timeFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone,
  dateStyle: 'short',
  timeStyle: 'short',
});

Deno.serve(async (request) => {
  const cronSecret = Deno.env.get('DIARY_REMINDERS_CRON_SECRET');
  if (
    request.method !== 'POST' ||
    !cronSecret ||
    request.headers.get('x-cron-secret') !== cronSecret
  )
    return new Response(null, { status: 401 });

  const [day, time] = timeFormat.format(new Date()).split(' ');
  const hour = time?.slice(0, 2);
  if (hour !== '10' && hour !== '19')
    return new Response(null, { status: 204 });
  const morning = hour === '10';
  const deliveryColumn = morning ? 'morning_on' : 'evening_on';

  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  webPush.setVapidDetails(
    Deno.env.get('DIARY_VAPID_SUBJECT')!,
    Deno.env.get('DIARY_VAPID_PUBLIC_KEY')!,
    Deno.env.get('DIARY_VAPID_PRIVATE_KEY')!,
  );

  const { data: subscriptions, error } = await db
    .from('diary_push_subscriptions')
    .select('endpoint, owner_id, p256dh, auth')
    .or(`${deliveryColumn}.is.null,${deliveryColumn}.lt.${day}`);
  if (error) return new Response('Subscription lookup failed', { status: 500 });

  let failures = 0;
  for (const { endpoint, owner_id, p256dh, auth } of subscriptions) {
    try {
      const { data: summary, error: summaryError } = await db
        .rpc('diary_reminder_summary', {
          recipient: owner_id,
          reminder_day: day,
        })
        .single<{
          started: boolean;
          remaining: number;
          main_done: boolean | null;
        }>();
      if (summaryError || !summary) throw new Error('Summary unavailable');
      if (morning && summary.started) continue;

      const eveningSummary = !summary.started
        ? 'План на сегодня ещё не составлен.'
        : `Осталось дел: ${summary.remaining}. ${summary.main_done === null ? 'Главное дело не выбрано.' : summary.main_done ? 'Главное дело выполнено.' : 'Главное дело ещё не выполнено.'}`;
      const body = morning
        ? 'Заполни «Старт дня»: выбери главное дело и отметь настроение и энергию.'
        : `Если ещё остались отметки, заполни «Конец дня». ${eveningSummary}`;

      const { data: claimed, error: claimError } = await db
        .from('diary_push_subscriptions')
        .update({ [deliveryColumn]: day })
        .eq('endpoint', endpoint)
        .eq('owner_id', owner_id)
        .or(`${deliveryColumn}.is.null,${deliveryColumn}.lt.${day}`)
        .select('endpoint');
      if (claimError) throw new Error('Could not claim delivery');
      if (!claimed.length) continue;
      try {
        await webPush.sendNotification(
          { endpoint, keys: { p256dh, auth } },
          JSON.stringify({
            title: morning ? 'Старт дня' : 'Итоги дня',
            body,
            tag: `${day}-${hour}`,
          }),
          { TTL: 1800, timeout: 10000 },
        );
      } catch (sendError) {
        const status = (sendError as { statusCode?: number }).statusCode;
        const subscription = db.from('diary_push_subscriptions');
        const cleanup =
          status === 404 || status === 410
            ? subscription.delete()
            : subscription.update({ [deliveryColumn]: null });
        await cleanup
          .eq('endpoint', endpoint)
          .eq('owner_id', owner_id)
          .eq(deliveryColumn, day);
        if (status !== 404 && status !== 410) throw sendError;
      }
    } catch {
      failures++;
    }
  }

  return Response.json({ failures }, { status: failures ? 502 : 200 });
});
