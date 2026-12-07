import { Text, View } from 'react-native';

import { calendarKindLabels } from '../data/calendarEvents';
import type { useCalendarMonth } from '../data/googleCalendar';
import { Card } from '../ui/components';
import { styles } from '../ui/styles';

type Calendar = ReturnType<typeof useCalendarMonth>;
const colors = {
  sport: '#DCECC7',
  health: '#DEEDF0',
  beauty: '#EFE2F5',
  personal: '#F7E9C7',
};

export function CalendarSchedule({
  calendar,
  date,
  mode,
}: {
  calendar: Calendar;
  date: string;
  mode: 'today' | 'calendar' | 'health';
}) {
  const { connection, loading, error, needsReconnect } = calendar;
  const events = calendar.events.filter(
    (event) =>
      event.date === date && (mode !== 'health' || event.kind !== 'personal'),
  );
  const connected = connection?.status.connected;
  const glyph = { sport: '◇', health: '♡', beauty: '✧', personal: '▦' };
  return (
    <Card
      journal
      title={
        mode === 'health'
          ? 'Календарь здоровья'
          : mode === 'calendar'
            ? 'События дня'
            : 'Расписание'
      }
      accessory={<Text style={styles.calendarBadge}>▦ Google Календарь</Text>}
    >
      {(!connected || needsReconnect) && (
        <Text style={styles.muted}>
          {connection?.availability === 'checking'
            ? 'Проверяю подключение…'
            : needsReconnect
              ? 'Подключи Google Календарь снова во вкладке «Данные».'
              : 'Подключение Google Календаря находится во вкладке «Данные».'}
        </Text>
      )}
      {!!error && !needsReconnect && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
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
          <Text style={styles.smallLabel}>
            {calendarKindLabels[event.kind]}
          </Text>
        </View>
      ))}
      <Text style={styles.muted}>
        {mode === 'today'
          ? 'События не занимают места в плане из 5 дел.'
          : mode === 'calendar'
            ? 'Только просмотр.'
            : 'Спорт, здоровье и красота.'}
      </Text>
    </Card>
  );
}
