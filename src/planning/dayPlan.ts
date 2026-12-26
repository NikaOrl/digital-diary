import {
  type Diary,
  id,
  isDiaryDate,
  type Task,
  taskAvailableOn,
  taskCompletion,
  taskDoneForDay,
} from '../../diary';
import { timedPlacementOrigin } from '../data/focusReference';
import { householdTaskId } from '../data/household';
import {
  type AssignedRecurringTask,
  recurringPlacement,
  recurringPlanCandidates,
} from './recurringPlan';
import { taskCanBePlannedOn, taskPlanMode, taskSchedule } from './taskLists';

const defaultDayLimit = 5;

export function dayPlanLimit(diary: Diary, date: string) {
  return diary.days[date]?.energy ?? defaultDayLimit;
}

export function createInboxTask(
  title: string,
  date: string,
  schedule?: Task['schedule'],
  taskId = id(),
): Task {
  return {
    id: taskId,
    title: title.trim(),
    date,
    createdOn: date,
    done: false,
    completion: { kind: 'manual' },
    time: '',
    inPlan: false,
    schedule,
  };
}

export function planned(task: Task, date: string) {
  return task.inPlan !== false && task.date === date;
}

export function tasksForDay(diary: Diary, date: string) {
  return diary.tasks.filter(
    (task) =>
      planned(task, date) &&
      (taskCanBePlannedOn(diary, task, date) ||
        taskDoneForDay(diary, task, date)),
  );
}

export function hasPlanSpace(diary: Diary, task: Task, date: string) {
  const plan = tasksForDay(diary, date);
  return (
    taskCanBePlannedOn(diary, task, date) &&
    taskPlanMode(diary, task) !== 'off' &&
    plan.length < dayPlanLimit(diary, date) &&
    (task.source?.kind !== 'content' ||
      !plan.some((item) => item.source?.kind === 'content'))
  );
}

export function taskDetails(task: Task, schedule = task.schedule) {
  if (schedule?.kind === 'period')
    return schedule.date
      ? `С ${schedule.startsOn} до ${schedule.date}`
      : `С ${schedule.startsOn}`;
  if (schedule)
    return `${schedule.kind === 'deadline' ? 'До' : 'На'} ${schedule.date}`;
  if (task.time) return task.time;
  return 'Без даты';
}

export function dayTaskPriority(diary: Diary, task: Task, date: string) {
  const schedule = taskSchedule(diary, task);
  return {
    priority: recurringPlacement(task.id)
      ? 0
      : schedule?.kind === 'date' && schedule.date === date
        ? 1
        : schedule?.date
          ? 2
          : 3,
    due_on:
      schedule?.date ??
      (recurringPlacement(task.id) ? (task.createdOn ?? date) : null),
    created_on: task.createdOn ?? task.date,
  };
}

function byDayPriority(diary: Diary, date: string) {
  return (left: Task, right: Task) => {
    const first = dayTaskPriority(diary, left, date);
    const second = dayTaskPriority(diary, right, date);
    return (
      first.priority - second.priority ||
      (first.due_on ?? '').localeCompare(second.due_on ?? '') ||
      first.created_on.localeCompare(second.created_on)
    );
  };
}

export function isPlanTimer(task: Task) {
  return (
    !task.transferredTo &&
    task.source?.kind !== 'content' &&
    taskCompletion(task).kind === 'focus'
  );
}

export function rankDayCandidates(
  diary: Diary,
  date: string,
  candidates: Task[],
  existing = tasksForDay(diary, date),
  mode: 'automatic' | 'replacement' = 'automatic',
) {
  const ranked = [...candidates].sort(byDayPriority(diary, date));
  const content = existing.some(
    (task) => task.source?.kind === 'content' && !task.transferredTo,
  )
    ? undefined
    : ranked.find((task) => task.source?.kind === 'content');
  const timers = ranked.filter(isPlanTimer);
  const ordinary = ranked.filter(
    (task) => task.source?.kind !== 'content' && !isPlanTimer(task),
  );
  if (mode === 'replacement')
    return [...timers, ...(content ? [content] : []), ...ordinary];

  return [
    ...(content ? [content] : []),
    ...(existing.some(isPlanTimer) ? [] : timers.slice(0, 1)),
    ...ordinary,
  ];
}

