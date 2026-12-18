import { useContext, useState } from 'react';
import { Text } from 'react-native';

import {
  type Diary,
  type DiaryList,
  type Task,
  taskDoneForDay,
} from '../../diary';
import { focusTotalsByTask, taskFocusEntries } from '../data/focusHistory';
import { focusReference, timedPlacementOrigin } from '../data/focusReference';
import { householdPlacementId, householdTaskId } from '../data/household';
import type { UpdateDiary } from '../data/types';
import { Household } from '../data/useHousehold';
import {
  addToDay,
  createInboxTask,
  dayPlanLimit,
  deleteTask,
  hasPlanSpace,
  planned,
  removeFromDay,
  taskDetails,
  tasksForDay,
  timedPlacementId,
} from '../planning/dayPlan';
import { recurringPlacement } from '../planning/recurringPlan';
import {
  diaryLists,
  inboxId,
  listMoveTargets,
  moveListItem,
  sortTasksBySchedule,
  taskListId,
  taskSchedule,
} from '../planning/taskLists';
import { Card } from '../ui/components';
import { DialogPanel, EditorDialog } from '../ui/EditorDialog';
import { ItemActionsDialog } from '../ui/ItemActionsDialog';
import { styles } from '../ui/styles';
import { TaskRow, TaskRowBadge } from '../ui/TaskRow';
import { FocusHistory } from './FocusHistory';
import { MoveListItemDialog } from './MoveListItemDialog';
import { type TaskAssignee, TaskAssigneePicker } from './TaskAssigneePicker';
import { TaskEditor } from './TaskEditor';
import { TaskForm } from './TaskForm';
import { TaskListFilters, useAssigneeFilter } from './TaskListFilters';
import { planFullMessage } from './today/planMessages';

