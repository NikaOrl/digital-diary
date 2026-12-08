import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  type Diary,
  type Task,
  taskCompletion,
  taskDoneForDay,
  taskTimerMinutes,
} from '../../../diary';
import type { UpdateDiary } from '../../data/types';
import { dayLimit, taskDetails } from '../../planning/dayPlan';
import { taskSchedule } from '../../planning/taskLists';
import { Checkbox } from '../../ui/Checkbox';
import { Button, Card } from '../../ui/components';
import { styles } from '../../ui/styles';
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
  const [showPlan, setShowPlan] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const editing = tasks.find(
    (task) => task.id === editingId && !task.transferredTo,
  );

  return (energy ?? 5) > 2 || showPlan ? (
    <>
      {editing && (
        <TaskEditor
          task={editing}
          today={today}
          setData={setData}
          close={() => setEditingId(undefined)}
        />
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
                    onToggle={() =>
                      setData((current) => ({
                        ...current,
                        tasks: current.tasks.map((item) =>
                          item.id === task.id &&
                          taskCompletion(item).kind === 'manual' &&
                          item.inPlan !== false &&
                          item.date === today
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
                {task.source?.kind !== 'content' && !task.transferredTo && (
                  <Button
                    icon="✎"
                    accessibilityLabel={`Редактировать — ${task.title}`}
                    onPress={() => setEditingId(task.id)}
                  />
                )}
                {timed && !done && (
                  <Button
                    label="Таймер"
                    style={styles.compactButton}
                    accessibilityLabel={`Таймер — ${task.title}`}
                    disabled={timerBusy}
                    onPress={() => openTimer(task.id)}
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
});
