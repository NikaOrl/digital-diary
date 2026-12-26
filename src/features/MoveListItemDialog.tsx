import { useState } from 'react';
import { Text, View } from 'react-native';

import type { DiaryList } from '../../diary';
import { Button } from '../ui/components';
import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { useDialogRequest } from '../ui/dialogPending';
import { EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

export function MoveListItemDialog({
  title,
  targets,
  onMove,
  onClose,
}: {
  title: string;
  targets: DiaryList[];
  onMove: (listId: string) => boolean | Promise<boolean>;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState('');
  const { pending: saving, begin, finish } = useDialogRequest();
  const [error, setError] = useState(false);

  async function move() {
    if (!targets.some((list) => list.id === selected) || !begin()) return;
    setError(false);
    try {
      if (!(await onMove(selected))) {
        setError(true);
        return;
      }
      onClose();
    } catch {
      setError(true);
    } finally {
      finish();
    }
  }

  return (
    <EditorDialog
      pending={saving}
      journal
      title="Перенести в список"
      onClose={onClose}
    >
      <Text style={styles.taskTitle}>{title}</Text>
      <View style={styles.group}>
        {targets.map((list) => (
          <Button
            key={list.id}
            label={list.title}
            active={selected === list.id}
            disabled={saving}
            onPress={() => setSelected(list.id)}
          />
        ))}
      </View>
      {!targets.length && (
        <Text style={styles.muted}>Нет других списков этого типа.</Text>
      )}
      {error && (
        <Text accessibilityRole="alert" style={styles.error}>
          Не удалось перенести запись.
        </Text>
      )}
      <DialogActions>
        <DialogActionButton label="Отмена" onPress={onClose} />
        <DialogActionButton
          label="Перенести"
          tone="primary"
          disabled={saving || !targets.some((list) => list.id === selected)}
          onPress={() => void move()}
        />
      </DialogActions>
    </EditorDialog>
  );
}
