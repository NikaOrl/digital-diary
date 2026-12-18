import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { saveFocusTimer } from '../planning/focusPlan';
import { playFocusSignal } from './focusSignal';
import type { UpdateDiary } from './types';

export function useClock(timer: number | null, updateDiary: UpdateDiary) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const interval = setInterval(update, 1000);
    const subscription = AppState.addEventListener('change', update);
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);

  const expired = timer !== null && timer <= now;
  const sounded = useRef<number | null>(null);
  useEffect(() => {
    if (!expired || timer === null) return;
    if (sounded.current !== timer) {
      sounded.current = timer;
      playFocusSignal();
    }
    updateDiary((current) =>
      current.timer === timer
        ? saveFocusTimer(current, current.timerMinutes ?? 25, timer)
        : current,
    );
  }, [expired, timer, updateDiary]);

  return now;
}