export function mainTaskSuggestions(diary: Diary, date: string, tasks: Task[]) {
  const priority = byDayPriority(diary, date);
  return tasks
    .filter((task) => !task.transferredTo)
    .sort(
      (left, right) =>
        Number(taskDoneForDay(diary, left, date)) -
          Number(taskDoneForDay(diary, right, date)) || priority(left, right),
    )
    .slice(0, 3);
}

export function timedPlacementId(id: string, date: string) {
  return `timed:${id}:${date}`;
}

export function addToDay(
  diary: Diary,
  id: string,
  date: string,
  asMain = false,
): Diary {
  const task = diary.tasks.find((item) => item.id === id);
  if (
    !task ||
    (task.done && !(asMain && planned(task, date))) ||
    task.transferredTo ||
    (!planned(task, date) && task.inPlan !== false)
  )
    return diary;
  if (!planned(task, date) && !hasPlanSpace(diary, task, date)) return diary;
  if (
    asMain &&
    diary.tasks.some(
      (item) => item.id === diary.days[date]?.mainTaskId && planned(item, date),
    )
  )
    return diary;
  if (
    task.inPlan === false &&
    taskCompletion(task).kind === 'focus' &&
    task.source?.kind !== 'content' &&
    !householdTaskId(task.id)
  ) {
    const placementId = timedPlacementId(id, date);
    const placement = { ...task, id: placementId, date, inPlan: true };
    return {
      ...diary,
      tasks: [
        ...diary.tasks.filter((item) => item.id !== placementId),
        placement,
      ],
      days: asMain
        ? {
            ...diary.days,
            [date]: { ...diary.days[date], mainTaskId: placementId },
          }
        : diary.days,
    };
  }
  return {
    ...diary,
    tasks: diary.tasks.map((item) =>
      item.id === id
        ? {
            ...item,
            date,
            inPlan: true,
            skipAutoPlanOn: undefined,
            completion: taskCompletion(item),
            createdOn: item.createdOn ?? item.date,
          }
        : item,
    ),
    days: asMain
      ? { ...diary.days, [date]: { ...diary.days[date], mainTaskId: id } }
      : diary.days,
  };
}

export function makePlannedTaskMain(
  diary: Diary,
  id: string,
  date: string,
): Diary {
  if (
    diary.days[date]?.mainTaskId === id ||
    !diary.tasks.some(
      (task) => task.id === id && planned(task, date) && !task.transferredTo,
    )
  )
    return diary;
  return {
    ...diary,
    days: { ...diary.days, [date]: { ...diary.days[date], mainTaskId: id } },
  };
}

export function removeFromDay(diary: Diary, id: string, date: string): Diary {
  const task = diary.tasks.find(
    (item) => item.id === id && planned(item, date),
  );
  if (!task) return diary;
  const next =
    diary.days[date]?.mainTaskId === id ? clearMainTask(diary, date) : diary;
  const origin = timedPlacementOrigin(id);
  return {
    ...next,
    tasks: next.tasks.map((item) => {
      if (item.id === id)
        return {
          ...item,
          inPlan: false,
          createdOn: item.createdOn ?? item.date,
          skipAutoPlanOn: date,
        };
      return item.id === origin ? { ...item, skipAutoPlanOn: date } : item;
    }),
  };
}

export function taskPlanCandidates(
  diary: Diary,
  today: string,
  excluded?: ReadonlySet<string>,
) {
  return diary.tasks
    .filter((task) => {
      if (
        task.source?.kind === 'content' ||
        Boolean(recurringPlacement(task.id)) ||
        Boolean(timedPlacementOrigin(task.id)) ||
        (taskCompletion(task).kind === 'focus' &&
          diary.tasks.some(
            (item) =>
              item.id === timedPlacementId(task.id, today) &&
              planned(item, today),
          )) ||
        Boolean(householdTaskId(task.id)) ||
        excluded?.has(task.id) ||
        taskPlanMode(diary, task) === 'off' ||
        task.done ||
        task.transferredTo ||
        task.skipAutoPlanOn === today ||
        (task.createdOn ?? task.date) > today ||
        (task.inPlan !== false &&
          (task.date >= today || taskDoneForDay(diary, task)))
      )
        return false;
      return taskCanBePlannedOn(diary, task, today);
    })
    .sort(byDayPriority(diary, today));
}

