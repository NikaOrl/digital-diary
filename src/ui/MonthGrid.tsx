import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { dateKey, shift, startOfWeek } from '../../diary';
import { Button, Card } from './components';
import { styles } from './styles';
import { TouchPressable } from './TouchPressable';

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const monthFormat = new Intl.DateTimeFormat('ru', {
  month: 'long',
  year: 'numeric',
});

export function MonthGrid({
  title,
  selected,
  monthDate = selected,
  marks,
  details,
  move,
  select,
  decoration,
  compact = false,
  minDate,
  maxDate,
  tone,
}: {
  title: string;
  compact?: boolean;
  minDate?: string;
  maxDate?: string;
  selected: string;
  monthDate?: string;
  marks: ReadonlyMap<string, string>;
  details?: ReadonlyMap<string, string>;
  decoration?: (day: string) => ReactNode;
  tone?: (day: string) => 'gold' | 'mint' | 'lilac' | undefined;
  move: (date: string) => void;
  select: (date: string) => void;
}) {
  const wide = useWindowDimensions().width >= 920 && !compact;
  const month = monthDate.slice(0, 7);
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5)) - 1;
  const first = new Date(year, monthIndex, 1, 12);
  const start = startOfWeek(dateKey(first));
  const last = dateKey(new Date(year, monthIndex + 1, 0, 12));
  const end = shift(startOfWeek(last), 6);
  const dates = Array.from({ length: 42 }, (_, index) =>
    shift(start, index),
  ).filter((date) => compact || date <= end);
  const moveMonth = (offset: number) =>
    move(dateKey(new Date(year, monthIndex + offset, 1, 12)));

  const caption = monthFormat.format(first);
  const arrows = (
    <View style={compact ? local.navigation : styles.row}>
      <Button
        label="‹"
        style={compact ? local.arrow : styles.compactButton}
        accessibilityLabel="Предыдущий месяц"
        disabled={Boolean(minDate && month <= minDate.slice(0, 7))}
        onPress={() => moveMonth(-1)}
      />
      {compact && (
        <Text numberOfLines={1} style={local.caption}>
          {caption}
        </Text>
      )}
      <Button
        label="›"
        style={compact ? local.arrow : styles.compactButton}
        accessibilityLabel="Следующий месяц"
        disabled={Boolean(maxDate && month >= maxDate.slice(0, 7))}
        onPress={() => moveMonth(1)}
      />
    </View>
  );
  const grid = (
    <>
      <View style={styles.calendarWeek}>
        {weekdays.map((day) => (
          <Text
            key={day}
            style={[styles.calendarWeekday, compact && local.weekday]}
          >
            {day.toUpperCase()}
          </Text>
        ))}
      </View>
      <View style={styles.group}>
        {Array.from({ length: dates.length / 7 }, (_, index) => (
          <View key={index} style={styles.calendarWeek}>
            {dates.slice(index * 7, index * 7 + 7).map((date) => {
              if (!date.startsWith(month))
                return (
                  <View
                    key={date}
                    style={[styles.calendarSpacer, compact && local.spacer]}
                  />
                );
              const disabled = Boolean(
                (minDate && date < minDate) || (maxDate && date > maxDate),
              );
              const mark = marks.get(date);
              const detail = details?.get(date);
              const color = tone?.(date);
              return (
                <TouchPressable
                  dense
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={[date, detail, mark]
                    .filter(Boolean)
                    .join(' · ')}
                  accessibilityState={{ selected: selected === date, disabled }}
                  disabled={disabled}
                  onPress={() => select(date)}
                  style={[
                    styles.calendarCell,
                    compact && local.cell,
                    disabled && styles.disabled,
                    wide && { minHeight: 61 },
                    mark && styles.calendarMarked,
                    color && {
                      backgroundColor: {
                        gold: '#FFF0BC',
                        mint: '#D6ECD7',
                        lilac: '#F1E5F6',
                      }[color],
                      borderColor: {
                        gold: '#C89038',
                        mint: '#73A881',
                        lilac: '#C4A5D2',
                      }[color],
                    },
                    selected === date && {
                      borderColor: '#354E32',
                      borderWidth: 2,
                    },
                  ]}
                >
                  <Text style={styles.calendarNumber}>
                    {Number(date.slice(8))}
                  </Text>
                  {detail?.split(' · ').map((part, index) => (
                    <Text
                      key={index}
                      style={[
                        styles.calendarDetail,
                        (index > 0 ||
                          (!!tone &&
                            detail.split(' · ').length === 1 &&
                            part.includes('/'))) &&
                          styles.calendarFocus,
                      ]}
                    >
                      {part}
                    </Text>
                  ))}
                  {decoration
                    ? decoration(date)
                    : mark && (
                        <Text style={styles.calendarMark} accessible={false}>
                          {mark === 'Все дела выполнены'
                            ? '✿'
                            : mark === 'Главное дело выполнено'
                              ? '★'
                              : '•'}
                        </Text>
                      )}
                </TouchPressable>
              );
            })}
          </View>
        ))}
      </View>
    </>
  );

  if (compact)
    return (
      <>
        {arrows}
        {grid}
      </>
    );
  return (
    <Card
      title={title === 'Месячный календарь' ? caption : title}
      accessory={arrows}
    >
      {title !== 'Месячный календарь' && (
        <Text style={styles.sectionLabel}>{caption.toUpperCase()}</Text>
      )}
      {grid}
    </Card>
  );
}

const local = StyleSheet.create({
  navigation: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { width: 44, height: 44 },
  caption: {
    flex: 1,
    minWidth: 0,
    textAlign: 'center',
    fontWeight: '700',
    color: '#243321',
    fontSize: 15,
  },
  weekday: { textAlign: 'center' },
  cell: {
    height: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spacer: { height: 44 },
});
