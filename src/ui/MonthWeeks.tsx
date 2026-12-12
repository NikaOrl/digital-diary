import { Fragment, type ReactNode } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

import { dateKey, shift, startOfWeek } from '../../diary';

const weekdays = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'];

export function calendarMonth(month: string, offset = 0) {
  const first = new Date(`${month.slice(0, 7)}-01T12:00:00`);
  first.setMonth(first.getMonth() + offset);
  return first;
}

export function MonthWeeks({
  date,
  sixWeeks = false,
  weekStyle,
  weeksStyle,
  renderWeekday,
  renderDay,
}: {
  date: string;
  sixWeeks?: boolean;
  weekStyle: StyleProp<ViewStyle>;
  weeksStyle?: StyleProp<ViewStyle>;
  renderWeekday: (day: string) => ReactNode;
  renderDay: (day: string, inMonth: boolean) => ReactNode;
}) {
  const first = calendarMonth(date);
  const month = date.slice(0, 7);
  const start = startOfWeek(dateKey(first));
  const last = dateKey(
    new Date(first.getFullYear(), first.getMonth() + 1, 0, 12),
  );
  const rows = Array.from({ length: 6 }, (_, index) =>
    shift(start, index * 7),
  ).filter((day) => sixWeeks || day <= last);
  const weeks = rows.map((row) => (
    <View key={row} style={weekStyle}>
      {Array.from({ length: 7 }, (_, index) => {
        const day = shift(row, index);
        return (
          <Fragment key={day}>{renderDay(day, day.startsWith(month))}</Fragment>
        );
      })}
    </View>
  ));

  return (
    <>
      <View style={weekStyle}>
        {weekdays.map((day) => (
          <Fragment key={day}>{renderWeekday(day)}</Fragment>
        ))}
      </View>
      {weeksStyle ? <View style={weeksStyle}>{weeks}</View> : weeks}
    </>
  );
}
