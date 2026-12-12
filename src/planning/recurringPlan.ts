import type { Diary, RecurringTask, Task } from '../../diary';
import { nextOccurrence } from './recurrence';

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

export function recurringPlanCandidates(
  diary: Diary,
  today: string,
  ownerId?: string,
  assigned: AssignedRecurringTask[] = [],
): Task[] {
  return [
    ...(diary.recurringTasks ?? [])
      .filter((task) => !task.assigneeId || task.assigneeId === ownerId)
      .map((task) => ({ task, ownerId: undefined })),
    ...assigned.map((task) => ({ task, ownerId: task.ownerId })),
  ].flatMap(({ task, ownerId: sourceOwner }) => {
    const due = nextOccurrence(task);
    const id = recurringPlacementId(task.id, today, sourceOwner);
    if ((due && due > today) || diary.tasks.some((entry) => entry.id === id))
      return [];
    return [
      {
        id,
        title: task.title,
        time: '',
        date: today,
        done: false,
        inPlan: false,
        createdOn: due ?? today,
      },
    ];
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
