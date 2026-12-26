import type { Diary, RecurringTask, Task } from '../../diary';
import { recurringDueDate } from './recurrence';
import { diaryLists, listPlanMode } from './taskLists';

export type AssignedRecurringTask = RecurringTask & { ownerId: string };

export const recurringPlacementId = (
  taskId: string,
  day: string,
  ownerId?: string,
) => `recurring:${ownerId ?? 'local'}:${taskId}:${day}`;

export function recurringPlacement(id: string) {
  const match = /^recurring:([^:]+):([^:]+):(\d{4}-\d{2}-\d{2})$/.exec(id);
  return match
    ? {
        ownerId: match[1] === 'local' ? undefined : match[1],
        taskId: match[2],
        day: match[3],
      }
    : undefined;
}

export function recurringDayTask(
  task: RecurringTask,
  today: string,
  due?: string,
  ownerId?: string,
): Task {
  return {
    id: recurringPlacementId(task.id, today, ownerId),
    title: task.title,
    description: task.description,
    listId: task.listId,
    time: '',
    date: today,
    done: false,
    inPlan: false,
    createdOn: due ?? today,
  };
}

export function recurringPlanCandidates(
  diary: Diary,
  today: string,
  ownerId?: string,
  assigned: AssignedRecurringTask[] = [],
  claims: readonly { task_id: string; owner_id: string }[] = [],
): Task[] {
  const lists = new Map(diaryLists(diary).map((list) => [list.id, list]));
  return [
    ...(diary.recurringTasks ?? [])
      .filter((task) => !task.assigneeId || task.assigneeId === ownerId)
      .map((task) => ({ task, ownerId: undefined })),
    ...assigned.map((task) => ({ task, ownerId: task.ownerId })),
  ].flatMap(({ task, ownerId: sourceOwner }) => {
    const due = recurringDueDate(diary, task);

    if (
      listPlanMode(lists.get(task.listId), today) === 'off' ||
      (due && due > today) ||
      claims.some(
        (claim) => claim.task_id === task.id && claim.owner_id !== ownerId,
      ) ||
      diary.tasks.some((entry) => {
        const placement = recurringPlacement(entry.id);
        return placement?.taskId === task.id && placement.day === today;
      })
    )
      return [];
    return [recurringDayTask(task, today, due, sourceOwner)];
  });
}

export function markRecurringPlanTask(
  diary: Diary,
  id: string,
  day: string,
  done: boolean,
): Diary {
  if (
    !diary.tasks.some(
      (task) => task.id === id && task.date === day && task.inPlan !== false,
    )
  )
    return diary;
  return {
    ...diary,
    tasks: diary.tasks.map((task) =>
      task.id === id
        ? { ...task, done, completedOn: done ? day : undefined }
        : task,
    ),
  };
}
