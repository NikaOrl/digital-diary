import { type ReactNode, useEffect } from 'react';
import { useWindowDimensions } from 'react-native';

import { dateKey, type Diary } from '../../diary';
import { fillContentPlan } from '../data/content';
import { GoogleCalendar, useGoogleConnection } from '../data/googleCalendar';
import type { CloudSession } from '../data/supabase';
import type { UpdateDiary } from '../data/types';
import { useClock } from '../data/useClock';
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
  useEffect(() => {
    if (ready && fillContentPlan(data, today) !== data)
      setData((current) => fillContentPlan(current, today));
  }, [data, ready, today, setData]);
  const timerBusy = data.timer !== null || Boolean(data.timerRemaining);
  function openTimer(taskId: string) {
    if (timerBusy) return;
    setData((current) =>
      current.timer !== null || current.timerRemaining
        ? current
        : {
            ...current,
            timer: Date.now() + 25 * 60 * 1000,
            timerMinutes: 25,
            timerTaskId: taskId,
            focusCategory: 'content',
          },
    );
    navigate('today');
  }
  const hour = new Date(now).getHours();
  const greeting =
    hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';

  return (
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
        />
      </DiaryLayout>
    </GoogleCalendar.Provider>
  );
}
