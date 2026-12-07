import { Platform } from 'react-native';

export function tabSessionStorage(projectUrl: string | undefined) {
  const key = `digital-diary:auth:v1:${projectUrl}`;
  function storage() {
    if (Platform.OS !== 'web' || !projectUrl || typeof window === 'undefined')
      return undefined;
    return window.sessionStorage;
  }

  return {
    read(): string | null {
      try {
        return storage()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    write(token: string) {
      try {
        storage()?.setItem(key, token);
      } catch {
        /* This browser can still use the in-memory session. */
      }
    },
    clear() {
      try {
        storage()?.removeItem(key);
      } catch {
        /* Storage may be unavailable in this browser. */
      }
    },
  };
}
