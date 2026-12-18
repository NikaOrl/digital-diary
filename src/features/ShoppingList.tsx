import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { type Diary, type DiaryList, id } from '../../diary';
import type { UpdateDiary } from '../data/types';
import {
  addNeededItem,
  applyShoppingRequest,
  findShoppingItem,
  listMoveTargets,
  matchShoppingRequest,
  moveListItem,
  shoppingProduct,
} from '../planning/taskLists';
import { Button, Card } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { ItemActionsDialog } from '../ui/ItemActionsDialog';
import { styles } from '../ui/styles';
import { TaskRow } from '../ui/TaskRow';
import { MoveListItemDialog } from './MoveListItemDialog';
import { ShoppingItemEditor } from './ShoppingItemEditor';

const byTitle = new Intl.Collator('ru', { sensitivity: 'base' });

export function ShoppingList({
  data,
  setData,
  list,
  creating,
  onCloseCreate,
}: {
  data: Diary;
  creating: boolean;
  onCloseCreate: () => void;
  setData: UpdateDiary;
  list: Extract<DiaryList, { kind: 'shopping' }>;
}) {
  const [title, setTitle] = useState('');
  const [quantity, setQuantity] = useState('');
  const groceries = list.id === 'groceries';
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

  const ambiguous =
    groceries &&
    matchShoppingRequest(items, {
      listId: list.id,
      title,
      quantity: quantity.trim() || undefined,
    }).ambiguous;

  function add() {
    if (!title.trim() || ambiguous) return;
    const item = {
      id: id(),
      listId: list.id,
      title: title.trim(),
      needed: true,
      ...(groceries && quantity.trim() && { quantity: quantity.trim() }),
    };
    setData((current) =>
      (groceries ? applyShoppingRequest : addNeededItem)(current, item),
    );
    closeCreate();
  }

  function closeCreate() {
    setTitle('');
    setQuantity('');
    onCloseCreate();
  }

  return (
    <Card title={list.title}>
      {editing && (
        <ShoppingItemEditor
          key={editing.id}
          item={editing}
          items={items}
          showQuantity={groceries || editing.quantity !== undefined}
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
          <ItemActionsDialog
            title="Действия с покупкой"
            item={actionItem.title}
            onClose={closeActions}
            actions={[
              { label: 'Перенести в список', onPress: () => setMoving(true) },
            ]}
          />
        ))}
      {creating && (
        <EditorDialog onClose={closeCreate}>
          <DialogPanel title="Новая покупка" onClose={closeCreate}>
            <TextInput
              accessibilityLabel="Название покупки"
              placeholder="Что нужно купить?"
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              onSubmitEditing={add}
            />
            {groceries && (
              <TextInput
                accessibilityLabel="Количество"
                placeholder="Количество · необязательно"
                maxLength={250}
                style={styles.input}
                value={quantity}
                onChangeText={setQuantity}
                onSubmitEditing={add}
              />
            )}
            {ambiguous && (
              <Text style={styles.error}>
                Есть несколько таких позиций. Выбери нужную и отредактируй её.
              </Text>
            )}
            <Button
              label="Добавить"
              accessibilityLabel="Добавить покупку"
              active
              disabled={!title.trim() || ambiguous}
              onPress={add}
            />
          </DialogPanel>
        </EditorDialog>
      )}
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
              <TaskRow
                key={item.id}
                title={groceries ? shoppingProduct(item).title : item.title}
                detail={
                  groceries ? shoppingProduct(item).quantity : item.quantity
                }
                checked={!item.needed}
                toggleOnTitle
                onToggle={() =>
                  setData((current) => ({
                    ...current,
                    shoppingItems: (current.shoppingItems ?? []).map((entry) =>
                      entry.id === item.id
                        ? { ...entry, needed: !entry.needed }
                        : entry,
                    ),
                  }))
                }
                onEdit={() => setEditingId(item.id)}
                onActions={() => setActionsId(item.id)}
              />
            ))}
          </View>
        );
      })}
    </Card>
  );
}

const local = StyleSheet.create({
  section: { gap: 6, marginTop: 4 },
  sectionHeader: { gap: 8, paddingVertical: 3 },
  sectionTitle: { fontSize: 17 },
  empty: { fontSize: 15, paddingVertical: 8 },
});
