import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { dateKey } from '../../diary';

export type CalendarKind = 'Спорт' | 'Здоровье' | 'Красота' | 'Личное';
export type CalendarEvent = { id: string; title: string; date: string; time: string; kind: CalendarKind };
type Token = { value: string; expires: number };
type Reply = { access_token?: string; expires_in?: number };
type Gis = { accounts: { oauth2: { initTokenClient(config: { client_id: string; scope: string; callback: (reply: Reply) => void; error_callback: () => void }): { requestAccessToken(): void }; revoke(token: string, done: () => void): void } } };
const gis = () => (window as unknown as { google?: Gis }).google;
const clientId = process.env.EXPO_PUBLIC_GOOGLE_CALENDAR_CLIENT_ID;
const api = 'https://www.googleapis.com/calendar/v3/';
const scopes = 'https://www.googleapis.com/auth/calendar.events.readonly https://www.googleapis.com/auth/calendar.calendarlist.readonly';

function kind(...values: (string | undefined)[]): CalendarKind {
  for (const value of values) {
    const match = value?.trim().match(/^\[?(спорт|здоровье|красота)\]?(?:$|\s|:|—|-)/iu)?.[1]?.toLowerCase();
    if (match === 'спорт') return 'Спорт';
    if (match === 'здоровье') return 'Здоровье';
    if (match === 'красота') return 'Красота';
  }
  return 'Личное';
}

async function list<T>(path: string, params: Record<string, string>, token: string, signal: AbortSignal) {
  let page = '';
  const items: T[] = [];
  do {
    const query = new URLSearchParams({ ...params, ...(page ? { pageToken: page } : {}) });
    const response = await fetch(api + path + '?' + query, { headers: { Authorization: `Bearer ${token}` }, signal });
    if (!response.ok) throw new Error(response.status === 401 ? 'Сеанс истёк. Подключи календарь снова.' : 'Не удалось загрузить Google Календарь.');
    const data = await response.json() as { items?: T[]; nextPageToken?: string };
    items.push(...(data.items ?? [])); page = data.nextPageToken ?? '';
  } while (page);
  return items;
}

export function useGoogleConnection() {
  const configured = Platform.OS === 'web' && !!clientId;
  const [token, setToken] = useState<Token>();
  const [error, setError] = useState('');
  const client = useRef<{ requestAccessToken(): void }>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!configured || !clientId) return;
    const key = clientId;
    function init() {
      client.current = gis()?.accounts.oauth2.initTokenClient({ client_id: key, scope: scopes,
        callback: reply => {
          if (!reply.access_token) { setError('Не удалось подключить календарь.'); return; }
          setToken({ value: reply.access_token, expires: Date.now() + (reply.expires_in ?? 3600) * 1000 }); setError('');
        }, error_callback: () => setError('Окно подключения закрыто или заблокировано.') }) ?? null;
      setReady(!!client.current);
    }
    if (gis()) { init(); return; }
    const script = document.createElement('script'); script.src = 'https://accounts.google.com/gsi/client'; script.async = true;
    script.onload = init; script.onerror = () => setError('Не удалось загрузить вход Google.'); document.head.appendChild(script);
    return () => { script.onload = null; script.onerror = null; script.remove(); };
  }, [configured]);
  useEffect(() => {
    if (!token) return;
    const timeout = setTimeout(() => setToken(undefined), Math.max(0, token.expires - Date.now()));
    return () => clearTimeout(timeout);
  }, [token]);
  return { configured, token, error, ready, connect: () => client.current?.requestAccessToken(), disconnect: () => {
    if (token) gis()?.accounts.oauth2.revoke(token.value, () => {});
    setToken(undefined); setError('');
  } };
}

export const GoogleCalendar = createContext<ReturnType<typeof useGoogleConnection> | null>(null);
export function useCalendarMonth(date: string) {
  const connection = useContext(GoogleCalendar);
  const token = connection?.token?.value;
  const month = date.slice(0, 7);
  const [result, setResult] = useState<{ month: string; token: string; events: CalendarEvent[]; error: string }>();
  useEffect(() => {
    if (!token) return;
    const key = token;
    const controller = new AbortController();
    const { signal } = controller;
    const start = new Date(month + '-01T00:00:00');
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    async function load() {
      const calendars = await list<{ id: string; primary?: boolean; summary?: string; summaryOverride?: string; selected?: boolean }>('users/me/calendarList', { minAccessRole: 'reader' }, key, signal);
      const groups = await Promise.all(calendars.filter(c => c.primary || c.selected || kind(c.summaryOverride, c.summary) !== 'Личное').map(async calendar => {
        const items = await list<{ id: string; summary?: string; status?: string; start?: { date?: string; dateTime?: string } }>(
          `calendars/${encodeURIComponent(calendar.id)}/events`, { timeMin: start.toISOString(), timeMax: end.toISOString(), singleEvents: 'true', orderBy: 'startTime' }, key, signal);
        return items.filter(event => event.start && event.status !== 'cancelled').map(event => {
          const timed = event.start?.dateTime ? new Date(event.start.dateTime) : undefined;
          return { id: `${calendar.id}:${event.id}`, title: event.summary ?? 'Без названия', date: timed ? dateKey(timed) : event.start?.date ?? '',
            time: timed ? new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' }).format(timed) : 'Весь день',
            kind: kind(calendar.summaryOverride, calendar.summary, event.summary) };
        });
      }));
      if (!signal.aborted) setResult({ month, token: key, events: groups.flat(), error: '' });
    }
    load().catch(error => { if (!signal.aborted) setResult({ month, token: key, events: [], error: error instanceof Error ? error.message : 'Календарь недоступен.' }); });
    return () => controller.abort();
  }, [token, month]);
  const active = result?.month === month && result.token === token ? result : undefined;
  return { connection, events: active?.events ?? [], error: active?.error ?? '', loading: !!token && !active };
}
