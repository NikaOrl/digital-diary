import { useState } from 'react';
import { Text, TextInput } from 'react-native';

import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

export function FocusDurationDialog({
  minutes,
  max,
  close,
  save,
}: {
  minutes: number;
  max: number;
  close: () => void;
  save: (duration: number) => void;
}) {
  const [value, setValue] = useState(String(minutes));
  const duration = Number(value);
  const valid = /^\d+$/.test(value) && duration >= 1 && duration <= max;

  return (
    <EditorDialog maxWidth={400} onClose={close}>
      <DialogPanel journal title="Длительность таймера" onClose={close}>
        <Text style={styles.muted}>От 1 до {max} мин.</Text>
        <TextInput
          accessibilityLabel="Минуты таймера"
          keyboardType="number-pad"
          maxLength={4}
          style={styles.input}
          value={value}
          onChangeText={setValue}
        />
        <DialogActions>
          <DialogActionButton
            label="Готово"
            tone="primary"
            disabled={!valid}
            onPress={() => save(duration)}
          />
        </DialogActions>
      </DialogPanel>
    </EditorDialog>
  );
}
