import {
  type ContentChannel,
  contentChannels,
  dailyTaskCompletion,
  defaultDailyFocusMinutes,
  type Diary,
  id,
  isDiaryDate,
  type Task,
  taskDoneForDay,
  taskTimerMinutes,
  type Trip,
} from '../../diary';
import {
  automaticTaskId,
  dayPlanLimit,
  tasksForDay,
} from '../planning/dayPlan';

export const cellKey = (tripId: string, channel: ContentChannel) =>
  `${tripId}:${channel}`;

export const tripDateOf = (trip: Trip) => trip.tripDate ?? trip.createdOn;

export function createTrip(
  data: Diary,
  title: string,
  createdOn: string,
  tripDate: string,
): Diary {
  const trip: Trip = {
    id: id(),
    title: title.trim(),
    createdOn,
    tripDate,
    notes: {},
  };
  if (!trip.title || !isDiaryDate(tripDate)) return data;
  const tasks: Task[] = contentChannels.map((channel) => {
    const key = cellKey(trip.id, channel);
    return {
      id: key,
      title: `${trip.title} · ${channel}`,
      date: createdOn,
      createdOn,
      time: '',
      done: false,
      completion: { kind: 'focus', minutes: defaultDailyFocusMinutes },
      inPlan: false,
      source: { kind: 'content', externalId: key },
    };
  });
  return {
    ...data,
    trips: [...(data.trips ?? []), trip],
    tasks: [...data.tasks, ...tasks],
  };
}

export function liveCell(data: Diary, key: string) {
  return data.tasks.find(
    (task) =>
      task.source?.kind === 'content' &&
      task.source.externalId === key &&
      !task.transferredTo,
  );
}

function byContentPriority(data: Diary) {
  const cells = new Map(
    (data.trips ?? []).flatMap((trip) =>
      contentChannels.map(
        (channel, column) =>
          [
            cellKey(trip.id, channel),
            { date: tripDateOf(trip), column },
          ] as const,
      ),
    ),
  );
  function priority(task: Task) {
    const cell = task.source && cells.get(task.source.externalId);
    return (
      cell ?? {
        date: task.createdOn ?? task.date,
        column: contentChannels.length,
      }
    );
  }
  return (left: Task, right: Task) => {
    const first = priority(left);
    const second = priority(right);
    return (
      first.date.localeCompare(second.date) || first.column - second.column
    );
  };
}

function withDailyGoal(task: Task): Task {
  const completion = dailyTaskCompletion(task);
  return completion === task.completion ? task : { ...task, completion };
}

export function updateContentGoals(data: Diary, today: string): Diary {
  let changed = false;
  const tasks = data.tasks.map((task) => {
    if (
      task.source?.kind !== 'content' ||
      task.done ||
      task.transferredTo ||
      task.inPlan === false ||
      task.date < today
    )
      return task;
    const updated = withDailyGoal(task);
    if (updated === task || taskDoneForDay(data, task)) return task;
    changed = true;
    return updated;
  });
  return changed ? { ...data, tasks } : data;
}

export function contentPlanCandidates(
  data: Diary,
  today: string,
  manual = false,
) {
  return data.tasks
    .filter(
      (task) =>
        task.source?.kind === 'content' &&
        !task.done &&
        !task.transferredTo &&
        (manual || task.skipAutoPlanOn !== today) &&
        (task.inPlan === false || task.date < today) &&
        (task.createdOn ?? task.date) <= today,
    )
    .map(withDailyGoal)
    .sort(byContentPriority(data));
}

export function fillContentPlan(
  data: Diary,
  today: string,
  selectedId?: string,
): Diary {
  const planned = tasksForDay(data, today);
  const priority = byContentPriority(data);
  const content = planned.filter((task) => task.source?.kind === 'content');

  if (content.length) {
    if (selectedId !== undefined) return data;
    const rank = (task: Task) => {
      if (task.id === data.timerTaskId) return 0;
      if (taskTimerMinutes(data, task.id, today) > 0) return 1;
      if (task.id === data.days[today]?.mainTaskId) return 2;
      return task.done ? 4 : 3;
    };
    const kept = content.sort(
      (left, right) => rank(left) - rank(right) || priority(left, right),
    )[0];
    if (content.length === 1 && kept.completion?.kind === 'focus') return data;

    const removed = new Set(
      content.filter((task) => task.id !== kept.id).map((task) => task.id),
    );
    const day = data.days[today];
    return {
      ...data,
      tasks: data.tasks.map((task) => {
        if (task.id === kept.id || removed.has(task.id)) {
          return {
            ...task,
            inPlan: task.id === kept.id,
            completion: dailyTaskCompletion(task),
          };
        }
        return task;
      }),
      days:
        day?.mainTaskId && removed.has(day.mainTaskId)
          ? { ...data.days, [today]: { ...day, mainTaskId: undefined } }
          : data.days,
    };
  }

  if (planned.length >= dayPlanLimit(data, today)) return data;
  const candidates = contentPlanCandidates(
    data,
    today,
    selectedId !== undefined,
  );
  const next =
    selectedId === undefined
      ? candidates[0]
      : candidates.find((task) => task.id === selectedId);
  if (!next) return data;

  const copy = next.inPlan !== false;
  const assignment: Task = {
    ...next,
    id: copy ? automaticTaskId(next.id, today) : next.id,
    createdOn: next.createdOn ?? next.date,
    date: today,
    inPlan: true,
  };

  return {
    ...data,
    tasks: copy
      ? [
          ...data.tasks.map((task) =>
            task.id === next.id
              ? { ...task, transferredTo: assignment.id }
              : task,
          ),
          assignment,
        ]
      : data.tasks.map((task) => (task.id === next.id ? assignment : task)),
  };
}
