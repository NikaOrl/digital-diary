import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { isDiaryDate, type Task } from '../../diary';
import { Button } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';

type Schedule = Task['schedule'];
const dateModes = [
  { key: 'none', label: 'Без своей даты' },
  { key: 'date', label: 'На дату' },
  { key: 'deadline', label: 'Дедлайн' },
] as const;

export function TaskForm({
  today,
  task,
  onSave,
  onCancel,
  disabled = false,
  timed = false,
  titleOnly = false,
}: {
  today: string;
  task?: Task;
  onSave: (title: string, schedule: Schedule, focusMinutes?: number) => void;
  timed?: boolean;
  titleOnly?: boolean;
  onCancel?: () => void;
  disabled?: boolean;
}) {
  const [duration, setDuration] = useState(
    String(task?.completion?.kind === 'focus' ? task.completion.minutes : 60),
  );
  const minutes = Number(duration);
  const [title, setTitle] = useState(task?.title ?? '');
  const [mode, setMode] = useState<(typeof dateModes)[number]['key']>(
    task?.schedule?.kind ?? 'none',
  );
  const [date, setDate] = useState(task?.schedule?.date ?? today);
  const pastDate = !task && mode !== 'none' && date < today;
  const canSave =
    !disabled &&
    Boolean(title.trim()) &&
    (!timed || (minutes >= 1 && minutes <= 1440)) &&
    (mode === 'none' || (isDiaryDate(date) && !pastDate));

  function submit() {
    if (!canSave) return;
    onSave(
      title.trim(),
      mode === 'none' ? undefined : { kind: mode, date },
      timed ? minutes : undefined,
    );
    if (!task && !onCancel) {
      setTitle('');
      setMode('none');
      setDate(today);
    }
  }

  const inline = Platform.OS === 'web' && !task && !onCancel;
  const timingLabel = <Text style={styles.muted}>Когда выполнить?</Text>;
  const submitButton = (
    <Button
      label={task ? 'Сохранить' : 'Добавить в список'}
      active
      disabled={!canSave}
      onPress={submit}
    />
  );

  const dateInput = mode !== 'none' && (
    <DatePicker
      label={mode === 'deadline' ? 'Дата дедлайна' : 'Дата выполнения'}
      value={date}
      today={today}
      minDate={task ? undefined : today}
      onChange={setDate}
    />
  );

  const timing = (
    <View style={[styles.row, inline && local.timing]}>
      {inline && timingLabel}
      <View style={[styles.row, (inline || task) && local.dateModes]}>
        {dateModes.map(({ key, label }) =>
          inline || task ? (
            <TouchPressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: key === mode }}
              style={[
                styles.button,
                local.dateOption,
                key === mode && local.selectedDateOption,
              ]}
              onPress={() => setMode(key)}
            >
              <Text style={styles.buttonLabel}>{label}</Text>
            </TouchPressable>
          ) : (
            <Button
              key={key}
              label={label}
              active={key === mode}
              onPress={() => setMode(key)}
            />
          ),
        )}
      </View>
      {inline && dateInput}
    </View>
  );

  return (
    <>
      {task && <Text style={styles.smallLabel}>Название дела</Text>}
      <TextInput
        accessibilityLabel={task ? 'Название дела' : 'Название нового дела'}
        placeholder="Например, заказать корм для кота"
        value={title}
        multiline={Boolean(task)}
        submitBehavior="submit"
        onChangeText={(text) => setTitle(text.replace(/[\r\n]+/g, ' '))}
        onSubmitEditing={submit}
        style={[styles.input, task && local.editTitle]}
      />
      {timed && (
        <View style={styles.group}>
          <Text style={styles.smallLabel}>Минут за подход</Text>
          <TextInput
            accessibilityLabel="Минут за подход"
            keyboardType="number-pad"
            maxLength={4}
            style={styles.input}
            value={duration}
            onChangeText={(text) => setDuration(text.replace(/[^0-9]/g, ''))}
          />
        </View>
      )}
      {pastDate && (
        <Text style={styles.error}>Выбери сегодняшнюю дату или позже.</Text>
      )}
      {inline ? (
        <View style={[styles.row, local.toolbar]}>
          {timing}
          <View style={local.submit}>{submitButton}</View>
        </View>
      ) : (
        <>
          {!titleOnly && timingLabel}
          {!titleOnly && timing}
          {!titleOnly && dateInput}
          {onCancel ? (
            <DialogActions>
              <DialogActionButton label="Отмена" onPress={onCancel} />
              <DialogActionButton
                label="Сохранить"
                tone="primary"
                disabled={!canSave}
                onPress={submit}
              />
            </DialogActions>
          ) : (
            <View style={[styles.row, local.submit]}>{submitButton}</View>
          )}
        </>
      )}
    </>
  );
}

const local = StyleSheet.create({
  editTitle: { minHeight: 62, textAlignVertical: 'top' },
  toolbar: { justifyContent: 'space-between', columnGap: 20, rowGap: 10 },
  timing: { maxWidth: '100%', columnGap: 10 },
  dateModes: {
    gap: 2,
    padding: 3,
    borderRadius: 14,
    backgroundColor: '#F1F4EC',
  },
  dateOption: {
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  selectedDateOption: { backgroundColor: '#DFE9D7' },
  submit: { marginLeft: 'auto' },
});
