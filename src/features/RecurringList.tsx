import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Diary, type DiaryList, type RecurringTask } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { nextOccurrence } from '../planning/recurrence';
import { listMoveTargets, moveListItem } from '../planning/taskLists';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { MoveListItemDialog } from './MoveListItemDialog';
import { RecurringTaskEditor } from './RecurringTaskEditor';

const dateFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const intervalFormats = {
  days: new Intl.NumberFormat('ru', {
    style: 'unit',
    unit: 'day',
    unitDisplay: 'long',
  }),
  weeks: new Intl.NumberFormat('ru', {
    style: 'unit',
    unit: 'week',
    unitDisplay: 'long',
  }),
  months: new Intl.NumberFormat('ru', {
    style: 'unit',
    unit: 'month',
    unitDisplay: 'long',
  }),
  years: new Intl.NumberFormat('ru', {
    style: 'unit',
    unit: 'year',
    unitDisplay: 'long',
  }),
};

export function RecurringList({
  data,
  list,
  setData,
  today,
}: {
  data: Diary;
  list: Extract<DiaryList, { kind: 'recurring' }>;
  setData: UpdateDiary;
  today: string;
}) {
  const [dialog, setDialog] = useState<
    | { kind: 'edit' | 'actions' | 'move' | 'delete'; id: string }
    | { kind: 'create' }
  >();
  const [showWaiting, setShowWaiting] = useState(false);
  const items = (data.recurringTasks ?? [])
    .filter((task) => task.listId === list.id)
    .map((task) => ({ task, next: nextOccurrence(task) }))
    .sort((first, second) =>
      (first.next ?? '').localeCompare(second.next ?? ''),
    );
  const visible = items.filter(
    ({ next }) => Boolean(next && next > today) === showWaiting,
  );
  const selected =
    dialog && 'id' in dialog
      ? items.find(({ task }) => task.id === dialog.id)?.task
      : undefined;
  const close = () => setDialog(undefined);

  function save(task: RecurringTask) {
    setData((current) => {
      const tasks = current.recurringTasks ?? [];
      return {
        ...current,
        recurringTasks: tasks.some((entry) => entry.id === task.id)
          ? tasks.map((entry) =>
              entry.id === task.id
                ? {
                    ...entry,
                    title: task.title,
                    interval: task.interval,
                    unit: task.unit,
                  }
                : entry,
            )
          : [...tasks, task],
      };
    });
    if (dialog?.kind === 'create') setShowWaiting(false);
    close();
  }

  return (
    <Card title={list.title}>
      <View style={[styles.row, local.toolbar]}>
        <View style={styles.row}>
          <Button
            label="К выполнению"
            active={!showWaiting}
            onPress={() => setShowWaiting(false)}
          />
          <Button
            label="Ожидают повтора"
            active={showWaiting}
            onPress={() => setShowWaiting(true)}
          />
        </View>
        <Button
          label="Добавить дело"
          icon="+"
          onPress={() => setDialog({ kind: 'create' })}
        />
      </View>
      {!visible.length && (
        <Text style={styles.muted}>
          {showWaiting
            ? 'Пока нет дел, ожидающих повтора.'
            : 'Пока нет дел к выполнению.'}
        </Text>
      )}
      {visible.map(({ task, next }) => (
        <View key={task.id} style={[styles.task, local.item]}>
          <Checkbox
            label={task.title}
            checked={showWaiting}
            onToggle={() =>
              setData((current) => ({
                ...current,
                recurringTasks: current.recurringTasks?.map((entry) => {
                  if (entry.id !== task.id) return entry;
                  const currentNext = nextOccurrence(entry);
                  if (
                    Boolean(currentNext && currentNext > today) !== showWaiting
                  )
                    return entry;
                  return {
                    ...entry,
                    completedOn: showWaiting ? undefined : today,
                  };
                }),
              }))
            }
          />
          <View style={local.summary}>
            <Text style={styles.taskTitle}>{task.title}</Text>
            <Text style={styles.smallLabel}>
              Интервал: {intervalFormats[task.unit].format(task.interval)}
              {next &&
                ` · ${showWaiting ? 'Снова' : 'К выполнению с'} ${dateFormat.format(new Date(`${next}T12:00:00`))}`}
            </Text>
          </View>
          <Button
            icon="✎"
            accessibilityLabel={`Редактировать — ${task.title}`}
            onPress={() => setDialog({ kind: 'edit', id: task.id })}
          />
          <Button
            icon="⋯"
            accessibilityLabel={`Действия — ${task.title}`}
            onPress={() => setDialog({ kind: 'actions', id: task.id })}
          />
        </View>
      ))}
      {(dialog?.kind === 'create' || (dialog?.kind === 'edit' && selected)) && (
        <RecurringTaskEditor
          key={selected?.id ?? 'new'}
          task={selected}
          listId={list.id}
          onSave={save}
          onClose={close}
        />
      )}
      {selected && dialog?.kind === 'move' && (
        <MoveListItemDialog
          title={selected.title}
          targets={listMoveTargets(data, list)}
          onClose={close}
          onMove={(targetId) => {
            setData((current) =>
              moveListItem(current, selected.id, list, targetId),
            );
            return true;
          }}
        />
      )}
      {selected &&
        (dialog?.kind === 'actions' || dialog?.kind === 'delete') && (
          <EditorDialog onClose={close}>
            <DialogPanel
              title={
                dialog.kind === 'delete' ? 'Удалить дело?' : 'Действия с делом'
              }
              onClose={close}
            >
              <Text style={styles.taskTitle}>{selected.title}</Text>
              {dialog.kind === 'actions' ? (
                <>
                  <Button
                    label="Перенести в список"
                    onPress={() => setDialog({ kind: 'move', id: selected.id })}
                  />
                  <Button
                    label="Удалить"
                    onPress={() =>
                      setDialog({ kind: 'delete', id: selected.id })
                    }
                  />
                </>
              ) : (
                <View style={styles.row}>
                  <Button label="Отмена" onPress={close} />
                  <Button
                    label="Удалить"
                    active
                    onPress={() => {
                      setData((current) => ({
                        ...current,
                        recurringTasks: current.recurringTasks?.filter(
                          (task) => task.id !== selected.id,
                        ),
                      }));
                      close();
                    }}
                  />
                </View>
              )}
            </DialogPanel>
          </EditorDialog>
        )}
    </Card>
  );
}

const local = StyleSheet.create({
  toolbar: { justifyContent: 'space-between' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
  },
  summary: { flex: 1, minWidth: 0 },
});
