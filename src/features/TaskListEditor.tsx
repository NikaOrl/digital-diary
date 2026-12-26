import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { type DiaryList, id, isDiaryDate, type PlanMode } from '../../diary';
import { Button } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

export function TaskListEditor({
  list,
  firstFixedDate,
  today,
  onSave,
  onCancel,
  onDelete,
  onMoveFirst,
  onArchive,
  restoring,
  isFirst,
  confirmingDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  list?: DiaryList;
  firstFixedDate?: string;
  today: string;
  onSave: (list: DiaryList) => void;
  onCancel: () => void;
  onDelete?: () => void;
  onArchive?: () => void;
  restoring: boolean;
  onMoveFirst?: () => void;
  isFirst: boolean;
  confirmingDelete: boolean;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const [title, setTitle] = useState(list?.title ?? '');
  const [planMode, setPlanMode] = useState<PlanMode>(
    list?.planMode ?? 'manual',
  );
  const [startsOn, setStartsOn] = useState(list?.startsOn ?? '');
  const [deadline, setDeadline] = useState(list?.deadline ?? '');
  const validDates = [startsOn, deadline].every(
    (date) => !date || (isDiaryDate(date) && (list || date >= today)),
  );
  const invalidRange = !!startsOn && !!deadline && startsOn > deadline;
  const conflictsWithTask =
    !!firstFixedDate && !!startsOn && startsOn > firstFixedDate;
  const expired = restoring && !!deadline && deadline < today;
  const canSave =
    !expired &&
    Boolean(title.trim()) &&
    validDates &&
    !invalidRange &&
    !conflictsWithTask;

  function save() {
    if (!canSave) return;
    onSave({
      id: list?.id ?? id(),
      title: title.trim(),
      planMode,
      startsOn: startsOn || undefined,
      deadline: deadline || undefined,
    });
  }

  if (confirmingDelete && list) {
    return (
      <EditorDialog title={`Удалить «${list.title}»?`} onClose={onCancel}>
        <Text style={styles.muted}>
          Все записи этого списка также будут удалены.
        </Text>
        <View style={styles.row}>
          <Button
            label="Удалить список и записи"
            active
            onPress={onConfirmDelete}
          />
          <Button label="Отмена" onPress={onCancelDelete} />
        </View>
      </EditorDialog>
    );
  }

  return (
    <EditorDialog
      title={list ? 'Настройки списка' : 'Новый список'}
      onClose={onCancel}
    >
      <TextInput
        accessibilityLabel="Название списка"
        placeholder="Например, поездка в Казахстан"
        value={title}
        onChangeText={setTitle}
        style={styles.input}
      />
      {onMoveFirst && (
        <View style={[styles.row, local.order]}>
          <Text style={styles.smallLabel}>Порядок списков</Text>
          <Button
            label={isFirst ? 'Уже первый' : 'Сделать первым'}
            disabled={isFirst}
            onPress={onMoveFirst}
          />
        </View>
      )}
      <View style={styles.row}>
        <Button
          label="Участвует в плане дня"
          active={planMode !== 'off'}
          onPress={() => setPlanMode('manual')}
        />
        <Button
          label="Без плана дня"
          active={planMode === 'off'}
          onPress={() => setPlanMode('off')}
        />
      </View>
      <View style={styles.group}>
        <Text style={styles.smallLabel}>Доступно с</Text>
        <DatePicker
          label="Доступно с"
          value={startsOn}
          today={today}
          minDate={list ? undefined : today}
          maxDate={deadline || undefined}
          onChange={setStartsOn}
          clearable
        />
        <Text style={styles.smallLabel}>Общий дедлайн</Text>
        <DatePicker
          label="Общий дедлайн"
          value={deadline}
          today={today}
          minDate={startsOn || (list ? undefined : today)}
          onChange={setDeadline}
          clearable
        />
        {!!deadline && !expired && (
          <Text style={styles.smallLabel}>
            После дедлайна список автоматически попадёт в архив.
          </Text>
        )}
        {invalidRange && (
          <Text style={styles.error}>
            Дедлайн должен быть в дату начала или позже.
          </Text>
        )}
      </View>
      {conflictsWithTask && (
        <Text style={styles.error}>
          В списке уже есть дело на {firstFixedDate}. Выбери дату начала не
          позже него.
        </Text>
      )}
      {onArchive && <Button label="Перенести в архив" onPress={onArchive} />}
      {expired && (
        <Text style={styles.muted}>
          Чтобы вернуть список из архива, убери прошедший дедлайн или выбери
          новую дату.
        </Text>
      )}
      <View style={[styles.row, local.editorActions]}>
        {onDelete && (
          <Button
            label="Удалить"
            accessibilityLabel="Удалить список"
            style={[local.compactButton, local.deleteButton]}
            onPress={onDelete}
          />
        )}
        <Button
          label="Отмена"
          style={[local.compactButton, local.cancelButton]}
          onPress={onCancel}
        />
        <Button
          label={restoring ? 'Вернуть из архива' : 'Сохранить'}
          style={local.compactButton}
          active
          disabled={!canSave}
          onPress={save}
        />
      </View>
    </EditorDialog>
  );
}

const local = StyleSheet.create({
  order: { justifyContent: 'space-between' },
  footer: { justifyContent: 'flex-end' },
  editorActions: { flexWrap: 'wrap' },
  compactButton: { paddingHorizontal: 8 },
  cancelButton: { marginLeft: 'auto' },
  deleteButton: { backgroundColor: '#F7E5E3' },
});