export function fillTaskPlan(
  diary: Diary,
  today: string,
  excluded?: ReadonlySet<string>,
  recurring: Task[] = [],
  householdRanking?: { candidates: Task[]; existing: Task[] },
): Diary {
  const room = dayPlanLimit(diary, today) - tasksForDay(diary, today).length;
  if (room <= 0) return diary;
  const candidates = rankDayCandidates(
    diary,
    today,
    [
      ...taskPlanCandidates(diary, today, excluded),
      ...recurring,
      ...(householdRanking?.candidates ?? []),
    ],
    householdRanking?.existing,
  )
    .filter((task) => !householdTaskId(task.id))
    .slice(0, room);

  return candidates.reduce((current, task) => {
    if (recurringPlacement(task.id))
      return addRecurringToDay(current, task, today);
    if (task.inPlan === false) return addToDay(current, task.id, today);
    return transferTasks(
      current,
      task.date,
      today,
      today,
      new Map([[task.id, automaticTaskId(task.id, today)]]),
    );
  }, diary);
}

export function addRecurringToDay(
  diary: Diary,
  task: Task,
  date: string,
  asMain = false,
): Diary {
  if (!recurringPlacement(task.id) || !hasPlanSpace(diary, task, date))
    return diary;
  const tasks = diary.tasks.some((entry) => entry.id === task.id)
    ? diary.tasks
    : [...diary.tasks, task];
  return addToDay({ ...diary, tasks }, task.id, date, asMain);
}

export function addAvailableRecurringToDay(
  diary: Diary,
  taskId: string,
  today: string,
  ownerId?: string,
  assigned?: AssignedRecurringTask[],
): Diary {
  if (!diary.days[today]?.planGenerated) return diary;
  const task = recurringPlanCandidates(diary, today, ownerId, assigned).find(
    (candidate) => candidate.id === taskId,
  );
  return task ? addRecurringToDay(diary, task, today) : diary;
}

export function automaticTaskId(taskId: string, date: string) {
  const original = /^auto:(.+):\d{4}-\d{2}-\d{2}$/.exec(taskId)?.[1] ?? taskId;
  return `auto:${original}:${date}`;
}

export function updateTask(
  diary: Diary,
  taskId: string,
  today: string,
  title: string,
  schedule: Task['schedule'],
  focusMinutes?: number,
  focusActive?: boolean,
  description?: string,
): Diary {
  const task = diary.tasks.find((item) => item.id === taskId);
  const name = title.trim();
  if (
    !task ||
    !name ||
    task.transferredTo ||
    task.source?.kind === 'content' ||
    (schedule?.date !== undefined && !isDiaryDate(schedule.date)) ||
    (schedule?.kind === 'period' &&
      (!isDiaryDate(schedule.startsOn) ||
        Boolean(schedule.date && schedule.startsOn > schedule.date)))
  )
    return diary;
  const reschedule =
    schedule?.kind === 'date' &&
    schedule.date >= today &&
    schedule.date !== task.date &&
    task.inPlan !== false &&
    task.date >= today &&
    !taskDoneForDay(diary, task, task.date);
  const target =
    reschedule && hasPlanSpace(diary, { ...task, schedule }, schedule.date)
      ? schedule.date
      : undefined;
  const updated: Task = {
    ...task,
    ...(focusMinutes !== undefined && {
      completion: { kind: 'focus', minutes: focusMinutes },
    }),
    ...(focusActive !== undefined && { focusActive }),
    ...(focusActive === true && { skipAutoPlanOn: undefined }),
    title: name,
    ...(description !== undefined && { description }),
    schedule,
    ...(reschedule && {
      createdOn: task.createdOn ?? task.date,
      date: target ?? task.date,
      inPlan: Boolean(target),
    }),
  };
  const defer =
    task.inPlan !== false &&
    task.date >= today &&
    !taskDoneForDay(diary, task, task.date) &&
    (focusActive === false || !taskAvailableOn(schedule, updated.date));
  if (defer) updated.inPlan = false;
  const withoutMain =
    (reschedule || defer) && diary.days[task.date]?.mainTaskId === task.id
      ? clearMainTask(diary, task.date)
      : diary;
  const result = {
    ...withoutMain,
    tasks: diary.tasks.map((item) => (item.id === task.id ? updated : item)),
  };
  return result.tasks.reduce((current, placement) => {
    if (
      timedPlacementOrigin(placement.id) !== task.id ||
      placement.inPlan === false ||
      placement.date < today ||
      taskDoneForDay(diary, placement, placement.date)
    )
      return current;
    if (focusActive === false || !taskAvailableOn(schedule, placement.date))
      return removeFromDay(current, placement.id, placement.date);
    return {
      ...current,
      tasks: current.tasks.map((item) =>
        item.id === placement.id
          ? {
              ...item,
              schedule,
              focusActive: focusActive ?? item.focusActive,
              ...(description !== undefined && { description }),
            }
          : item,
      ),
    };
  }, result);
}

