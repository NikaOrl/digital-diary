import {
  type ContentChannel,
  contentChannels,
  type Diary,
  id,
  isDiaryDate,
  type Task,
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
  const available = dayLimit - tasksForDay(data, today).length;
  if (available <= 0) return data;
  const priority = plannedContentPriority(data);
  const queued = data.tasks
    .filter(
      (task) =>
        task.source?.kind === 'content' &&
        !task.done &&
        !task.transferredTo &&
        (task.inPlan === false || task.date < today) &&
        (task.createdOn ?? task.date) <= today,
    )
    .sort((left, right) => priority(left).localeCompare(priority(right)))
    .slice(0, available);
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
