import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { isDiaryDate } from '../../diary';
import { Button } from '../ui/components';
import { MonthGrid } from '../ui/MonthGrid';
import { styles } from '../ui/styles';

const noMarks = new Map<string, string>();

export function TripDateField({
  value,
  today,
  onChange,
}: {
  value: string;
  today: string;
  onChange: (date: string) => void;
}) {
  const [month, setMonth] = useState<string>();

  return (
    <View style={styles.group}>
      <Text style={styles.heading}>Дата поездки</Text>
      <TextInput
        accessibilityLabel="Дата поездки"
        autoComplete="off"
        maxLength={10}
        placeholder="ГГГГ-ММ-ДД"
        style={styles.input}
        value={value}
        onChangeText={(date) => {
          onChange(date);
          if (month && isDiaryDate(date)) setMonth(date);
        }}
      />
      <Button
        label={month ? 'Скрыть календарь' : 'Выбрать в календаре'}
        onPress={() =>
          setMonth(month ? undefined : isDiaryDate(value) ? value : today)
        }
      />
      {month && (
        <MonthGrid
          title="Месячный календарь"
          selected={value}
          monthDate={month}
          marks={noMarks}
          move={setMonth}
          select={(date) => {
            onChange(date);
            setMonth(undefined);
          }}
        />
      )}
    </View>
  );
}
