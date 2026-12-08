import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { type DiaryList, id, isDiaryDate, type PlanMode } from '../../diary';
import { Button } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { DialogPanel } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

const listTypes = { tasks: 'Дела', shopping: 'Покупки' } as const;
export function TaskListEditor({
  list,
  today,
  onSave,
  onCancel,
  onDelete,
  confirmingDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  list?: DiaryList;
  today: string;
  onSave: (list: DiaryList) => void;
  onCancel: () => void;
  onDelete?: () => void;
  confirmingDelete: boolean;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const [title, setTitle] = useState(list?.title ?? '');
  const [kind, setKind] = useState<DiaryList['kind']>(list?.kind ?? 'tasks');
  const [planMode, setPlanMode] = useState<PlanMode>(
    list?.kind === 'tasks' ? list.planMode : 'manual',
  );
  const [deadline, setDeadline] = useState(
    list?.kind === 'tasks' ? (list.deadline ?? '') : '',
  );
  const pastDeadline =
    !list && kind === 'tasks' && Boolean(deadline) && deadline < today;
  const canSave =
    !!title.trim() &&
    !pastDeadline &&
    (kind === 'shopping' || !deadline || isDiaryDate(deadline));

  function save() {
    if (!canSave) return;
    const entry = { id: list?.id ?? id(), title: title.trim() };
    onSave(
      kind === 'shopping'
        ? { ...entry, kind }
        : { ...entry, kind, planMode, deadline: deadline || undefined },
    );
  }

  if (confirmingDelete && list) {
    return (
      <DialogPanel title={`Удалить «${list.title}»?`} onClose={onCancel}>
        <Text style={styles.muted}>
          {list.kind === 'tasks'
            ? 'Все дела этого списка также будут удалены, включая дела в плане дня.'
            : 'Все покупки этого списка также будут удалены.'}
        </Text>
        <View style={styles.row}>
          <Button
            label="Удалить список и записи"
            active
            onPress={onConfirmDelete}
          />
          <Button label="Отмена" onPress={onCancelDelete} />
        </View>
      </DialogPanel>
    );
  }

  return (
    <DialogPanel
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
      {!list && (
        <View style={styles.row}>
          {(['tasks', 'shopping'] as const).map((option) => (
            <Button
              key={option}
              label={listTypes[option]}
              active={kind === option}
              onPress={() => setKind(option)}
            />
          ))}
        </View>
      )}
      {kind === 'tasks' && (
        <>
          <View style={styles.row}>
            <Button
              label="Участвует в плане дня"
              active={planMode !== 'off'}
              onPress={() =>
                setPlanMode((current) =>
                  current === 'off' ? 'manual' : current,
                )
              }
            />
            <Button
              label="Без плана дня"
              active={planMode === 'off'}
              onPress={() => setPlanMode('off')}
            />
          </View>
          <Text style={styles.smallLabel}>Общий дедлайн</Text>
          <DatePicker
            label="Общий дедлайн списка"
            value={deadline}
            today={today}
            minDate={list ? undefined : today}
            onChange={setDeadline}
            clearable
          />
          {pastDeadline && (
            <Text style={styles.error}>
              Выбери сегодняшний дедлайн или позже.
            </Text>
          )}
        </>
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
          label="Сохранить"
          style={local.compactButton}
          active
          disabled={!canSave}
          onPress={save}
        />
      </View>
    </DialogPanel>
  );
}

const local = StyleSheet.create({
  footer: { justifyContent: 'flex-end' },
  editorActions: { flexWrap: 'nowrap' },
  compactButton: { paddingHorizontal: 8 },
  cancelButton: { marginLeft: 'auto' },
  deleteButton: { backgroundColor: '#F7E5E3' },
});
