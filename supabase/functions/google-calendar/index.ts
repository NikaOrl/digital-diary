import {
  fetchWithTimeout,
  HttpError,
  scopes,
  type Settings,
  settings,
  writeScope,
} from './config.ts';
import {
  calendars,
  consentUrl,
  events,
  randomSecret,
  saveEvent,
  seal,
  stateHash,
  tokens,
  unseal,
} from './google.ts';
import {
  attempts,
  type Connection,
  connections,
  db,
  ownerFilter,
  ownerFor,
} from './store.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

function confirmation(success: boolean) {
  return new Response(
    success
      ? 'Google Календарь подключён. Вернись в «digital diary».'
      : 'Подключение не завершилось. Вернись в «digital diary» и повтори попытку.',
    {
      status: success ? 200 : 400,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    },
  );
}

async function callback(request: Request) {
  const { searchParams } = new URL(request.url);
  const state = searchParams.get('state');
  const code = searchParams.get('code');
  if (
    !state ||
    !/^[0-9a-f]{64}$/.test(state) ||
    !code ||
    searchParams.has('error')
  )
    return confirmation(false);
  try {
    const config = settings();
    const hash = await stateHash(state);
    const expiry = encodeURIComponent(new Date().toISOString());
    const [attempt] = await db<{ owner_id: string; verifier: string }[]>(
      config,
      `${attempts}?state_hash=eq.${hash}&claimed=eq.false&expires_at=gt.${expiry}&select=owner_id,verifier`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ claimed: true }),
      },
    );
    if (!attempt) return confirmation(false);
    const auth = await tokens(config, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirect,
      code_verifier: attempt.verifier,
    });
    if (
      !auth.refresh_token ||
      !scopes.every((scope) => auth.scope?.split(' ').includes(scope))
    ) {
      return confirmation(false);
    }
    const encrypted = await seal(config, attempt.owner_id, auth.refresh_token);
    const saved = await db<boolean>(config, 'rpc/finish_google_calendar', {
      method: 'POST',
      body: JSON.stringify({
        p_owner: attempt.owner_id,
        p_state: hash,
        p_token: encrypted,
      }),
    });
    return confirmation(saved);
  } catch {
    return confirmation(false);
  }
}

async function start(config: Settings, owner: string) {
  const state = randomSecret();
  const verifier = randomSecret();
  await db(config, `${attempts}?on_conflict=owner_id`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({
      owner_id: owner,
      state_hash: await stateHash(state),
      verifier,
      expires_at: new Date(Date.now() + 600000).toISOString(),
      claimed: false,
    }),
  });
  return json({ url: await consentUrl(config, state, verifier) });
}

async function disconnect(config: Settings, owner: string) {
  const encrypted = await db<string | null>(
    config,
    'rpc/disconnect_google_calendar',
    {
      method: 'POST',
      body: JSON.stringify({ p_owner: owner }),
    },
  );
  let revoked = true;
  if (encrypted) {
    try {
      const response = await fetchWithTimeout(
        'https://oauth2.googleapis.com/revoke',
        {
          method: 'POST',
          body: new URLSearchParams({
            token: await unseal(config, owner, encrypted),
          }),
        },
      );
      revoked = response.ok;
    } catch {
      revoked = false;
    }
  }
  return json({ connected: false, revoked });
}

function dateRange(body: Record<string, unknown>) {
  const { min, max } = body;
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
  if (
    typeof min !== 'string' ||
    typeof max !== 'string' ||
    !iso.test(min) ||
    !iso.test(max)
  ) {
    throw new HttpError(400, 'invalid_range');
  }
  const span = (Date.parse(max) - Date.parse(min)) / 86400000;
  if (!(span > 0 && span <= 32)) throw new HttpError(400, 'invalid_range');
  return { min, max };
}

function validBoundary(value: unknown, allDay: boolean): value is string {
  if (typeof value !== 'string') return false;
  const format = allDay
    ? /^\d{4}-\d{2}-\d{2}$/
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
  return (
    format.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, allDay ? 10 : 24) === value
  );
}

