import { useState } from 'react';
import { Text, TextInput } from 'react-native';

import {
  changeFocusMinutes,
  type FocusCategory,
  focusLabels,
  id,
  isDiaryDate,
  logFocus,
  type Task,
} from '../../diary';
import { type FocusEntry, focusReference } from '../data/focusReference';
import type { UpdateDiary } from '../data/types';
import { DatePicker } from '../ui/DatePicker';
import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

export function ManualTime({
  today,
  category,
  task,
  entry,
  title,
  setData,
  close,
}: {
  today: string;
  category: FocusCategory;
  task?: Pick<Task, 'id' | 'title' | 'source'>;
  entry?: FocusEntry;
  title?: string;
  setData: UpdateDiary;
  close: () => void;
}) {
  const [date, setDate] = useState(entry?.date ?? today);
  const [duration, setDuration] = useState(entry ? String(entry.minutes) : '');
  const minutes = Number(duration);
  const valid =
    isDiaryDate(date) &&
    date <= today &&
    /^\d+$/.test(duration) &&
    minutes >= 1 &&
    minutes <= 1440;
  return (
    <EditorDialog maxWidth={420} onClose={close}>
      <DialogPanel
        journal
        title={entry ? 'Изменить время' : 'Внести время вручную'}
        onClose={close}
      >
        <Text style={styles.muted}>
          {title ??
            task?.title ??
            (category === 'personal' ? 'Фокус' : focusLabels[category])}
        </Text>
        {!entry && (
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
          {entry
            ? 'Итог дня и время по делу обновятся.'
            : 'Запись добавится в фокус выбранного дня.'}
        </Text>
        <DialogActions>
          <DialogActionButton label="Отмена" onPress={close} />
          <DialogActionButton
            tone="primary"
            disabled={!valid}
            label="Сохранить"
            onPress={() => {
              if (!valid) return;
              const newId = id();
              setData((current) =>
                entry
                  ? changeFocusMinutes(current, entry.id, minutes)
                  : logFocus(current, {
                      id: newId,
                      date,
                      minutes,
                      category,
                      taskId: task ? focusReference(task.id, task) : undefined,
                      source: 'manual',
                    }),
              );
              close();
            }}
          />
        </DialogActions>
      </DialogPanel>
    </EditorDialog>
  );
}
