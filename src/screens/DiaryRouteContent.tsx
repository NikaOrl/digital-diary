import type { ReactNode } from 'react';
import { Text } from 'react-native';

import type { Diary } from '../../diary';
import type { useCalendarMonth } from '../data/googleCalendar';
import type { UpdateDiary } from '../data/types';
import { BackupCard } from '../features/BackupCard';
import { Calendar } from '../features/Calendar';
import { CalendarSettings } from '../features/CalendarSettings';
import { Content } from '../features/Content';
import { Habits } from '../features/Habits';
import { Health } from '../features/Health';
import { Language } from '../features/Language';
import { Rewards } from '../features/Rewards';
import { TaskList } from '../features/TaskList';
import { Today } from '../features/Today';
import { Trackers } from '../features/trackers/Trackers';
import { ChatGPTSettings } from '../features/voice/ChatGPTSettings';
import { useDiaryRouter } from '../navigation/DiaryRouter';
import { styles } from '../ui/styles';
import { SectionsMenu } from './DiaryNavigation';

type DiaryRouteContentProps = {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  now: number;
  wide: boolean;
  ready: boolean;
  error: string;
  account?: ReactNode;
  timerBusy: boolean;
  openTimer: (taskId: string) => void;
  calendar: ReturnType<typeof useCalendarMonth>;
  startPlan: { failed: boolean; retry: () => void };
};

export function DiaryRouteContent({
  data,
  setData,
  today,
  now,
  wide,
  ready,
  error,
  account,
  timerBusy,
  openTimer,
  calendar,
  startPlan,
}: DiaryRouteContentProps) {
  const { destination, navigate } = useDiaryRouter();
  const dayProps = { data, setData, today };

  function page() {
    if (destination === 'account') {
      return (
        <>
          {account}
          <CalendarSettings today={today} />
          <ChatGPTSettings />
          {ready && (
            <BackupCard
              data={data}
              replace={(replacement) => setData(() => replacement)}
            />
          )}
        </>
      );
    }
    if (!ready) {
      return error ? null : <Text style={styles.muted}>Открываю дневник…</Text>;
    }

    switch (destination) {
      case 'today':
        return (
          <Today
            {...dayProps}
            now={now}
            wide={wide}
            openTrackers={() => navigate('trackers')}
            openHabits={() => navigate('habits')}
            timerBusy={timerBusy}
            openTimer={openTimer}
            calendar={calendar}
            startPlan={startPlan}
            openTasks={() => navigate('tasks')}
            openRewards={() => navigate('rewards')}
          />
        );
      case 'tasks':
        return <TaskList {...dayProps} />;
      case 'calendar':
        return <Calendar {...dayProps} openToday={() => navigate('today')} />;
      case 'trackers':
        return <Trackers {...dayProps} />;
      case 'habits':
        return <Habits {...dayProps} />;
      case 'dutch':
      case 'english':
        return (
          <Language
            {...dayProps}
            key={destination}
            language={destination}
            now={now}
          />
        );
      case 'content':
        return (
          <Content {...dayProps} timerBusy={timerBusy} openTimer={openTimer} />
        );
      case 'health':
        return <Health {...dayProps} now={now} />;
      case 'rewards':
        return <Rewards data={data} today={today} />;
      case 'sections':
        return <SectionsMenu navigate={navigate} />;
    }
  }

  return (
    <>
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {page()}
    </>
  );
}
