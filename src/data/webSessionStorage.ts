import { Platform } from 'react-native';

type SavedSession = { id: string; token: string };

export function webSessionStorage(projectUrl: string | undefined) {
  const key = `digital-diary:auth:v2:${projectUrl}`;
  const legacyKey = `digital-diary:auth:v1:${projectUrl}`;
  const web =
    Platform.OS === 'web' && projectUrl && typeof window !== 'undefined';

  function write(session: SavedSession) {
    if (!web) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(session));
      window.sessionStorage.removeItem(legacyKey);
    } catch {
      /* This browser can still use the in-memory session. */
    }
  }

  return {
    read(): SavedSession | null {
      if (!web) return null;
      try {
        const raw = window.localStorage.getItem(key);
        if (raw) return JSON.parse(raw) as SavedSession;
        const token = window.sessionStorage.getItem(legacyKey);
        if (!token) return null;
        const session = { id: crypto.randomUUID(), token };
        write(session);
        return session;
      } catch {
        return null;
      }
    },
    write,
    clear() {
      if (!web) return;
      try {
        window.localStorage.removeItem(key);
        window.sessionStorage.removeItem(legacyKey);
      } catch {
        /* Storage may be unavailable in this browser. */
      }
    },
    async lock<T>(operation: () => Promise<T>): Promise<T> {
      return web && window.navigator.locks
        ? window.navigator.locks.request(key, operation)
        : operation();
    },
  };
}
