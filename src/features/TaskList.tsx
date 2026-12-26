import { useContext, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Diary } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import { useDiaryRouter } from '../navigation/DiaryRouter';
import {
  diaryLists,
  inboxId,
  isListArchived,
  isShoppingList,
  moveDiaryListFirst,
  removeDiaryList,
  saveDiaryList,
} from '../planning/taskLists';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';
import { AssignedRecurringTasks } from './AssignedRecurringTasks';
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
  const assigned = household?.assignedRecurring ?? [];
  const refreshAssigned = household?.refreshAssigned;
  const hasHousehold = Boolean(household?.members?.length);
  const { taskRoute, navigateTasks } = useDiaryRouter();
  const showAssigned = taskRoute.view === 'assigned';
  const selectedId = taskRoute.listId;
  useEffect(() => {
    if (hasHousehold) void refreshAssigned?.().catch(() => {});
  }, [hasHousehold, refreshAssigned]);
  const assignedOpen =
    showAssigned && assigned.length > 0 && refreshAssigned && session;
  const [creatingItem, setCreatingItem] = useState(false);
  const closeItem = () => setCreatingItem(false);

  const [editor, setEditor] = useState<'create' | 'edit'>();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const catalog = diaryLists(data);
  const requested = catalog.find((list) => list.id === selectedId);
  const archive = requested
    ? isListArchived(requested, today)
    : taskRoute.view === 'archive';
  const view = archive ? 'archive' : 'list';
  const lists = catalog.filter(
    (list) => isListArchived(list, today) === archive,
  );
  const hasList = lists.length > 0;
  const selected = requested ?? lists[0] ?? catalog[0];
  const tab = requested ? (taskRoute.tab ?? 'active') : 'active';
  useEffect(() => {
    if (
      !showAssigned &&
      hasList &&
      (!selectedId || (requested && taskRoute.view !== view))
    ) {
      navigateTasks({ view, listId: selected.id, tab }, true);
    }
  }, [
    showAssigned,
    hasList,
    selectedId,
    requested,
    taskRoute.view,
    view,
    navigateTasks,
    selected.id,
    tab,
  ]);

  const shopping = isShoppingList(data, selected);
  const fixedDates = [
    ...data.tasks.filter(
      (item) => (item.listId ?? inboxId) === selected.id && !item.done,
    ),
  ].flatMap((item) =>
    item.schedule?.kind === 'date' && item.schedule.date >= today
      ? [item.schedule.date]
      : [],
  );
  for (const item of household?.tasks ?? []) {
    if (
      item.list_id === selected.id &&
      !item.completed_on &&
      !item.deleted_at &&
      item.schedule_kind === 'date' &&
      item.schedule_date &&
      item.schedule_date >= today
    )
      fixedDates.push(item.schedule_date);
  }
  const firstFixedDate = fixedDates.sort()[0];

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
                closeItem();
                navigateTasks({
                  view,
                  listId: list.id,
                  tab: list.id === selected.id ? tab : 'active',
                });
              }}
            />
          ))}
          {!archive && assigned.length > 0 && (
            <Button
              label="Назначено мне"
              active={Boolean(assignedOpen)}
              onPress={() => {
                closeItem();
                navigateTasks({ view: 'assigned' });
                void refreshAssigned?.().catch(() => {});
              }}
            />
          )}
        </View>
        <View style={[styles.row, local.actions]}>
          {hasList && !archive && !assignedOpen && (
            <Button
              label={shopping ? 'Покупка' : 'Дело'}
              icon="+"
              active
              accessibilityLabel={
                shopping ? 'Добавить покупку' : 'Добавить дело'
              }
              onPress={() => setCreatingItem(true)}
            />
          )}
          <Button
            label="Список"
            icon="+"
            accessibilityLabel="Добавить список"
            style={local.action}
            onPress={() => {
              setEditor('create');
            }}
          />
          <Button
            label={archive ? 'К спискам' : 'Архив'}
            active={archive}
            onPress={() => {
              navigateTasks({ view: archive ? 'list' : 'archive' });
              closeItem();
            }}
          />
          {hasList && !assignedOpen && (
            <Button
              icon="⚙"
              accessibilityLabel={`Настройки списка «${selected.title}»`}
              style={local.action}
              onPress={() => setEditor('edit')}
            />
          )}
        </View>
      </View>
      {archive && (
        <Text style={styles.muted}>
          {hasList
            ? 'Архив · Дела из этих списков не участвуют в плане дня. Для переноса открой меню дела.'
            : 'Архив пуст.'}
        </Text>
      )}
      {editor && (
        <TaskListEditor
          key={editor === 'edit' ? selected.id : 'new-list'}
          list={editor === 'edit' ? selected : undefined}
          firstFixedDate={editor === 'edit' ? firstFixedDate : undefined}
          today={today}
          onCancel={closeEditor}
          onSave={(list) => {
            setData((current) => saveDiaryList(current, list));
            navigateTasks({
              view: isListArchived(list, today) ? 'archive' : 'list',
              listId: list.id,
              tab: editor === 'edit' ? tab : 'active',
            });
            closeEditor();
          }}
          isFirst={selected.id === lists[0]?.id}
          onArchive={
            editor === 'edit' && !archive
              ? () => {
                  setData((current) =>
                    saveDiaryList(current, { ...selected, archivedOn: today }),
                  );
                  navigateTasks({ view: 'list' }, true);
                  closeEditor();
                }
              : undefined
          }
          restoring={archive && editor === 'edit'}
          onMoveFirst={
            editor === 'edit' && !archive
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
            setData((current) => {
              const updated = removeDiaryList(current, selected.id);
              return hasHousehold
                ? { ...updated, tasks: current.tasks, days: current.days }
                : updated;
            });
            navigateTasks({ view }, true);
            closeEditor();
          }}
        />
      )}
      {assignedOpen && refreshAssigned ? (
        <AssignedRecurringTasks
          tasks={assigned}
          data={data}
          setData={setData}
          session={assignedOpen}
          today={today}
          refresh={refreshAssigned}
        />
      ) : !hasList ? (
        archive ? null : (
          <Text style={styles.muted}>
            Нет активных списков. Создай список или верни его из архива.
          </Text>
        )
      ) : shopping ? (
        <Card title={selected.title}>
          <ShoppingList
            key={selected.id}
            data={data}
            setData={setData}
            list={selected}
            creating={creatingItem}
            onCloseCreate={closeItem}
          />
        </Card>
      ) : (
        <>
          {(selected.startsOn || selected.deadline) && (
            <Text style={styles.muted}>
              {[
                selected.startsOn && `С ${selected.startsOn}`,
                selected.deadline && `до ${selected.deadline}`,
              ]
                .filter(Boolean)
                .join(' ')}
            </Text>
          )}
          <TaskItems
            tab={tab}
            setTab={(next) =>
              navigateTasks({ view, listId: selected.id, tab: next })
            }
            key={selected.id}
            creating={creatingItem}
            onCloseCreate={closeItem}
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
  actions: { marginLeft: 'auto', gap: 5 },
  action: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#DFE5D9',
  },
});
