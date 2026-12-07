import { useEffect, useState } from 'react';

import {
  localChatError,
  type LocalSession,
  readLocalSession,
  supportsLocalChatGPT,
} from './localChatGPT.web';

export function useLocalChatSession(enabled: boolean) {
  const supported = supportsLocalChatGPT();
  const [session, setSession] = useState<LocalSession>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const connected = session?.status === 'connected' && session.sharing;

  useEffect(() => {
    if (!enabled || !supported) return;
    const controller = new AbortController();
    void readLocalSession(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setSession(next);
          setError('');
        }
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          setSession(undefined);
          setError(localChatError(failure));
        }
      });
    return () => controller.abort();
  }, [enabled, retry, supported]);

  function reload() {
    setError('');
    setRetry((count) => count + 1);
  }

  return { supported, session, setSession, error, connected, reload };
}
