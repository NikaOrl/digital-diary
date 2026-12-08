import { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { isDiaryDate, type Task } from '../../diary';
import { Button } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { styles } from '../ui/styles';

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
}: {
  today: string;
  task?: Task;
  onSave: (title: string, schedule: Schedule) => void;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [mode, setMode] = useState<(typeof dateModes)[number]['key']>(
    task?.schedule?.kind ?? 'none',
  );
  const [date, setDate] = useState(task?.schedule?.date ?? today);
  const pastDate = !task && mode !== 'none' && date < today;
  const canSave =
    Boolean(title.trim()) &&
    (mode === 'none' || (isDiaryDate(date) && !pastDate));

  function submit() {
    if (!canSave) return;
    onSave(title.trim(), mode === 'none' ? undefined : { kind: mode, date });
    if (!task) {
      setTitle('');
      setMode('none');
      setDate(today);
    }
  }

  const inline = Platform.OS === 'web' && !task;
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
      <View style={[styles.row, inline && local.dateModes]}>
        {dateModes.map(({ key, label }) =>
          inline ? (
            <Pressable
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
            </Pressable>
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
      <TextInput
        accessibilityLabel={task ? 'Название дела' : 'Название нового дела'}
        placeholder="Например, заказать корм для кота"
        value={title}
        onChangeText={setTitle}
        onSubmitEditing={submit}
        style={styles.input}
      />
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
          {timingLabel}
          {timing}
          {dateInput}
          <View style={styles.row}>
            {submitButton}
            {onCancel && <Button label="Отмена" onPress={onCancel} />}
          </View>
        </>
      )}
    </>
  );
}

const local = StyleSheet.create({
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
