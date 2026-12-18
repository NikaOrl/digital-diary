import { Text } from 'react-native';

import type { Task } from '../../diary';
import { Button } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

export function FocusTargetDialog({
  tasks,
  selectedId,
  completed,
  onSelect,
  close,
}: {
  tasks: Task[];
  selectedId?: string;
  completed: ReadonlySet<string>;
  onSelect: (taskId: string) => void;
  close: () => void;
}) {
  return (
    <EditorDialog onClose={close}>
      <DialogPanel journal title="На чём сфокусироваться?" onClose={close}>
        {tasks.length ? (
          tasks.map((task) => (
            <Button
              key={task.id}
              label={completed.has(task.id) ? `✓ ${task.title}` : task.title}
              active={selectedId === task.id}
              onPress={() => onSelect(task.id)}
            />
          ))
        ) : (
          <Text style={styles.muted}>
            Добавь дело в план на сегодня, чтобы запустить таймер для него.
          </Text>
        )}
      </DialogPanel>
    </EditorDialog>
  );
}
