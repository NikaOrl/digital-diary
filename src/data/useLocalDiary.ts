import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import { decode, initial } from '../../diary';
import type { UpdateDiary } from './types';

export const localDiaryKey = 'digital-diary:v1';

export function useLocalDiary() {
  const [data, renderData] = useState(initial);
  // Match useCloudDiary: run updates synchronously so validation errors reach the dialog.
  const current = useRef(initial);
  const setData = useCallback<UpdateDiary>((update) => {
    const next = update(current.current);
    current.current = next;
    renderData(next);
  }, []);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const saveQueue = useRef(Promise.resolve());

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(localDiaryKey)
      .then((raw) => {
        if (!mounted) return;
        if (raw !== null) setData(() => decode(raw));
        setReady(true);
      })
      .catch(() => {
        if (mounted)
          setError('Дневник не загрузился. Открой приложение заново.');
      });
    return () => {
      mounted = false;
    };
  }, [setData]);

  useEffect(() => {
    if (!ready) return;
    const snapshot = JSON.stringify(data);
    saveQueue.current = saveQueue.current
      .then(() => AsyncStorage.setItem(localDiaryKey, snapshot))
      .then(() => setError(''))
      .catch(() => setError('Запись не сохранилась на устройстве.'));
  }, [data, ready]);

  return { data, ready, error, setData };
}