export function updatePlannedTask(
  diary: Diary,
  id: string,
  today: string,
  title: string,
  schedule: Task['schedule'],
  focusMinutes?: number,
  focusActive?: boolean,
  description?: string,
): Diary {
  const task = diary.tasks.find(
    (item) => item.id === id && planned(item, today) && !item.transferredTo,
  );
  if (!task || !title.trim()) return diary;
  if (task.source?.kind === 'content') {
    return {
      ...diary,
      tasks: diary.tasks.map((item) =>
        item.id === id
          ? {
              ...item,
              title: title.trim(),
              ...(description !== undefined && { description }),
            }
          : item,
      ),
    };
  }
  const origin = timedPlacementOrigin(id);
  if (!origin)
    return updateTask(
      diary,
      id,
      today,
      title,
      schedule,
      focusMinutes,
      focusActive,
      description,
    );
  const updated = updateTask(
    diary,
    origin,
    today,
    title,
    schedule,
    focusMinutes,
    focusActive,
    description,
  );
  const amended: Diary = {
    ...updated,
    tasks: updated.tasks.map((item) =>
      item.id === id
        ? {
            ...item,
            title: title.trim(),
            ...(description !== undefined && { description }),
            focusActive: focusActive ?? item.focusActive,
            schedule,
            completion:
              focusMinutes === undefined
                ? item.completion
                : { kind: 'focus', minutes: focusMinutes },
          }
        : item,
    ),
  };
  return (focusActive === false || !taskAvailableOn(schedule, today)) &&
    !taskDoneForDay(diary, task, today)
    ? removeFromDay(amended, id, today)
    : amended;
}

export function deleteTask(diary: Diary, taskId: string): Diary {
  const task = diary.tasks.find((item) => item.id === taskId);
  if (!task || task.transferredTo || task.source?.kind === 'content')
    return diary;

  const day = diary.days[task.date];
  const next =
    day?.mainTaskId === taskId ? clearMainTask(diary, task.date) : diary;
  const timer =
    diary.timerTaskId === taskId
      ? {
          timer: null,
          timerTaskId: undefined,
          timerDate: undefined,
          timerMinutes: undefined,
          timerRemaining: undefined,
        }
      : {};
  return {
    ...next,
    ...timer,
    tasks: next.tasks.filter((item) => item.id !== taskId),
  };
}

export function clearMainTask(diary: Diary, date: string): Diary {
  const day = diary.days[date];
  return day?.mainTaskId
    ? {
        ...diary,
        days: { ...diary.days, [date]: { ...day, mainTaskId: undefined } },
      }
    : diary;
}

export function transferTasks(
  diary: Diary,
  source: string,
  target: string,
  today: string,
  copies: ReadonlyMap<string, string>,
): Diary {
  if (
    source >= today ||
    target < today ||
    copies.size === 0 ||
    tasksForDay(diary, target).length + copies.size >
      dayPlanLimit(diary, target)
  )
    return diary;
  const originals = tasksForDay(diary, source).filter(
    (task) =>
      copies.has(task.id) &&
      !householdTaskId(task.id) &&
      !timedPlacementOrigin(task.id) &&
      !recurringPlacement(task.id) &&
      taskPlanMode(diary, task) !== 'off' &&
      taskCanBePlannedOn(diary, task, target) &&
      !taskDoneForDay(diary, task, source) &&
      !task.done &&
      !task.transferredTo,
  );
  if (
    originals.length !== copies.size ||
    [...tasksForDay(diary, target), ...originals].filter(
      (task) => task.source?.kind === 'content',
    ).length > 1
  )
    return diary;
  const newTasks = originals.map((task) => ({
    ...task,
    id: copies.get(task.id)!,
    date: target,
    createdOn: task.createdOn ?? task.date,
    inPlan: true,
    completion: taskCompletion(task),
    schedule:
      task.schedule?.kind === 'date'
        ? { ...task.schedule, date: target }
        : task.schedule,
  }));
  return {
    ...diary,
    tasks: [
      ...diary.tasks.map((task) =>
        copies.has(task.id)
          ? { ...task, transferredTo: copies.get(task.id) }
          : task,
      ),
      ...newTasks,
    ],
  };
}
