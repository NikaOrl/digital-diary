import {
  type Diary,
  focusLabels,
  type Task,
  taskCompletion,
} from '../../diary';
import {
  type FocusEntry,
  focusReference,
  focusReferenceForEntry,
  focusTaskIndex,
  timedPlacementOrigin,
} from './focusReference';
import {
  householdPlacementId,
  type HouseholdTask,
  householdTaskId,
} from './household';

export function taskFocusEntries(
  diary: Diary,
  task: Pick<Task, 'id' | 'source'>,
) {
  const tasks = focusTaskIndex(diary.tasks);
  const reference = focusReference(task.id, task);
  return (diary.focusLog ?? []).filter(
    (entry) => focusReferenceForEntry(entry, tasks) === reference,
  );
}

export function focusTotalsByTask(diary: Diary) {
  const totals = new Map<string, number>();
  const tasks = focusTaskIndex(diary.tasks);
  for (const entry of diary.focusLog ?? []) {
    const reference = focusReferenceForEntry(entry, tasks);
    if (reference)
      totals.set(reference, (totals.get(reference) ?? 0) + entry.minutes);
  }
  return totals;
}

export function focusEntriesByDay(entries: FocusEntry[]) {
  const days = new Map<string, { minutes: number; entries: FocusEntry[] }>();
  for (const entry of entries) {
    const day = days.get(entry.date) ?? { minutes: 0, entries: [] };
    day.minutes += entry.minutes;
    day.entries.push(entry);
    days.set(entry.date, day);
  }
  return [...days].sort(([first], [second]) => second.localeCompare(first));
}

export function hasFocusTarget(entry: FocusEntry) {
  return Boolean(entry.taskId) || entry.category !== 'personal';
}

export function focusEntryTitles(diary: Diary, shared: HouseholdTask[]) {
  const tasks = focusTaskIndex(diary.tasks);
  const names = new Map(
    diary.tasks.map((task) => [focusReference(task.id, task), task.title]),
  );
  for (const task of shared) {
    if (!task.deleted_at) names.set(`focus:household:${task.id}`, task.title);
  }
  return (entry: FocusEntry) => {
    const reference = focusReferenceForEntry(entry, tasks);
    if (reference)
      return (
        names.get(reference) ?? tasks.get(entry.taskId ?? '')?.title ?? 'Дело'
      );
    return hasFocusTarget(entry)
      ? focusLabels[entry.category]
      : 'Старая запись';
  };
}

export function focusTaskChoices(
  diary: Diary,
  today: string,
  shared: HouseholdTask[],
  ownerId?: string,
) {
  const choices = new Map<string, Task>();
  const rowById = new Map(shared.map((row) => [row.id, row]));
  for (const task of diary.tasks) {
    if (
      task.transferredTo ||
      task.done ||
      taskCompletion(task).kind !== 'focus'
    )
      continue;
    const sharedId = householdTaskId(task.id);
    if (sharedId) {
      const row = rowById.get(sharedId);
      if (
        row &&
        (row.deleted_at ||
          row.completed_on ||
          (row.assignee_id && row.assignee_id !== ownerId) ||
          (row.claimed_day === today &&
            row.claimed_by &&
            row.claimed_by !== ownerId))
      )
        continue;
      if (task.date !== today) continue;
    }
    const origin = timedPlacementOrigin(task.id);
    if (origin && task.date !== today) continue;
    const reference = focusReference(task.id, task);
    if (
      !choices.has(reference) ||
      (task.date === today && task.inPlan !== false)
    )
      choices.set(reference, task);
  }
  for (const row of shared) {
    if (
      !ownerId ||
      row.deleted_at ||
      row.completed_on ||
      !row.focus_minutes ||
      (row.assignee_id && row.assignee_id !== ownerId) ||
      (row.claimed_day === today &&
        row.claimed_by &&
        row.claimed_by !== ownerId)
    )
      continue;
    const id = householdPlacementId(row.id, today);
    const reference = focusReference(id);
    if (!choices.has(reference))
      choices.set(reference, {
        id,
        title: row.title,
        date: today,
        time: '',
        done: false,
        inPlan: false,
        completion: { kind: 'focus', minutes: row.focus_minutes },
      });
  }
  return [...choices.values()];
}
