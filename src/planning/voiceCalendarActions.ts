import { clockTime, isDiaryDate, shift } from '../../diary';
import type { AssistantAction } from '../../supabase/functions/_shared/diaryAssistantAction';
import {
  type CalendarEvent,
  type CalendarKind,
  calendarKindLabels,
} from '../data/calendarEvents';
import type { useGoogleConnection } from '../data/googleCalendar';
import { type PrepareVoiceAction, uniqueVoiceMatch } from './voiceActions';

export function prepareVoiceCalendarAction(
  { type, targets }: AssistantAction,
  events: CalendarEvent[],
  connection: ReturnType<typeof useGoogleConnection> | null,
): ReturnType<PrepareVoiceAction> | undefined {
  if (
    type !== 'create_calendar_event' &&
    type !== 'rename_calendar_event' &&
    type !== 'tag_calendar_event'
  )
    return;
  if (!connection?.status.connected || !connection.request)
    return 'Сначала подключи Google Календарь во вкладке «Данные».';
  const request = connection.request;
  if (type === 'create_calendar_event') {
    const [title, calendarName, date, startTime, endTime] = targets;
    const allDay = startTime === 'all-day' && endTime === 'all-day';
    if (
      !isDiaryDate(date) ||
      (!allDay &&
        (!clockTime(startTime) || !clockTime(endTime) || startTime >= endTime))
    )
      return 'Укажи дату, начало и конец события.';
    const start = allDay
      ? date
      : new Date(`${date}T${startTime}:00`).toISOString();
    const end = allDay
      ? shift(date, 1)
      : new Date(`${date}T${endTime}:00`).toISOString();
    return {
      description: `Создать «${title}» · ${date} · ${allDay ? 'весь день' : `${startTime}–${endTime}`} · ${calendarName}`,
      apply: async () => {
        const choices = await connection.loadSelection();
        const calendar = uniqueVoiceMatch(
          choices.calendars.filter((entry) => entry.writable),
          calendarName,
        );
        if (!calendar) throw new Error('calendar_read_only');
        await request({
          action: 'save_event',
          title,
          calendarId: calendar.id,
          start,
          end,
          allDay,
          kind: 'personal',
        });
        connection.refresh();
      },
    };
  }
  const [title, value] = targets;
  const event = uniqueVoiceMatch(
    [...new Map(events.map((item) => [item.id, item])).values()],
    title,
  );
  const original = event?.google;
  if (
    !event ||
    !original?.writable ||
    !original.calendarId ||
    !original.eventId
  )
    return 'Уточни название события в доступном для записи календаре за этот месяц.';
  if (
    type === 'tag_calendar_event' &&
    !Object.hasOwn(calendarKindLabels, value)
  )
    return 'Выбери тип события: спорт, здоровье, красота или личное.';
  const kind =
    type === 'tag_calendar_event' ? (value as CalendarKind) : event.kind;
  return {
    description: `«${event.title}» · ${event.date} · ${type === 'rename_calendar_event' ? value : calendarKindLabels[kind]}`,
    apply: async () => {
      await request({
        action: 'save_event',
        calendarId: original.calendarId,
        eventId: original.eventId,
        title: type === 'rename_calendar_event' ? value : event.title,
        kind,
        allDay: original.allDay,
        start: original.start,
        end: original.end,
        keepTiming: true,
      });
      connection.refresh();
    },
  };
}
