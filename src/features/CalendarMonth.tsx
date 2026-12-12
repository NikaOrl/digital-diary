import {
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { dateKey, shift, startOfWeek } from '../../diary';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';

export const calendarArt = {
  main: require('../ui/assets/sUhjj.png'),
  all: require('../ui/assets/Z6VGj.png'),
  mint: require('../ui/assets/CLhoc.png'),
  gold: require('../ui/assets/cHh4S.png'),
};
export const calendarMonthLabel = (date: string) => {
  const value = new Date(`${date}T12:00:00`);
  const month = new Intl.DateTimeFormat('ru', { month: 'long' }).format(value);
  return `${month[0].toUpperCase() + month.slice(1)} ${value.getFullYear()}`;
};
const weekdays = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'];

const noCounts = new Map<string, number>();
const noDays = new Map<
  string,
  { count: number; done: number; mainDone: boolean }
>();
const noSport = new Map<string, 'mint' | 'gold'>();
const noEvents = new Set<string>();
const noFocus: Record<string, number> = {};

export function CalendarMonth({
  selected,
  today,
  days = noDays,
  focus = noFocus,
  goal,
  sport = noSport,
  plannedCounts = noCounts,
  eventDates = noEvents,
  habitCounts,
  choose,
}: {
  selected: string;
  today: string;
  days?: ReadonlyMap<
    string,
    { count: number; done: number; mainDone: boolean }
  >;
  focus?: Record<string, number>;
  goal?: number;
  sport?: ReadonlyMap<string, 'mint' | 'gold'>;
  plannedCounts?: ReadonlyMap<string, number>;
  eventDates?: ReadonlySet<string>;
  habitCounts?: ReadonlyMap<string, { done: number; count: number }>;
  choose: (date: string) => void;
}) {
  const wide = useWindowDimensions().width >= 920;
  const month = selected.slice(0, 7);
  const first = new Date(`${month}-01T12:00:00`);
  const start = startOfWeek(dateKey(first));
  const last = dateKey(new Date(first.getFullYear(), first.getMonth() + 1, 0));
  const rows = Array.from({ length: 6 }, (_, index) =>
    shift(start, index * 7),
  ).filter((day) => day <= last);
  const move = (by: number) =>
    choose(dateKey(new Date(first.getFullYear(), first.getMonth() + by, 1)));
  return (
    <Card
      title={calendarMonthLabel(selected)}
      style={local.calendar}
      accessory={
        <View style={styles.row}>
          <Button
            label="‹"
            accessibilityLabel="Предыдущий месяц"
            style={styles.compactButton}
            onPress={() => move(-1)}
          />
          <Button
            label="Сегодня"
            accessibilityLabel="Календарь: сегодня"
            style={styles.compactButton}
            onPress={() => choose(today)}
          />
          <Button
            label="›"
            accessibilityLabel="Следующий месяц"
            style={styles.compactButton}
            onPress={() => move(1)}
          />
        </View>
      }
    >
      <View style={local.week}>
        {weekdays.map((day) => (
          <View key={day} style={local.column}>
            <Text style={local.weekday}>{day}</Text>
          </View>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row} style={local.week}>
          {Array.from({ length: 7 }, (_, index) => {
            const date = shift(row, index);
            if (!date.startsWith(month))
              return <View key={date} style={local.column} />;
            const habitDay = habitCounts?.get(date);
            const habitComplete = habitDay && habitDay.done === habitDay.count;
            const history = date < today;
            const entry = days.get(date);
            const training = sport.get(date);
            const planned = !history ? plannedCounts.get(date) : undefined;
            const hasEvents = eventDates.has(date);
            const award =
              history && entry
                ? entry.done === entry.count
                  ? 'all'
                  : entry.mainDone
                    ? 'main'
                    : undefined
                : undefined;
            const count = habitDay
              ? `${habitDay.done}/${habitDay.count}`
              : entry
                ? `${entry.done}/${entry.count}`
                : planned
                  ? `0/${planned}`
                  : undefined;
            const minutes =
              goal !== undefined &&
              history &&
              (entry || focus[date] !== undefined)
                ? `${focus[date] ?? 0}/${goal}`
                : undefined;
            const active = selected === date;
            const actual = date === today;
            const back = active
              ? training
                ? '#2F5645'
                : '#1F3A12'
              : habitComplete
                ? '#F5E7CA'
                : habitDay?.done
                  ? '#F2EAF4'
                  : training === 'mint'
                    ? '#D6ECD7'
                    : training === 'gold'
                      ? '#F5E7CA'
                      : award === 'all'
                        ? '#F2EAF4'
                        : award === 'main'
                          ? '#FBF3E4'
                          : entry || planned || hasEvents
                            ? '#F0F3EB'
                            : '#FFFFFF';
            const border = actual
              ? '#C98FD3'
              : active
                ? back
                : training === 'mint'
                  ? '#73A881'
                  : training === 'gold'
                    ? '#A9742E'
                    : '#DFE5D9';
            return (
              <View key={date} style={local.column}>
                <TouchPressable
                  dense
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={[
                    date,
                    actual ? 'Сегодня' : '',
                    count && `${habitCounts ? 'Привычки' : 'Дела'} ${count}`,
                    !entry && planned && `Запланировано: ${planned}`,
                    hasEvents && 'События',
                    minutes && `Фокус ${minutes}`,
                    training && 'Спорт',
                    award === 'all'
                      ? 'Все дела выполнены'
                      : award === 'main'
                        ? 'Главное дело выполнено'
                        : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={() => choose(date)}
                  style={[
                    local.cell,
                    {
                      height: wide ? 63 : 47,
                      backgroundColor: back,
                      borderColor: border,
                      borderWidth: actual || training ? 2 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      local.number,
                      wide && { fontSize: 14 },
                      active && local.inverse,
                    ]}
                  >
                    {Number(date.slice(8))}
                  </Text>
                  {award && (
                    <Image
                      accessible={false}
                      source={calendarArt[award]}
                      style={[local.award, wide && { width: 25, height: 25 }]}
                    />
                  )}
                  {training && (
                    <Image
                      accessible={false}
                      source={calendarArt[training]}
                      style={[
                        local.training,
                        wide && { width: 22, height: 22 },
                      ]}
                    />
                  )}
                  {!training && hasEvents && !award && (
                    <View
                      style={[local.eventMark, active && local.inverseMark]}
                    />
                  )}
                  {(count ||
                    actual ||
                    (history && !minutes && !training && !hasEvents)) && (
                    <Text style={[local.detail, active && local.inverse]}>
                      {count || (actual ? (wide ? 'Сегодня' : 'СЕГ') : '—')}
                    </Text>
                  )}
                  {minutes && (
                    <Text style={[local.focus, active && local.focusInverse]}>
                      {minutes}
                      {wide ? ' мин' : ''}
                    </Text>
                  )}
                </TouchPressable>
              </View>
            );
          })}
        </View>
      ))}
      {habitCounts ? (
        <Text style={styles.smallLabel}>
          Золотая ячейка — все привычки отмечены.
        </Text>
      ) : (
        <View style={local.legend}>
          <View style={[styles.row, { gap: 16 }]}>
            <View style={styles.row}>
              <Image source={calendarArt.main} style={local.legendStamp} />
              <Text style={styles.smallLabel}>Главное дело</Text>
            </View>
            <View style={styles.row}>
              <Image source={calendarArt.all} style={local.legendStamp} />
              <Text style={styles.smallLabel}>Все дела</Text>
            </View>
          </View>
          <Text style={styles.smallLabel}>
            3/5 — выполненные дела · 35/60 — фокус в минутах
          </Text>
          <Text style={styles.smallLabel}>
            В будущих датах учтены задачи на дату и дедлайны · точка — событие
            Google
          </Text>
          {wide && (
            <Text style={styles.smallLabel}>
              Звезда за главное. Цветок вместо звезды, когда сделано всё.
            </Text>
          )}
          <View style={styles.row}>
            <Image
              source={calendarArt.mint}
              style={{ width: 14, height: 14 }}
            />
            <Text style={[styles.smallLabel, { flex: 1 }]}>
              Обложка спорта: мятная — из расписания, золотая — вручную
            </Text>
          </View>
        </View>
      )}
    </Card>
  );
}

const local = StyleSheet.create({
  calendar: { paddingHorizontal: 16, paddingVertical: 16, gap: 5 },
  week: { flexDirection: 'row', gap: 4 },
  column: { flex: 1, minWidth: 0 },
  weekday: {
    paddingHorizontal: 4,
    paddingTop: 9,
    paddingBottom: 5,
    fontSize: 10,
    color: '#53634E',
    fontWeight: '700',
  },
  cell: {
    borderRadius: 9,
    paddingHorizontal: 4,
    paddingTop: 2,
    position: 'relative',
  },
  number: { fontSize: 11, fontWeight: '800', color: '#1F3A12' },
  eventMark: {
    position: 'absolute',
    right: 4,
    top: 5,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#57754D',
  },
  inverseMark: { backgroundColor: '#FFFFFF' },
  inverse: { color: '#FFFFFF' },
  detail: {
    position: 'absolute',
    bottom: 15,
    left: 4,
    fontSize: 9,
    fontWeight: '600',
    color: '#53634E',
  },
  focus: {
    position: 'absolute',
    bottom: 3,
    left: 3,
    right: 3,
    textAlign: 'center',
    fontSize: 8,
    lineHeight: 11,
    color: '#593469',
    borderRadius: 4,
    backgroundColor: '#EEE6F4',
  },
  focusInverse: { color: '#FFFFFF', backgroundColor: '#FFFFFF25' },
  award: {
    position: 'absolute',
    width: 18,
    height: 18,
    top: 1,
    right: 1,
    transform: [{ rotate: '8deg' }],
  },
  training: {
    position: 'absolute',
    width: 14,
    height: 14,
    bottom: 13,
    right: 2,
  },
  legend: {
    borderTopWidth: 1,
    borderColor: '#DFE5D9',
    paddingTop: 7,
    gap: 3,
    marginTop: 7,
  },
  legendStamp: { width: 23, height: 23 },
});
