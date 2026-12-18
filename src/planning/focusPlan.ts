import {
  dateKey,
  type Diary,
  logFocus,
  type Task,
  taskCompletion,
  taskTimerMinutes,
} from '../../diary';
import { focusReference } from '../data/focusReference';
import { tasksForDay } from './dayPlan';

export function focusPlanTasks(data: Diary, today: string) {
  return tasksForDay(data, today).filter(
    (task) => !task.transferredTo && taskCompletion(task).kind === 'focus',
  );
}

export function remainingTaskFocus(data: Diary, task: Task, date: string) {
  const goal = taskCompletion(task);
  return goal.kind === 'focus'
    ? Math.max(0, goal.minutes - taskTimerMinutes(data, task.id, date))
    : 0;
}

export function saveFocusTimer(
  data: Diary,
  minutes: number,
  at: number,
): Diary {
  if (data.timer === null && !data.timerRemaining) return data;
  const taskId = data.timerTaskId;
  const category = data.focusCategory ?? 'personal';
  const date = data.timerDate ?? dateKey(new Date(at));
  const task = data.tasks.find((item) => item.id === taskId);
  const updated =
    minutes > 0 && (taskId || category !== 'personal')
      ? logFocus(data, {
          id: `timer:${data.timer ?? at}`,
          date,
          minutes,
          category,
          taskId: taskId ? focusReference(taskId, task) : undefined,
          source: 'timer',
        })
      : data;

  return {
    ...updated,
    timer: null,
    timerRemaining: undefined,
    timerMinutes: undefined,
    timerTaskId: undefined,
    timerDate: undefined,
  };
}
