import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  type DiaryList,
  type Task,
  taskCompletion,
  taskDoneForDay,
} from '../../diary';
import { householdPlacementId, householdTaskId } from '../data/household';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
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
import { type TaskAssignee, TaskAssigneePicker } from './TaskAssigneePicker';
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
  const household = useContext(Household);
  const [assignee, setAssignee] = useState<TaskAssignee>('personal');
  const [editAssignee, setEditAssignee] = useState<TaskAssignee>('personal');
  const [shareError, setShareError] = useState(false);
  const [savingShared, setSavingShared] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const [actionsId, setActionsId] = useState<string>();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [newest, setNewest] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const plan = tasksForDay(data, today);
  const main = data.days[today]?.mainTaskId;
  const usesPlan = list.planMode !== 'off';
  const full = plan.length >= dayLimit;
  const householdTasks = household?.tasks ?? [];
  const sharedById = new Map(
    householdTasks.map((task) => [householdPlacementId(task.id, today), task]),
  );
  const origins = new Set(
    householdTasks
      .filter((task) => task.origin_owner_id === household?.session?.ownerId)
      .map((task) => task.origin_task_id),
  );
  const sharedItems: Task[] = [...sharedById].flatMap(([id, task]) => {
    const actualList =
      task.list_id === list.id ||
      (list.id === inboxId &&
        !(data.listCatalog ?? data.lists ?? []).some(
          (entry) => entry.id === task.list_id,
        ));
    if (!actualList) return [];
    return [
      {
        id,
        title: task.title,
        time: '',
        date: today,
        createdOn: task.created_at.slice(0, 10),
        inPlan:
          task.claimed_by === household?.session?.ownerId &&
          task.claimed_day === today,
        done: Boolean(task.completed_on),
        schedule:
          task.schedule_kind && task.schedule_date
            ? { kind: task.schedule_kind, date: task.schedule_date }
            : undefined,
      },
    ];
  });
  const items = oldestFirst([
    ...data.tasks.filter(
      (task) =>
        taskListId(data, task) === list.id &&
        !task.transferredTo &&
        !householdTaskId(task.id) &&
        !origins.has(task.id) &&
        task.source?.kind !== 'content',
    ),
    ...sharedItems,
  ]);
  if (newest) items.reverse();

  const visible = items
    .filter((task) => task.done === showDone)
    .sort(
      (left, right) =>
        Number(planned(right, today)) - Number(planned(left, today)),
    );
  const editing = items.find((task) => task.id === editingId);
  const actionsTask = visible.find((task) => task.id === actionsId);

  async function saveShared(
    title: string,
    schedule: Task['schedule'],
    assigned: TaskAssignee,
    original?: Task,
  ) {
    if (!household?.session || savingShared) return;
    setSavingShared(true);
    setShareError(false);
    try {
      const sharedId = original && householdTaskId(original.id);
      const effectiveSchedule =
        schedule ??
        (list.deadline
          ? { kind: 'deadline' as const, date: list.deadline }
          : undefined);
      await household.session.saveHouseholdTask({
        id: sharedId,
        title,
        schedule: effectiveSchedule,
        assignee: assigned === 'unassigned' ? null : assigned,
        listId: list.id,
        autoPlan: usesPlan,
        originalId: sharedId ? undefined : original?.id,
      });
      if (original && !sharedId)
        setData((current) => deleteTask(current, original.id));
      await household.refresh();
      setEditingId(undefined);
      setShowDone(false);
    } catch {
      setShareError(true);
    } finally {
      setSavingShared(false);
    }
  }

  async function removeShared(id: string) {
    if (!household?.session) return;
    try {
      if (!(await household.session.deleteHouseholdTask(id)))
        throw new Error('Task unavailable');
      await household.refresh();
      closeActions();
    } catch {
      setShareError(true);
    }
  }

  async function setSharedPlan(id: string, addToPlan: boolean) {
    if (!household?.session) return;
    try {
      if (!(await household.session.planHouseholdTask(id, today, addToPlan)))
        throw new Error('Task unavailable');
      await household.refresh();
      closeActions();
    } catch {
      setShareError(true);
    }
  }

  function add(title: string, schedule: Task['schedule']) {
    if (assignee !== 'personal' && household?.members?.length) {
      void saveShared(title, schedule, assignee);
      return;
    }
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
    const shared = sharedById.get(task.id);
    const belongsToOther = Boolean(
      shared &&
      [shared.assignee_id, shared.claimed_by].some(
        (person) => person && person !== household?.session?.ownerId,
      ),
    );
    const waiting = task.inPlan === false;
    if (shared)
      return [
        {
          label: 'Добавить в сегодня',
          available: waiting && !task.done,
          disabled: belongsToOther || full || date !== today || !usesPlan,
          hint: belongsToOther
            ? 'Дело назначено или уже добавлено в план другого участника.'
            : full
              ? 'План на сегодня заполнен.'
              : undefined,
          perform: () => void setSharedPlan(shared.id, true),
        },
        {
          label: 'Сделать главным',
          available: onDay && !task.done && !main,
          perform: () => {
            setData((current) => addToDay(current, task.id, today, true));
            closeActions();
          },
        },
        {
          label: 'Убрать из дня',
          available: onDay && !task.done && !isMain,
          perform: () => void setSharedPlan(shared.id, false),
        },
      ].filter((action) => action.available);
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
        {household?.members?.length ? (
          <TaskAssigneePicker
            members={household.members}
            allowPersonal
            value={assignee}
            onChange={setAssignee}
          />
        ) : null}
        {shareError && (
          <Text accessibilityRole="alert" style={styles.error}>
            Не удалось сохранить общее дело или изменить его план.
          </Text>
        )}
        <TaskForm today={today} onSave={add} />
      </Card>
      {editing && (
        <TaskEditor
          task={editing}
          today={today}
          setData={setData}
          close={() => setEditingId(undefined)}
          options={
            household?.members?.length ? (
              <TaskAssigneePicker
                members={household.members}
                value={editAssignee}
                allowPersonal={!sharedById.has(editing.id)}
                onChange={setEditAssignee}
              />
            ) : undefined
          }
          save={
            editAssignee !== 'personal'
              ? (title, schedule) => {
                  void saveShared(title, schedule, editAssignee, editing);
                }
              : undefined
          }
        />
      )}
      {actionsTask && (
        <EditorDialog maxWidth={380} onClose={closeActions}>
          <DialogPanel
            title={confirmingDelete ? 'Удалить дело?' : 'Действия с делом'}
            onClose={closeActions}
          >
            <Text style={styles.muted}>{actionsTask.title}</Text>
            {shareError && (
              <Text accessibilityRole="alert" style={styles.error}>
                Не удалось изменить общее дело.
              </Text>
            )}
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
                      const shared = sharedById.get(actionsTask.id);
                      if (shared) {
                        void removeShared(shared.id);
                        return;
                      }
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
                        if ('perform' in action) action.perform();
                        else {
                          setData(action.update);
                          closeActions();
                        }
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
            {!sharedById.has(task.id) &&
              taskCompletion(task).kind === 'manual' && (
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
                  sharedById.has(task.id) &&
                    (household?.members?.find(
                      (person) =>
                        person.owner_id ===
                        sharedById.get(task.id)?.assignee_id,
                    )?.display_name ??
                      'Без исполнителя'),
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
              onPress={() => {
                const shared = sharedById.get(task.id);
                setEditAssignee(
                  shared ? (shared.assignee_id ?? 'unassigned') : 'personal',
                );
                setEditingId(task.id);
              }}
            />
            <Button
              icon="⋯"
              accessibilityLabel={`Действия — ${task.title}`}
              onPress={() => {
                setShareError(false);
                setActionsId(task.id);
              }}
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
