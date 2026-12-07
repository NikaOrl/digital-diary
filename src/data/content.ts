import {
  type ContentChannel,
  contentChannels,
  contentDailyMinutes,
  type Diary,
  id,
  isDiaryDate,
  type Task,
  taskCompletion,
  taskTimerMinutes,
  type Trip,
} from '../../diary';
import { dayLimit, tasksForDay } from '../planning/dayPlan';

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
      completion: { kind: 'focus', minutes: contentDailyMinutes },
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

export function plannedContentPriority(data: Diary) {
  const tripDates = new Map(
    (data.trips ?? []).flatMap((trip) =>
      contentChannels.map(
        (channel) => [cellKey(trip.id, channel), tripDateOf(trip)] as const,
      ),
    ),
  );
  return (task: Task) =>
    (task.source?.kind === 'content'
      ? tripDates.get(task.source.externalId)
      : undefined) ??
    task.createdOn ??
    task.date;
}

export function fillContentPlan(data: Diary, today: string): Diary {
  const planned = tasksForDay(data, today);
  const priority = plannedContentPriority(data);
  const content = planned.filter((task) => task.source?.kind === 'content');

  if (content.length) {
    const rank = (task: Task) => {
      if (task.id === data.timerTaskId) return 0;
      if (taskTimerMinutes(data, task.id, today) > 0) return 1;
      if (task.id === data.days[today]?.mainTaskId) return 2;
      return task.done ? 4 : 3;
    };
    const kept = content.sort(
      (left, right) =>
        rank(left) - rank(right) ||
        priority(left).localeCompare(priority(right)),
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
            completion: {
              kind: 'focus',
              minutes:
                task.completion?.kind === 'focus'
                  ? task.completion.minutes
                  : contentDailyMinutes,
            },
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

  if (planned.length >= dayLimit) return data;
  const [next] = data.tasks
    .filter(
      (task) =>
        task.source?.kind === 'content' &&
        !task.done &&
        !task.transferredTo &&
        (task.inPlan === false || task.date < today) &&
        (task.createdOn ?? task.date) <= today,
    )
    .sort((left, right) => priority(left).localeCompare(priority(right)));
  if (!next) return data;

  const copy = next.inPlan !== false;
  const assignment: Task = {
    ...next,
    id: copy ? id() : next.id,
    date: today,
    inPlan: true,
    completion: taskCompletion(next),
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
