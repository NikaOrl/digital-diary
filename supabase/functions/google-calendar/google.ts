import {
  fetchWithTimeout,
  HttpError,
  scopes,
  type Settings,
} from './config.ts';

export const randomSecret = () =>
  hex(crypto.getRandomValues(new Uint8Array(32)));
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
const encoder = new TextEncoder();
const digest = (value: string) =>
  crypto.subtle.digest('SHA-256', encoder.encode(value));
export const stateHash = async (state: string) =>
  hex(new Uint8Array(await digest(state)));
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unbase64 = (value: string) =>
  Uint8Array.from(atob(value), (character) => character.charCodeAt(0));

async function importKey(config: Settings) {
  const bytes = unbase64(config.encryptionKey);
  if (bytes.length !== 32) throw new HttpError(503, 'not_configured');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function seal(config: Settings, owner: string, token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const value = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(owner) },
    await importKey(config),
    encoder.encode(token),
  );
  return `${base64(iv)}.${base64(new Uint8Array(value))}`;
}

export async function unseal(config: Settings, owner: string, value: string) {
  const [iv, data] = value.split('.');
  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: unbase64(iv),
      additionalData: encoder.encode(owner),
    },
    await importKey(config),
    unbase64(data),
  );
  return new TextDecoder().decode(plain);
}

export async function consentUrl(
  config: Settings,
  state: string,
  verifier: string,
) {
  const challenge = base64(new Uint8Array(await digest(verifier)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
  const query = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirect,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: scopes.join(' '),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
}

type Tokens = {
  access_token?: string;
  refresh_token?: string;
  scope?: string;
  error?: string;
};

export async function tokens(config: Settings, fields: Record<string, string>) {
  const response = await fetchWithTimeout(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        ...fields,
      }),
    },
  );
  const result = (await response.json()) as Tokens;
  if (result.error === 'invalid_grant') throw new HttpError(409, 'reconnect');
  if (!response.ok || !result.access_token)
    throw new HttpError(502, 'google_error');
  return result;
}

async function list<T>(
  path: string,
  params: Record<string, string>,
  token: string,
) {
  let pageToken = '';
  const items: T[] = [];
  for (let page = 0; page < 20; page++) {
    const query = new URLSearchParams({
      ...params,
      ...(pageToken ? { pageToken } : {}),
    });
    const response = await fetchWithTimeout(
      `https://www.googleapis.com/calendar/v3/${path}?${query}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (response.status === 401) throw new HttpError(409, 'reconnect');
    if (!response.ok) throw new HttpError(502, 'google_error');
    const data = (await response.json()) as {
      items?: T[];
      nextPageToken?: string;
    };
    items.push(...(data.items ?? []));
    if (!data.nextPageToken) return items;
    pageToken = data.nextPageToken;
  }
  throw new HttpError(502, 'too_many_events');
}

export async function calendars(token: string) {
  const entries = await list<{
    id: string;
    accessRole?: string;
    primary?: boolean;
    summary?: string;
    summaryOverride?: string;
  }>(
    'users/me/calendarList',
    {
      minAccessRole: 'reader',
      fields:
        'nextPageToken,items(id,primary,summary,summaryOverride,accessRole)',
      maxResults: '250',
    },
    token,
  );
  return entries.map((item) => ({
    id: item.id,
    primary: Boolean(item.primary),
    writable: ['owner', 'writer', 'writerWithoutPrivateAccess'].includes(
      item.accessRole ?? '',
    ),
    title: item.summaryOverride ?? item.summary ?? 'Без названия',
  }));
}

export async function events(
  token: string,
  ids: string[],
  min: string,
  max: string,
) {
  if (!ids.length) return [];
  const available = await calendars(token);
  const selected = ids
    .map((id) =>
      available.find((item) =>
        id === 'primary' ? item.primary : item.id === id,
      ),
    )
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const groups = await Promise.all(
    selected.map(async (calendar) => {
      type Boundary = { date?: string; dateTime?: string };
      const rows = await list<{
        id: string;
        status?: string;
        eventType?: string;
        extendedProperties?: { private?: Record<string, string> };
        summary?: string;
        start?: Boundary;
        end?: Boundary;
      }>(
        `calendars/${encodeURIComponent(calendar.id)}/events`,
        {
          timeMin: min,
          timeMax: max,
          singleEvents: 'true',
          orderBy: 'startTime',
          maxResults: '250',
          fields:
            'nextPageToken,items(id,status,summary,eventType,extendedProperties/private,start(date,dateTime),end(date,dateTime))',
        },
        token,
      );
      return rows.flatMap((row) => {
        const start = row.start?.date ?? row.start?.dateTime;
        const end = row.end?.date ?? row.end?.dateTime;
        return !start || !end || row.status === 'cancelled'
          ? []
          : [
              {
                id: `${calendar.id}:${row.id}`,
                calendarId: calendar.id,
                eventId: row.id,
                writable:
                  calendar.writable &&
                  (!row.eventType || row.eventType === 'default'),
                kind: row.extendedProperties?.private?.diaryKind,
                title: row.summary ?? 'Без названия',
                calendar: calendar.title,
                start,
                end,
                allDay: Boolean(row.start?.date),
              },
            ];
      });
    }),
  );
  return groups.flat();
}

export async function saveEvent(
  token: string,
  calendarId: string,
  eventId: string | undefined,
  event: Record<string, unknown>,
) {
  const path = `calendars/${encodeURIComponent(calendarId)}/events`;
  const target = eventId ? `${path}/${encodeURIComponent(eventId)}` : path;
  const response = await fetchWithTimeout(
    `https://www.googleapis.com/calendar/v3/${target}`,
    {
      method: eventId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(event),
    },
  );
  if (response.status === 401) throw new HttpError(409, 'reconnect');
  if (response.status === 403) {
    const challenge = response.headers.get('WWW-Authenticate');
    const details = await response.text();
    if (
      challenge?.includes('insufficient_scope') ||
      details.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT')
    ) {
      throw new HttpError(409, 'write_permission');
    }
    throw new HttpError(403, 'calendar_read_only');
  }
  if (response.status === 404 || response.status === 410)
    throw new HttpError(404, 'event_missing');
  if (response.status === 400) throw new HttpError(400, 'invalid_event');
  if (!response.ok) throw new HttpError(502, 'calendar_unavailable');
}
