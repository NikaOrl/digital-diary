import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  type DiaryList,
  type Task,
  taskCompletion,
  taskDoneForDay,
} from '../../diary';
import { householdTaskId } from '../data/household';
import type { UpdateDiary } from '../data/types';
import {
  addToDay,
  createInboxTask,
  dayLimit,
  deleteTask,
  hasPlanSpace,
  oldestFirst,
  planned,
  removeFromDay,
  taskDetails,
  tasksForDay,
} from '../planning/dayPlan';
import { inboxId, taskListId, taskSchedule } from '../planning/taskLists';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { TaskEditor } from './TaskEditor';
import { TaskForm } from './TaskForm';

export function TaskItems({
  data,
  setData,
  today,
  list,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  list: Extract<DiaryList, { kind: 'tasks' }>;
}) {
  const [editingId, setEditingId] = useState<string>();
  const [actionsId, setActionsId] = useState<string>();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [newest, setNewest] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const plan = tasksForDay(data, today);
  const main = data.days[today]?.mainTaskId;
  const usesPlan = list.planMode !== 'off';
  const full = plan.length >= dayLimit;
  const items = oldestFirst(
    data.tasks.filter(
      (task) =>
        taskListId(data, task) === list.id &&
        !task.transferredTo &&
        !householdTaskId(task.id) &&
        task.source?.kind !== 'content',
    ),
  );
  if (newest) items.reverse();

  const visible = items
    .filter((task) => task.done === showDone)
    .sort(
      (left, right) =>
        Number(planned(right, today)) - Number(planned(left, today)),
    );
  const editing = items.find((task) => task.id === editingId);
  const actionsTask = visible.find((task) => task.id === actionsId);

  function add(title: string, schedule: Task['schedule']) {
    const task = {
      ...createInboxTask(title, today, schedule),
      listId: list.id === inboxId ? undefined : list.id,
    };
    setData((current) => ({ ...current, tasks: [...current.tasks, task] }));
    setShowDone(false);
  }

  function getActions(task: Task) {
    const onDay = planned(task, today);
    const isMain = task.id === main;
    const schedule = taskSchedule(data, task);
    const date =
      schedule?.kind === 'date' && schedule.date > today
        ? schedule.date
        : today;
    const waiting = task.inPlan === false;
    const canAdd = usesPlan && waiting && hasPlanSpace(data, task, date);
    return [
      {
        label: 'Сделать главным',
        available:
          usesPlan &&
          !task.done &&
          !main &&
          (onDay || (canAdd && date === today)),
        update: (current: Diary) => addToDay(current, task.id, today, true),
      },
      {
        label: 'Убрать из дня',
        available:
          usesPlan && onDay && !isMain && !taskDoneForDay(data, task, today),
        update: (current: Diary) => removeFromDay(current, task.id, today),
      },
      {
        label: date === today ? 'Добавить в сегодня' : 'В план на дату',
        available: usesPlan && !task.done && waiting,
        disabled: !canAdd,
        hint: !canAdd
          ? date === today
            ? 'В плане на сегодня уже пять дел. Освободи одно место, чтобы добавить это дело.'
            : 'На выбранную дату уже запланировано пять дел.'
          : undefined,
        update: (current: Diary) => addToDay(current, task.id, date),
      },
    ].filter((action) => action.available);
  }

  function closeActions() {
    setActionsId(undefined);
    setConfirmingDelete(false);
  }

  return (
    <>
      <Card title="Новое дело">
        <TaskForm today={today} onSave={add} />
      </Card>
      {editing && (
        <TaskEditor
          task={editing}
          today={today}
          setData={setData}
          close={() => setEditingId(undefined)}
        />
      )}
      {actionsTask && (
        <EditorDialog maxWidth={380} onClose={closeActions}>
          <DialogPanel
            title={confirmingDelete ? 'Удалить дело?' : 'Действия с делом'}
            onClose={closeActions}
          >
            <Text style={styles.muted}>{actionsTask.title}</Text>
            {confirmingDelete ? (
              <>
                <Text style={styles.muted}>
                  Дело исчезнет из списка и календаря.
                </Text>
                <View style={[styles.row, local.confirmActions]}>
                  <Button
                    label="Отмена"
                    onPress={() => setConfirmingDelete(false)}
                  />
                  <Button
                    label="Удалить"
                    style={local.danger}
                    onPress={() => {
                      setData((current) => deleteTask(current, actionsTask.id));
                      closeActions();
                    }}
                  />
                </View>
              </>
            ) : (
              <>
                {getActions(actionsTask).map((action) => (
                  <View key={action.label} style={styles.group}>
                    <Button
                      label={action.label}
                      style={local.menuAction}
                      disabled={action.disabled}
                      onPress={() => {
                        setData(action.update);
                        closeActions();
                      }}
                    />
                    {action.hint && (
                      <Text style={styles.muted}>{action.hint}</Text>
                    )}
                  </View>
                ))}
                <Button
                  label="Удалить"
                  style={[local.menuAction, local.danger]}
                  onPress={() => setConfirmingDelete(true)}
                />
              </>
            )}
          </DialogPanel>
        </EditorDialog>
      )}
      <Card title={list.title}>
        <View style={[styles.row, local.toolbar]}>
          <View style={styles.row}>
            <Button
              label="Активные"
              active={!showDone}
              onPress={() => setShowDone(false)}
            />
            <Button
              label="Выполненные"
              active={showDone}
              onPress={() => setShowDone(true)}
            />
          </View>
          <View style={[styles.row, local.controls]}>
            <Button
              label={newest ? 'Сначала новые' : 'Сначала старые'}
              onPress={() => setNewest((value) => !value)}
            />
            {usesPlan && !showDone && (
              <Text style={styles.points}>
                {full
                  ? 'План на сегодня заполнен'
                  : `Сегодня: ${plan.length} / ${dayLimit}`}
              </Text>
            )}
          </View>
        </View>
        {!visible.length && (
          <Text style={styles.muted}>
            {showDone ? 'Пока нет выполненных дел.' : 'Нет активных дел.'}
          </Text>
        )}
        {visible.map((task) => (
          <View key={task.id} style={[styles.task, local.taskCard]}>
            {taskCompletion(task).kind === 'manual' && (
              <Checkbox
                checked={task.done}
                label={task.title}
                onToggle={() =>
                  setData((current) => ({
                    ...current,
                    tasks: current.tasks.map((item) =>
                      item.id === task.id &&
                      !item.transferredTo &&
                      taskCompletion(item).kind === 'manual'
                        ? {
                            ...item,
                            done: !item.done,
                            completedOn: item.done ? undefined : today,
                          }
                        : item,
                    ),
                  }))
                }
              />
            )}
            <View style={local.summary}>
              <Text
                style={[
                  styles.taskTitle,
                  local.taskTitle,
                  task.done && styles.crossed,
                ]}
              >
                {task.title}
              </Text>
              <Text style={styles.smallLabel}>
                {[
                  taskDetails(task, taskSchedule(data, task)),
                  task.id === main
                    ? 'Главное дело'
                    : planned(task, today)
                      ? 'В плане на сегодня'
                      : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <Button
              icon="✎"
              accessibilityLabel={`Редактировать — ${task.title}`}
              onPress={() => setEditingId(task.id)}
            />
            <Button
              icon="⋯"
              accessibilityLabel={`Действия — ${task.title}`}
              onPress={() => setActionsId(task.id)}
            />
          </View>
        ))}
      </Card>
    </>
  );
}

const local = StyleSheet.create({
  menuAction: {
    alignSelf: 'stretch',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
  },
  confirmActions: { justifyContent: 'flex-end' },
  danger: { backgroundColor: '#F7E5E3' },
  toolbar: { justifyContent: 'space-between', columnGap: 12 },
  controls: { marginLeft: 'auto' },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 5,
  },
  summary: { flex: 1, minWidth: 0, gap: 2 },
  taskTitle: { minWidth: 0, flex: 0, fontSize: 16, fontWeight: '700' },
});
