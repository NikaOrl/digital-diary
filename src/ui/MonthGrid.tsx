import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { dateKey, shift, startOfWeek } from '../../diary';
import { Button, Card } from './components';
import { styles } from './styles';

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const monthFormat = new Intl.DateTimeFormat('ru', { month: 'long', year: 'numeric' });

export function MonthGrid({ title, selected, marks, details, move, select, decoration, tone }: {
  title: string; selected: string; marks: ReadonlyMap<string, string>;
  details?: ReadonlyMap<string, string>;
  decoration?: (day: string) => ReactNode;
  tone?: (day: string) => 'gold' | 'mint' | 'lilac' | undefined;
  move: (date: string) => void; select: (date: string) => void;
}) {
  const month = selected.slice(0, 7);
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5)) - 1;
  const first = new Date(year, monthIndex, 1, 12);
  const start = startOfWeek(dateKey(first));
  const last = dateKey(new Date(year, monthIndex + 1, 0, 12));
  const end = shift(startOfWeek(last), 6);
  const dates = Array.from({ length: 42 }, (_, index) => shift(start, index)).filter(date => date <= end);
  const moveMonth = (offset: number) => move(dateKey(new Date(year, monthIndex + offset, 1, 12)));

  return <Card title={title}>
    <View style={styles.row}>
      <Button label="←" accessibilityLabel="Предыдущий месяц" onPress={() => moveMonth(-1)} />
      <Text style={styles.heading}>{monthFormat.format(first)}</Text>
      <Button label="→" accessibilityLabel="Следующий месяц" onPress={() => moveMonth(1)} />
    </View>
    <View style={styles.calendarGrid}>
      {weekdays.map(day => <Text key={day} style={styles.calendarWeekday}>{day}</Text>)}
      {dates.map(date => {
        const mark = marks.get(date);
        const detail = details?.get(date);
        const color = tone?.(date);
        return <Pressable key={date} accessibilityRole="button"
          accessibilityLabel={[date, detail, mark].filter(Boolean).join(' · ')}
          accessibilityState={{ selected: selected === date }}
          onPress={() => select(date)}
          style={[styles.calendarCell, mark && styles.calendarMarked,
            color && { backgroundColor: { gold: '#FFF0BC', mint: '#D6ECD7', lilac: '#F1E5F6' }[color], borderColor: { gold: '#C89038', mint: '#73A881', lilac: '#C4A5D2' }[color] },
            selected === date && { borderColor: '#354E32', borderWidth: 2 }, !date.startsWith(month) && styles.calendarOutside]}>
          <Text style={styles.muted}>{Number(date.slice(8))}</Text>
          {detail && <Text style={styles.calendarDetail}>{detail}</Text>}
          {decoration ? decoration(date) : mark && <Text style={styles.calendarMark} accessible={false}>{mark === 'Все дела выполнены' ? '✿' : mark === 'Главное дело выполнено' ? '★' : '•'}</Text>}
        </Pressable>;
      })}
    </View>
  </Card>;
}
