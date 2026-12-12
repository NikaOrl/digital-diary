import { useCallback, useContext, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Diary } from '../../diary';
import type { CloudSession } from '../data/supabase';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import {
  diaryLists,
  inboxId,
  moveDiaryListFirst,
  removeDiaryList,
  saveDiaryList,
} from '../planning/taskLists';
import { Button } from '../ui/components';
import { EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { AssignedRecurringTasks } from './AssignedRecurringTasks';
import { RecurringList } from './RecurringList';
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
  const household = useContext(Household);
  const session = household?.session;
  const hasHousehold = Boolean(household?.members?.length);
  const [assigned, setAssigned] = useState<
    Awaited<ReturnType<CloudSession['assignedRecurringTasks']>>
  >([]);
  const [showAssigned, setShowAssigned] = useState(false);
  const refreshAssigned = useCallback(async () => {
    if (session && hasHousehold)
      setAssigned(await session.assignedRecurringTasks());
  }, [session, hasHousehold]);
  useEffect(() => {
    void refreshAssigned().catch(() => setAssigned([]));
  }, [refreshAssigned]);
  const assignedOpen = showAssigned && assigned.length > 0 && session;
  const [selectedId, setSelectedId] = useState<string>();
  const [editor, setEditor] = useState<'create' | 'edit'>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lists = diaryLists(data);
  const selected = lists.find((list) => list.id === selectedId) ?? lists[0];

  function closeEditor() {
    setEditor(undefined);
    setConfirmDelete(false);
  }

  return (
    <>
      <View style={[styles.row, local.toolbar]}>
        <View style={[styles.row, local.tabs]}>
          {lists.map((list) => (
            <Button
              key={list.id}
              label={list.title}
              active={!assignedOpen && selected.id === list.id}
              onPress={() => {
                setShowAssigned(false);
                setSelectedId(list.id);
              }}
            />
          ))}
          {assigned.length > 0 && (
            <Button
              label="Назначено мне"
              active={Boolean(assignedOpen)}
              onPress={() => {
                setShowAssigned(true);
                void refreshAssigned().catch(() => {});
              }}
            />
          )}
        </View>
        <View style={[styles.row, local.actions]}>
          <Button
            label="Список"
            icon="+"
            accessibilityLabel="Добавить список"
            style={local.action}
            onPress={() => {
              setShowAssigned(false);
              setEditor('create');
            }}
          />
          {!assignedOpen && (
            <Button
              label="Настройки списка"
              icon="⚙"
              accessibilityLabel={`Настройки списка «${selected.title}»`}
              style={local.action}
              onPress={() => setEditor('edit')}
            />
          )}
        </View>
      </View>
      {editor && (
        <EditorDialog onClose={closeEditor}>
          <TaskListEditor
            key={editor === 'edit' ? selected.id : 'new-list'}
            list={editor === 'edit' ? selected : undefined}
            today={today}
            onCancel={closeEditor}
            onSave={(list) => {
              setData((current) => saveDiaryList(current, list));
              setSelectedId(list.id);
              closeEditor();
            }}
            isFirst={selected.id === lists[0].id}
            onMoveFirst={
              editor === 'edit'
                ? () => {
                    setData((current) =>
                      moveDiaryListFirst(current, selected.id),
                    );
                    closeEditor();
                  }
                : undefined
            }
            onDelete={
              editor === 'edit' && selected.id !== inboxId
                ? () => setConfirmDelete(true)
                : undefined
            }
            confirmingDelete={editor === 'edit' && confirmDelete}
            onCancelDelete={() => setConfirmDelete(false)}
            onConfirmDelete={() => {
              setData((current) => removeDiaryList(current, selected.id));
              setSelectedId(undefined);
              closeEditor();
            }}
          />
        </EditorDialog>
      )}
      {assignedOpen ? (
        <AssignedRecurringTasks
          tasks={assigned}
          data={data}
          setData={setData}
          session={assignedOpen}
          today={today}
          refresh={refreshAssigned}
        />
      ) : selected.kind === 'recurring' ? (
        <RecurringList
          key={selected.id}
          list={selected}
          data={data}
          setData={setData}
          today={today}
        />
      ) : selected.kind === 'shopping' ? (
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

const local = StyleSheet.create({
  toolbar: { justifyContent: 'space-between', columnGap: 20, rowGap: 8 },
  tabs: { maxWidth: '100%' },
  actions: { marginLeft: 'auto' },
  action: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#DFE5D9',
  },
});
