import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { type Diary, type DiaryList, id } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { addNeededItem } from '../planning/taskLists';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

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
  const items = (data.shoppingItems ?? [])
    .filter((item) => item.listId === list.id)
    .sort((left, right) => byTitle.compare(left.title, right.title));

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
      <TextInput
        accessibilityLabel="Название покупки"
        placeholder="Что нужно купить?"
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        onSubmitEditing={add}
      />
      <Button
        label="Добавить покупку"
        active
        disabled={!title.trim()}
        onPress={add}
      />
      {([true, false] as const).map((needed) => {
        const group = items.filter((item) => item.needed === needed);
        if (!group.length && !needed) return null;
        return (
          <View key={String(needed)} style={styles.task}>
            <Text style={styles.heading}>
              {needed ? 'Нужно купить' : 'Уже куплено'}
            </Text>
            {!group.length && (
              <Text style={styles.muted}>Пока ничего не нужно.</Text>
            )}
            {group.map((item) => (
              <View key={item.id} style={styles.row}>
                <Text style={styles.taskTitle}>{item.title}</Text>
                <Button
                  label={needed ? 'Куплено' : 'Нужно снова'}
                  accessibilityLabel={`${needed ? 'Куплено' : 'Нужно снова'} — ${item.title}`}
                  onPress={() =>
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
                />
              </View>
            ))}
          </View>
        );
      })}
    </Card>
  );
}
