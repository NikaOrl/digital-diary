import { useContext } from 'react';
import { Text, useWindowDimensions } from 'react-native';

import {
  balance,
  type Diary,
  habitsOn,
  shift,
  taskDoneForDay,
  toggleHabitDate,
  wordOfDay,
} from '../../diary';
import { useCalendarMonth } from '../data/googleCalendar';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import { createInboxTask, tasksForDay } from '../planning/dayPlan';
import { startDayCandidates, startDayComplete } from '../planning/startDay';
import {
  type PrepareVoiceAction,
  prepareVoiceChange,
} from '../planning/voiceActions';
import { Checkbox } from '../ui/Checkbox';
import { Button } from '../ui/components';
import { DashboardCard } from '../ui/DashboardCard';
import { HabitRow } from '../ui/HabitRow';
import { styles } from '../ui/styles';
import { type Widget, WidgetGrid } from '../ui/WidgetGrid';
import { CalendarSchedule } from './CalendarSchedule';
import { DailyProgress } from './DailyProgress';
import { FocusCard } from './FocusCard';
import { DayPlanWidget } from './today/DayPlanWidget';
import { StartDayWidget } from './today/StartDayWidget';
import { EndDayWidget } from './trackers/EndDayWidget';

export function Today({
  data,
  setData,
  now,
  today,
  wide,
  openHabits,
  openTrackers,
  openTasks,
  openRewards,
  openTimer,
  timerBusy,
  startPlan,
}: {
  data: Diary;
  setData: UpdateDiary;
  now: number;
  today: string;
  wide: boolean;
  openTrackers: () => void;
  openHabits: () => void;
  openTasks: () => void;
  openRewards: () => void;
  openTimer: (taskId: string) => void;
  timerBusy: boolean;
  startPlan: { failed: boolean; retry: () => void };
}) {
  const household = useContext(Household);
  const { width } = useWindowDimensions();
  const columns = width >= 1200 ? 3 : width >= 640 ? 2 : 1;
  const calendar = useCalendarMonth(today);
  const habits = habitsOn(data, today);
  const day = data.days[today] ?? {};
  const planGenerated = Boolean(day.planGenerated);
  const tasks = planGenerated ? tasksForDay(data, today) : [];
  const candidates = startDayCandidates(
    data,
    today,
    household?.tasks ?? [],
    household?.session?.ownerId,
    household?.assignedRecurring,
    household?.recurringClaims,
  );
  const main =
    tasks.find((task) => task.id === day.mainTaskId) ??
    candidates.find((task) => task.id === day.mainTaskId);
  const starting = !planGenerated && startDayComplete(data, today);
  const startSteps =
    Number(day.energy !== undefined) +
    Number(day.mood !== undefined) +
    Number(Boolean(main));
  const completed = tasks.filter((task) =>
    taskDoneForDay(data, task, today),
  ).length;
  const points = balance(data);
  const dailyWord = wordOfDay(
    [
      ...(data.languages?.dutch?.words ?? []),
      ...(data.languages?.english?.words ?? []),
    ],
    today,
  );

  const startWidget: Widget = {
    id: 'start-day',
    content: (
      <StartDayWidget
        setData={setData}
        date={today}
        day={day}
        candidates={candidates}
        main={main}
        starting={starting}
        steps={startSteps}
        openTasks={openTasks}
      />
    ),
  };
  const widgets: Widget[] = [
    {
      id: 'day-plan',
      content: !planGenerated ? (
        <DashboardCard title="План на сегодня">
          <Text style={styles.muted}>
            {startPlan.failed && starting
              ? 'Не удалось собрать план. Попробуй ещё раз.'
              : starting
                ? 'Собираю план на сегодня…'
                : 'Сначала заполни «Старт дня».'}
          </Text>
          {startPlan.failed && starting && (
            <Button label="Повторить" onPress={startPlan.retry} />
          )}
        </DashboardCard>
      ) : (
        <DayPlanWidget
          data={data}
          energy={day.energy}
          tasks={tasks}
          mainId={main?.id}
          setData={setData}
          today={today}
          openTasks={openTasks}
          openTimer={openTimer}
          timerBusy={timerBusy}
        />
      ),
    },
    {
      id: 'schedule',
      content: (
        <CalendarSchedule calendar={calendar} date={today} mode="today" />
      ),
    },
    {
      id: 'word-of-day',
      content: (
        <DashboardCard title="Слово дня">
          {dailyWord ? (
            <>
              <Text style={styles.heading}>
                {dailyWord.emoji} {dailyWord.term}
              </Text>
              <Text style={styles.muted}>{dailyWord.translation}</Text>
            </>
          ) : (
            <Text style={styles.smallLabel}>
              Добавь слова в словарь, чтобы здесь появилось первое.
            </Text>
          )}
        </DashboardCard>
      ),
    },
    {
      id: 'focus',
      content: (
        <FocusCard data={data} setData={setData} now={now} today={today} />
      ),
    },
    {
      id: 'habits',
      content: (
        <DashboardCard title="Привычки сегодня">
          {!habits.length && (
            <Button label="Добавить привычку" onPress={openHabits} />
          )}
          {habits.length > 0 && (
            <Text style={styles.muted}>
              Отмечено{' '}
              {habits.filter((habit) => habit.dates.includes(today)).length} из{' '}
              {habits.length}
            </Text>
          )}
          {habits.map((habit) => (
            <HabitRow
              key={habit.id}
              habit={habit}
              actions={
                <Checkbox
                  label={habit.title}
                  checked={habit.dates.includes(today)}
                  onToggle={() =>
                    setData((current) =>
                      toggleHabitDate(current, habit.id, today),
                    )
                  }
                />
              }
            />
          ))}
        </DashboardCard>
      ),
    },
  ];

  const endWidget: Widget = {
    id: 'end-day',
    content: (
      <EndDayWidget
        data={data}
        setData={setData}
        today={today}
        openTrackers={openTrackers}
      />
    ),
  };
  const trackers = data.trackers ?? [];
  const completedTrackers = trackers.filter(
    (tracker) => tracker.entries[today],
  ).length;
  const endPending = completedTrackers < trackers.length;
  const yesterday = shift(today, -1);
  const yesterdayPending = trackers.some(
    (tracker) => !tracker.entries[yesterday],
  );
  const completedHabits = habits.filter((habit) =>
    habit.dates.includes(today),
  ).length;
  const completedRatings =
    Number(day.mood !== undefined) + Number(day.energy !== undefined);
  const evening = new Date(now).getHours() >= 19;

  if (endPending && !evening) widgets.push(endWidget);
  if (startSteps === 3) widgets.push(startWidget);
  else widgets.unshift(startWidget);
  if (endPending && evening) widgets.unshift(endWidget);
  else if (!endPending) widgets.push(endWidget);

  const prepareAction: PrepareVoiceAction = ({ type, targets }, requestId) => {
    if (type !== 'create_task') {
      const change = prepareVoiceChange(data, type, targets, today, requestId);
      return typeof change === 'string'
        ? change
        : {
            description: change.description,
            apply: () => setData(change.update),
          };
    }
    const title = targets[0];
    return {
      description: `Добавить в список «Дела» · ${title}`,
      apply: async () => {
        const task = createInboxTask(title, today, undefined, requestId);

        if (household?.session && household.members?.length) {
          await household.session.saveHouseholdTask({
            title: task.title,
            schedule: undefined,
            assignee: null,
            listId: 'inbox',
            autoPlan: true,
            originalId: requestId,
          });
          await household.refresh();
          return;
        }
        if (household?.session && (!household.members || household.error))
          throw new Error('Household status unavailable');
        setData((current) =>
          current.tasks.some((item) => item.id === requestId)
            ? current
            : { ...current, tasks: [...current.tasks, task] },
        );
      },
    };
  };

  return (
    <>
      {yesterdayPending && (
        <EndDayWidget
          key={yesterday}
          data={data}
          setData={setData}
          today={today}
          day={yesterday}
          openTrackers={openTrackers}
        />
      )}
      <DailyProgress
        completed={
          completed + completedHabits + completedRatings + completedTrackers
        }
        total={tasks.length + habits.length + 2 + trackers.length}
        points={points}
        openRewards={openRewards}
        wide={wide}
        prepareAction={prepareAction}
        context={[
          today,
          ...tasks.map(
            (task) =>
              `Дело: ${task.title}${taskDoneForDay(data, task, today) ? ' (выполнено)' : ''}`,
          ),
          ...calendar.events
            .filter((event) => event.date === today)
            .map((event) => `Событие: ${event.time} — ${event.title}`),
        ]
          .join('\n')
          .slice(0, 3000)}
      />
      <WidgetGrid widgets={widgets} columns={columns} />
    </>
  );
}
