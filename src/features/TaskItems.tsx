import { useContext, useState } from 'react';
import { Text } from 'react-native';

import {
  type Diary,
  type DiaryList,
  type Task,
  taskAvailableOn,
  taskDoneForDay,
  taskStartDate,
} from '../../diary';
import { focusTotalsByTask, taskFocusEntries } from '../data/focusHistory';
import { focusReference, timedPlacementOrigin } from '../data/focusReference';
import {
  householdPlacementId,
  householdPlanCandidate,
  householdTaskId,
} from '../data/household';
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
import { useDialogRequest } from '../ui/dialogPending';
import { EditorDialog } from '../ui/EditorDialog';
import { ItemActionsDialog } from '../ui/ItemActionsDialog';
import { styles } from '../ui/styles';
import { TaskRow } from '../ui/TaskRow';
import { FocusHistory } from './FocusHistory';
import { MoveListItemDialog } from './MoveListItemDialog';
import { TaskAssigneeBadge } from './TaskAssigneeBadge';
import { type TaskAssignee, TaskAssigneePicker } from './TaskAssigneePicker';
import { TaskEditor } from './TaskEditor';
import { TaskForm } from './TaskForm';
import { TaskListFilters, useAssigneeFilter } from './TaskListFilters';
import { planFullMessage } from './today/planMessages';

const taskTabs = [
  { value: 'active', label: 'Активные' },
  { value: 'scheduled', label: 'Запланированные' },
  { value: 'completed', label: 'Выполненные' },
] as const;

const emptyTasks = {
  active: 'Нет активных дел.',
  scheduled: 'Нет дел с будущей датой начала.',
  completed: 'Пока нет выполненных дел.',
};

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
  const { pending: savingShared, begin, finish } = useDialogRequest();
  const checkingGroup = Boolean(
    household?.session && (!household.members || household.error),
  );
  const [editingId, setEditingId] = useState<string>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [actionsId, setActionsId] = useState<string>();
  const [moving, setMoving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const assigneeFilter = useAssigneeFilter(household?.session?.ownerId);
  const [tab, setTab] = useState<(typeof taskTabs)[number]['value']>('active');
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
  const lists = diaryLists(data);
  const knownLists = new Set(
    lists.filter((entry) => entry.kind === list.kind).map((entry) => entry.id),
  );
  const fallbackListId = timed
    ? lists.find((entry) => entry.kind === 'timer')?.id
    : inboxId;
  const sharedItems = [...sharedById.values()].flatMap((task) => {
    if (Boolean(task.focus_minutes) !== timed) return [];
    const actualList =
      task.list_id === list.id ||
      (list.id === fallbackListId && !knownLists.has(task.list_id));
    if (!actualList) return [];
    return [
      {
        ...householdPlanCandidate(task, today),
        inPlan:
          task.claimed_by === household?.session?.ownerId &&
          task.claimed_day === today,
        done: Boolean(task.completed_on),
        completedOn: task.completed_on ?? undefined,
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

  const filtered = items.filter(
    (task) =>
      (task.done
        ? tab === 'completed'
        : tab ===
          (taskAvailableOn(taskSchedule(data, task), today)
            ? 'active'
            : 'scheduled')) &&
      (!memberColors.length ||
        assigneeFilter.includes(sharedById.get(task.id)?.assignee_id)),
  );
  const visible =
    tab === 'completed'
      ? filtered.sort((left, right) =>
          (right.completedOn ?? '').localeCompare(left.completedOn ?? ''),
        )
      : tab === 'scheduled'
        ? filtered.sort((left, right) =>
            (taskStartDate(taskSchedule(data, left)) ?? '').localeCompare(
              taskStartDate(taskSchedule(data, right)) ?? '',
            ),
          )
        : sortTasksBySchedule(
            data,
            filtered,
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
    if (!household?.session || !begin()) return;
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
      setTab('active');
    } catch {
      setShareError(true);
    } finally {
      finish();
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

  async function runSharedAction(request: () => Promise<boolean>) {
    if (!household?.session || !begin()) return;
    setShareError(false);
    try {
      if (!(await request())) throw new Error('Task unavailable');
      await household.refresh();
      closeActions();
    } catch {
      setShareError(true);
    } finally {
      finish();
    }
  }

  function removeShared(id: string) {
    const session = household?.session;
    if (session) void runSharedAction(() => session.deleteHouseholdTask(id));
  }

  function setSharedPlan(id: string, addToPlan: boolean) {
    const session = household?.session;
    if (session && (!addToPlan || !full))
      void runSharedAction(() =>
        session.planHouseholdTask(id, today, addToPlan),
      );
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
    setTab('active');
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
    const availableToday = taskAvailableOn(schedule, today);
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
          disabled: belongsToOther || full || !availableToday || !usesPlan,
          hint: belongsToOther
            ? 'Дело назначено или уже добавлено в план другого участника.'
            : !availableToday
              ? 'Дело станет доступно с указанной даты.'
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
          ? !taskAvailableOn(schedule, date)
            ? 'Дело станет доступно с указанной даты.'
            : date === today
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
        <EditorDialog
          pending={savingShared}
          title="Новое дело"
          onClose={onCloseCreate}
        >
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
        </EditorDialog>
      )}
      {editing && (
        <TaskEditor
          task={editing}
          saving={savingShared}
          timed={timed}
          today={today}
          setData={setData}
          close={() => setEditingId(undefined)}
          options={
            <>
              {household?.members?.length ? (
                <TaskAssigneePicker
                  members={household.members}
                  value={editAssignee}
                  onChange={setEditAssignee}
                />
              ) : null}
              {shareError && (
                <Text accessibilityRole="alert" style={styles.error}>
                  Не удалось сохранить общее дело.
                </Text>
              )}
            </>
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
          pending={savingShared}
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
          tabs={taskTabs}
          selected={tab}
          onChange={setTab}
          members={memberColors}
          filter={assigneeFilter}
        />
        {usesPlan && tab === 'active' && planGenerated && (
          <Text style={styles.smallLabel}>
            Сегодня · {plan.length} из {limit}
          </Text>
        )}
        {shareError && !creating && !actionsTask && (
          <Text accessibilityRole="alert" style={styles.error}>
            Не удалось сохранить общее дело. Попробуй ещё раз.
          </Text>
        )}
        {!visible.length && <Text style={styles.muted}>{emptyTasks[tab]}</Text>}
        {visible.map((task) => {
          const shared = sharedById.get(task.id);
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
              reservedBy={!task.done ? plannedByOther?.display_name : undefined}
              plannedToday={planned(task, today)}
              onToggle={() => toggleTask(task)}
              badge={
                shared && (
                  <TaskAssigneeBadge
                    members={memberColors}
                    assigneeId={shared?.assignee_id}
                  />
                )
              }
              detail={[
                taskDetails(task, taskSchedule(data, task)),
                completedBy && `Отметил(а): ${completedBy.display_name}`,
                task.completion?.kind === 'focus' &&
                  `${task.completion.minutes} мин за подход`,
                focusMinutesLogged && `${focusMinutesLogged} мин накоплено`,
                task.id === main && 'Главное дело',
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
