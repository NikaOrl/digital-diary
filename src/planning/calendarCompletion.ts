import {
  type Diary,
  type Task,
  taskCompletion,
  taskDoneForDay,
} from '../../diary';
import {
  householdPlacementId,
  type HouseholdTask,
  householdTaskId,
} from '../data/household';

function sharedTaskFor(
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
  if (taskCompletion(task).kind === 'focus')
    return taskDoneForDay(diary, task, date);
  const row = sharedTaskFor(task, rows, ownerId);
  if (row && ownerId)
    return row.completed_by === ownerId && row.completed_on === date;
  return task.done && (task.completedOn ?? task.date) === date;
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
