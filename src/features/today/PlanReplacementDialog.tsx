import { StyleSheet, Text, View } from 'react-native';

import { type Diary, type Task, taskCompletion } from '../../../diary';
import { taskDetails } from '../../planning/dayPlan';
import { recurringPlacement } from '../../planning/recurringPlan';
import { taskSchedule } from '../../planning/taskLists';
import { DialogPanel, EditorDialog } from '../../ui/EditorDialog';
import { styles } from '../../ui/styles';
import { TouchPressable } from '../../ui/TouchPressable';

export function PlanReplacementDialog({
  data,
  title,
  replacements,
  emptyMessage,
  error,
  saving,
  onSelect,
  onClose,
}: {
  data: Diary;
  title: string;
  replacements: Task[];
  emptyMessage: string;
  error: string;
  saving: boolean;
  onSelect: (task: Task) => void;
  onClose: () => void;
}) {
  return (
    <EditorDialog onClose={onClose}>
      <DialogPanel journal title="Заменить дело" onClose={onClose}>
        <Text style={styles.muted}>Вместо «{title}»</Text>
        {error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        {!replacements.length && (
          <Text style={styles.muted}>{emptyMessage}</Text>
        )}
        <View style={styles.group}>
          {replacements.map((task) => {
            const completion = taskCompletion(task);
            const details = [
              taskDetails(task, taskSchedule(data, task)),
              recurringPlacement(task.id) && 'Регулярное',
              completion.kind === 'focus' && `${completion.minutes} мин`,
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <TouchPressable
                key={task.id}
                accessibilityRole="button"
                accessibilityLabel={`Заменить на «${task.title}»`}
                disabled={saving}
                onPress={() => onSelect(task)}
                style={({ pressed }) => [
                  local.replacement,
                  (pressed || saving) && styles.disabled,
                ]}
              >
                <Text style={styles.taskTitle}>{task.title}</Text>
                {!!details && <Text style={styles.smallLabel}>{details}</Text>}
              </TouchPressable>
            );
          })}
        </View>
      </DialogPanel>
    </EditorDialog>
  );
}

const local = StyleSheet.create({
  replacement: {
    minHeight: 44,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#EFF3EA',
  },
});
