import { useState } from 'react';
import { Text, View } from 'react-native';

import type { useCalendarMonth } from '../data/googleCalendar';
import { calendarError } from '../data/googleCalendar';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

type Calendar = ReturnType<typeof useCalendarMonth>;
type Connection = NonNullable<Calendar['connection']>;
type Selection = Awaited<ReturnType<Connection['loadSelection']>>;
const colors = {
  Спорт: '#DCECC7',
  Здоровье: '#DEEDF0',
  Красота: '#EFE2F5',
  Личное: '#F7E9C7',
};

function CalendarSettings({ connection }: { connection: Connection }) {
  const [selection, setSelection] = useState<Selection>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function edit() {
    setBusy(true);
    setError('');
    try {
      setSelection(await connection.loadSelection());
    } catch (failure) {
      setError(calendarError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function save(draft: Selection) {
    setBusy(true);
    setError('');
    try {
      await connection.saveSelection(draft.connectionId, draft.selected);
      setSelection(undefined);
    } catch (failure) {
      setError(calendarError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.group}>
      {selection ? (
        <>
          {selection.calendars.map((item) => {
            const active = selection.selected.includes(item.id);
            return (
              <Button
                key={item.id}
                label={item.title}
                active={active}
                disabled={busy || (!active && selection.selected.length >= 12)}
                onPress={() =>
                  setSelection({
                    ...selection,
                    selected: active
                      ? selection.selected.filter((id) => id !== item.id)
                      : [...selection.selected, item.id],
                  })
                }
              />
            );
          })}
          <View style={styles.row}>
            <Button
              label="Сохранить календари"
              active
              disabled={busy}
              onPress={() => void save(selection)}
            />
            <Button
              label="Отмена"
              disabled={busy}
              onPress={() => {
                setSelection(undefined);
                setError('');
              }}
            />
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <Button
            label="Выбрать календари"
            disabled={busy}
            onPress={() => void edit()}
          />
          <Button label="Обновить" onPress={connection.refresh} />
          <Button
            label="Отключить"
            disabled={connection.busy}
            onPress={() => void connection.disconnect()}
          />
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

export function CalendarSchedule({
  calendar,
  date,
  mode,
}: {
  calendar: Calendar;
  date: string;
  mode: 'today' | 'past' | 'health';
}) {
  const { connection, loading, error, needsReconnect } = calendar;
  const events = calendar.events.filter(
    (event) =>
      event.date === date && (mode !== 'health' || event.kind !== 'Личное'),
  );
  const connected = connection?.status.connected;
  const [settings, setSettings] = useState(false);
  const glyph = { Спорт: '◇', Здоровье: '♡', Красота: '✧', Личное: '▦' };
  return (
    <Card
      journal
      title={
        mode === 'health'
          ? 'Календарь здоровья'
          : mode === 'past'
            ? 'События дня'
            : 'Расписание'
      }
      accessory={<Text style={styles.calendarBadge}>▦ Google Календарь</Text>}
    >
      {!connection?.signedIn ? (
        <Text style={styles.muted}>
          Войди в облачный аккаунт дневника, чтобы подключить календарь.
        </Text>
      ) : connection.availability === 'checking' ? (
        <Text style={styles.muted}>Проверяю подключение…</Text>
      ) : connection.availability === 'unavailable' ? (
        <Text style={styles.muted}>
          Сервер Google Календаря ещё не настроен.
        </Text>
      ) : connection.pending ? (
        <>
          <View style={styles.row}>
            <Button
              label="Открыть Google и дать доступ"
              active
              disabled={connection.busy}
              onPress={connection.openConsent}
            />
            <Button
              label="Получить новую ссылку"
              disabled={connection.busy}
              onPress={() => void connection.start()}
            />
          </View>
          <Text style={styles.muted}>
            После подтверждения вернись в дневник.
          </Text>
        </>
      ) : !connected || needsReconnect ? (
        <Button
          label={
            needsReconnect ? 'Подключить снова' : 'Подключить Google Календарь'
          }
          active
          disabled={connection.busy}
          onPress={() => void connection.start()}
        />
      ) : null}
      {mode === 'today' && connected && connection && !connection.pending && (
        <>
          {settings && (
            <CalendarSettings
              key={connection.status.connectionId}
              connection={connection}
            />
          )}
          <Button
            label={settings ? 'Скрыть настройки' : 'Настройки календаря'}
            style={styles.compactButton}
            onPress={() => setSettings(!settings)}
          />
        </>
      )}
      {!!(error || connection?.error) && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error || connection?.error}
        </Text>
      )}
      {loading && <Text style={styles.muted}>Загружаю события…</Text>}
      {connected && !loading && !error && !events.length && (
        <Text style={styles.muted}>Нет событий на выбранный день.</Text>
      )}
      {events.map((event) => (
        <View key={event.id} style={[styles.row, styles.sportEvent]}>
          <Text style={styles.smallLabel}>{event.time}</Text>
          <Text
            accessible={false}
            style={[styles.points, { backgroundColor: colors[event.kind] }]}
          >
            {glyph[event.kind]}
          </Text>
          <Text style={styles.taskTitle}>{event.title}</Text>
          <Text style={styles.smallLabel}>{event.kind}</Text>
        </View>
      ))}
      <Text style={styles.muted}>
        {mode === 'today'
          ? 'События не занимают места в плане из 5 дел.'
          : mode === 'past'
            ? 'Только просмотр.'
            : 'Спорт, здоровье и красота.'}
      </Text>
    </Card>
  );
}
