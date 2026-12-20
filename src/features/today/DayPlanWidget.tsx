import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  type Task,
  taskCompletion,
  taskDoneForDay,
  taskTimerMinutes,
} from '../../../diary';
import { householdTaskId } from '../../data/household';
import type { UpdateDiary } from '../../data/types';
import { Household } from '../../data/useHousehold';
import {
  dayPlanLimit,
  makePlannedTaskMain,
  taskDetails,
  updatePlannedTask,
} from '../../planning/dayPlan';
import {
  applyPlanReplacement,
  planReplacementCandidates,
} from '../../planning/planReplacement';
import {
  markRecurringPlanTask,
  recurringPlacement,
} from '../../planning/recurringPlan';
import { taskSchedule } from '../../planning/taskLists';
import { Button } from '../../ui/components';
import { DashboardCard } from '../../ui/DashboardCard';
import { DialogPanel, EditorDialog } from '../../ui/EditorDialog';
import { ItemActionsDialog } from '../../ui/ItemActionsDialog';
import { styles } from '../../ui/styles';
import { TouchPressable } from '../../ui/TouchPressable';
import { TaskAssigneePicker } from '../TaskAssigneePicker';
import { TaskEditor } from '../TaskEditor';
import { dayPlanEncouragement } from './planMessages';
import { PlanTaskRow } from './PlanTaskRow';

