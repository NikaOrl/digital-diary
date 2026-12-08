import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import type { ShoppingItem } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { findShoppingItem, renameShoppingItem } from '../planning/taskLists';
import { Button } from '../ui/components';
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
        <DialogPanel title="Удалить покупку?" onClose={close}>
          <Text style={styles.taskTitle}>{item.title}</Text>
          <View style={[styles.row, local.actions]}>
            <Button label="Назад" onPress={() => setConfirmDelete(false)} />
            <Button
              label="Удалить"
              active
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
          </View>
        </DialogPanel>
      ) : (
        <DialogPanel title="Редактировать покупку" onClose={close}>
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
          <View style={[styles.row, local.editorActions]}>
            <Button
              label="Удалить"
              accessibilityLabel="Удалить покупку"
              style={[local.compactButton, local.deleteButton]}
              onPress={() => setConfirmDelete(true)}
            />
            <Button
              label="Отмена"
              style={[local.compactButton, local.cancelButton]}
              onPress={close}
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
      )}
    </EditorDialog>
  );
}

const local = StyleSheet.create({
  actions: { justifyContent: 'flex-end' },
  editorActions: { flexWrap: 'nowrap' },
  compactButton: { paddingHorizontal: 8 },
  cancelButton: { marginLeft: 'auto' },
  deleteButton: { backgroundColor: '#F7E5E3' },
});
