import { Text, View } from 'react-native';
import { useCalendarMonth } from '../data/googleCalendar';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

type Calendar = ReturnType<typeof useCalendarMonth>;
export function CalendarSchedule({ calendar, date, mode }: { calendar: Calendar; date: string; mode: 'today' | 'past' | 'health' }) {
  const { connection, loading, error } = calendar;
  const events = calendar.events.filter(event => event.date === date && (mode !== 'health' || event.kind !== 'Личное'));
  const colors = { 'Спорт': '#DCECC7', 'Здоровье': '#DEEDF0', 'Красота': '#EFE2F5', 'Личное': '#F7E9C7' };
  return <Card title={mode === 'health' ? 'Календарь здоровья' : mode === 'past' ? 'События дня' : 'Расписание'}>
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Text style={styles.points}>▦ Google Календарь</Text>
      {mode === 'today' && connection?.token && <Button label="Отключить" onPress={connection.disconnect} />}
    </View>
    {!connection?.configured ? <Text style={styles.muted}>Google Календарь не настроен для этой сборки.</Text> : !connection.token ?
      <Button label="Подключить Google Календарь" active disabled={!connection.ready} onPress={connection.connect} /> : null}
    {!!(error || connection?.error) && <Text accessibilityRole="alert" style={styles.error}>{error || connection?.error}</Text>}
    {error && connection?.token && <Button label="Подключить снова" onPress={connection.connect} />}
    {loading && <Text style={styles.muted}>Загружаю события…</Text>}
    {connection?.token && !loading && !error && !events.length && <Text style={styles.muted}>Нет событий на выбранный день.</Text>}
    {events.map(event => <View key={event.id} style={[styles.task, styles.row]}>
      <Text style={styles.muted}>{event.time}</Text><Text style={styles.taskTitle}>{event.title}</Text>
      <Text style={[styles.points, { backgroundColor: colors[event.kind] }]}>{event.kind}</Text>
    </View>)}
    <Text style={styles.muted}>{mode === 'today' ? 'События не занимают места в плане из 5 дел.' : mode === 'past' ? 'Только просмотр.' : 'Спорт, здоровье и красота.'}</Text>
  </Card>;
}
