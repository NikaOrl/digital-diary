import { type ReactNode, useEffect, useRef } from 'react';
import { useWindowDimensions } from 'react-native';

import {
  dateKey,
  type Diary,
  taskCompletion,
  taskTimerMinutes,
} from '../../diary';
import { fillContentPlan } from '../data/content';
import { GoogleCalendar, useGoogleConnection } from '../data/googleCalendar';
import { householdTaskId } from '../data/household';
import type { CloudSession } from '../data/supabase';
import type { UpdateDiary } from '../data/types';
import { useClock } from '../data/useClock';
import {
  Household,
  mergeHouseholdPlan,
  useHousehold,
} from '../data/useHousehold';
import { useDiaryRouter } from '../navigation/DiaryRouter';
import {
  dayLimit,
  fillTaskPlan,
  taskPlanCandidates,
  tasksForDay,
} from '../planning/dayPlan';
import { taskSchedule } from '../planning/taskLists';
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
  const lastClaim = useRef<string | undefined>(undefined);
  const memberCount = household.members?.length;
  useEffect(() => {
    if (!ready || (session && memberCount === undefined)) return;
    const fillPlan = (diary: Diary) =>
      fillTaskPlan(fillContentPlan(diary, today), today);
    if (!session || !memberCount) {
      if (fillPlan(data) !== data) setData(fillPlan);
      return;
    }
    const prepared = fillContentPlan(data, today);
    const capacity = Math.max(
      0,
      dayLimit -
        tasksForDay(prepared, today).filter((task) => !householdTaskId(task.id))
          .length,
    );
    const priorities = taskPlanCandidates(prepared, today)
      .slice(0, capacity)
      .map((task) => {
        const due = taskSchedule(prepared, task)?.date;
        return {
          due_on: due && due <= today ? due : null,
          created_on: task.createdOn ?? task.date,
        };
      });
    const key = JSON.stringify([today, capacity, priorities, household.tasks]);
    if (lastClaim.current === key) return;
    lastClaim.current = key;
    void session
      .claimHouseholdTasks(today, capacity, priorities)
      .then((rows) => {
        if (lastClaim.current !== key) return;
        setData((current) =>
          fillTaskPlan(
            mergeHouseholdPlan(fillContentPlan(current, today), rows, today),
            today,
          ),
        );
      })
      .catch(() => {
        if (lastClaim.current === key && fillPlan(data) !== data)
          setData(fillPlan);
      });
  }, [data, household.tasks, memberCount, ready, session, today, setData]);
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
          />
        </DiaryLayout>
      </GoogleCalendar.Provider>
    </Household.Provider>
  );
}
