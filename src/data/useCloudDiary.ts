import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { decode, id, initial } from '../../diary';
import { rebaseHouseholdLists } from './rebaseHouseholdLists';
import type { CloudSession, PendingChange, Snapshot } from './supabase';
import type { UpdateDiary } from './types';

type Cache = { snapshot: Snapshot; changes: PendingChange[] };
const empty: Cache = { snapshot: { data: initial, revision: 0 }, changes: [] };

function decodeCache(raw: string): Cache {
  const stored = JSON.parse(raw) as Cache;
  return {
    snapshot: {
      revision: stored.snapshot.revision,
      data: decode(JSON.stringify(stored.snapshot.data)),
    },
    changes: stored.changes.map((change) => ({
      id: change.id,
      data: decode(JSON.stringify(change.data)),
    })),
  };
}

function latest(cache: Cache) {
  return cache.changes[cache.changes.length - 1]?.data ?? cache.snapshot.data;
}

export function useCloudDiary(session: CloudSession) {
  const storageKey = `digital-diary:cloud:v1:${session.ownerId}`;
  const [initialized, setInitialized] = useState(false);
  const [cache, setCache] = useState(empty);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [conflict, setConflict] = useState<Snapshot | null>(null);
  const current = useRef(empty);
  const writes = useRef(Promise.resolve());
  const syncing = useRef(false);
  const persisted = useRef(empty);
  const inFlight = useRef<string | undefined>(undefined);
  const mounted = useRef(false);

  const store = useCallback(
    (next: Cache) => {
      current.current = next;
      setCache(next);
      writes.current = writes.current
        .catch(() => {})
        .then(async () => {
          await AsyncStorage.setItem(storageKey, JSON.stringify(next));
          persisted.current = next;
          if (mounted.current) setStorageError('');
        });
      void writes.current.catch(() => {
        if (mounted.current)
          setStorageError('Не удалось сохранить изменения на устройстве.');
      });
    },
    [storageKey],
  );

  useEffect(() => {
    mounted.current = true;
    let active = true;
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!active || !raw) return;
        current.current = decodeCache(raw);
        persisted.current = current.current;
        inFlight.current = current.current.changes[0]?.id;
        setCache(current.current);
        setReady(true);
      })
      .catch(() => {
        if (active) setError('Не удалось прочитать локальную копию аккаунта.');
      })
      .finally(() => {
        if (active) setInitialized(true);
      });
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [storageKey]);

  const sync = useCallback(
    async (shouldPull: boolean) => {
      if (!initialized || syncing.current || conflict) return;
      syncing.current = true;
      let pull = shouldPull;
      let rebased = false;
      try {
        await writes.current.catch(() => {
          if (persisted.current !== current.current) store(current.current);
          return writes.current;
        });
        while (mounted.current) {
          const before = current.current;
          const { snapshot, changes } = before;
          const [change] = changes;
          if (!change) {
            if (!pull) break;
            pull = false;
            const remote = await session.load();
            if (!mounted.current) return;
            // Keep edits made while the server response was in flight.
            if (
              current.current === before &&
              remote.revision !== snapshot.revision
            )
              store({ snapshot: remote, changes: [] });
            setReady(true);
            continue;
          }

          inFlight.current = change.id;
          await writes.current;
          const saved = await session.save(snapshot.revision, change);
          if (!mounted.current) return;
          if (!saved) {
            const remote = await session.load();
            if (!mounted.current) return;
            const draft = rebaseHouseholdLists(
              snapshot.data,
              latest(current.current),
              remote.data,
            );
            if (draft && !rebased) {
              rebased = true;
              inFlight.current = undefined;
              store({ snapshot: remote, changes: [{ id: id(), data: draft }] });
              continue;
            }
            setConflict(remote);
            break;
          }
          store({
            snapshot: { revision: snapshot.revision + 1, data: change.data },
            changes: current.current.changes.slice(1),
          });
          inFlight.current = undefined;
          pull = false;
          setReady(true);
        }
        if (mounted.current) setError('');
      } catch {
        if (mounted.current) {
          setError(
            'Нет связи с облаком или сессия истекла. Изменения ожидают синхронизации.',
          );
        }
      } finally {
        syncing.current = false;
      }
    },
    [conflict, initialized, session, store],
  );

  useEffect(() => {
    void sync(true);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync(true);
    });
    const reconnect = () => {
      void sync(true);
    };
    if (Platform.OS === 'web') window.addEventListener('online', reconnect);
    return () => {
      subscription.remove();
      if (Platform.OS === 'web')
        window.removeEventListener('online', reconnect);
    };
  }, [sync]);

  const refresh = useCallback(() => sync(true), [sync]);

  const pendingId = cache.changes[0]?.id;
  useEffect(() => {
    if (!pendingId || conflict || !initialized) return;
    const save = () => {
      void sync(false);
    };
    const next = setTimeout(save, 250);
    const retry = setInterval(save, 10000);
    return () => {
      clearTimeout(next);
      clearInterval(retry);
    };
  }, [conflict, initialized, pendingId, sync]);

  const setData = useCallback<UpdateDiary>(
    (update) => {
      if (conflict) return;
      const previous = latest(current.current);
      const data = update(previous);
      if (previous === data) return;
      const { snapshot, changes } = current.current;
      const sending =
        changes[0]?.id === inFlight.current ? changes.slice(0, 1) : [];
      store({ snapshot, changes: [...sending, { id: id(), data }] });
    },
    [conflict, store],
  );

  function resolveConflict(keepDraft: boolean) {
    if (!conflict) return;
    inFlight.current = undefined;
    store({
      snapshot: conflict,
      changes: keepDraft ? [{ id: id(), data: latest(current.current) }] : [],
    });
    setConflict(null);
  }

  return {
    data: latest(cache),
    draft: conflict ? latest(cache) : undefined,
    ready,
    error: storageError || error,
    setData,
    pending: cache.changes.length > 0,
    emptyCloud:
      ready && cache.snapshot.revision === 0 && cache.changes.length === 0,
    resolveConflict,
    refresh,
    flush: () => writes.current,
  };
}
