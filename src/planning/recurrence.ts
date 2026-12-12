import { dateKey, type RecurringTask, shift } from '../../diary';

export function nextOccurrence(task: RecurringTask) {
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
