import { type Diary, type Task } from '../../diary';
import { fillContentPlan } from '../data/content';
import { householdPlacementId, type HouseholdTask } from '../data/household';
import {
  addRecurringToDay,
  addToDay,
  automaticTaskId,
  dayPlanLimit,
  mainTaskSuggestions,
  taskPlanCandidates,
  tasksForDay,
  transferTasks,
} from './dayPlan';
import {
  type AssignedRecurringTask,
  recurringPlanCandidates,
} from './recurringPlan';

export function startDayComplete(diary: Diary, date: string) {
  const day = diary.days[date];
  return (
    day?.energy !== undefined &&
    day.mood !== undefined &&
    Boolean(day.mainTaskId)
  );
}

export function startDayCandidates(
  diary: Diary,
  date: string,
  rows: HouseholdTask[],
  ownerId?: string,
  assigned: AssignedRecurringTask[] = [],
  recurringClaims?: Parameters<typeof recurringPlanCandidates>[4],
) {
  const relocated = relocatedTasks(rows, ownerId);
  const local = taskPlanCandidates(diary, date, relocated);
  const planned = tasksForDay(diary, date);
  const content = tasksForDay(fillContentPlan(diary, date), date).filter(
    (task) => task.source?.kind === 'content',
  );
  const shared: Task[] = rows
    .filter(
      (task) =>
        ownerId &&
        !task.deleted_at &&
        !task.completed_on &&
        task.auto_plan !== false &&
        (!task.assignee_id || task.assignee_id === ownerId) &&
        (!task.claimed_by || task.claimed_by === ownerId) &&
        (task.skipped_by !== ownerId || task.skipped_day !== date) &&
        (task.schedule_kind !== 'date' ||
          !task.schedule_date ||
          task.schedule_date <= date),
    )
    .map((task) => ({
      id: householdPlacementId(task.id, date),
      title: task.title,
      date,
      time: '',
      done: false,
      inPlan: false,
      createdOn: task.created_at.slice(0, 10),
      schedule:
        task.schedule_kind && task.schedule_date
          ? { kind: task.schedule_kind, date: task.schedule_date }
          : undefined,
    }));

  const available =
    diary.days[date]?.planGenerated ||
    planned.length >= dayPlanLimit(diary, date)
      ? planned
      : [
          ...planned,
          ...local,
          ...recurringPlanCandidates(
            diary,
            date,
            ownerId,
            assigned,
            recurringClaims,
          ),
          ...shared,
          ...content,
        ];
  const unique = [
    ...new Map(available.map((task) => [task.id, task])).values(),
  ];
  const ranked = mainTaskSuggestions(diary, date, unique);
  const draft = unique.find((task) => task.id === diary.days[date]?.mainTaskId);
  return draft && !ranked.includes(draft) ? [...ranked, draft] : ranked;
}

export function selectStartTask(
  diary: Diary,
  date: string,
  taskId: string,
): Diary {
  if (diary.days[date]?.planGenerated)
    return addToDay(diary, taskId, date, true);
  return {
    ...diary,
    days: {
      ...diary.days,
      [date]: { ...diary.days[date], mainTaskId: taskId },
    },
  };
}

export function prepareStartPlan(
  diary: Diary,
  date: string,
  localMainId?: string,
  reserveShared = false,
  recurring: Task[] = [],
) {
  let prepared = diary;
  if (localMainId) {
    const isContent = tasksForDay(fillContentPlan(diary, date), date).some(
      (task) => task.id === localMainId && task.source?.kind === 'content',
    );
    if (isContent) prepared = fillContentPlan(diary, date);
    const withoutDraft = {
      ...prepared,
      days: {
        ...prepared.days,
        [date]: {
          ...prepared.days[date],
          mainTaskId: undefined,
        },
      },
    };
    const older = withoutDraft.tasks.find(
      (task) =>
        task.id === localMainId && task.inPlan !== false && task.date < date,
    );
    const recurringMain = recurring.find((task) => task.id === localMainId);
    if (recurringMain) {
      prepared = addRecurringToDay(withoutDraft, recurringMain, date, true);
    } else if (older) {
      const copy = automaticTaskId(older.id, date);
      prepared = addToDay(
        transferTasks(
          withoutDraft,
          older.date,
          date,
          date,
          new Map([[older.id, copy]]),
        ),
        copy,
        date,
        true,
      );
    } else {
      prepared = addToDay(withoutDraft, localMainId, date, true);
    }
  }
  const slots =
    dayPlanLimit(prepared, date) - tasksForDay(prepared, date).length;
  return slots > Number(reserveShared)
    ? fillContentPlan(prepared, date)
    : prepared;
}

export function markPlanGenerated(diary: Diary, date: string): Diary {
  return {
    ...diary,
    days: {
      ...diary.days,
      [date]: { ...diary.days[date], planGenerated: true },
    },
  };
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
