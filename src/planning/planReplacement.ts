import { type Diary, type Task, taskDoneForDay } from '../../diary';
import { fillContentPlan } from '../data/content';
import {
  householdPlacementId,
  type HouseholdTask,
  householdTaskId,
} from '../data/household';
import type { UpdateDiary } from '../data/types';
import type { useHousehold } from '../data/useHousehold';
import {
  addRecurringToDay,
  addToDay,
  automaticTaskId,
  isPlanTimer,
  makePlannedTaskMain,
  planned,
  rankDayCandidates,
  removeFromDay,
  taskPlanCandidates,
  tasksForDay,
  transferTasks,
} from './dayPlan';
import { recurringPlacement, recurringPlanCandidates } from './recurringPlan';
import { relocatedTasks } from './startDay';
import { diaryLists } from './taskLists';

type HouseholdState = ReturnType<typeof useHousehold> | null;

export function sharedReplacementTask(row: HouseholdTask, today: string): Task {
  return {
    id: householdPlacementId(row.id, today),
    title: row.title,
    date: today,
    time: '',
    done: false,
    inPlan: false,
    createdOn: row.created_at.slice(0, 10),
    completion: row.focus_minutes
      ? { kind: 'focus', minutes: row.focus_minutes }
      : undefined,
    schedule:
      row.schedule_kind && row.schedule_date
        ? { kind: row.schedule_kind, date: row.schedule_date }
        : undefined,
  };
}

export function planReplacementCandidates(
  data: Diary,
  today: string,
  household: HouseholdState,
  oldTaskId: string,
) {
  const ownerId = household?.session?.ownerId;
  if (ownerId && (!household?.members || household.error)) return [];
  const rows = household?.tasks ?? [];
  const lists = new Map(diaryLists(data).map((list) => [list.id, list]));
  const plannedIds = new Set(tasksForDay(data, today).map((task) => task.id));
  const shared = rows.filter((row) => {
    const list = lists.get(row.list_id);
    return (
      ownerId &&
      !row.deleted_at &&
      !row.completed_on &&
      row.auto_plan !== false &&
      (!row.assignee_id || row.assignee_id === ownerId) &&
      (!row.claimed_by ||
        (row.claimed_by === ownerId && row.claimed_day !== today)) &&
      (row.skipped_day !== today || row.skipped_by !== ownerId) &&
      (list?.kind === 'tasks' || list?.kind === 'timer') &&
      list.planMode !== 'off' &&
      (row.schedule_kind !== 'date' ||
        Boolean(row.schedule_date && row.schedule_date <= today))
    );
  });

  const remaining = removeFromDay(data, oldTaskId, today);
  const remainingPlan = tasksForDay(remaining, today);
  const content = tasksForDay(fillContentPlan(remaining, today), today).filter(
    (task) => task.source?.kind === 'content' && !plannedIds.has(task.id),
  );
  const ranked = rankDayCandidates(
    data,
    today,
    [
      ...taskPlanCandidates(data, today, relocatedTasks(rows, ownerId)),
      ...recurringPlanCandidates(
        data,
        today,
        ownerId,
        household?.assignedRecurring,
        household?.recurringClaims,
      ),
      ...shared.map((row) => sharedReplacementTask(row, today)),
      ...content,
    ].filter((task) => !plannedIds.has(task.id)),
    remainingPlan,
    'replacement',
  );
  return ranked.slice(0, Math.max(10, ranked.filter(isPlanTimer).length));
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
    const updated = fillContentPlan(removed, today);
    if (tasksForDay(updated, today).some((task) => task.id === next.id))
      return isMain ? makePlannedTaskMain(updated, next.id, today) : updated;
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
