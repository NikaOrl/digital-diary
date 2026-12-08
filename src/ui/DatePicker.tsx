import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isDiaryDate } from '../../diary';
import { Button } from './components';
import { EditorDialog } from './EditorDialog';
import { MonthGrid } from './MonthGrid';
import { styles } from './styles';
import { TouchPressable } from './TouchPressable';

const noMarks = new Map<string, string>();
const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function DatePicker({
  label,
  value,
  today,
  onChange,
  clearable = false,
  minDate,
  maxDate,
}: {
  label: string;
  value: string;
  today: string;
  onChange: (date: string) => void;
  clearable?: boolean;
  minDate?: string;
  maxDate?: string;
}) {
  const [month, setMonth] = useState<string>();
  const currentDate = isDiaryDate(value) ? value : today;
  const firstMonth =
    minDate && currentDate < minDate
      ? minDate
      : maxDate && currentDate > maxDate
        ? maxDate
        : currentDate;
  const caption = isDiaryDate(value)
    ? dateFormat.format(new Date(`${value}T12:00:00`))
    : 'Выбрать дату';

  return (
    <>
      <View style={styles.row}>
        <TouchPressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${caption}`}
          accessibilityState={{ expanded: Boolean(month) }}
          onPress={() => setMonth(month ? undefined : firstMonth)}
          style={[styles.button, local.trigger]}
        >
          <Text style={styles.buttonLabel}>▦ {caption}</Text>
        </TouchPressable>
        {clearable && value && (
          <Button
            label="Сбросить"
            accessibilityLabel={`Сбросить: ${label}`}
            onPress={() => {
              onChange('');
              setMonth(undefined);
            }}
          />
        )}
      </View>
      {month && (
        <EditorDialog maxWidth={360} onClose={() => setMonth(undefined)}>
          <MonthGrid
            title="Месячный календарь"
            compact
            minDate={minDate}
            maxDate={maxDate}
            monthDate={month}
            marks={noMarks}
            selected={value}
            move={setMonth}
            select={(date) => {
              onChange(date);
              setMonth(undefined);
            }}
          />
          <View style={local.footer}>
            <Button
              label="Закрыть календарь"
              onPress={() => setMonth(undefined)}
            />
          </View>
        </EditorDialog>
      )}
    </>
  );
}

const local = StyleSheet.create({
  trigger: { borderWidth: 1, borderColor: '#DFE5D9' },
  footer: { alignItems: 'flex-end', marginTop: 8 },
});
