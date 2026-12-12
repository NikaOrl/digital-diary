import type { Diary, Task } from '../../diary';
import { householdTaskId } from './household';

export type FocusEntry = NonNullable<Diary['focusLog']>[number];

const taskIndexes = new WeakMap<Task[], Map<string, Task>>();

export function focusTaskIndex(tasks: Task[]): ReadonlyMap<string, Task> {
  const cached = taskIndexes.get(tasks);
  if (cached) return cached;
  const index = new Map(tasks.map((task) => [task.id, task]));
  taskIndexes.set(tasks, index);
  return index;
}

export function timedPlacementOrigin(id: string) {
  return /^timed:(.+):\d{4}-\d{2}-\d{2}$/.exec(id)?.[1];
}

export function focusReference(taskId: string, task?: Pick<Task, 'source'>) {
  if (task?.source?.kind === 'content')
    return `focus:content:${task.source.externalId}`;
  const sharedId = householdTaskId(taskId);
  if (sharedId) return `focus:household:${sharedId}`;
  return timedPlacementOrigin(taskId) ?? taskId;
}

export function focusReferenceForEntry(
  entry: FocusEntry,
  tasks: ReadonlyMap<string, Task>,
) {
  if (!entry.taskId) return undefined;
  return focusReference(entry.taskId, tasks.get(entry.taskId));
}
