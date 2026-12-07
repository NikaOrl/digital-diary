import { useState } from 'react';
import { Text, View } from 'react-native';

import type { Diary } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { diaryLists, inboxId, isStartingList } from '../planning/taskLists';
import { Button } from '../ui/components';
import { styles } from '../ui/styles';
import { ShoppingList } from './ShoppingList';
import { TaskItems } from './TaskItems';
import { TaskListEditor } from './TaskListEditor';

export function TaskList({
  data,
  setData,
  today,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
}) {
  const [selectedId, setSelectedId] = useState(inboxId);
  const [editor, setEditor] = useState<'create' | 'edit'>();
  const lists = diaryLists(data);
  const selected = lists.find((list) => list.id === selectedId) ?? lists[0];

  return (
    <>
      <View style={styles.row}>
        {lists.map((list) => (
          <Button
            key={list.id}
            label={list.title}
            active={selected.id === list.id}
            onPress={() => {
              setSelectedId(list.id);
              setEditor(undefined);
            }}
          />
        ))}
        <Button label="+ Список" onPress={() => setEditor('create')} />
        {!isStartingList(selected.id) && (
          <Button label="Настройки списка" onPress={() => setEditor('edit')} />
        )}
      </View>
      {editor && (
        <TaskListEditor
          key={editor === 'edit' ? selected.id : 'new-list'}
          list={editor === 'edit' ? selected : undefined}
          onCancel={() => setEditor(undefined)}
          onSave={(list) => {
            setData((current) => ({
              ...current,
              lists:
                editor === 'edit'
                  ? (current.lists ?? []).map((item) =>
                      item.id === list.id ? list : item,
                    )
                  : [...(current.lists ?? []), list],
            }));
            setSelectedId(list.id);
            setEditor(undefined);
          }}
        />
      )}
      {selected.kind === 'shopping' ? (
        <ShoppingList
          key={selected.id}
          list={selected}
          data={data}
          setData={setData}
        />
      ) : (
        <>
          {selected.deadline && (
            <Text style={styles.muted}>Срок списка: {selected.deadline}</Text>
          )}
          <TaskItems
            key={selected.id}
            list={selected}
            data={data}
            setData={setData}
            today={today}
          />
        </>
      )}
    </>
  );
}
