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
import { GoogleCalendar, useCalendarMonth } from '../data/googleCalendar';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import { createInboxTask, tasksForDay } from '../planning/dayPlan';
import { focusPlanTasks } from '../planning/focusPlan';
import { startDayCandidates, startDayComplete } from '../planning/startDay';
import { diaryLists } from '../planning/taskLists';
import {
  type PrepareVoiceAction,
  prepareVoiceChange,
} from '../planning/voiceActions';
import { uniqueVoiceMatch } from '../planning/voiceActions';
import { prepareVoiceCalendarAction } from '../planning/voiceCalendarActions';
import { prepareVoiceNote } from '../planning/voiceNotes';
import {
  matchSpokenTask,
  prepareVoiceReplacement,
} from '../planning/voicePlanReplacement';
import {
  isVoiceTaskCommand,
  prepareVoiceTask,
} from '../planning/voiceTaskActions';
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
  const google = useContext(GoogleCalendar);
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

  const prepareAction: PrepareVoiceAction = (action, requestId) => {
    const { type, targets } = action;
    const eventAction = prepareVoiceCalendarAction(
      action,
      calendar.events,
      google,
    );
    if (eventAction) return eventAction;
    if (type === 'replace_task_today')
      return prepareVoiceReplacement({
        targets,
        data,
        today,
        household,
        setData,
      });
    if (isVoiceTaskCommand(type))
      return prepareVoiceTask({
        type,
        targets,
        diary: data,
        today,
        household,
        setData,
      });
    if (type === 'start_timer') {
      const task = uniqueVoiceMatch(focusPlanTasks(data, today), targets[0]);
      if (!task || timerBusy)
        return 'Выбери дело с таймером из сегодняшнего плана и закончи текущий таймер.';
      return {
        description: `Начать фокус · ${task.title}`,
        apply: () => openTimer(task.id),
      };
    }
    if (type === 'pause_timer' || type === 'reset_timer') {
      if (!timerBusy || (type === 'pause_timer' && data.timer === null))
        return 'Сейчас нет запущенного таймера для этого действия.';
      return {
        description:
          type === 'pause_timer'
            ? 'Поставить таймер на паузу'
            : 'Сбросить таймер',
        apply: () =>
          setData((current) => {
            if (type === 'reset_timer')
              return {
                ...current,
                timer: null,
                timerRemaining: undefined,
                timerTaskId: undefined,
                timerDate: undefined,
              };
            const at = Date.now();
            return current.timer !== null && current.timer > at
              ? { ...current, timer: null, timerRemaining: current.timer - at }
              : current;
          }),
      };
    }
    if (type !== 'create_task' && type !== 'create_timer_task') {
      const change =
        prepareVoiceChange(
          data,
          type,
          targets,
          today,
          requestId,
          action.quantities,
        ) ?? prepareVoiceNote(data, type, targets, today, requestId);
      return typeof change === 'string'
        ? change
        : {
            description: change.description,
            apply: () =>
              setData((current) => {
                const next = change.update(current);
                return type === 'delete_list' && household?.members?.length
                  ? { ...next, tasks: current.tasks, days: current.days }
                  : next;
              }),
          };
    }
    const [title, listName, minutes] = targets;
    const list =
      type === 'create_timer_task'
        ? uniqueVoiceMatch(
            diaryLists(data).filter((entry) => entry.kind === 'timer'),
            listName,
          )
        : undefined;
    const focusMinutes =
      type === 'create_timer_task' ? Number(minutes) : undefined;
    if (
      type === 'create_timer_task' &&
      (!list ||
        !Number.isInteger(focusMinutes) ||
        Number(minutes) < 1 ||
        Number(minutes) > 1440)
    )
      return 'Укажи список дел по таймеру и число минут за подход.';
    const duplicate = matchSpokenTask(
      [
        ...data.tasks.filter(
          (task) =>
            !task.done &&
            !task.transferredTo &&
            !task.id.startsWith('household:'),
        ),
        ...(household?.tasks ?? []).filter(
          (task) => !task.deleted_at && !task.completed_on,
        ),
      ],
      title,
    );
    if (duplicate)
      return `Дело «${duplicate.title}» уже есть. Его можно добавить в план на сегодня.`;
    return {
      description: `Добавить в список «${list?.title ?? 'Дела'}» · ${title}${focusMinutes ? ` · ${focusMinutes} мин` : ''}`,
      apply: async () => {
        const task = {
          ...createInboxTask(title, today, undefined, requestId),
          ...(list && { listId: list.id }),
          ...(focusMinutes && {
            completion: { kind: 'focus' as const, minutes: focusMinutes },
          }),
        };

        if (household?.session && household.members?.length) {
          await household.session.saveHouseholdTask({
            title: task.title,
            schedule: undefined,
            assignee: null,
            listId: list?.id ?? 'inbox',
            autoPlan: list?.kind !== 'timer' || list.planMode !== 'off',
            focusMinutes,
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
          `План пользователя на ${today}`,
          ...tasks.map(
            (task) =>
              `Дело: ${task.title}${task.id === day.mainTaskId ? ' (главное)' : ''}${taskDoneForDay(data, task, today) ? ' (выполнено)' : ' (не выполнено)'}`,
          ),
        ]
          .join('\n')
          .slice(0, 3000)}
      />
      <WidgetGrid widgets={widgets} columns={columns} />
    </>
  );
}
