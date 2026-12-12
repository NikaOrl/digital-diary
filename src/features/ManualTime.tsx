import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  type FocusCategory,
  focusLabels,
  id,
  isDiaryDate,
  logFocus,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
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
  const fixedDay =
    task?.id.startsWith('timed:') || task?.id.startsWith('household:');
  const valid =
    isDiaryDate(date) &&
    date <= today &&
    (!fixedDay || date === today) &&
    /^\d+$/.test(duration) &&
    minutes >= 1 &&
    minutes <= 1440;
  return (
    <EditorDialog maxWidth={420} onClose={close}>
      <DialogPanel title="Внести время вручную" onClose={close}>
        <Text style={styles.muted}>{task?.title ?? focusLabels[category]}</Text>
        {!fixedDay && (
          <DatePicker
            label="Дата записи фокуса"
            value={date}
            today={today}
            onChange={setDate}
            maxDate={today}
          />
        )}
        <TextInput
          style={styles.input}
          accessibilityLabel="Длительность фокуса в минутах"
          placeholder="Минуты"
          keyboardType="number-pad"
          value={duration}
          onChangeText={setDuration}
        />
        <Text style={styles.muted}>
          Запись добавится в фокус выбранного дня.
        </Text>
        <View style={[styles.row, local.actions]}>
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
      </DialogPanel>
    </EditorDialog>
  );
}

const local = StyleSheet.create({ actions: { justifyContent: 'flex-end' } });