export function TaskItems({
  data,
  setData,
  today,
  list,
  creating,
  onCloseCreate,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  creating: boolean;
  onCloseCreate: () => void;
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
  const [historyOpen, setHistoryOpen] = useState(false);
  const [actionsId, setActionsId] = useState<string>();
  const [moving, setMoving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const assigneeFilter = useAssigneeFilter(household?.session?.ownerId);
  const [showDone, setShowDone] = useState(false);
  const plan = tasksForDay(data, today);
  const main = data.days[today]?.mainTaskId;
  const planGenerated = Boolean(data.days[today]?.planGenerated);
  const timed = list.kind === 'timer';
  const usesPlan = list.planMode !== 'off';
  const limit = dayPlanLimit(data, today);
  const full = plan.length >= limit;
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
        !recurringPlacement(task.id) &&
        !householdTaskId(task.id) &&
        !origins.has(task.id) &&
        task.source?.kind !== 'content',
    ),
    ...sharedItems,
  ];

  const visible = sortTasksBySchedule(
    data,
    items.filter(
      (task) =>
        task.done === showDone &&
        (!memberColors.length ||
          assigneeFilter.selected.includes(
            sharedById.get(task.id)?.assignee_id ?? 'unassigned',
          )),
    ),
    new Map([...sharedById].map(([id, task]) => [id, task.created_at])),
  );
  const focusTotals = timed ? focusTotalsByTask(data) : undefined;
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
      onCloseCreate();
      setAssignee('unassigned');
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
    if (!household?.session || (addToPlan && full)) return;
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
    onCloseCreate();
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
      [
        shared.assignee_id,
        shared.claimed_day === today ? shared.claimed_by : null,
      ].some((person) => person && person !== household?.session?.ownerId),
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
              ? planFullMessage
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
            ? planFullMessage
            : 'На выбранную дату уже достаточно дел.'
          : undefined,
        update: (current: Diary) => addToDay(current, task.id, date),
      },
    ].filter((action) => action.available);
  }

  function closeActions() {
    setActionsId(undefined);
    setHistoryOpen(false);
    setMoving(false);
    setConfirmingDelete(false);
  }

  return (
    <>
      {creating && (
        <EditorDialog onClose={onCloseCreate}>
          <DialogPanel title="Новое дело" onClose={onCloseCreate}>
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
              onCancel={onCloseCreate}
              timed={timed}
              disabled={checkingGroup || savingShared}
            />
          </DialogPanel>
        </EditorDialog>
      )}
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
      {actionsTask && historyOpen && (
        <FocusHistory
          title={actionsTask.title}
          entries={taskFocusEntries(data, actionsTask)}
          today={today}
          setData={setData}
          close={closeActions}
        />
      )}
      {actionsTask && !moving && !historyOpen && (
        <ItemActionsDialog
          title={confirmingDelete ? 'Удалить дело?' : undefined}
          item={actionsTask.title}
          onClose={closeActions}
          note={
            confirmingDelete
              ? 'Дело исчезнет из списка и календаря.'
              : !planGenerated && usesPlan
                ? 'Чтобы добавить дело на сегодня, заполни «Старт дня».'
                : undefined
          }
          error={shareError ? 'Не удалось изменить общее дело.' : undefined}
          actions={
            confirmingDelete
              ? [
                  {
                    label: 'Отмена',
                    onPress: () => setConfirmingDelete(false),
                  },
                  {
                    label: 'Удалить',
                    tone: 'danger',
                    onPress: () => {
                      const shared = sharedById.get(actionsTask.id);
                      if (shared) {
                        void removeShared(shared.id);
                        return;
                      }
                      setData((current) => deleteTask(current, actionsTask.id));
                      closeActions();
                    },
                  },
                ]
              : [
                  ...getActions(actionsTask).map((action) => ({
                    label: action.label,
                    disabled: action.disabled,
                    hint: action.hint,
                    onPress: () => {
                      if ('perform' in action) action.perform();
                      else {
                        setData(action.update);
                        closeActions();
                      }
                    },
                  })),
                  timed && {
                    label: 'История фокуса',
                    onPress: () => setHistoryOpen(true),
                  },
                  {
                    label: 'Перенести в список',
                    onPress: () => setMoving(true),
                  },
                  {
                    label: 'Удалить',
                    tone: 'danger',
                    onPress: () => setConfirmingDelete(true),
                  },
                ]
          }
        />
      )}
      <Card title={list.title}>
        <TaskListFilters
          labels={['Активные', 'Выполненные']}
          secondary={showDone}
          onChange={setShowDone}
          members={memberColors}
          filter={assigneeFilter}
        />
        {usesPlan && !showDone && planGenerated && (
          <Text style={styles.smallLabel}>
            Сегодня · {plan.length} из {limit}
          </Text>
        )}
        {shareError && !creating && !actionsTask && (
          <Text accessibilityRole="alert" style={styles.error}>
            Не удалось сохранить общее дело. Попробуй ещё раз.
          </Text>
        )}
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
          const focusMinutesLogged = focusTotals?.get(
            focusReference(task.id, task),
          );
          const plannedByOther =
            shared?.claimed_day === today &&
            shared.claimed_by !== household?.session?.ownerId
              ? memberColors.find(
                  (person) => person.owner_id === shared.claimed_by,
                )
              : undefined;
          const completedBy = memberColors.find(
            (person) => person.owner_id === shared?.completed_by,
          );
          return (
            <TaskRow
              key={task.id}
              title={task.title}
              checked={task.done}
              reserved={Boolean(plannedByOther) && !task.done}
              onToggle={() => toggleTask(task)}
              badge={
                shared && (
                  <>
                    {plannedByOther && !task.done && (
                      <TaskRowBadge
                        label={`▦ В плане · ${plannedByOther.display_name}`}
                        tone="neutral"
                      />
                    )}
                    <TaskRowBadge
                      label={member?.display_name ?? 'Без исполнителя'}
                      accessibilityLabel={`Исполнитель: ${member?.display_name ?? 'без исполнителя'}`}
                      tone={
                        member
                          ? memberIndex % 2 === 0
                            ? 'lavender'
                            : 'mint'
                          : 'neutral'
                      }
                    />
                  </>
                )
              }
              detail={[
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
              onEdit={() => {
                setEditAssignee(shared?.assignee_id ?? 'unassigned');
                setEditingId(task.id);
              }}
              onActions={() => {
                setShareError(false);
                setActionsId(task.id);
              }}
            />
          );
        })}
      </Card>
    </>
  );
}
