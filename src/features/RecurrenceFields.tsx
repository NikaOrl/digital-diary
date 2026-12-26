import { Text, TextInput, View } from 'react-native';

import { recurrenceUnits, type RecurringTask } from '../../diary';
import { Button } from '../ui/components';
import { styles } from '../ui/styles';

const unitLabels = {
  days: 'Дни',
  weeks: 'Недели',
  months: 'Месяцы',
  years: 'Годы',
};

export function RecurrenceFields({
  count,
  unit,
  onCount,
  onUnit,
}: {
  count: string;
  unit: RecurringTask['unit'];
  onCount: (value: string) => void;
  onUnit: (value: RecurringTask['unit']) => void;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.smallLabel}>Интервал после выполнения</Text>
      <TextInput
        accessibilityLabel="Число дней, недель, месяцев или лет"
        keyboardType="number-pad"
        style={styles.input}
        value={count}
        maxLength={3}
        onChangeText={(text) => onCount(text.replace(/[^0-9]/g, ''))}
      />
      <View style={styles.row}>
        {recurrenceUnits.map((option) => (
          <Button
            key={option}
            label={unitLabels[option]}
            active={option === unit}
            onPress={() => onUnit(option)}
          />
        ))}
      </View>
    </View>
  );
}
