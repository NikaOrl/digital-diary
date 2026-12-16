import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { shift } from '../../../diary';
import { type Tracker, trackerPalettes } from '../../data/trackers';
import { styles } from '../../ui/styles';

const months = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];
const weekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const pitch = 14;

function yearGrid(year: string) {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const weekday = new Date(`${first}T12:00:00`).getDay();
  const weeks: string[][] = [];
  for (let week = shift(first, -weekday); week <= last; week = shift(week, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => shift(week, index)));
  }
  return weeks;
}

export function TrackerHeatmap({
  tracker,
  year,
  day,
  today,
}: {
  tracker: Tracker;
  year: string;
  day: string;
  today: string;
}) {
  const weeks = useMemo(() => yearGrid(year), [year]);
  const options = new Map(
    tracker.options.map((option, index) => [
      option.id,
      { label: option.title, color: trackerPalettes[tracker.palette][index] },
    ]),
  );
  const recorded = Object.keys(tracker.entries).filter((date) =>
    date.startsWith(year),
  ).length;

  return (
    <View style={local.panel}>
      <Text style={styles.smallLabel}>Отмечено дней: {recorded}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator
        accessibilityLabel={`${tracker.title}, ${year}`}
      >
        <View style={local.grid}>
          <View style={local.axis}>
            <View style={local.monthSlot} />
            {weekdays.map((label, index) => (
              <Text key={label} style={local.weekday}>
                {index % 2 === 1 ? label : ''}
              </Text>
            ))}
          </View>
          {weeks.map((week) => {
            const month = week.find(
              (date) => date.startsWith(year) && date.endsWith('-01'),
            );
            return (
              <View key={week[0]} style={local.week}>
                <View style={local.monthSlot}>
                  {month && (
                    <Text style={local.month}>
                      {months[Number(month.slice(5, 7)) - 1]}
                    </Text>
                  )}
                </View>
                {week.map((date) => {
                  const option = options.get(tracker.entries[date]);
                  return (
                    <View key={date} style={local.slot}>
                      {date.startsWith(year) && (
                        <View
                          accessibilityLabel={`${date} · ${option?.label ?? 'Без отметки'}`}
                          style={[
                            local.cell,
                            { backgroundColor: option?.color ?? '#E4E9E0' },
                            date > today && local.future,
                            date === day && local.selected,
                          ]}
                        />
                      )}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const local = StyleSheet.create({
  panel: {
    padding: 10,
    borderWidth: 1,
    borderColor: '#DEE5DA',
    borderRadius: 10,
  },
  grid: { flexDirection: 'row', marginTop: 4, paddingBottom: 4 },
  axis: { width: 28 },
  week: { width: pitch },
  monthSlot: { height: 22 },
  month: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 36,
    fontSize: 12,
    color: '#465646',
  },
  weekday: { height: pitch, fontSize: 11, color: '#465646' },
  slot: { height: pitch, justifyContent: 'center' },
  cell: {
    width: 11,
    height: 11,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: '#263F321A',
  },
  selected: { borderWidth: 2, borderColor: '#17382A' },
  future: { opacity: 0.46 },
});
