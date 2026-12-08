import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, Linking, Platform } from 'react-native';

import {
  arrangeEvents,
  type CalendarEvent,
  type GoogleEvent,
  monthRange,
} from './calendarEvents';
import type { CloudSession } from './supabase';

type Status = { connected: boolean; connectionId?: string };
type Availability = 'checking' | 'available' | 'unavailable';
type Pending = { url: string; until: number; previous?: string };
type CalendarChoice = { id: string; title: string; writable?: boolean };
type Selection = {
  calendars: CalendarChoice[];
  canWrite?: boolean;
  selected: string[];
  connectionId: string;
};

export function calendarError(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  switch (code) {
    case 'sign_in':
      return 'Войди в дневник заново.';
    case 'not_configured':
      return 'Сервер Google Календаря ещё не настроен.';
    case 'reconnect':
      return 'Google отозвал доступ или он истёк. Подключи календарь снова.';
    case 'write_permission':
      return 'Подключи Google Календарь заново во вкладке «Данные» и разреши изменение событий.';
    case 'calendar_read_only':
      return 'У этого аккаунта нет права редактировать событие в выбранном календаре.';
    case 'invalid_event':
      return 'Проверь название, дату и время события.';
    case 'event_missing':
      return 'Событие больше недоступно. Обнови календарь.';
    case 'invalid_selection':
      return 'Выбери до 12 доступных календарей.';
    case 'stale_selection':
      return 'Подключение изменилось. Открой список календарей снова.';
    default:
      return 'Не удалось загрузить Google Календарь. Попробуй ещё раз.';
  }
}

export function useGoogleConnection(session?: CloudSession) {
  const request = session?.calendar;
  const [availability, setAvailability] = useState<Availability>(
    request ? 'checking' : 'unavailable',
  );
  const [status, setStatus] = useState<Status>({ connected: false });
  const [pending, setPending] = useState<Pending>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const statusRequest = useRef<AbortController | undefined>(undefined);

  const check = useCallback(async () => {
    if (!request || statusRequest.current) return;
    const controller = new AbortController();
    statusRequest.current = controller;
    try {
      const next = await request<Status>(
        { action: 'status' },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setStatus(next);
      setAvailability('available');
      setPending((previous) =>
        previous && next.connectionId !== previous.previous && next.connected
          ? undefined
          : previous,
      );
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof Error && failure.message === 'not_configured')
        setAvailability('unavailable');
      else {
        setAvailability('available');
        setError(calendarError(failure));
      }
    } finally {
      if (statusRequest.current === controller)
        statusRequest.current = undefined;
    }
  }, [request]);

  useEffect(() => {
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    const foreground = () => {
      void check();
    };
    if (Platform.OS === 'web') window.addEventListener('focus', foreground);
    return () => {
      subscription.remove();
      if (Platform.OS === 'web')
        window.removeEventListener('focus', foreground);
      statusRequest.current?.abort();
      statusRequest.current = undefined;
    };
  }, [check]);

  useEffect(() => {
    if (!pending) return;
    const poll = setInterval(() => {
      void check();
    }, 4000);
    const timeout = setTimeout(
      () => {
        setPending(undefined);
        setError('Ссылка истекла. Подготовь подключение заново.');
      },
      Math.max(0, pending.until - Date.now()),
    );
    return () => {
      clearInterval(poll);
      clearTimeout(timeout);
    };
  }, [check, pending]);

  async function start() {
    if (!request || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await request<{ url: string }>({ action: 'start' });
      setPending({
        url: result.url,
        until: Date.now() + 600000,
        previous: status.connectionId,
      });
    } catch (failure) {
      setError(calendarError(failure));
    } finally {
      setBusy(false);
    }
  }

  function openConsent() {
    if (!pending) return;
    const url = new URL(pending.url);
    if (url.origin !== 'https://accounts.google.com') {
      setError('Не удалось открыть страницу входа Google.');
      return;
    }
    void Linking.openURL(url.href).catch(() =>
      setError('Не удалось открыть страницу входа Google.'),
    );
  }

  async function disconnect() {
    if (!request || busy) return;
    setBusy(true);
    setError('');
    statusRequest.current?.abort();
    try {
      const result = await request<{ revoked: boolean }>({
        action: 'disconnect',
      });
      statusRequest.current?.abort();
      setStatus({ connected: false });
      setPending(undefined);
      if (!result.revoked)
        setError(
          'Дневник отключён. Отозвать разрешение можно в настройках аккаунта Google.',
        );
    } catch (failure) {
      setError(calendarError(failure));
    } finally {
      setBusy(false);
    }
  }

  const refresh = () => {
    setError('');
    setRevision((value) => value + 1);
    void check();
  };
  const loadSelection = () => request!<Selection>({ action: 'calendars' });
  async function saveSelection(connectionId: string, ids: string[]) {
    await request!({ action: 'selection', connectionId, ids });
    setRevision((value) => value + 1);
  }

  return {
    signedIn: Boolean(request),
    availability,
    status,
    pending,
    busy,
    error,
    revision,
    request,
    start,
    openConsent,
    disconnect,
    refresh,
    loadSelection,
    saveSelection,
  };
}

export const GoogleCalendar = createContext<ReturnType<
  typeof useGoogleConnection
> | null>(null);

export function useCalendarMonth(date: string) {
  const connection = useContext(GoogleCalendar);
  const { request, revision } = connection ?? {};
  const connectionId = connection?.status.connectionId;
  const month = date.slice(0, 7);
  const [result, setResult] = useState<{
    month: string;
    connectionId: string;
    revision?: number;
    events: CalendarEvent[];
    error: string;
    needsReconnect: boolean;
  }>();
  useEffect(() => {
    if (!request || !connectionId) return;
    let controller: AbortController | undefined;
    let lastLoad = 0;
    const calendarRequest = request;
    const activeConnectionId = connectionId;
    const { min, max } = monthRange(month);
    async function load() {
      if (controller && !controller.signal.aborted) return;
      const current = new AbortController();
      controller = current;
      lastLoad = Date.now();
      try {
        const reply = await calendarRequest<{ events: GoogleEvent[] }>(
          { action: 'events', min, max },
          current.signal,
        );
        if (!current.signal.aborted)
          setResult({
            month,
            connectionId: activeConnectionId,
            revision,
            events: arrangeEvents(reply.events, month),
            error: '',
            needsReconnect: false,
          });
      } catch (failure) {
        if (!current.signal.aborted)
          setResult({
            month,
            connectionId: activeConnectionId,
            revision,
            events: [],
            error: calendarError(failure),
            needsReconnect:
              failure instanceof Error && failure.message === 'reconnect',
          });
      } finally {
        if (controller === current) controller = undefined;
      }
    }
    const retry = () => {
      if (Date.now() - lastLoad > 30000) void load();
    };
    void load();
    const interval = setInterval(() => {
      void load();
    }, 300000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') retry();
    });
    if (Platform.OS === 'web') window.addEventListener('focus', retry);
    return () => {
      controller?.abort();
      clearInterval(interval);
      subscription.remove();
      if (Platform.OS === 'web') window.removeEventListener('focus', retry);
    };
  }, [connectionId, month, request, revision]);

  const active =
    result?.month === month &&
    result.connectionId === connectionId &&
    result.revision === revision
      ? result
      : undefined;
  return {
    connection,
    events: active?.events ?? [],
    error: active?.error ?? '',
    needsReconnect: Boolean(active?.needsReconnect),
    loading: Boolean(connectionId && !active),
  };
}
