import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dateKey, logFocus } from '../../diary';
import { focusReference } from './focusReference';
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
  useEffect(() => {
    if (!expired) return;
    updateDiary((current) => {
      if (current.timer !== timer || timer === null) return current;
      const key = current.timerDate ?? dateKey(new Date(timer));
      const taskId = current.timerTaskId;
      const task = current.tasks.find((item) => item.id === taskId);
      return {
        ...logFocus(current, {
          id: `timer:${timer}`,
          date: key,
          minutes: current.timerMinutes ?? 25,
          category: current.focusCategory ?? 'personal',
          taskId: taskId ? focusReference(taskId, task) : undefined,
          source: 'timer',
        }),
        timer: null,
        timerTaskId: undefined,
        timerDate: undefined,
        timerRemaining: undefined,
      };
    });
  }, [expired, timer, updateDiary]);

  return now;
}