export function DayPlanWidget({
  data,
  energy,
  tasks,
  mainId,
  setData,
  today,
  openTasks,
  openTimer,
  timerBusy,
}: {
  data: Diary;
  energy?: number;
  tasks: Task[];
  mainId?: string;
  setData: UpdateDiary;
  today: string;
  openTasks: () => void;
  openTimer: (taskId: string) => void;
  timerBusy: boolean;
}) {
  const household = useContext(Household);
  const [householdError, setHouseholdError] = useState(false);
  const [action, setAction] = useState<{
    id: string;
    kind: 'menu' | 'edit' | 'replace';
  }>();
  const [assignee, setAssignee] = useState('unassigned');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const mainTask = tasks.find((task) => task.id === mainId);
  const orderedTasks = mainTask
    ? [mainTask, ...tasks.filter((task) => task.id !== mainTask.id)]
    : tasks;
  const selected = tasks.find(
    (task) => task.id === action?.id && !task.transferredTo,
  );
  const selectedSharedId = selected && householdTaskId(selected.id);
  const selectedShared = household?.tasks.find(
    (task) => task.id === selectedSharedId,
  );

  function closeAction() {
    if (saving) return;
    setAction(undefined);
    setActionError('');
  }

  async function saveTask(
    title: string,
    schedule: Task['schedule'],
    focusMinutes?: number,
  ) {
    if (!selected || saving) return;
    if (!selectedSharedId) {
      setData((current) =>
        updatePlannedTask(
          current,
          selected.id,
          today,
          title,
          schedule,
          focusMinutes,
        ),
      );
      closeAction();
      return;
    }
    setSaving(true);
    setActionError('');
    try {
      if (!household?.session || !selectedShared)
        throw new Error('Shared task unavailable');
      await household.session.saveHouseholdTask({
        id: selectedSharedId,
        listId: selectedShared.list_id,
        autoPlan: selectedShared.auto_plan ?? true,
        title,
        schedule,
        assignee: assignee === 'unassigned' ? null : assignee,
        focusMinutes,
      });
      await household.refresh();
      setAction(undefined);
    } catch {
      setActionError('Не удалось сохранить дело. Попробуй ещё раз.');
    } finally {
      setSaving(false);
    }
  }

  const replacements =
    selected && action?.kind === 'replace'
      ? planReplacementCandidates(data, today, household, selected.id)
      : [];

  async function replaceTask(next: Task) {
    if (!selected || saving) return;
    setSaving(true);
    setActionError('');
    try {
      await applyPlanReplacement({
        data,
        today,
        oldTask: selected,
        next,
        household,
        setData,
      });
      setAction(undefined);
    } catch {
      setActionError(
        'Не удалось заменить дело. Возможно, оно уже в другом плане.',
      );
      await household?.refresh();
    } finally {
      setSaving(false);
    }
  }

  function toggleTask(task: Task) {
    const update: Parameters<UpdateDiary>[0] = (current) => ({
      ...current,
      tasks: current.tasks.map((item) =>
        item.id === task.id &&
        taskCompletion(item).kind === 'manual' &&
        item.inPlan !== false &&
        item.date === today
          ? {
              ...item,
              done: !task.done,
              completedOn: task.done ? undefined : today,
            }
          : item,
      ),
    });
    const recurring = recurringPlacement(task.id);
    if (recurring) {
      const completedOn = task.done ? undefined : today;
      if (
        !recurring.ownerId ||
        data.recurringTasks?.some((entry) => entry.id === recurring.taskId)
      ) {
        setData((current) => ({
          ...markRecurringPlanTask(current, task.id, today, !task.done),
          recurringTasks: current.recurringTasks?.map((entry) =>
            entry.id === recurring.taskId ? { ...entry, completedOn } : entry,
          ),
        }));
      } else {
        const assignment = household?.assignedRecurring.find(
          (entry) =>
            entry.id === recurring.taskId &&
            entry.ownerId === recurring.ownerId,
        );
        if (!assignment || !household?.session) {
          setHouseholdError(true);
          return;
        }
        void household.session
          .checkAssignedRecurringTask(assignment, completedOn)
          .then(async (saved) => {
            if (!saved) throw new Error('Recurring task unavailable');
            setData((current) =>
              markRecurringPlanTask(current, task.id, today, !task.done),
            );
            setHouseholdError(false);
            await household.refresh();
          })
          .catch(() => setHouseholdError(true));
      }
      return;
    }
    const shared = householdTaskId(task.id);
    if (!shared) {
      setData(update);
      return;
    }
    if (!household?.session) {
      setHouseholdError(true);
      return;
    }
    void household.session
      .finishHouseholdTask(shared, today, !task.done)
      .then((saved) => {
        if (!saved) throw new Error('Unable to complete shared task');
        setData(update);
        setHouseholdError(false);
        void household.refresh();
      })
      .catch(() => setHouseholdError(true));
  }

  return (
    <>
      {selected && action?.kind === 'edit' && (
        <TaskEditor
          task={selected}
          journal
          today={today}
          setData={setData}
          timed={
            selected.source?.kind !== 'content' &&
            taskCompletion(selected).kind === 'focus'
          }
          titleOnly={selected.source?.kind === 'content'}
          saving={saving}
          save={(title, schedule, minutes) =>
            void saveTask(title, schedule, minutes)
          }
          close={closeAction}
          options={
            <>
              {selectedShared && household?.members?.length ? (
                <TaskAssigneePicker
                  members={household.members}
                  value={assignee}
                  onChange={setAssignee}
                />
              ) : null}
              {actionError && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {actionError}
                </Text>
              )}
            </>
          }
        />
      )}
      {selected && action?.kind === 'menu' && (
        <ItemActionsDialog
          item={selected.title}
          onClose={closeAction}
          error={actionError}
          actions={[
            !recurringPlacement(selected.id) && {
              label: 'Редактировать',
              disabled: saving,
              onPress: () => {
                setAssignee(selectedShared?.assignee_id ?? 'unassigned');
                setActionError('');
                setAction({ id: selected.id, kind: 'edit' });
              },
            },
            selected.id !== mainId && {
              label: 'Сделать главным',
              tone: 'primary',
              disabled: saving,
              onPress: () => {
                setData((current) =>
                  makePlannedTaskMain(current, selected.id, today),
                );
                closeAction();
              },
            },
            !taskDoneForDay(data, selected, today) && {
              label: 'Заменить',
              disabled: saving,
              onPress: () => {
                setActionError('');
                setAction({ id: selected.id, kind: 'replace' });
              },
            },
          ]}
        />
      )}
      {selected && action?.kind === 'replace' && (
        <EditorDialog onClose={closeAction}>
          <DialogPanel journal title="Заменить дело" onClose={closeAction}>
            <Text style={styles.muted}>Вместо «{selected.title}»</Text>
            {actionError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {actionError}
              </Text>
            )}
            {!replacements.length && (
              <Text style={styles.muted}>
                {household?.session && (!household.members || household.error)
                  ? 'Общие дела сейчас недоступны.'
                  : 'На сегодня нет подходящих дел для замены.'}
              </Text>
            )}
            <View style={styles.group}>
              {replacements.map((task) => {
                const completion = taskCompletion(task);
                const details = [
                  taskDetails(task, taskSchedule(data, task)),
                  recurringPlacement(task.id) && 'Регулярное',
                  completion.kind === 'focus' && `${completion.minutes} мин`,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <TouchPressable
                    key={task.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Заменить на «${task.title}»`}
                    disabled={saving}
                    onPress={() => void replaceTask(task)}
                    style={({ pressed }) => [
                      local.replacement,
                      (pressed || saving) && styles.disabled,
                    ]}
                  >
                    <Text style={styles.taskTitle}>{task.title}</Text>
                    {!!details && (
                      <Text style={styles.smallLabel}>{details}</Text>
                    )}
                  </TouchPressable>
                );
              })}
            </View>
          </DialogPanel>
        </EditorDialog>
      )}
      <DashboardCard
        title="План на сегодня"

        accessory={
          <Text style={styles.points}>
            {tasks.length} из {dayPlanLimit(data, today)}
          </Text>
        }
      >
        {householdError && (
          <Text accessibilityRole="alert" style={styles.error}>
            Не удалось сохранить отметку семейного дела.
          </Text>
        )}
        {!tasks.length && (
          <Text style={styles.muted}>Выбери дела из общего списка.</Text>
        )}
        {orderedTasks.map((task) => (
          <PlanTaskRow
            key={task.id}
            task={task}
            done={taskDoneForDay(data, task, today)}
            main={task.id === mainId}
            minutes={taskTimerMinutes(data, task.id, today)}
            details={
              taskSchedule(data, task) || task.time
                ? taskDetails(task, taskSchedule(data, task))
                : ''
            }
            timerBusy={timerBusy}
            onToggle={() => toggleTask(task)}
            onTimer={() => openTimer(task.id)}
            onActions={() => {
              setActionError('');
              setAction({ id: task.id, kind: 'menu' });
            }}
          />
        ))}
        <Text style={styles.muted}>{dayPlanEncouragement(energy)}</Text>
        <Button label="Открыть список дел" onPress={openTasks} />
      </DashboardCard>
    </>
  );
}

const local = StyleSheet.create({
  replacement: {
    minHeight: 44,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#EFF3EA',
  },
});
