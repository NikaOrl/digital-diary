import { type Diary, focusLabels, type Task } from '../../diary';
import {
  type FocusEntry,
  focusReference,
  focusReferenceForEntry,
  focusTaskIndex,
} from './focusReference';
import type { HouseholdTask } from './household';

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
