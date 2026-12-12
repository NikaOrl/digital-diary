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
  dayLimit,
  makePlannedTaskMain,
  removeFromDay,
  taskDetails,
  updatePlannedTask,
} from '../../planning/dayPlan';
import { taskSchedule } from '../../planning/taskLists';
import { Checkbox } from '../../ui/Checkbox';
import { Button, Card } from '../../ui/components';
import { DialogPanel, EditorDialog } from '../../ui/EditorDialog';
import { styles } from '../../ui/styles';
import { TaskAssigneePicker } from '../TaskAssigneePicker';
import { TaskEditor } from '../TaskEditor';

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
          <DialogPanel title="Действия с делом" onClose={closeAction}>
            <Text style={styles.taskTitle}>{selected.title}</Text>
            {actionError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {actionError}
              </Text>
            )}
            <View style={local.actionRow}>
              <Button
                label="Редактировать"
                style={local.actionButton}
                labelStyle={local.actionLabel}
                disabled={saving}
                onPress={() => {
                  setAssignee(selectedShared?.assignee_id ?? 'unassigned');
                  setActionError('');
                  setAction({ id: selected.id, kind: 'edit' });
                }}
              />
              {selected.id !== mainId && (
                <Button
                  label="Сделать главным"
                  style={[local.actionButton, local.primaryAction]}
                  labelStyle={local.actionLabel}
                  disabled={saving}
                  onPress={() => {
                    setData((current) =>
                      makePlannedTaskMain(current, selected.id, today),
                    );
                    closeAction();
                  }}
                />
              )}
              <Button
                label="Убрать из плана"
                style={[local.actionButton, local.removeAction]}
                labelStyle={[local.actionLabel, local.removeLabel]}
                disabled={saving}
                onPress={() => void removeTask()}
              />
            </View>
          </DialogPanel>
        </EditorDialog>
      )}
      <Card
        title="План на сегодня"
        style={styles.dashboardCard}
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
        {tasks.map((task) => {
          const done = taskDoneForDay(data, task, today);
          const completion = taskCompletion(task);
          const timed = completion.kind === 'focus';
          return (
            <View
              key={task.id}
              style={[
                styles.task,
                local.task,
                task.id === mainId
                  ? { backgroundColor: '#F3E6F6' }
                  : task.source?.kind === 'content'
                    ? { backgroundColor: '#FFF0CE' }
                    : undefined,
              ]}
            >
              <View style={styles.row}>
                {!timed && (
                  <Checkbox
                    checked={done}
                    label={
                      (done ? 'Снять отметку: ' : 'Выполнить: ') + task.title
                    }
                    onToggle={() => toggleTask(task)}
                  />
                )}
                <View style={styles.habitDetails}>
                  <Text style={[styles.taskTitle, done && styles.crossed]}>
                    {task.title}
                  </Text>
                  <Text style={styles.smallLabel}>
                    {[
                      task.id === mainId && 'Главное дело',
                      task.source?.kind === 'content' && 'Контент',
                      timed
                        ? done
                          ? '✓ Готово на сегодня'
                          : `${taskTimerMinutes(data, task.id, today)} из ${completion.minutes} мин`
                        : task.id !== mainId &&
                          taskDetails(task, taskSchedule(data, task)),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                {timed && !done && (
                  <Button
                    label="Таймер"
                    style={styles.compactButton}
                    accessibilityLabel={`Таймер — ${task.title}`}
                    disabled={timerBusy}
                    onPress={() => openTimer(task.id)}
                  />
                )}
                {!task.transferredTo && (
                  <Button
                    icon="⋯"
                    accessibilityLabel={`Действия — ${task.title}`}
                    onPress={() => {
                      setActionError('');
                      setAction({ id: task.id, kind: 'menu' });
                    }}
                  />
                )}
              </View>
            </View>
          );
        })}
        <Button label="Открыть список дел" onPress={openTasks} />
      </Card>
      {(energy ?? 5) <= 2 && (
        <Button label="Свернуть план" onPress={() => setShowPlan(false)} />
      )}
    </>
  ) : (
    <Card title="План на сегодня" style={styles.dashboardCard}>
      <Button label="Показать полный план" onPress={() => setShowPlan(true)} />
    </Card>
  );
}

const local = StyleSheet.create({
  task: { paddingHorizontal: 5, paddingVertical: 1 },
  actionRow: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  actionButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 4,
    paddingVertical: 8,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  actionLabel: { textAlign: 'center', fontSize: 13, lineHeight: 17 },
  primaryAction: { backgroundColor: '#DFE9D7' },
  removeAction: { backgroundColor: '#F7E5E3' },
  removeLabel: { color: '#813935' },
});
