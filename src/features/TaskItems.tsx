import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  type DiaryList,
  type Task,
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
  planned,
  removeFromDay,
  taskDetails,
  tasksForDay,
  timedPlacementId,
  timedPlacementOrigin,
} from '../planning/dayPlan';
import {
  diaryLists,
  inboxId,
  listMoveTargets,
  moveListItem,
  sortTasksBySchedule,
  taskListId,
  taskSchedule,
} from '../planning/taskLists';
import { Checkbox } from '../ui/Checkbox';
import { Button, Card } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { styles } from '../ui/styles';
import { MoveListItemDialog } from './MoveListItemDialog';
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
  list: Extract<DiaryList, { planMode: unknown }>;
}) {
  const household = useContext(Household);
  const [assignee, setAssignee] = useState<TaskAssignee>('unassigned');
  const [editAssignee, setEditAssignee] = useState<TaskAssignee>('unassigned');
  const [shareError, setShareError] = useState(false);
  const [savingShared, setSavingShared] = useState(false);
  const checkingGroup = Boolean(
    household?.session && (!household.members || household.error),
  );
  const [editingId, setEditingId] = useState<string>();
  const [actionsId, setActionsId] = useState<string>();
  const [moving, setMoving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const plan = tasksForDay(data, today);
  const main = data.days[today]?.mainTaskId;
  const planGenerated = Boolean(data.days[today]?.planGenerated);
  const timed = list.kind === 'timer';
  const usesPlan = list.planMode !== 'off';
  const full = plan.length >= dayLimit;
  const memberColors = [...(household?.members ?? [])].sort((a, b) =>
    a.owner_id.localeCompare(b.owner_id),
  );
  const householdTasks = household?.tasks ?? [];
  const sharedById = new Map(
    householdTasks
      .filter((task) => !task.deleted_at)
      .map((task) => [householdPlacementId(task.id, today), task]),
  );
  const origins = new Set(
    householdTasks
      .filter((task) => task.origin_owner_id === household?.session?.ownerId)
      .map((task) => task.origin_task_id),
  );
  const sharedItems: Task[] = [...sharedById].flatMap(([id, task]) => {
    if (Boolean(task.focus_minutes) !== timed) return [];
    const actualList =
      task.list_id === list.id ||
      (list.id ===
        (timed
          ? diaryLists(data).find((entry) => entry.kind === 'timer')?.id
          : inboxId) &&
        !diaryLists(data).some(
          (entry) => entry.id === task.list_id && entry.kind === list.kind,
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
        completion: task.focus_minutes
          ? { kind: 'focus', minutes: task.focus_minutes }
          : undefined,
        schedule:
          task.schedule_kind && task.schedule_date
            ? { kind: task.schedule_kind, date: task.schedule_date }
            : undefined,
      },
    ];
  });
  const items = [
    ...data.tasks.filter(
      (task) =>
        taskListId(data, task) === list.id &&
        !task.transferredTo &&
        !timedPlacementOrigin(task.id) &&
        !householdTaskId(task.id) &&
        !origins.has(task.id) &&
        task.source?.kind !== 'content',
    ),
    ...sharedItems,
  ];

  const visible = sortTasksBySchedule(
    data,
    items.filter((task) => task.done === showDone),
    new Map([...sharedById].map(([id, task]) => [id, task.created_at])),
  );
  const focusTotals = new Map<string, number>();
  if (timed) {
    for (const entry of data.focusLog ?? []) {
      if (!entry.taskId) continue;
      const key =
        householdTaskId(entry.taskId) ?? timedPlacementOrigin(entry.taskId);
      if (key)
        focusTotals.set(key, (focusTotals.get(key) ?? 0) + entry.minutes);
    }
  }
  const editing = items.find((task) => task.id === editingId);
  const actionsTask = visible.find((task) => task.id === actionsId);

  async function saveShared(
    title: string,
    schedule: Task['schedule'],
    assigned: TaskAssignee,
    original?: Task,
    focusMinutes?: number,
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
        originalCreatedOn: original?.createdOn ?? original?.date,
        focusMinutes,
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

  function toggleTask(task: Task) {
    const shared = sharedById.get(task.id);
    if (shared && household?.session) {
      setShareError(false);
      void household.session
        .finishHouseholdTask(shared.id, today, !task.done)
        .then((saved) => {
          if (!saved) throw new Error('Task unavailable');
          return household.refresh();
        })
        .catch(() => setShareError(true));
      return;
    }
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((item) =>
        item.id === task.id && !item.transferredTo
          ? {
              ...item,
              done: !item.done,
              completedOn: item.done ? undefined : today,
            }
          : item,
      ),
    }));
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

  function add(
    title: string,
    schedule: Task['schedule'],
    focusMinutes?: number,
  ) {
    if (household?.members?.length) {
      void saveShared(title, schedule, assignee, undefined, focusMinutes);
      return;
    }
    const task = {
      ...createInboxTask(title, today, schedule),
      ...(focusMinutes !== undefined && {
        completion: { kind: 'focus' as const, minutes: focusMinutes },
      }),
      listId: list.id === inboxId ? undefined : list.id,
    };
    setData((current) => ({ ...current, tasks: [...current.tasks, task] }));
    setShowDone(false);
  }

  function getActions(task: Task) {
    const placement =
      timed && !sharedById.has(task.id)
        ? plan.find((item) => item.id === timedPlacementId(task.id, today))
        : undefined;
    const planTask = placement ?? task;
    const onDay = planned(planTask, today);
    const isMain = planTask.id === main;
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
    if (!planGenerated && (shared || date === today)) return [];
    const waiting = !onDay && task.inPlan === false;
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
        update: (current: Diary) => addToDay(current, planTask.id, today, true),
      },
      {
        label: 'Убрать из дня',
        available:
          usesPlan &&
          onDay &&
          !isMain &&
          !taskDoneForDay(data, planTask, today),
        update: (current: Diary) => removeFromDay(current, planTask.id, today),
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
    setMoving(false);
    setConfirmingDelete(false);
  }

  return (
    <>
      <Card title="Новое дело">
        {household?.members?.length ? (
          <TaskAssigneePicker
            members={household.members}
            value={assignee}
            onChange={setAssignee}
          />
        ) : null}
        {shareError && (
          <Text accessibilityRole="alert" style={styles.error}>
            Не удалось сохранить общее дело или изменить его план.
          </Text>
        )}
        {checkingGroup && (
          <Text style={styles.muted}>
            Подключись к сети, чтобы проверить общий список.
          </Text>
        )}
        <TaskForm
          today={today}
          onSave={add}
          timed={timed}
          disabled={checkingGroup || savingShared}
        />
      </Card>
      {editing && (
        <TaskEditor
          task={editing}
          timed={timed}
          today={today}
          setData={setData}
          close={() => setEditingId(undefined)}
          options={
            household?.members?.length ? (
              <TaskAssigneePicker
                members={household.members}
                value={editAssignee}
                onChange={setEditAssignee}
              />
            ) : undefined
          }
          save={
            household?.members?.length
              ? (title, schedule, focusMinutes) => {
                  void saveShared(
                    title,
                    schedule,
                    editAssignee,
                    editing,
                    focusMinutes,
                  );
                }
              : undefined
          }
        />
      )}
      {actionsTask && moving && (
        <MoveListItemDialog
          title={actionsTask.title}
          targets={listMoveTargets(data, list)}
          onClose={closeActions}
          onMove={async (targetId) => {
            const shared = sharedById.get(actionsTask.id);
            if (shared) {
              if (
                !household?.session ||
                !(await household.session.moveHouseholdTask(
                  shared.id,
                  shared.list_id,
                  targetId,
                ))
              )
                return false;
              await household.refresh();
            } else {
              setData((current) =>
                moveListItem(current, actionsTask.id, list, targetId),
              );
            }
            return true;
          }}
        />
      )}
      {actionsTask && !moving && (
        <EditorDialog maxWidth={380} onClose={closeActions}>
          <DialogPanel
            title={confirmingDelete ? 'Удалить дело?' : 'Действия с делом'}
            onClose={closeActions}
          >
            <Text style={styles.muted}>{actionsTask.title}</Text>
            {!planGenerated && !confirmingDelete && usesPlan && (
              <Text style={styles.muted}>
                Чтобы добавить дело на сегодня, заполни «Старт дня».
              </Text>
            )}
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
                  label="Перенести в список"
                  style={local.menuAction}
                  onPress={() => setMoving(true)}
                />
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
        {visible.map((task) => {
          const shared = sharedById.get(task.id);
          const memberIndex = memberColors.findIndex(
            (person) => person.owner_id === shared?.assignee_id,
          );
          const member = memberColors[memberIndex];
          const focusMinutesLogged = focusTotals.get(shared?.id ?? task.id);
          const completedBy = memberColors.find(
            (person) => person.owner_id === shared?.completed_by,
          );
          return (
            <View key={task.id} style={[styles.task, local.taskCard]}>
              <Checkbox
                checked={task.done}
                label={task.title}
                onToggle={() => toggleTask(task)}
              />
              <View style={local.summary}>
                <View style={[styles.row, local.titleRow]}>
                  <Text
                    style={[
                      styles.taskTitle,
                      local.taskTitle,
                      task.done && styles.crossed,
                    ]}
                  >
                    {task.title}
                  </Text>
                  {shared && (
                    <Text
                      accessibilityLabel={`Исполнитель: ${member?.display_name ?? 'без исполнителя'}`}
                      style={[
                        local.assignee,
                        member &&
                          (memberIndex % 2 === 0
                            ? local.assigneeLavender
                            : local.assigneeMint),
                      ]}
                    >
                      {member?.display_name ?? 'Без исполнителя'}
                    </Text>
                  )}
                </View>
                <Text style={styles.smallLabel}>
                  {[
                    taskDetails(task, taskSchedule(data, task)),
                    completedBy && `Отметил(а): ${completedBy.display_name}`,
                    task.completion?.kind === 'focus' &&
                      `${task.completion.minutes} мин за подход`,
                    focusMinutesLogged && `${focusMinutesLogged} мин накоплено`,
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
                  setEditAssignee(shared?.assignee_id ?? 'unassigned');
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
          );
        })}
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
  titleRow: { gap: 6 },
  taskTitle: { minWidth: 64, flex: 1, fontSize: 16, fontWeight: '700' },
  assignee: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475045',
    backgroundColor: '#E4E9DF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9,
  },
  assigneeLavender: { color: '#673179', backgroundColor: '#ECD9F2' },
  assigneeMint: { color: '#225841', backgroundColor: '#CDEBD9' },
});
