import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';

import {
  dateKey,
  type Diary,
  taskCompletion,
  taskTimerMinutes,
} from '../../diary';
import { GoogleCalendar, useGoogleConnection } from '../data/googleCalendar';
import type { CloudSession } from '../data/supabase';
import type { UpdateDiary } from '../data/types';
import { useClock } from '../data/useClock';
import { Household, useHousehold } from '../data/useHousehold';
import { useStartDayPlan } from '../data/useStartDayPlan';
import { useDiaryRouter } from '../navigation/DiaryRouter';
import { DiaryLayout } from './DiaryLayout';
import { DiaryRouteContent } from './DiaryRouteContent';

const dateFormat = new Intl.DateTimeFormat('ru', { dateStyle: 'full' });

export function DiaryScreen({
  data,
  ready,
  error,
  setData,
  account,
  session,
  status = 'На этом устройстве',
}: { data: Diary; ready: boolean; error: string; setData: UpdateDiary } & {
  account?: ReactNode;
  session?: CloudSession;
  status?: string;
}) {
  const { width } = useWindowDimensions();
  const wide = width >= 920;
  const { navigate } = useDiaryRouter();
  const now = useClock(ready ? data.timer : null, setData);
  const today = dateKey(new Date(now));
  const connection = useGoogleConnection(session);
  const household = useHousehold(session);
  const startPlan = useStartDayPlan(
    data,
    setData,
    today,
    ready,
    household,
    session,
  );
  const timerBusy = data.timer !== null || Boolean(data.timerRemaining);
  function openTimer(taskId: string) {
    if (timerBusy) return;
    const at = Date.now();
    const date = dateKey(new Date(at));
    setData((current) => {
      if (current.timer !== null || current.timerRemaining) return current;
      const task = current.tasks.find((item) => item.id === taskId);
      if (!task || task.transferredTo) return current;
      const completion = taskCompletion(task);
      if (completion.kind !== 'focus') return current;
      const remaining =
        completion.minutes - taskTimerMinutes(current, taskId, date);
      const minutes = remaining > 0 ? remaining : completion.minutes;
      return {
        ...current,
        timer: at + minutes * 60_000,
        timerMinutes: minutes,
        timerTaskId: taskId,
        timerDate: date,
        focusCategory: task.source?.kind === 'content' ? 'content' : 'personal',
      };
    });
    navigate('today');
  }
  const hour = new Date(now).getHours();
  const greeting =
    hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';

  return (
    <Household.Provider value={household}>
      <GoogleCalendar.Provider value={connection}>
        <DiaryLayout
          wide={wide}
          ready={ready}
          status={status}
          showAccount={!!account}
          signedIn={!!session}
          todaySubtitle={`${greeting} · ${dateFormat.format(now)}`}
        >
          <DiaryRouteContent
            data={data}
            setData={setData}
            today={today}
            now={now}
            wide={wide}
            ready={ready}
            error={error}
            account={account}
            timerBusy={timerBusy}
            openTimer={openTimer}
            startPlan={startPlan}
          />
        </DiaryLayout>
      </GoogleCalendar.Provider>
    </Household.Provider>
  );
}
