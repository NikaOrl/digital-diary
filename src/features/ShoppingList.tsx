import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { type Diary, type DiaryList, id } from '../../diary';
import type { UpdateDiary } from '../data/types';
import {
  addNeededItem,
  findShoppingItem,
  listMoveTargets,
  moveListItem,
} from '../planning/taskLists';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { MoveListItemDialog } from './MoveListItemDialog';
import { ShoppingItemEditor } from './ShoppingItemEditor';

const byTitle = new Intl.Collator('ru', { sensitivity: 'base' });

export function ShoppingList({
  data,
  setData,
  list,
}: {
  data: Diary;
  setData: UpdateDiary;
  list: Extract<DiaryList, { kind: 'shopping' }>;
}) {
  const [title, setTitle] = useState('');
  const [editingId, setEditingId] = useState<string>();
  const [actionsId, setActionsId] = useState<string>();
  const [moving, setMoving] = useState(false);
  const items = (data.shoppingItems ?? [])
    .filter((item) => item.listId === list.id)
    .sort((left, right) => byTitle.compare(left.title, right.title));

  const editing = items.find((item) => item.id === editingId);

  const actionItem = items.find((item) => item.id === actionsId);

  function closeActions() {
    setActionsId(undefined);
    setMoving(false);
  }

  function add() {
    if (!title.trim()) return;
    const item = {
      id: id(),
      listId: list.id,
      title: title.trim(),
      needed: true,
    };
    setData((current) => addNeededItem(current, item));
    setTitle('');
  }

  return (
    <Card title={list.title}>
      {editing && (
        <ShoppingItemEditor
          key={editing.id}
          item={editing}
          items={items}
          setData={setData}
          close={() => setEditingId(undefined)}
        />
      )}
      {actionItem &&
        (moving ? (
          <MoveListItemDialog
            title={actionItem.title}
            targets={listMoveTargets(data, list)}
            onClose={closeActions}
            onMove={(targetId) => {
              if (
                findShoppingItem(data.shoppingItems ?? [], {
                  ...actionItem,
                  listId: targetId,
                })
              )
                return false;
              setData((current) =>
                moveListItem(current, actionItem.id, list, targetId),
              );
              return true;
            }}
          />
        ) : (
          <EditorDialog onClose={closeActions}>
            <DialogPanel title="Действия с покупкой" onClose={closeActions}>
              <Text style={styles.taskTitle}>{actionItem.title}</Text>
              <Button
                label="Перенести в список"
                onPress={() => setMoving(true)}
              />
            </DialogPanel>
          </EditorDialog>
        ))}
      <View style={[styles.row, local.entry]}>
        <TextInput
          accessibilityLabel="Название покупки"
          placeholder="Что нужно купить?"
          style={[styles.input, local.input]}
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={add}
        />
        <Button
          label="Добавить"
          accessibilityLabel="Добавить покупку"
          active
          disabled={!title.trim()}
          onPress={add}
        />
      </View>
      {([true, false] as const).map((needed) => {
        const group = items.filter((item) => item.needed === needed);
        if (!group.length && !needed) return null;
        return (
          <View key={String(needed)} style={local.section}>
            <View style={[styles.row, local.sectionHeader]}>
              <Text
                accessibilityRole="header"
                style={[styles.heading, local.sectionTitle]}
              >
                {needed ? 'Нужно купить' : 'Уже куплено'}
              </Text>
              <Text style={styles.points}>{group.length}</Text>
            </View>
            {!group.length && (
              <Text style={[styles.muted, local.empty]}>
                Пока ничего не нужно.
              </Text>
            )}
            {group.map((item) => (
              <View
                key={item.id}
                style={[local.item, !needed && local.boughtItem]}
              >
                <Checkbox
                  label={item.title}
                  checked={!item.needed}
                  style={local.checkArea}
                  onToggle={() =>
                    setData((current) => ({
                      ...current,
                      shoppingItems: (current.shoppingItems ?? []).map(
                        (entry) =>
                          entry.id === item.id
                            ? { ...entry, needed: !entry.needed }
                            : entry,
                      ),
                    }))
                  }
                >
                  <Text
                    style={[
                      styles.taskTitle,
                      local.itemTitle,
                      !needed && styles.crossed,
                    ]}
                  >
                    {item.title}
                  </Text>
                </Checkbox>
                <Button
                  icon="✎"
                  accessibilityLabel={`Редактировать покупку — ${item.title}`}
                  style={local.editButton}
                  onPress={() => setEditingId(item.id)}
                />
                <Button
                  icon="⋯"
                  accessibilityLabel={`Действия — ${item.title}`}
                  style={local.editButton}
                  onPress={() => setActionsId(item.id)}
                />
              </View>
            ))}
          </View>
        );
      })}
    </Card>
  );
}

const local = StyleSheet.create({
  entry: { gap: 8, marginBottom: 8, alignItems: 'stretch' },
  input: { flexGrow: 1, flexBasis: 185, fontSize: 16 },
  section: { gap: 6, marginTop: 4 },
  sectionHeader: { gap: 8, paddingVertical: 3 },
  sectionTitle: { fontSize: 17 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 6,
    borderRadius: 12,
    backgroundColor: '#F1F4EC',
  },
  checkArea: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingLeft: 12,
    paddingVertical: 8,
  },
  editButton: {
    alignSelf: 'center',
    backgroundColor: 'transparent',
    minWidth: 44,
  },
  boughtItem: { backgroundColor: '#F7F8F4' },
  itemTitle: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  empty: { fontSize: 15, paddingVertical: 8 },
});
