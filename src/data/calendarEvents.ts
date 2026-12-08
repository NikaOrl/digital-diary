import { dateKey, shift } from '../../diary';

export const calendarKindLabels = {
  sport: 'Спорт',
  health: 'Здоровье',
  beauty: 'Красота',
  personal: 'Личное',
} as const;
export type CalendarKind = keyof typeof calendarKindLabels;
export type GoogleEvent = {
  id: string;
  title: string;
  calendar: string;
  calendarId?: string;
  eventId?: string;
  writable?: boolean;
  kind?: string;
  start: string;
  end: string;
  allDay: boolean;
};
export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  time: string;
  kind: CalendarKind;
  google: GoogleEvent;
};
const timeFormat = new Intl.DateTimeFormat('ru', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function classify(...values: string[]): CalendarKind {
  for (const value of values) {
    const match = value
      .trim()
      .match(/^\[?(спорт|здоровье|красота)\]?(?:$|\s|:|—|-)/iu)?.[1]
      ?.toLowerCase();
    if (match === 'спорт') return 'sport';
    if (match === 'здоровье') return 'health';
    if (match === 'красота') return 'beauty';
  }
  return 'personal';
}

export function monthRange(month: string) {
  const start = new Date(`${month}-01T00:00:00`);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  return {
    min: start.toISOString(),
    max: end.toISOString(),
    first: dateKey(start),
    end: dateKey(end),
  };
}

export function arrangeEvents(
  events: GoogleEvent[],
  month: string,
): CalendarEvent[] {
  const { first, end } = monthRange(month);
  const rows: { event: CalendarEvent; order: string }[] = [];
  for (const event of events) {
    const startTime = new Date(event.start);
    const endTime = new Date(event.end);
    if (
      !Number.isFinite(startTime.getTime()) ||
      !Number.isFinite(endTime.getTime())
    )
      continue;
    const starts = event.allDay ? event.start : dateKey(startTime);
    const last = event.allDay
      ? shift(event.end, -1)
      : dateKey(new Date(Math.max(startTime.getTime(), endTime.getTime() - 1)));
    const kind =
      event.kind && Object.hasOwn(calendarKindLabels, event.kind)
        ? (event.kind as CalendarKind)
        : classify(event.calendar, event.title);
    for (
      let date = starts > first ? starts : first;
      date < end && date <= last;
      date = shift(date, 1)
    ) {
      const time = event.allDay
        ? 'Весь день'
        : date === starts
          ? timeFormat.format(startTime)
          : 'Продолжается';
      rows.push({
        event: {
          id: event.id,
          title: event.title,
          date,
          time,
          kind,
          google: event,
        },
        order: event.allDay ? '0' : date === starts ? `2${time}` : '1',
      });
    }
  }
  return rows
    .sort(
      (a, b) =>
        a.event.date.localeCompare(b.event.date) ||
        a.order.localeCompare(b.order) ||
        a.event.title.localeCompare(b.event.title),
    )
    .map((row) => row.event);
}
