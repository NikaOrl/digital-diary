import { useContext, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  habitsOn,
  id,
  isDiaryDate,
  taskCompletion,
} from '../../diary';
import { focusEntryTitles, hasFocusTarget } from '../data/focusHistory';
import { useCalendarMonth } from '../data/googleCalendar';
import { householdTaskId } from '../data/household';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import {
  additionalCompletions,
  completeArchivedTask,
  finishedInCalendar,
  sharedTaskFor,
} from '../planning/calendarCompletion';
import { dayPlanLimit, tasksForDay, transferTasks } from '../planning/dayPlan';
import { plannedFocusMinutes } from '../planning/focusPlan';
import { recurringPlacement } from '../planning/recurringPlan';
import { taskPlanMode } from '../planning/taskLists';
import { Button, Card } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { SectionColumns } from '../ui/SectionColumns';
import { styles } from '../ui/styles';
import { CalendarDayPlan, calendarTaskDates } from './CalendarDayPlan';
import {
  calendarArt,
  CalendarMonth,
  calendarMonthLabel,
} from './CalendarMonth';
import { CalendarSchedule } from './CalendarSchedule';
import { FocusHistory } from './FocusHistory';
import { planFullMessage } from './today/planMessages';

const fullDate = new Intl.DateTimeFormat('ru', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const dateLabel = (date: string) => {
  const label = fullDate.format(new Date(`${date}T12:00:00`));
  return label.charAt(0).toUpperCase() + label.slice(1);
};

export function Calendar({
  data,
  setData,
  today,
  openToday,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  openToday: () => void;
}) {
  const household = useContext(Household);
  const ownerId = household?.session?.ownerId;
  const sharedRows = new Map(
    (household?.tasks ?? []).map((row) => [row.id, row]),
  );
  const [selectedDate, setSelected] = useState<string>();
  const selected = selectedDate ?? today;
  const [targetDate, setTarget] = useState<string>();
  const target = targetDate ?? today;
  const [focusHistoryOpen, setFocusHistoryOpen] = useState(false);
  const [completionSaving, setCompletionSaving] = useState(false);
  const [completionError, setCompletionError] = useState<string>();
  const [picked, setPicked] = useState<string[]>([]);
  const calendar = useCalendarMonth(selected);
  const eventDates = new Set(calendar.events.map((event) => event.date));
  const sports = new Map(
    calendar.events
      .filter((event) => event.kind === 'sport')
      .map((event) => [event.date, 'mint' as 'mint' | 'gold']),
  );
  for (const workout of data.workouts ?? []) sports.set(workout.date, 'gold');
  const workouts =
    data.workouts?.filter((item) => item.date === selected) ?? [];
  const habits = habitsOn(data, selected);
  const tasks = tasksForDay(data, selected);
  const plannedIds = new Set(tasks.map((task) => task.id));
  const finished: typeof tasks = [];
  const remaining: typeof tasks = [];
  for (const task of tasks) {
    const group = finishedInCalendar(data, task, selected, sharedRows, ownerId)
      ? finished
      : remaining;
    group.push(task);
  }
  const completed = [
    ...finished,
    ...additionalCompletions(data, selected, tasks, sharedRows, ownerId),
  ];
  const eligible = remaining.filter(
    (task) =>
      !task.transferredTo &&
      !task.done &&
      !householdTaskId(task.id) &&
      !task.id.startsWith('timed:') &&
      !recurringPlacement(task.id) &&
      taskPlanMode(data, task) !== 'off',
  );
  const selectedForTransfer = eligible.filter((task) =>
    picked.includes(task.id),
  );
  const eligibleIds = new Set(eligible.map((task) => task.id));
  const selectedIds = selectedForTransfer.map((task) => task.id);
  const day = data.days[selected];
  const mainDone = finished.some((task) => task.id === day?.mainTaskId);
  const waitingForStart = target === today && !data.days[today]?.planGenerated;
  const validTarget =
    isDiaryDate(target) && target >= today && !waitingForStart;
  const targetTasks = validTarget ? tasksForDay(data, target) : [];
  const targetCount = targetTasks.length;
  const targetLimit = dayPlanLimit(data, target);
  const overflow =
    validTarget && targetCount + selectedIds.length > targetLimit;
  const contentOverflow =
    validTarget &&
    [...targetTasks, ...selectedForTransfer].filter(
      (task) => task.source?.kind === 'content',
    ).length > 1;
  const archived = selected < today;
  const showDaySummary = selected <= today;

  const calendarTasks = data.tasks.map((task) => ({
    task:
      task.done &&
      !finishedInCalendar(
        data,
        task,
        task.completedOn ?? task.date,
        sharedRows,
        ownerId,
      )
        ? { ...task, done: false }
        : task,
    dates: calendarTaskDates(data, task),
  }));
  const selectedTasks = calendarTasks
    .filter(
      ({ task, dates }) =>
        dates.includes(selected) &&
        (!showDaySummary || !plannedIds.has(task.id)),
    )
    .map(({ task }) => task);
  const month = selected.slice(0, 7);
  const plannedCounts = new Map<string, number>();
  for (const { dates } of calendarTasks)
    for (const date of dates)
      if (date.startsWith(month))
        plannedCounts.set(date, (plannedCounts.get(date) ?? 0) + 1);
  const focusGoals = new Map<string, number>();
  const daily = new Map<
    string,
    { count: number; done: number; mainDone: boolean }
  >();
  for (const task of data.tasks) {
    if (task.inPlan === false || !task.date.startsWith(month)) continue;
    const entry = daily.get(task.date) ?? {
      count: 0,
      done: 0,
      mainDone: false,
    };
    entry.count++;
    const minutes = plannedFocusMinutes(task);
    if (minutes)
      focusGoals.set(task.date, (focusGoals.get(task.date) ?? 0) + minutes);
    if (finishedInCalendar(data, task, task.date, sharedRows, ownerId)) {
      entry.done++;
      if (data.days[task.date]?.mainTaskId === task.id) entry.mainDone = true;
    }
    daily.set(task.date, entry);
  }
  const full = [...daily].filter(
    ([date, entry]) => date < today && entry.done === entry.count,
  );
  const focusEntries = (data.focusLog ?? []).filter(
    (entry) => entry.date === selected,
  );
  const titleForEntry = focusEntryTitles(data, household?.tasks ?? []);
  const focusByTitle = new Map<string, number>();
  for (const entry of focusEntries.filter(hasFocusTarget)) {
    const title = titleForEntry(entry);
    focusByTitle.set(title, (focusByTitle.get(title) ?? 0) + entry.minutes);
  }
  const loggedMinutes = data.focus[selected] ?? 0;
  const focusGoal = focusGoals.get(selected) ?? 0;
  const award =
    tasks.length > 0 && finished.length === tasks.length
      ? 'all'
      : mainDone
        ? 'main'
        : undefined;

  async function completePastTask(task: (typeof tasks)[number]) {
    if (!archived || completionSaving) return;
    const date = selected;
    if (taskCompletion(task).kind === 'focus') {
      setData((current) => completeArchivedTask(current, task.id, date, today));
      return;
    }
    const shared = sharedTaskFor(task, sharedRows, ownerId);
    if (shared?.deleted_at || shared?.completed_on) return;
    setCompletionError(undefined);
    setCompletionSaving(true);
    try {
      if (shared || householdTaskId(task.id)) {
        const session = household?.session;
        if (
          !shared ||
          !session ||
          !(await session.finishHouseholdTask(shared.id, date, true))
        )
          throw new Error('Shared task unavailable');
        await household.refresh();
      } else {
        const recurrence = recurringPlacement(task.id);
        const assignment =
          recurrence?.ownerId &&
          household?.assignedRecurring.find(
            (entry) =>
              entry.id === recurrence.taskId &&
              entry.ownerId === recurrence.ownerId,
          );
        if (
          assignment &&
          (!assignment.completedOn || assignment.completedOn < date)
        ) {
          if (
            !household?.session ||
            !(await household.session.checkAssignedRecurringTask(
              assignment,
              date,
            ))
          )
            throw new Error('Recurring task unavailable');
          await household.refresh();
        }
        setData((current) => {
          const updated = completeArchivedTask(current, task.id, date, today);
          if (!recurrence || updated === current) return updated;
          return {
            ...updated,
            recurringTasks: updated.recurringTasks?.map((entry) =>
              entry.id === recurrence.taskId &&
              (!entry.completedOn || entry.completedOn < date)
                ? { ...entry, completedOn: date }
                : entry,
            ),
          };
        });
      }
      setPicked((current) => current.filter((id) => id !== task.id));
    } catch {
      setCompletionError(
        'Не удалось сохранить отметку за этот день. Попробуй ещё раз.',
      );
    } finally {
      setCompletionSaving(false);
    }
  }

  function choose(date: string) {
    setSelected(date);
    setCompletionError(undefined);
    setPicked([]);
    setFocusHistoryOpen(false);
  }

  return (
    <>
      <SectionColumns
        primaryWeight={1.45}
        primary={
          <>
            <CalendarMonth
              selected={selected}
              today={today}
              days={daily}
              focus={data.focus}
              focusGoals={focusGoals}
              sport={sports}
              plannedCounts={plannedCounts}
              eventDates={eventDates}
              choose={choose}
            />
            <Text style={styles.smallLabel}>
              {calendarMonthLabel(selected)} · полностью выполнено {full.length}
            </Text>
          </>
        }
        secondary={
          <>
            {showDaySummary && (
              <Card
                title={dateLabel(selected)}
                accessory={
                  archived ? (
                    <Text style={local.archived}>АРХИВ</Text>
                  ) : (
                    <Button
                      label="Открыть сегодня"
                      style={styles.compactButton}
                      onPress={openToday}
                    />
                  )
                }
              >
                <View style={styles.metricRow}>
                  {[
                    [
                      `${finished.length} из ${tasks.length}`,
                      'Дела',
                      '#E0EDCF',
                    ],
                    [
                      `${habits.filter((habit) => habit.dates.includes(selected)).length} из ${habits.length}`,
                      'Привычки',
                      '#F0F3EB',
                    ],
                    [
                      focusGoal
                        ? `${loggedMinutes}/${focusGoal} мин`
                        : `${loggedMinutes} мин`,
                      focusGoal ? 'Фокус / цель' : 'Фокус',
                      '#EEE6F4',
                    ],
                  ].map(([value, title, bg]) => (
                    <View
                      key={title}
                      style={[styles.metricBox, { backgroundColor: bg }]}
                    >
                      <Text style={local.metric}>{value}</Text>
                      <Text style={styles.smallLabel}>{title}</Text>
                      {title === 'Фокус / цель' && (
                        <View style={local.focusTrack}>
                          <View
                            style={[
                              local.focusFill,
                              {
                                width: `${Math.min(1, loggedMinutes / focusGoal) * 100}%`,
                              },
                            ]}
                          />
                        </View>
                      )}
                    </View>
                  ))}
                </View>
                {award && (
                  <View
                    style={[
                      local.award,
                      award === 'main' && { backgroundColor: '#F2EAF4' },
                    ]}
                  >
                    <Image source={calendarArt[award]} style={local.sticker} />
                    <View>
                      <Text style={[styles.journalHeading, local.awardTitle]}>
                        {award === 'all'
                          ? 'Все дела сделаны!'
                          : 'Главное сделано!'}
                      </Text>
                      {archived && (
                        <Text style={styles.smallLabel}>
                          {award === 'all'
                            ? 'Звезда уже в календаре'
                            : 'Цветок уже в календаре'}
                        </Text>
                      )}
                    </View>
                  </View>
                )}
                <View style={local.finished}>
                  <Text style={local.metric}>Выполнено</Text>
                  {completed.length ? (
                    completed.map((task) => (
                      <Text key={task.id} style={styles.smallLabel}>
                        ✓ {task.title}
                      </Text>
                    ))
                  ) : (
                    <Text style={styles.smallLabel}>Нет выполненных дел</Text>
                  )}
                </View>
                {remaining.length > 0 && (
                  <View style={local.finished}>
                    <Text style={local.metric}>
                      Не выполнено · {remaining.length}
                    </Text>
                    {completionError && (
                      <Text accessibilityRole="alert" style={styles.error}>
                        {completionError}
                      </Text>
                    )}
                    {remaining.map((task) => {
                      const shared = sharedTaskFor(task, sharedRows, ownerId);
                      const timed = taskCompletion(task).kind === 'focus';
                      const canComplete = timed
                        ? !task.transferredTo
                        : shared
                          ? !shared.deleted_at && !shared.completed_on
                          : !householdTaskId(task.id);
                      const completionLabel = timed
                        ? 'Фокус выполнен'
                        : 'Выполнено';
                      const transferable = eligibleIds.has(task.id);
                      return (
                        <View
                          key={task.id}
                          style={[styles.row, local.archiveTask]}
                        >
                          <Text
                            accessible={false}
                            style={[styles.smallLabel, local.taskMark]}
                          >
                            ×
                          </Text>
                          <Text
                            style={[styles.smallLabel, local.archiveTaskTitle]}
                          >
                            {task.title}
                            {task.transferredTo ? ' · перенесено' : ''}
                          </Text>
                          {archived && canComplete && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${completionLabel} — ${task.title}`}
                              disabled={completionSaving}
                              style={({ pressed }) => [
                                local.completeAction,
                                (pressed || completionSaving) &&
                                  styles.disabled,
                              ]}
                              onPress={() => void completePastTask(task)}
                            >
                              <Text
                                style={[styles.smallLabel, local.completeLabel]}
                              >
                                {completionLabel}
                              </Text>
                            </Pressable>
                          )}
                          {archived && transferable ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Выбрать для переноса — ${task.title}`}
                              accessibilityState={{
                                selected: picked.includes(task.id),
                              }}
                              style={[
                                local.transferAction,
                                picked.includes(task.id) &&
                                  local.transferSelected,
                              ]}
                              onPress={() =>
                                setPicked((current) =>
                                  current.includes(task.id)
                                    ? current.filter((id) => id !== task.id)
                                    : [...current, task.id],
                                )
                              }
                            >
                              <Text style={styles.smallLabel}>↪</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      );
                    })}
                    {archived && !!selectedIds.length && (
                      <>
                        <Text style={styles.smallLabel}>Куда перенести</Text>
                        <DatePicker
                          label="Дата переноса"
                          value={target}
                          today={today}
                          minDate={today}
                          onChange={setTarget}
                        />
                        <Text
                          style={
                            overflow || contentOverflow
                              ? styles.error
                              : styles.muted
                          }
                        >
                          {waitingForStart
                            ? 'Сначала заполни «Старт дня».'
                            : !validTarget
                              ? 'Укажи сегодня или будущую дату.'
                              : overflow
                                ? target === today
                                  ? planFullMessage
                                  : `На выбранную дату можно запланировать до ${targetLimit} дел.`
                                : contentOverflow
                                  ? 'На день можно запланировать одно дело по контенту.'
                                  : `После переноса: ${targetCount + selectedIds.length} из ${targetLimit} дел.`}
                        </Text>
                        <Button
                          label={
                            selectedIds.length
                              ? `Перенести · ${selectedIds.length}`
                              : 'Перенести дела'
                          }
                          active
                          disabled={
                            !selectedIds.length ||
                            !validTarget ||
                            overflow ||
                            contentOverflow
                          }
                          onPress={() => {
                            const copies = new Map(
                              selectedIds.map((taskId) => [taskId, id()]),
                            );
                            setData((current) =>
                              transferTasks(
                                current,
                                selected,
                                target,
                                today,
                                copies,
                              ),
                            );
                            setPicked([]);
                          }}
                        />
                      </>
                    )}
                  </View>
                )}
              </Card>
            )}
            {!showDaySummary &&
              completed.some((task) => task.inPlan === false) && (
                <Card title="Выполнено вне плана">
                  {completed
                    .filter((task) => task.inPlan === false)
                    .map((task) => (
                      <Text key={task.id} style={styles.taskTitle}>
                        ✓ {task.title}
                      </Text>
                    ))}
                </Card>
              )}
            <CalendarDayPlan
              data={data}
              date={selected}
              tasks={selectedTasks}
              title={
                showDaySummary
                  ? 'Задачи на дату и дедлайны'
                  : dateLabel(selected)
              }
              showEmpty={!showDaySummary}
            />
            {focusEntries.length > 0 && (
              <Card
                title="Фокус за день"
                accessory={
                  <Button
                    label="Записи"
                    onPress={() => setFocusHistoryOpen(true)}
                  />
                }
              >
                {[...focusByTitle].map(([title, minutes]) => (
                  <View key={title} style={styles.row}>
                    <Text style={styles.taskTitle}>{title}</Text>
                    <Text style={styles.smallLabel}>{minutes} мин</Text>
                  </View>
                ))}
              </Card>
            )}
            {focusHistoryOpen && (
              <FocusHistory
                entries={focusEntries}
                title={dateLabel(selected)}
                titleForEntry={titleForEntry}
                today={today}
                setData={setData}
                close={() => setFocusHistoryOpen(false)}
              />
            )}
            {workouts.length > 0 && (
              <Card title="Тренировки">
                <View style={styles.headerRow}>
                  <View style={styles.headerCopy}>
                    {workouts.map((item) => (
                      <View key={item.id} style={styles.group}>
                        <Text style={styles.journalHeading}>{item.title}</Text>
                        <Text style={styles.muted}>
                          {item.time} · {item.minutes} мин
                        </Text>
                      </View>
                    ))}
                  </View>
                  <Image source={calendarArt.gold} style={local.sportIcon} />
                </View>
              </Card>
            )}
            <CalendarSchedule
              calendar={calendar}
              date={selected}
              mode="calendar"
            />
          </>
        }
      />
    </>
  );
}

const local = StyleSheet.create({
  archived: {
    backgroundColor: '#F0F3EB',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    color: '#53634E',
    fontSize: 10,
    fontWeight: '800',
  },
  metric: { color: '#1F3A12', fontWeight: '800', fontSize: 13 },
  focusTrack: {
    height: 4,
    backgroundColor: '#DDCEE7',
    borderRadius: 3,
    overflow: 'hidden',
  },
  focusFill: { height: 4, backgroundColor: '#A76FB2' },
  award: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FFF2D6',
    padding: 7,
    borderRadius: 10,
  },
  sticker: { width: 26, height: 26 },
  awardTitle: { fontSize: 15 },
  finished: {
    borderTopWidth: 1,
    borderColor: '#DFE5D9',
    paddingTop: 9,
    gap: 3,
  },
  archiveTask: { flexWrap: 'nowrap', minHeight: 20, gap: 5 },
  archiveTaskTitle: { flexShrink: 1, minWidth: 0 },
  taskMark: { width: 12, fontSize: 17, lineHeight: 19, textAlign: 'left' },
  transferAction: {
    minWidth: 20,
    minHeight: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  transferSelected: { backgroundColor: '#DFEAD6' },
  completeAction: {
    minHeight: 20,
    paddingHorizontal: 2,
    justifyContent: 'center',
  },
  completeLabel: { textDecorationLine: 'underline', color: '#36542D' },
  sportIcon: { width: 37, height: 37, resizeMode: 'contain' },
});
