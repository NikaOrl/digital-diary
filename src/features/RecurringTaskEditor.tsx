import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import {
  id,
  maxRecurrenceInterval,
  recurrenceUnits,
  type RecurringTask,
} from '../../diary';
import type { HouseholdMember } from '../data/household';
import { Button } from '../ui/components';
import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { TaskAssigneePicker } from './TaskAssigneePicker';

const unitLabels = {
  days: 'Дни',
  weeks: 'Недели',
  months: 'Месяцы',
  years: 'Годы',
};

export function RecurringTaskEditor({
  task,
  listId,
  members,
  onSave,
  onClose,
}: {
  task?: RecurringTask;
  listId: string;
  members: HouseholdMember[];
  onSave: (task: RecurringTask) => void;
  onClose: () => void;
}) {
  const [assignee, setAssignee] = useState(task?.assigneeId ?? 'unassigned');
  const [title, setTitle] = useState(task?.title ?? '');
  const [count, setCount] = useState(String(task?.interval ?? 1));
  const [unit, setUnit] = useState(task?.unit ?? 'months');
  const interval = Number(count);
  const canSave =
    Boolean(title.trim()) && interval >= 1 && interval <= maxRecurrenceInterval;

  return (
    <EditorDialog onClose={onClose}>
      <DialogPanel
        journal
        title={task ? 'Редактировать дело' : 'Новое повторяющееся дело'}
        onClose={onClose}
      >
        <TextInput
          accessibilityLabel="Название дела"
          placeholder="Например, сменить зубную щётку"
          style={styles.input}
          value={title}
          onChangeText={setTitle}
        />
        <Text style={styles.smallLabel}>Интервал после выполнения</Text>
        <TextInput
          accessibilityLabel="Число дней, недель, месяцев или лет"
          keyboardType="number-pad"
          style={styles.input}
          value={count}
          maxLength={3}
          onChangeText={(text) => setCount(text.replace(/[^0-9]/g, ''))}
        />
        <View style={styles.row}>
          {recurrenceUnits.map((option) => (
            <Button
              key={option}
              label={unitLabels[option]}
              active={option === unit}
              onPress={() => setUnit(option)}
            />
          ))}
        </View>
        {!!members.length && (
          <TaskAssigneePicker
            members={members}
            value={assignee}
            onChange={setAssignee}
          />
        )}
        <DialogActions>
          <DialogActionButton label="Отмена" onPress={onClose} />
          <DialogActionButton
            label="Сохранить"
            tone="primary"
            disabled={!canSave}
            onPress={() => {
              if (canSave)
                onSave({
                  id: task?.id ?? id(),
                  listId,
                  title: title.trim(),
                  interval,
                  unit,
                  assigneeId: assignee === 'unassigned' ? undefined : assignee,
                  completedOn: task?.completedOn,
                });
            }}
          />
        </DialogActions>
      </DialogPanel>
    </EditorDialog>
  );
}
