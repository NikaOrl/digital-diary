import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { clockTime, dateKey, isDiaryDate, shift } from '../../diary';
import {
  type CalendarEvent,
  type CalendarKind,
  calendarKindLabels,
} from '../data/calendarEvents';
import {
  calendarError,
  type useGoogleConnection,
} from '../data/googleCalendar';
import { Button } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { useDialogRequest } from '../ui/dialogPending';
import { EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

type Connection = ReturnType<typeof useGoogleConnection>;

function localTime(value: string) {
  const date = new Date(value);
  return [date.getHours(), date.getMinutes()]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function CalendarEventEditor({
  connection,
  date,
  event,
  onClose,
}: {
  connection: Connection;
  date: string;
  event?: CalendarEvent;
  onClose: () => void;
}) {
  const original = event?.google;
  const [title, setTitle] = useState(original?.title ?? '');
  const [kind, setKind] = useState<CalendarKind>(event?.kind ?? 'personal');
  const [allDay, setAllDay] = useState(original?.allDay ?? false);
  const [startDate, setStartDate] = useState(
    original
      ? original.allDay
        ? original.start
        : dateKey(new Date(original.start))
      : date,
  );
  const [endDate, setEndDate] = useState(
    original
      ? original.allDay
        ? shift(original.end, -1)
        : dateKey(new Date(original.end))
      : date,
  );
  const [startTime, setStartTime] = useState(
    original && !original.allDay ? localTime(original.start) : '09:00',
  );
  const [endTime, setEndTime] = useState(
    original && !original.allDay ? localTime(original.end) : '10:00',
  );
  const [calendarId, setCalendarId] = useState(original?.calendarId ?? '');
  const [choices, setChoices] =
    useState<Awaited<ReturnType<Connection['loadSelection']>>>();
  const [error, setError] = useState('');
  const { pending: saving, begin, finish } = useDialogRequest();
  const [deniedConnection, setDeniedConnection] = useState<string>();
  const request = connection.request;
  const connectionId = connection.status.connectionId;

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    void request<Awaited<ReturnType<Connection['loadSelection']>>>(
      { action: 'calendars' },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setChoices(result);
        setCalendarId(
          (current) =>
            current ||
            result.calendars.find(
              (item) => item.writable && result.selected.includes(item.id),
            )?.id ||
            result.calendars.find((item) => item.writable)?.id ||
            '',
        );
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(calendarError(failure));
      });
    return () => controller.abort();
  }, [connectionId, request]);

  const targetCalendar = choices?.calendars.find(
    (item) => item.id === calendarId,
  );
  const eventUnavailable = Boolean(
    original && (!original.calendarId || !original.eventId),
  );
  const readOnly = Boolean(original && choices && !targetCalendar?.writable);
  const unsupportedEvent = Boolean(
    original &&
    !eventUnavailable &&
    targetCalendar?.writable &&
    original.writable === false,
  );
  const writeDenied = Boolean(
    connectionId && deniedConnection === connectionId,
  );
  const checkWritePermission =
    choices && (choices.canWrite !== true || writeDenied);
  const canSave = Boolean(
    choices?.canWrite &&
    targetCalendar?.writable &&
    !eventUnavailable &&
    !unsupportedEvent,
  );

  async function save() {
    if (!request || !canSave || connection.busy) return;
    if (
      !title.trim() ||
      !isDiaryDate(startDate) ||
      !isDiaryDate(endDate) ||
      (!allDay && (!clockTime(startTime) || !clockTime(endTime)))
    ) {
      setError(calendarError(new Error('invalid_event')));
      return;
    }
    const startAt = new Date(`${startDate}T${startTime}:00`);
    const endAt = new Date(`${endDate}T${endTime}:00`);
    if (
      allDay
        ? endDate < startDate
        : endAt <= startAt ||
          localTime(startAt.toISOString()) !== startTime ||
          localTime(endAt.toISOString()) !== endTime
    ) {
      setError(
        'Проверь, что время существует в твоём часовом поясе и событие заканчивается после начала.',
      );
      return;
    }
    const sameStart =
      original &&
      original.allDay === allDay &&
      (allDay
        ? original.start === startDate
        : dateKey(new Date(original.start)) === startDate &&
          localTime(original.start) === startTime);
    const sameEnd =
      original &&
      original.allDay === allDay &&
      (allDay
        ? original.end === shift(endDate, 1)
        : dateKey(new Date(original.end)) === endDate &&
          localTime(original.end) === endTime);
    const start = allDay
      ? startDate
      : sameStart
        ? new Date(original.start).toISOString()
        : startAt.toISOString();
    const end = allDay
      ? shift(endDate, 1)
      : sameEnd
        ? new Date(original.end).toISOString()
        : endAt.toISOString();
    if (!begin()) return;
    setError('');
    try {
      await request({
        action: 'save_event',
        calendarId,
        eventId: original?.eventId,
        keepTiming: Boolean(sameStart && sameEnd),
        title,
        kind,
        allDay,
        start,
        end,
      });
      connection.refresh();
      onClose();
    } catch (failure) {
      if (failure instanceof Error && failure.message === 'write_permission') {
        setDeniedConnection(connectionId);
      }
      setError(calendarError(failure));
    } finally {
      finish();
    }
  }

  async function enableEditing() {
    if (connection.pending) {
      connection.openConsent();
      return;
    }
    if (!begin()) return;
    try {
      await connection.start();
    } finally {
      finish();
    }
  }

  const calendars = choices?.calendars.filter((item) => item.writable) ?? [];
  const input = (
    label: string,
    value: string,
    change: (value: string) => void,
    placeholder?: string,
  ) => (
    <View style={styles.group}>
      <Text style={styles.smallLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        maxLength={label === 'Название' ? 250 : undefined}
        value={value}
        onChangeText={change}
        placeholder={placeholder}
        style={styles.input}
      />
    </View>
  );

  return (
    <EditorDialog
      maxWidth={620}
      pending={
        saving || connection.busy || Boolean(request && !choices && !error)
      }
      journal
      title={event ? 'Редактировать событие' : 'Новое событие'}
      onClose={onClose}
    >
      {event ? (
        <Text style={styles.muted}>{original?.calendar}</Text>
      ) : (
        <View style={styles.row}>
          {calendars.map((item) => (
            <Button
              key={item.id}
              label={item.title}
              active={item.id === calendarId}
              onPress={() => setCalendarId(item.id)}
            />
          ))}
        </View>
      )}
      {eventUnavailable && (
        <Text accessibilityRole="alert" style={styles.error}>
          В этой версии ответа Google нет данных для редактирования события.
          Обнови календарь и открой событие снова.
        </Text>
      )}
      {readOnly && !eventUnavailable && (
        <Text accessibilityRole="alert" style={styles.error}>
          Google разрешает этому аккаунту только просматривать этот календарь.
          Для редактирования владелец должен дать право менять события.
        </Text>
      )}
      {unsupportedEvent && (
        <Text accessibilityRole="alert" style={styles.error}>
          Этот тип события редактируется в Google Календаре.
        </Text>
      )}
      {checkWritePermission && !eventUnavailable && !readOnly && (
        <View style={styles.group}>
          <Text style={styles.muted}>
            Подтверди разрешение Google на изменение событий, затем вернись к
            форме.
          </Text>
          <Button
            label={
              connection.pending
                ? 'Открыть Google и дать доступ'
                : 'Разрешить редактирование'
            }
            disabled={connection.busy}
            onPress={() => void enableEditing()}
          />
          {!!connection.error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {connection.error}
            </Text>
          )}
        </View>
      )}
      {choices?.canWrite && !original && !calendars.length && (
        <Text style={styles.muted}>Нет календарей с правом записи.</Text>
      )}
      {input('Название', title, setTitle)}
      <View style={styles.row}>
        {Object.entries(calendarKindLabels).map(([key, label]) => (
          <Button
            key={key}
            label={label}
            active={key === kind}
            onPress={() => setKind(key as CalendarKind)}
          />
        ))}
      </View>
      <Button
        label="Весь день"
        active={allDay}
        onPress={() => setAllDay(!allDay)}
      />
      <Text style={styles.smallLabel}>Начало · дата</Text>
      <DatePicker
        label="Дата начала события"
        today={date}
        value={startDate}
        onChange={(value) => {
          setStartDate(value);
          if (startDate === endDate || value > endDate) setEndDate(value);
        }}
      />
      {!allDay && input('Начало · время', startTime, setStartTime, 'ЧЧ:ММ')}
      <Text style={styles.smallLabel}>Окончание · дата</Text>
      <DatePicker
        label="Дата окончания события"
        today={date}
        value={endDate}
        minDate={startDate}
        onChange={setEndDate}
      />
      {!allDay && input('Окончание · время', endTime, setEndTime, 'ЧЧ:ММ')}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <DialogActions>
        <DialogActionButton
          label="Отмена"
          disabled={saving}
          onPress={onClose}
        />
        <DialogActionButton
          label={saving ? 'Сохраняю…' : 'Сохранить'}
          tone="primary"
          disabled={saving || !canSave}
          onPress={() => void save()}
        />
      </DialogActions>
    </EditorDialog>
  );
}
