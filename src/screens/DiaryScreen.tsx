import { type ReactNode, useEffect } from 'react';
import { useWindowDimensions } from 'react-native';

import {
  defaultDailyFocusMinutes,
  type Diary,
  diaryDateKey,
} from '../../diary';
import { prepareFocusSignal } from '../data/focusSignal';
import {
  GoogleCalendar,
  useCalendarMonth,
  useGoogleConnection,
} from '../data/googleCalendar';
import type { CloudSession } from '../data/supabase';
import type { UpdateDiary } from '../data/types';
import { useClock } from '../data/useClock';
import { Household, useHousehold } from '../data/useHousehold';
import { useStartDayPlan } from '../data/useStartDayPlan';
import { prepareDiaryAssistant } from '../features/voice/prepareDiaryAssistant';
import { VoiceMessage } from '../features/voice/VoiceMessage';
import { useDiaryRouter } from '../navigation/DiaryRouter';
import { focusPlanTasks, remainingTaskFocus } from '../planning/focusPlan';
import {
  diaryLists,
  isListArchived,
  isShoppingList,
} from '../planning/taskLists';
import { DiaryLayout } from './DiaryLayout';
import { DiaryRouteContent } from './DiaryRouteContent';

const dateFormat = new Intl.DateTimeFormat('ru', { dateStyle: 'full' });
type DiaryScreenProps = {
  data: Diary;
  ready: boolean;
  error: string;
  setData: UpdateDiary;
  account?: ReactNode;
  session?: CloudSession;
  refresh?: () => Promise<void>;
  pending?: boolean;
  status?: string;
};

export function DiaryScreen(props: DiaryScreenProps) {
  const connection = useGoogleConnection(props.session);
  return (
    <GoogleCalendar.Provider value={connection}>
      <DiaryWorkspace {...props} connection={connection} />
    </GoogleCalendar.Provider>
  );
}

function DiaryWorkspace({
  data,
  ready,
  error,
  setData,
  account,
  session,
  refresh,
  connection,
  pending = false,
  status = 'На этом устройстве',
}: DiaryScreenProps & { connection: ReturnType<typeof useGoogleConnection> }) {
  const { width } = useWindowDimensions();
  const wide = width >= 920;
  const { destination, navigate, taskRoute } = useDiaryRouter();
  const now = useClock(ready ? data.timer : null, setData);
  const today = diaryDateKey(new Date(now));
  const voiceList =
    destination === 'tasks' && taskRoute.view !== 'assigned'
      ? diaryLists(data).find(
          (list) =>
            list.id === taskRoute.listId &&
            !isListArchived(list, today) &&
            !isShoppingList(data, list),
        )
      : undefined;
  const calendar = useCalendarMonth(today);
  const household = useHousehold(session, today);
  const refreshHousehold = household.refresh;
  useEffect(() => {
    if (destination === 'tasks' || destination === 'today') {
      void refresh?.();
      void refreshHousehold();
    }
  }, [destination, refresh, refreshHousehold]);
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
    prepareFocusSignal();
    const at = Date.now();
    const date = diaryDateKey(new Date(at));
    setData((current) => {
      if (current.timer !== null || current.timerRemaining) return current;
      const task = focusPlanTasks(current, date).find(
        (item) => item.id === taskId,
      );
      if (!task) return current;
      const minutes =
        remainingTaskFocus(current, task, date) || defaultDailyFocusMinutes;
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
  const assistant = prepareDiaryAssistant({
    data,
    today,
    calendar,
    google: connection,
    household,
    setData,
    timerBusy,
    openTimer,
  });

  return (
    <Household.Provider value={household}>
      <DiaryLayout
        canUpdate={ready && !pending && !error}
        headerActions={
          ready && (
            <VoiceMessage
              {...assistant}
              defaultListName={voiceList?.title}
              iconOnly={!wide}
            />
          )
        }
        wide={wide}
        ready={ready}
        status={status}
        showAccount={!!account}
        signedIn={!!session}
        todaySubtitle={dateFormat.format(new Date(`${today}T12:00:00`))}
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
          calendar={calendar}
          startPlan={startPlan}
        />
      </DiaryLayout>
    </Household.Provider>
  );
}
