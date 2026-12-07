import {
  type ContentChannel,
  contentChannels,
  type Diary,
  id,
  type Task,
} from '../../diary';
import { dayLimit, oldestFirst, tasksForDay } from '../planning/dayPlan';

export const cellKey = (tripId: string, channel: ContentChannel) =>
  `${tripId}:${channel}`;

export function createTrip(data: Diary, title: string, date: string): Diary {
  const trip = { id: id(), title: title.trim(), createdOn: date, notes: {} };
  if (!trip.title) return data;
  const tasks: Task[] = contentChannels.map((channel) => {
    const key = cellKey(trip.id, channel);
    return {
      id: key,
      title: `${trip.title} · ${channel}`,
      date,
      createdOn: date,
      time: '',
      done: false,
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

export function fillContentPlan(data: Diary, today: string): Diary {
  const available = dayLimit - tasksForDay(data, today).length;
  if (available <= 0) return data;
  const queued = oldestFirst(
    data.tasks.filter(
      (task) =>
        task.source?.kind === 'content' &&
        !task.done &&
        !task.transferredTo &&
        (task.inPlan === false || task.date < today) &&
        (task.createdOn ?? task.date) <= today,
    ),
  ).slice(0, available);
  if (!queued.length) return data;
  const copies = new Map(
    queued
      .filter((task) => task.inPlan !== false)
      .map((task) => [task.id, id()]),
  );
  const keys = new Set(queued.map((task) => task.id));
  return {
    ...data,
    tasks: [
      ...data.tasks.map((task) =>
        !keys.has(task.id)
          ? task
          : copies.has(task.id)
            ? { ...task, transferredTo: copies.get(task.id) }
            : { ...task, date: today, inPlan: true },
      ),
      ...queued
        .filter((task) => copies.has(task.id))
        .map((task) => ({ ...task, id: copies.get(task.id)!, date: today })),
    ],
  };
}
