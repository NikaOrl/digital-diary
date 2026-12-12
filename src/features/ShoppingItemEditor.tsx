import { useState } from 'react';
import { Text, TextInput } from 'react-native';

import type { ShoppingItem } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { findShoppingItem, renameShoppingItem } from '../planning/taskLists';
import { DialogActionButton, DialogActions } from '../ui/DialogActions';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';

export function ShoppingItemEditor({
  item,
  items,
  setData,
  close,
}: {
  item: ShoppingItem;
  items: ShoppingItem[];
  setData: UpdateDiary;
  close: () => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const duplicate = Boolean(
    findShoppingItem(items, { ...item, title }, item.id),
  );
  const canSave = Boolean(title.trim()) && !duplicate;

  function save() {
    if (!canSave) return;
    setData((current) => renameShoppingItem(current, item, title));
    close();
  }

  return (
    <EditorDialog onClose={close}>
      {confirmDelete ? (
        <DialogPanel journal title="Удалить покупку?" onClose={close}>
          <Text style={styles.taskTitle}>{item.title}</Text>
          <DialogActions>
            <DialogActionButton
              label="Назад"
              onPress={() => setConfirmDelete(false)}
            />
            <DialogActionButton
              label="Удалить"
              tone="danger"
              onPress={() => {
                setData((current) => ({
                  ...current,
                  shoppingItems: current.shoppingItems?.filter(
                    (entry) =>
                      entry.id !== item.id || entry.listId !== item.listId,
                  ),
                }));
                close();
              }}
            />
          </DialogActions>
        </DialogPanel>
      ) : (
        <DialogPanel journal title="Редактировать покупку" onClose={close}>
          <TextInput
            accessibilityLabel="Новое название покупки"
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            onSubmitEditing={save}
          />
          {duplicate && (
            <Text accessibilityRole="alert" style={styles.error}>
              Такая покупка уже есть в этом списке.
            </Text>
          )}
          <DialogActions>
            <DialogActionButton
              label="Удалить"
              tone="danger"
              onPress={() => setConfirmDelete(true)}
            />
            <DialogActionButton label="Отмена" onPress={close} />
            <DialogActionButton
              label="Сохранить"
              tone="primary"
              disabled={!canSave}
              onPress={save}
            />
          </DialogActions>
        </DialogPanel>
      )}
    </EditorDialog>
  );
}
