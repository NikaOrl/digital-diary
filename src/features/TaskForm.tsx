import { type ReactNode, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { isDiaryDate, type Task } from '../../diary';
import { defaultTaskFocusMinutes } from '../planning/taskCreation';
import { Button } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';

type Schedule = Task['schedule'];
const dateModes = [
  { key: 'date', label: 'На дату' },
  { key: 'period', label: 'Период' },
] as const;

export function TaskForm({
  today,
  task,
  listStartsOn,
  extraFields,
  hideSchedule = false,
  onSave,
  onCancel,
  disabled = false,
  timed = false,
  titleOnly = false,
}: {
  today: string;
  task?: Task;
  listStartsOn?: string;
  extraFields?: ReactNode;
  hideSchedule?: boolean;
  onSave: (
    title: string,
    schedule: Schedule,
    focusMinutes?: number,
    focusActive?: boolean,
    description?: string,
  ) => void;
  timed?: boolean;
  titleOnly?: boolean;
  onCancel?: () => void;
  disabled?: boolean;
}) {
  const [duration, setDuration] = useState(
    String(
      task?.completion?.kind === 'focus'
        ? task.completion.minutes
        : defaultTaskFocusMinutes,
    ),
  );
  const minutes = Number(duration);
  const [focusActive, setFocusActive] = useState(task?.focusActive !== false);
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const schedule = task?.schedule;
  const [mode, setMode] = useState<(typeof dateModes)[number]['key']>(
    schedule?.kind === 'date' ? 'date' : 'period',
  );
  const firstDay = listStartsOn && listStartsOn > today ? listStartsOn : today;
  const [date, setDate] = useState(
    schedule?.kind === 'date' ? schedule.date : firstDay,
  );
  const [startsOn, setStartsOn] = useState(
    schedule?.kind === 'period' ? schedule.startsOn : '',
  );
  const [deadline, setDeadline] = useState(
    schedule?.kind !== 'date' ? (schedule?.date ?? '') : '',
  );
  const dates = mode === 'date' ? [date] : [startsOn, deadline].filter(Boolean);
  const showSchedule = !titleOnly && !hideSchedule && !timed;
  const pastDate =
    showSchedule && !task && dates.some((value) => value < today);
  const invalidRange =
    mode === 'period' && startsOn && deadline && startsOn > deadline;
  const beforeList =
    showSchedule && mode === 'date' && !!listStartsOn && date < listStartsOn;
  const canSave =
    !disabled &&
    !beforeList &&
    Boolean(title.trim()) &&
    (!timed || (minutes >= 1 && minutes <= 1440)) &&
    (!showSchedule || (!pastDate && !invalidRange && dates.every(isDiaryDate)));

  function submit() {
    if (!canSave) return;
    let next: Schedule = titleOnly ? schedule : undefined;
    if (showSchedule) {
      next =
        mode === 'date'
          ? { kind: 'date', date }
          : startsOn
            ? { kind: 'period', startsOn, date: deadline || undefined }
            : deadline
              ? { kind: 'deadline', date: deadline }
              : undefined;
    }
    onSave(
      title.trim(),
      next,
      timed ? minutes : undefined,
      timed ? focusActive : undefined,
      description.trim(),
    );
    if (!task && !onCancel) {
      setTitle('');
      setDescription('');
      setMode('period');
      setDate(today);
      setStartsOn('');
      setDeadline('');
    }
  }

  const inline = showSchedule && Platform.OS === 'web' && !task && !onCancel;
  const timingLabel = <Text style={styles.muted}>Когда выполнить?</Text>;
  const submitButton = (
    <Button
      label={task ? 'Сохранить' : 'Добавить в список'}
      active
      disabled={!canSave}
      onPress={submit}
    />
  );

  const minDate = task ? undefined : today;
  const dateInput =
    mode === 'date' ? (
      <DatePicker
        label="Дата выполнения"
        value={date}
        today={today}
        minDate={minDate}
        onChange={setDate}
      />
    ) : (
      <View style={styles.group}>
        <View style={[styles.row, local.periodDates]}>
          <View style={local.periodDate}>
            <Text style={styles.smallLabel}>Доступно с</Text>
            <DatePicker
              label="Доступно с"
              value={startsOn}
              today={today}
              minDate={minDate}
              maxDate={deadline || undefined}
              clearable
              onChange={setStartsOn}
            />
          </View>
          <View style={local.periodDate}>
            <Text style={styles.smallLabel}>Дедлайн</Text>
            <DatePicker
              label="Дедлайн"
              value={deadline}
              today={today}
              minDate={startsOn || minDate}
              clearable
              onChange={setDeadline}
            />
          </View>
        </View>
        <Text style={styles.smallLabel}>
          Обе даты необязательны. До даты «Доступно с» дело не попадёт в план.
        </Text>
      </View>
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
      <View style={styles.group}>
        <Text style={styles.smallLabel}>Описание (необязательно)</Text>
        <TextInput
          accessibilityLabel="Описание дела"
          editable={!disabled}
          multiline
          value={description}
          onChangeText={setDescription}
          style={[styles.input, local.description]}
        />
      </View>
      {extraFields}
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
      {timed && task && (
        <View style={[styles.row, local.relevance]}>
          <View style={local.relevanceCopy}>
            <Text style={styles.buttonLabel}>Актуально</Text>
            <Text style={styles.smallLabel}>
              Предлагать это дело в план дня
            </Text>
          </View>
          <Switch
            accessibilityLabel="Актуально"
            disabled={disabled}
            value={focusActive}
            onValueChange={setFocusActive}
          />
        </View>
      )}
      {invalidRange && showSchedule && (
        <Text style={styles.error}>
          Дедлайн должен быть в дату начала или позже.
        </Text>
      )}
      {beforeList && (
        <Text style={styles.error}>Выбери дату не раньше начала списка.</Text>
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
          {showSchedule && timingLabel}
          {showSchedule && timing}
          {showSchedule && dateInput}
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
  relevance: {
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
  },
  relevanceCopy: { flex: 1, minWidth: 0 },
  description: { minHeight: 96, maxHeight: 200, textAlignVertical: 'top' },
  editTitle: { minHeight: 62, textAlignVertical: 'top' },
  toolbar: { justifyContent: 'space-between', columnGap: 20, rowGap: 10 },
  timing: { maxWidth: '100%', columnGap: 10 },
  dateModes: {
    gap: 2,
    padding: 3,
    borderRadius: 14,
    backgroundColor: '#F1F4EC',
  },
  periodDates: { alignItems: 'flex-start', columnGap: 16 },
  periodDate: { flexGrow: 1, flexBasis: 154, gap: 4 },
  dateOption: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  selectedDateOption: { backgroundColor: '#DFE9D7' },
  submit: { marginLeft: 'auto' },
});
