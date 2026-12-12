import { Text, View } from 'react-native';

import { DialogActionButton, DialogActions } from './DialogActions';
import { DialogPanel, EditorDialog } from './EditorDialog';
import { styles } from './styles';

type ItemAction = {
  label: string;
  onPress: () => void;
  tone?: 'neutral' | 'primary' | 'danger';
  disabled?: boolean;
  hint?: string;
};

export function ItemActionsDialog({
  item,
  actions,
  onClose,
  title = 'Действия с делом',
  note,
  error,
}: {
  item: string;
  actions: (ItemAction | false | undefined)[];
  onClose: () => void;
  title?: string;
  note?: string;
  error?: string;
}) {
  const available = actions.filter((action): action is ItemAction => !!action);
  const columns =
    Math.ceil(available.length / Math.ceil(available.length / 3)) || 1;
  const rows = Array.from(
    { length: Math.ceil(available.length / columns) },
    (_, index) => available.slice(index * columns, (index + 1) * columns),
  );

  return (
    <EditorDialog onClose={onClose}>
      <DialogPanel journal title={title} onClose={onClose}>
        <Text style={styles.taskTitle}>{item}</Text>
        {note && <Text style={styles.muted}>{note}</Text>}
        {error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        <View style={styles.group}>
          {rows.map((row) => (
            <DialogActions key={row[0].label}>
              {row.map(({ hint: _hint, ...action }) => (
                <DialogActionButton key={action.label} {...action} />
              ))}
            </DialogActions>
          ))}
        </View>
        {available.map(
          (action) =>
            action.hint && (
              <Text key={action.label} style={styles.muted}>
                {action.hint}
              </Text>
            ),
        )}
      </DialogPanel>
    </EditorDialog>
  );
}
