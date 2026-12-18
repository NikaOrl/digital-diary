import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { shift } from '../../../diary';
import { type Tracker, trackerPalettes } from '../../data/trackers';
import { DayColorWheel } from '../../ui/DayColorWheel';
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
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const pitch = 14;

function yearGrid(year: string) {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const weekday = (new Date(`${first}T12:00:00`).getDay() + 6) % 7;
  const weeks: string[][] = [];
  for (let week = shift(first, -weekday); week <= last; week = shift(week, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => shift(week, index)));
  }
  return weeks;
}

type HeatmapProps = {
  year: string;
  day?: string;
  today: string;
  onSelectDay: (date: string) => void;
};

type DayMark = { colors: string[]; label: string };

export function TrackerHeatmap({
  tracker,
  ...props
}: HeatmapProps & { tracker: Tracker }) {
  const options = new Map(
    tracker.options.map((option, index) => [
      option.id,
      {
        label: option.title,
        colors: [trackerPalettes[tracker.palette][index]],
      },
    ]),
  );
  const marks = new Map(
    Object.entries(tracker.entries).flatMap(([date, id]) => {
      const option = options.get(id);
      return option ? [[date, option] as const] : [];
    }),
  );
  return <YearHeatmap {...props} title={tracker.title} marks={marks} />;
}

export function YearHeatmap({
  title,
  marks,
  year,
  day,
  today,
  onSelectDay,
}: HeatmapProps & {
  title: string;
  marks: ReadonlyMap<string, DayMark>;
}) {
  const weeks = useMemo(() => yearGrid(year), [year]);
  const recorded = [...marks.keys()].filter((date) =>
    date.startsWith(year),
  ).length;

  return (
    <View style={local.panel}>
      <Text style={styles.smallLabel}>Отмечено дней: {recorded}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator
        accessibilityLabel={`${title}, ${year}`}
      >
        <View style={local.grid}>
          <View style={local.axis}>
            <View style={local.monthSlot} />
            {weekdays.map((label) => (
              <Text key={label} style={local.weekday}>
                {label}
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
                  if (!date.startsWith(year))
                    return <View key={date} style={local.slot} />;
                  const mark = marks.get(date);
                  const cell = (
                    <View
                      style={[
                        local.cell,
                        date > today && local.future,
                        mark?.colors.length === 1 && {
                          backgroundColor: mark.colors[0],
                        },
                        date === day && local.selected,
                      ]}
                    >
                      {mark && mark.colors.length > 1 && (
                        <DayColorWheel colors={mark.colors} center={false} />
                      )}
                    </View>
                  );
                  return date > today ? (
                    <View key={date} style={local.slot}>
                      {cell}
                    </View>
                  ) : (
                    <Pressable
                      key={date}
                      accessibilityRole="button"
                      tabIndex={date === day ? 0 : -1}
                      accessibilityLabel={`${date} · ${mark?.label ?? 'Без отметки'}`}
                      onPress={() => onSelectDay(date)}
                      style={local.slot}
                    >
                      {cell}
                    </Pressable>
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
  weekday: { height: pitch, lineHeight: pitch, fontSize: 11, color: '#465646' },
  slot: { height: pitch, justifyContent: 'center' },
  cell: {
    width: 11,
    height: 11,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: '#263F321A',
    overflow: 'hidden',
    backgroundColor: '#E4E9E0',
  },
  selected: { borderWidth: 2, borderColor: '#17382A' },
  future: { opacity: 0.46 },
});
