import { type ReactNode, useEffect } from 'react';
import {
  Pressable,
  StatusBar,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { dateKey, type Diary } from '../../diary';
import { fillContentPlan } from '../data/content';
import { GoogleCalendar, useGoogleConnection } from '../data/googleCalendar';
import type { CloudSession } from '../data/supabase';
import type { UpdateDiary } from '../data/types';
import { useClock } from '../data/useClock';
import { BackupCard } from '../features/BackupCard';
import { Content } from '../features/Content';
import { French } from '../features/French';
import { Habits } from '../features/Habits';
import { Health } from '../features/Health';
import { Past } from '../features/Past';
import { Rewards } from '../features/Rewards';
import { TaskList } from '../features/TaskList';
import { Today } from '../features/Today';
import { useDiaryRouter } from '../navigation/DiaryRouter';
import { SectionScrollView } from '../navigation/SectionScrollView';
import { SectionHeader } from '../ui/SectionHeader';
import { styles } from '../ui/styles';
import { DiaryNavigation, SectionsMenu } from './DiaryNavigation';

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
  const { destination: active, navigate } = useDiaryRouter();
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
            focusCategory: 'Контент',
          },
    );
    navigate('Сегодня');
  }
  const navigation = (
    <DiaryNavigation
      wide={wide}
      current={active}
      navigate={navigate}
      status={status}
      showAccount={!!account}
      signedIn={!!session}
    />
  );

  return (
    <GoogleCalendar.Provider value={connection}>
      <SafeAreaView style={styles.shell}>
        <StatusBar barStyle="dark-content" />
        <View style={[styles.workspace, wide && styles.desktopWorkspace]}>
          {wide && navigation}
          <SectionScrollView
            key={active}
            destination={active}
            ready={ready}
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.content,
              wide && styles.desktopContent,
            ]}
          >
            {!wide && (
              <View style={styles.mobileHeader}>
                <Text style={styles.brand}>Тихий день</Text>
                {account ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Облачный аккаунт"
                    onPress={() => navigate('Данные')}
                    style={styles.syncBadge}
                  >
                    <Text style={styles.sideNavLabel}>
                      {session ? '☁ Аккаунт' : '☁ Войти'}
                    </Text>
                  </Pressable>
                ) : (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={styles.syncBadge}
                  >
                    {status}
                  </Text>
                )}
              </View>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}
            {!ready && !error && <Text>Открываю дневник…</Text>}
            {ready && active === 'Сегодня' && (
              <Today
                data={data}
                setData={setData}
                now={now}
                today={today}
                wide={width >= 920}
                openHabits={() => navigate('Привычки')}
                timerBusy={timerBusy}
                openTimer={openTimer}
                openTasks={() => navigate('Список дел')}
                openPast={() => navigate('Прошлое')}
              />
            )}
            {ready && active === 'Список дел' && (
              <TaskList today={today} data={data} setData={setData} />
            )}
            {ready && active === 'Прошлое' && (
              <Past
                today={today}
                data={data}
                setData={setData}
                openToday={() => navigate('Сегодня')}
              />
            )}
            {ready && active === 'Привычки' && (
              <Habits today={today} data={data} setData={setData} />
            )}
            {ready &&
              (active === 'Нидерландский' || active === 'Английский') && (
                <French
                  key={active}
                  language={active}
                  today={today}
                  now={now}
                  data={data}
                  setData={setData}
                />
              )}
            {ready && active === 'Контент' && (
              <Content
                today={today}
                data={data}
                setData={setData}
                timerBusy={timerBusy}
                openTimer={openTimer}
              />
            )}
            {ready && active === 'Здоровье' && (
              <Health today={today} now={now} data={data} setData={setData} />
            )}
            {ready && active === 'Разделы' && (
              <SectionsMenu navigate={navigate} />
            )}
            {active === 'Данные' && (
              <>
                <SectionHeader
                  title="Аккаунт и данные"
                  subtitle="Синхронизация и резервная копия дневника"
                />
                {account}
                {ready && (
                  <BackupCard
                    data={data}
                    replace={(replacement) => setData(() => replacement)}
                  />
                )}
              </>
            )}
            {ready && active === 'Награды' && (
              <Rewards today={today} data={data} />
            )}
          </SectionScrollView>
        </View>
        {!wide && navigation}
      </SafeAreaView>
    </GoogleCalendar.Provider>
  );
}
