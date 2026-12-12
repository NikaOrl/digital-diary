import { useContext } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';

import {
  balance,
  type Diary,
  habitsOn,
  streak,
  taskDoneForDay,
  toggleHabitDate,
  wordOfDay,
} from '../../diary';
import { useCalendarMonth } from '../data/googleCalendar';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import { createInboxTask, tasksForDay } from '../planning/dayPlan';
import { startDayCandidates, startDayComplete } from '../planning/startDay';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { HabitBadge } from '../ui/HabitBadge';
import { styles } from '../ui/styles';
import { type Widget, WidgetGrid } from '../ui/WidgetGrid';
import { CalendarSchedule } from './CalendarSchedule';
import { DailyProgress } from './DailyProgress';
import { FocusCard } from './FocusCard';
import { DayPlanWidget } from './today/DayPlanWidget';
import { StartDayWidget } from './today/StartDayWidget';

export function Today({
  data,
  setData,
  now,
  today,
  wide,
  openHabits,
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
        <Card title="План на сегодня" style={styles.dashboardCard}>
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
        </Card>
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
        <Card title="Слово дня" journal style={styles.dashboardCard}>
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
        </Card>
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
        <Card title="Привычки сегодня" style={styles.dashboardCard}>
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
            <View key={habit.id} style={styles.habitRow}>
              <HabitBadge icon={habit.icon} />
              <View style={styles.habitDetails}>
                <Text style={styles.taskTitle}>{habit.title}</Text>
                {!!habit.anchor && (
                  <Text style={styles.muted}>{habit.anchor}</Text>
                )}
                <Text style={styles.muted}>
                  Серия · {streak(habit.dates, today, data.restDays)} дн.
                </Text>
              </View>
              <Checkbox
                label={habit.title}
                checked={habit.dates.includes(today)}
                onToggle={() =>
                  setData((current) =>
                    toggleHabitDate(current, habit.id, today),
                  )
                }
              />
            </View>
          ))}
        </Card>
      ),
    },
  ];

  if (startSteps === 3) widgets.push(startWidget);
  else widgets.unshift(startWidget);

  return (
    <>
      <DailyProgress
        completed={completed}
        total={tasks.length}
        points={points}
        openRewards={openRewards}
        wide={wide}
        addTask={async (title, requestId) => {
          const task = createInboxTask(title, today, undefined, requestId);
          if (!task.title) return;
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
        }}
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
