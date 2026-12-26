import {
  type Diary,
  shift,
  type Task,
  taskCompletion,
  taskDoneForDay,
} from '../../diary';
import { timedPlacementOrigin } from '../data/focusReference';
import {
  householdPlanCandidate,
  type HouseholdTask,
  householdTaskId,
} from '../data/household';
import { recurringDueDate } from './recurrence';
import { recurringDayTask, recurringPlacement } from './recurringPlan';
import {
  diaryLists,
  taskAvailableForListDay,
  taskListId,
  taskPlanMode,
  taskSchedule,
} from './taskLists';

type Mode = 'list' | 'automatic' | 'replacement';

export function taskUrgency(diary: Diary, task: Task, today: string) {
  if (recurringPlacement(task.id)) return 'recurring';
  const due = taskSchedule(diary, task)?.date;
  if (!due) return 'normal';
  if (due < today) return 'overdue';
  if (due === today) return 'today';
  return due <= shift(today, 7) ? 'soon' : 'normal';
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

export function sortListTasks(
  diary: Diary,
  date: string,
  tasks: Task[],
  mainId?: string,
) {
  const priority = byDayPriority(diary, date);
  return [...tasks].sort(
    (a, b) =>
      Number(b.id === mainId) - Number(a.id === mainId) ||
      Number(isPlanTimer(b)) - Number(isPlanTimer(a)) ||
      priority(a, b),
  );
}

export function relocatedTasks(rows: HouseholdTask[], ownerId?: string) {
  return new Set(
    rows.flatMap((task) =>
      task.origin_owner_id === ownerId && task.origin_task_id
        ? [task.origin_task_id]
        : [],
    ),
  );
}

function taskTab(diary: Diary, task: Task, today: string) {
  if (task.done) return 'completed';
  if (recurringPlacement(task.id))
    return task.createdOn && task.createdOn > today ? 'scheduled' : 'active';
  return task.focusActive !== false &&
    taskAvailableForListDay(diary, task, today)
    ? 'active'
    : 'scheduled';
}

function eligible(diary: Diary, task: Task, today: string) {
  return (
    taskTab(diary, task, today) === 'active' &&
    taskPlanMode(diary, task, today) !== 'off'
  );
}

export function taskPlanCandidates(
  diary: Diary,
  today: string,
  excluded?: ReadonlySet<string>,
  mode: Mode = 'automatic',
) {
  const placedTimers = new Set(
    diary.tasks.flatMap((task) => {
      const origin = timedPlacementOrigin(task.id);
      return origin && task.date === today && task.inPlan !== false
        ? [origin]
        : [];
    }),
  );
  return diary.tasks.filter((task) => {
    if (
      task.source?.kind === 'content' ||
      recurringPlacement(task.id) ||
      timedPlacementOrigin(task.id) ||
      householdTaskId(task.id) ||
      excluded?.has(task.id) ||
      task.transferredTo
    )
      return false;
    if (mode === 'list') return true;
    return (
      eligible(diary, task, today) &&
      !placedTimers.has(task.id) &&
      (mode === 'replacement' || task.skipAutoPlanOn !== today) &&
      (task.createdOn ?? task.date) <= today &&
      (task.inPlan === false ||
        (task.date < today && !taskDoneForDay(diary, task)))
    );
  });
}

export function sharedTasks(
  diary: Diary,
  today: string,
  rows: HouseholdTask[],
  ownerId: string | undefined,
  mode: Mode,
) {
  const known = new Set(diaryLists(diary).map((list) => list.id));
  return rows.flatMap((row) => {
    if (row.deleted_at) return [];
    const task = householdPlanCandidate(row, today);
    const claimed = row.claimed_by === ownerId && row.claimed_day === today;
    if (mode === 'list')
      return [
        {
          ...task,
          inPlan: claimed,
          done: Boolean(row.completed_on),
          completedOn: row.completed_on ?? undefined,
        },
      ];
    if (
      !ownerId ||
      row.completed_on ||
      !known.has(row.list_id) ||
      (row.assignee_id && row.assignee_id !== ownerId) ||
      (row.claimed_by && row.claimed_by !== ownerId) ||
      !eligible(diary, task, today)
    )
      return [];
    if (
      mode === 'replacement'
        ? claimed
        : row.skipped_by === ownerId && row.skipped_day === today
    )
      return [];
    return [task];
  });
}

export function listTasks(
  diary: Diary,
  today: string,
  listId: string,
  rows: HouseholdTask[],
  ownerId?: string,
) {
  return [
    ...taskPlanCandidates(diary, today, relocatedTasks(rows, ownerId), 'list'),
    ...sharedTasks(diary, today, rows, ownerId, 'list'),
    ...(diary.recurringTasks ?? [])
      .filter((task) => task.listId === listId)
      .map((task) =>
        recurringDayTask(task, today, recurringDueDate(diary, task)),
      ),
  ].filter((task) => taskListId(diary, task) === listId);
}

export function tasksForTab(
  diary: Diary,
  today: string,
  tasks: Task[],
  tab: ReturnType<typeof taskTab>,
) {
  return sortListTasks(
    diary,
    today,
    tasks.filter((task) => taskTab(diary, task, today) === tab),
  );
}

export function rankDayCandidates(
  diary: Diary,
  date: string,
  candidates: Task[],
  existing: Task[],
) {
  const ranked = sortListTasks(diary, date, candidates);
  const content = existing.some(
    (task) => task.source?.kind === 'content' && !task.transferredTo,
  )
    ? undefined
    : ranked.find((task) => task.source?.kind === 'content');
  const timers = ranked.filter(isPlanTimer);
  const ordinary = ranked.filter(
    (task) => task.source?.kind !== 'content' && !isPlanTimer(task),
  );
  return [
    ...(content ? [content] : []),
    ...(existing.some(isPlanTimer) ? [] : timers.slice(0, 1)),
    ...ordinary,
  ];
}

export function mainTaskSuggestions(diary: Diary, date: string, tasks: Task[]) {
  return sortListTasks(
    diary,
    date,
    tasks.filter((task) => !task.transferredTo),
  )
    .sort(
      (left, right) =>
        Number(taskDoneForDay(diary, left, date)) -
        Number(taskDoneForDay(diary, right, date)),
    )
    .slice(0, 3);
}
