import { type Diary, type Task, taskDoneForDay } from '../../diary';
import { contentPlanCandidates, fillContentPlan } from '../data/content';
import { householdTaskId } from '../data/household';
import type { UpdateDiary } from '../data/types';
import type { useHousehold } from '../data/useHousehold';
import {
  addRecurringToDay,
  addToDay,
  automaticTaskId,
  makePlannedTaskMain,
  planned,
  removeFromDay,
  tasksForDay,
  transferTasks,
} from './dayPlan';
import { recurringPlacement, recurringPlanCandidates } from './recurringPlan';
import {
  relocatedTasks,
  sharedTasks,
  sortListTasks,
  taskPlanCandidates,
} from './taskSelection';

type HouseholdState = ReturnType<typeof useHousehold> | null;

export function planReplacementCandidates(
  data: Diary,
  today: string,
  household: HouseholdState,
  oldTaskId: string,
) {
  const ownerId = household?.session?.ownerId;
  if (ownerId && (!household?.members || household.error)) return [];
  const rows = household?.tasks ?? [];
  const plannedIds = new Set(tasksForDay(data, today).map((task) => task.id));
  const remaining = removeFromDay(data, oldTaskId, today);
  const remainingPlan = tasksForDay(remaining, today);
  const content = remainingPlan.some((task) => task.source?.kind === 'content')
    ? []
    : contentPlanCandidates(data, today, true);
  return [
    ...sortListTasks(
      data,
      today,
      [
        ...taskPlanCandidates(
          data,
          today,
          relocatedTasks(rows, ownerId),
          'replacement',
        ),
        ...recurringPlanCandidates(
          data,
          today,
          ownerId,
          household?.assignedRecurring,
          household?.recurringClaims,
        ),
        ...sharedTasks(data, today, rows, ownerId, 'replacement'),
      ].filter((task) => !plannedIds.has(task.id)),
    ),
    ...content,
  ];
}

function replacePlanTask(
  data: Diary,
  today: string,
  oldId: string,
  next: Task,
) {
  const current = data.tasks.find(
    (task) => task.id === oldId && planned(task, today),
  );
  if (
    !data.days[today]?.planGenerated ||
    !current ||
    current.transferredTo ||
    tasksForDay(data, today).some((task) => task.id === next.id)
  )
    return data;

  const removed = removeFromDay(data, oldId, today);
  const isMain = data.days[today]?.mainTaskId === oldId;
  if (next.source?.kind === 'content') {
    const updated = fillContentPlan(removed, today, next.id);
    const id =
      next.inPlan === false ? next.id : automaticTaskId(next.id, today);
    if (!tasksForDay(updated, today).some((task) => task.id === id))
      return data;
    return isMain ? makePlannedTaskMain(updated, id, today) : updated;
  }
  if (recurringPlacement(next.id)) {
    const updated = addRecurringToDay(removed, next, today, isMain);
    return updated === removed ? data : updated;
  }

  if (next.inPlan !== false && next.date < today) {
    const copyId = automaticTaskId(next.id, today);
    const updated = transferTasks(
      removed,
      next.date,
      today,
      today,
      new Map([[next.id, copyId]]),
    );
    if (updated === removed) return data;
    return isMain ? makePlannedTaskMain(updated, copyId, today) : updated;
  }
  const withCandidate = householdTaskId(next.id)
    ? {
        ...removed,
        tasks: [...removed.tasks.filter((task) => task.id !== next.id), next],
      }
    : removed;
  const updated = addToDay(withCandidate, next.id, today, isMain);
  return updated === withCandidate ? data : updated;
}

export async function applyPlanReplacement({
  data,
  today,
  oldTask,
  next,
  household,
  setData,
}: {
  data: Diary;
  today: string;
  oldTask: Task;
  next: Task;
  household: HouseholdState;
  setData: UpdateDiary;
}) {
  const oldSharedId = householdTaskId(oldTask.id);
  const nextSharedId = householdTaskId(next.id);
  if (
    taskDoneForDay(data, oldTask, today) ||
    replacePlanTask(data, today, oldTask.id, next) === data
  )
    throw new Error('Replacement unavailable');
  if (oldSharedId || nextSharedId) {
    const session = household?.session;
    const saved =
      session &&
      (oldSharedId && nextSharedId
        ? await session.replaceHouseholdPlanTask(
            oldSharedId,
            nextSharedId,
            today,
          )
        : await session.planHouseholdTask(
            (nextSharedId ?? oldSharedId)!,
            today,
            Boolean(nextSharedId),
          ));
    if (!saved) throw new Error('Replacement unavailable');
  }
  setData((current) => replacePlanTask(current, today, oldTask.id, next));
  if (oldSharedId || nextSharedId) await household?.refresh();
}