export async function handle(request: Request) {
  if (request.method === 'OPTIONS')
    return new Response(null, { headers: cors });
  if (request.method === 'GET') return callback(request);
  if (request.method !== 'POST') return json({ error: 'invalid_method' }, 405);

  try {
    const config = settings();
    const owner = await ownerFor(config, request.headers.get('Authorization'));
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (
      !body ||
      ![
        'status',
        'start',
        'disconnect',
        'calendars',
        'selection',
        'events',
        'save_event',
      ].includes(String(body.action))
    ) {
      return json({ error: 'invalid_action' }, 400);
    }
    if (body.action === 'start') return await start(config, owner);
    if (body.action === 'disconnect') return await disconnect(config, owner);

    const filter = ownerFilter(owner);
    const [connection] = await db<Connection[]>(
      config,
      `${connections}?${filter}&select=encrypted_token,calendar_ids,connection_id`,
    );
    if (body.action === 'status')
      return json({
        connected: Boolean(connection),
        connectionId: connection?.connection_id,
      });
    if (!connection) return json({ error: 'not_connected' }, 409);

    const range = body.action === 'events' ? dateRange(body) : undefined;
    const auth = await tokens(config, {
      grant_type: 'refresh_token',
      refresh_token: await unseal(config, owner, connection.encrypted_token),
    });
    const token = auth.access_token!;
    if (range)
      return json({
        events: await events(
          token,
          connection.calendar_ids ?? ['primary'],
          range.min,
          range.max,
        ),
      });

    const available = await calendars(token);
    const canWrite =
      auth.scope === undefined || auth.scope.split(' ').includes(writeScope);
    if (body.action === 'save_event') {
      if (!canWrite) throw new HttpError(409, 'write_permission');
      const calendar = available.find((entry) => entry.id === body.calendarId);
      if (!calendar?.writable) throw new HttpError(403, 'calendar_read_only');
      const { eventId, title, kind, start, end, allDay, keepTiming } = body;
      if (
        (eventId !== undefined &&
          (typeof eventId !== 'string' || !eventId || eventId.length > 1024)) ||
        typeof title !== 'string' ||
        !title.trim() ||
        title.length > 250 ||
        typeof kind !== 'string' ||
        !['sport', 'health', 'beauty', 'personal'].includes(kind) ||
        typeof allDay !== 'boolean' ||
        !validBoundary(start, allDay) ||
        !validBoundary(end, allDay) ||
        Date.parse(end) <= Date.parse(start)
      )
        throw new HttpError(400, 'invalid_event');
      const boundary = allDay ? 'date' : 'dateTime';
      await saveEvent(token, calendar.id, eventId, {
        summary: title.trim(),
        ...(!eventId || keepTiming !== true
          ? { start: { [boundary]: start }, end: { [boundary]: end } }
          : {}),
        extendedProperties: { private: { diaryKind: kind } },
      });
      return json({ saved: true });
    }
    if (body.action === 'calendars') {
      const selected =
        connection.calendar_ids ??
        available.filter((item) => item.primary).map((item) => item.id);
      return json({
        calendars: available,
        canWrite,
        selected,
        connectionId: connection.connection_id,
      });
    }
    const ids = body.ids;
    const currentId = body.connectionId;
    if (
      !Array.isArray(ids) ||
      ids.length > 12 ||
      new Set(ids).size !== ids.length ||
      ids.some(
        (id) =>
          typeof id !== 'string' || !available.some((item) => item.id === id),
      )
    ) {
      return json({ error: 'invalid_selection' }, 400);
    }
    if (currentId !== connection.connection_id)
      return json({ error: 'stale_selection' }, 409);
    const updated = await db<{ owner_id: string }[]>(
      config,
      `${connections}?${filter}&connection_id=eq.${connection.connection_id}&select=owner_id`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ calendar_ids: ids }),
      },
    );
    return updated.length
      ? json({ selected: ids })
      : json({ error: 'stale_selection' }, 409);
  } catch (error) {
    return error instanceof HttpError
      ? json({ error: error.code }, error.status)
      : json({ error: 'calendar_unavailable' }, 502);
  }
}

Deno.serve(handle);
