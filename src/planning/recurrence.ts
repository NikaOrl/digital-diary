import { dateKey, type Diary, type RecurringTask, shift } from '../../diary';
import { diaryLists } from './taskLists';

function nextOccurrence(task: RecurringTask) {
  if (!task.completedOn) return undefined;
  if (task.unit === 'days' || task.unit === 'weeks') {
    return shift(
      task.completedOn,
      task.interval * (task.unit === 'weeks' ? 7 : 1),
    );
  }

  const next = new Date(`${task.completedOn}T12:00:00`);
  const completedDay = next.getDate();
  const months = task.interval * (task.unit === 'years' ? 12 : 1);
  next.setDate(1);
  next.setMonth(next.getMonth() + months + 1, 0);
  next.setDate(Math.min(completedDay, next.getDate()));
  return dateKey(next);
}

export function recurringDueDate(diary: Diary, task: RecurringTask) {
  const list = diaryLists(diary).find((entry) => entry.id === task.listId);
  const startsOn = list?.startsOn;
  const next = nextOccurrence(task);
  return startsOn && (!next || startsOn > next) ? startsOn : next;
}
