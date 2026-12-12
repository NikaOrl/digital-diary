import { useContext, useState } from 'react';
import { Text } from 'react-native';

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
  dayLimit,
  makePlannedTaskMain,
  removeFromDay,
  taskDetails,
  updatePlannedTask,
} from '../../planning/dayPlan';
import { taskSchedule } from '../../planning/taskLists';
import { Button } from '../../ui/components';
import { DashboardCard } from '../../ui/DashboardCard';
import { DialogActionButton, DialogActions } from '../../ui/DialogActions';
import { DialogPanel, EditorDialog } from '../../ui/EditorDialog';
import { styles } from '../../ui/styles';
import { TaskAssigneePicker } from '../TaskAssigneePicker';
import { TaskEditor } from '../TaskEditor';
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
  const [showPlan, setShowPlan] = useState(false);
  const [action, setAction] = useState<{ id: string; kind: 'menu' | 'edit' }>();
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

  async function removeTask() {
    if (!selected || saving) return;
    setSaving(true);
    setActionError('');
    try {
      if (selectedSharedId) {
        if (
          !household?.session ||
          !(await household.session.planHouseholdTask(
            selectedSharedId,
            today,
            false,
          ))
        )
          throw new Error('Shared task unavailable');
      }
      setData((current) => removeFromDay(current, selected.id, today));
      setAction(undefined);
      if (selectedSharedId) await household?.refresh();
    } catch {
      setActionError('Не удалось убрать дело из плана. Попробуй ещё раз.');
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

  return (energy ?? 5) > 2 || showPlan ? (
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
        <EditorDialog onClose={closeAction}>
          <DialogPanel journal title="Действия с делом" onClose={closeAction}>
            <Text style={styles.taskTitle}>{selected.title}</Text>
            {actionError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {actionError}
              </Text>
            )}
            <DialogActions>
              <DialogActionButton
                label="Редактировать"
                disabled={saving}
                onPress={() => {
                  setAssignee(selectedShared?.assignee_id ?? 'unassigned');
                  setActionError('');
                  setAction({ id: selected.id, kind: 'edit' });
                }}
              />
              {selected.id !== mainId && (
                <DialogActionButton
                  label="Сделать главным"
                  tone="primary"
                  disabled={saving}
                  onPress={() => {
                    setData((current) =>
                      makePlannedTaskMain(current, selected.id, today),
                    );
                    closeAction();
                  }}
                />
              )}
              <DialogActionButton
                label="Убрать из плана"
                tone="danger"
                disabled={saving}
                onPress={() => void removeTask()}
              />
            </DialogActions>
          </DialogPanel>
        </EditorDialog>
      )}
      <DashboardCard
        title="План на сегодня"

        accessory={
          <Text style={styles.points}>
            {tasks.length} из {dayLimit}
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
        <Button label="Открыть список дел" onPress={openTasks} />
      </DashboardCard>
      {(energy ?? 5) <= 2 && (
        <Button label="Свернуть план" onPress={() => setShowPlan(false)} />
      )}
    </>
  ) : (
    <DashboardCard title="План на сегодня">
      <Button label="Показать полный план" onPress={() => setShowPlan(true)} />
    </DashboardCard>
  );
}
