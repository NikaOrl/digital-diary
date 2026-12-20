import {
  type Diary,
  id,
  logFocus,
  type Task,
  taskCompletion,
  taskDoneForDay,
} from '../../diary';
import { focusReference } from '../data/focusReference';
import {
  householdPlacementId,
  type HouseholdTask,
  householdTaskId,
} from '../data/household';
import { remainingTaskFocus } from './focusPlan';

export function sharedTaskFor(
  task: Task,
  rows: ReadonlyMap<string, HouseholdTask>,
  ownerId?: string,
) {
  const id = householdTaskId(task.id);
  if (id) return rows.get(id);
  if (!ownerId) return undefined;
  return [...rows.values()].find(
    (row) => row.origin_owner_id === ownerId && row.origin_task_id === task.id,
  );
}

export function finishedInCalendar(
  diary: Diary,
  task: Task,
  date: string,
  rows: ReadonlyMap<string, HouseholdTask>,
  ownerId?: string,
) {
  const row = sharedTaskFor(task, rows, ownerId);
  if (taskCompletion(task).kind === 'focus' && task.inPlan !== false)
    return taskDoneForDay(diary, task, date);
  if (row && ownerId)
    return row.completed_by === ownerId && row.completed_on === date;
  return task.done && (task.completedOn ?? task.date) === date;
}

export function completeArchivedTask(
  diary: Diary,
  taskId: string,
  date: string,
  today: string,
): Diary {
  if (date >= today) return diary;
  const task = diary.tasks.find(
    (item) => item.id === taskId && item.date === date && item.inPlan !== false,
  );
  if (!task) return diary;
  if (taskCompletion(task).kind === 'focus') {
    if (task.transferredTo) return diary;
    const minutes = remainingTaskFocus(diary, task, date);
    if (!minutes) return diary;
    const taskId = focusReference(task.id, task);
    return logFocus(diary, {
      id: id(),
      date,
      minutes,
      taskId,
      category: task.source?.kind === 'content' ? 'content' : 'personal',
      source: 'manual',
    });
  }
  if (task.completedOn === date) return diary;
  return {
    ...diary,
    tasks: diary.tasks.map((item) =>
      item.id === taskId ? { ...item, done: true, completedOn: date } : item,
    ),
  };
}

export function additionalCompletions(
  diary: Diary,
  date: string,
  planned: Task[],
  rows: ReadonlyMap<string, HouseholdTask>,
  ownerId?: string,
) {
  const plannedIds = new Set(planned.map((task) => task.id));
  const plannedShared = new Set(
    planned
      .map((task) => sharedTaskFor(task, rows, ownerId)?.id)
      .filter(Boolean),
  );
  const ownShared = [...rows.values()].filter(
    (row) =>
      ownerId &&
      !row.deleted_at &&
      row.completed_by === ownerId &&
      row.completed_on === date,
  );
  const migratedIds = new Set(
    [...rows.values()].flatMap((row) =>
      row.origin_owner_id === ownerId && row.origin_task_id
        ? [row.origin_task_id]
        : [],
    ),
  );
  const personal = diary.tasks.filter(
    (task) =>
      !plannedIds.has(task.id) &&
      !migratedIds.has(task.id) &&
      !householdTaskId(task.id) &&
      task.done &&
      !task.transferredTo &&
      (task.completedOn ?? task.date) === date,
  );
  return [
    ...personal,
    ...ownShared
      .filter((row) => !plannedShared.has(row.id))
      .map((row): Task => ({
        id: householdPlacementId(row.id, date),
        title: row.title,
        date,
        time: '',
        done: true,
        completedOn: date,
        inPlan: false,
      })),
  ];
}
