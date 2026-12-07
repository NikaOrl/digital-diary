import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import {
  type FocusCategory,
  focusLabels,
  id,
  isDiaryDate,
  logFocus,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

export function ManualTime({
  today,
  category,
  task,
  setData,
  close,
}: {
  today: string;
  category: FocusCategory;
  task?: { id: string; title: string };
  setData: UpdateDiary;
  close: () => void;
}) {
  const [date, setDate] = useState(today);
  const [duration, setDuration] = useState('');
  const minutes = Number(duration);
  const valid =
    isDiaryDate(date) &&
    date <= today &&
    /^\d+$/.test(duration) &&
    minutes >= 1 &&
    minutes <= 1440;
  return (
    <Card title="Внести время вручную">
      <Text style={styles.muted}>{task?.title ?? focusLabels[category]}</Text>
      <TextInput
        style={styles.input}
        accessibilityLabel="Дата записи фокуса"
        placeholder="ГГГГ-ММ-ДД"
        value={date}
        onChangeText={setDate}
      />
      <TextInput
        style={styles.input}
        accessibilityLabel="Длительность фокуса в минутах"
        placeholder="Минуты"
        keyboardType="number-pad"
        value={duration}
        onChangeText={setDuration}
      />
      <Text style={styles.muted}>Запись добавится в фокус выбранного дня.</Text>
      <View style={styles.row}>
        <Button label="Отмена" onPress={close} />
        <Button
          active
          disabled={!valid}
          label="Сохранить"
          onPress={() => {
            if (!valid) return;
            const entry = {
              id: id(),
              date,
              minutes,
              category,
              taskId: task?.id,
              source: 'manual' as const,
            };
            setData((current) => logFocus(current, entry));
            close();
          }}
        />
      </View>
    </Card>
  );
}
