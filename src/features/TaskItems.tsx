import { useState } from 'react';
import { Text, View } from 'react-native';

import {
  type Diary,
  type DiaryList,
  type Task,
  taskDoneForDay,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import {
  addToDay,
  createInboxTask,
  dayLimit,
  hasPlanSpace,
  oldestFirst,
  planned,
  removeFromDay,
  taskDetails,
  tasksForDay,
} from '../planning/dayPlan';
import { inboxId, taskListId, taskSchedule } from '../planning/taskLists';
import { Button, Card } from '../ui/components';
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
  const [newest, setNewest] = useState(false);
  const plan = tasksForDay(data, today);
  const main = data.days[today]?.mainTaskId;
  const usesPlan = list.planMode !== 'off';
  const full = plan.length >= dayLimit;
  const items = oldestFirst(
    data.tasks.filter(
      (task) =>
        taskListId(data, task) === list.id &&
        !task.transferredTo &&
        task.source?.kind !== 'content' &&
        (task.inPlan === false || !task.done || task.date >= today),
    ),
  );
  if (newest) items.reverse();

  const editing = items.find((task) => task.id === editingId);

  function add(title: string, schedule: Task['schedule']) {
    const task = {
      ...createInboxTask(title, today, schedule),
      listId: list.id === inboxId ? undefined : list.id,
    };
    setData((current) => ({ ...current, tasks: [...current.tasks, task] }));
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
      <Card title={list.title}>
        <View style={styles.row}>
          <Button
            label={newest ? 'Сначала новые' : 'Сначала старые'}
            onPress={() => setNewest((value) => !value)}
          />
          {usesPlan && (
            <Text style={styles.points}>
              Сегодня: {plan.length} / {dayLimit}
            </Text>
          )}
        </View>
        {usesPlan && full && (
          <Text style={styles.muted}>
            План заполнен. Убери одно из дел, чтобы добавить другое.
          </Text>
        )}
        {!items.length && (
          <Text style={styles.muted}>В списке пока нет дел.</Text>
        )}
        {items.map((task) => {
          const onDay = planned(task, today);
          const schedule = taskSchedule(data, task);
          const futureDate =
            schedule?.kind === 'date' && schedule.date > today
              ? schedule.date
              : undefined;
          const destination = futureDate ?? today;
          const destinationFull = !hasPlanSpace(data, task, destination);
          return (
            <View key={task.id} style={styles.task}>
              <View style={styles.row}>
                <View style={styles.habitDetails}>
                  <Text style={styles.heading}>{task.title}</Text>
                  <Text style={styles.muted}>
                    {taskDetails(task, schedule)} · Добавлено{' '}
                    {task.createdOn ?? task.date}
                  </Text>
                </View>
                <Button
                  label="✎"
                  style={styles.compactButton}
                  accessibilityLabel={`Редактировать — ${task.title}`}
                  onPress={() => setEditingId(task.id)}
                />
              </View>
              <View style={styles.row}>
                {task.inPlan === false && (
                  <Button
                    label={
                      task.done ? 'Вернуть в список' : 'Отметить выполненным'
                    }
                    accessibilityLabel={`${task.done ? 'Вернуть в список' : 'Отметить выполненным'} — ${task.title}`}
                    onPress={() =>
                      setData((current) => ({
                        ...current,
                        tasks: current.tasks.map((item) =>
                          item.id === task.id && item.inPlan === false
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
                {task.done && <Text style={styles.muted}>Выполнено</Text>}
                {usesPlan && !task.done && (
                  <>
                    {task.id === main ? (
                      <Text style={styles.points}>Главное</Text>
                    ) : (
                      <Button
                        label="Сделать главным"
                        accessibilityLabel={`Сделать главным — ${task.title}`}
                        disabled={
                          !!main ||
                          (!onDay &&
                            (destinationFull ||
                              !!futureDate ||
                              task.inPlan !== false))
                        }
                        onPress={() =>
                          setData((current) =>
                            addToDay(current, task.id, today, true),
                          )
                        }
                      />
                    )}
                    {onDay ? (
                      <Button
                        label="Убрать из дня"
                        accessibilityLabel={`Убрать из дня — ${task.title}`}
                        disabled={
                          task.id === main || taskDoneForDay(data, task, today)
                        }
                        onPress={() =>
                          setData((current) =>
                            removeFromDay(current, task.id, today),
                          )
                        }
                      />
                    ) : (
                      <Button
                        label={
                          futureDate ? 'В план на дату' : 'Добавить в сегодня'
                        }
                        accessibilityLabel={`${futureDate ? 'В план на дату' : 'Добавить в сегодня'} — ${task.title}`}
                        disabled={destinationFull || task.inPlan !== false}
                        onPress={() =>
                          setData((current) =>
                            addToDay(current, task.id, destination),
                          )
                        }
                      />
                    )}
                  </>
                )}
                {task.inPlan === false && (
                  <Button
                    label="Удалить"
                    accessibilityLabel={`Удалить — ${task.title}`}
                    onPress={() =>
                      setData((current) => ({
                        ...current,
                        tasks: current.tasks.filter(
                          (item) =>
                            item.id !== task.id || item.inPlan !== false,
                        ),
                      }))
                    }
                  />
                )}
              </View>
            </View>
          );
        })}
      </Card>
    </>
  );
}
