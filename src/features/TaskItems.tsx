import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import {
  type Diary,
  type DiaryList,
  isDiaryDate,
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

const dates = ['Без даты', 'На дату', 'Дедлайн'] as const;
type DateMode = (typeof dates)[number];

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
  const [title, setTitle] = useState('');
  const [dateMode, setDateMode] = useState<DateMode>('Без даты');
  const [date, setDate] = useState(today);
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

  function add() {
    if (!title.trim() || (dateMode !== 'Без даты' && !isDiaryDate(date)))
      return;
    const schedule: Task['schedule'] =
      dateMode === 'Без даты'
        ? undefined
        : { kind: dateMode === 'На дату' ? 'date' : 'deadline', date };
    const task = {
      ...createInboxTask(title, today, schedule),
      listId: list.id === inboxId ? undefined : list.id,
    };
    setData((current) => ({ ...current, tasks: [...current.tasks, task] }));
    setTitle('');
    setDateMode('Без даты');
    setDate(today);
  }

  return (
    <>
      <Card title="Новое дело">
        <TextInput
          accessibilityLabel="Название нового дела"
          placeholder="Например, заказать корм для кота"
          value={title}
          onChangeText={setTitle}
          style={styles.input}
        />
        <Text style={styles.muted}>Когда выполнить?</Text>
        <View style={styles.row}>
          {dates.map((mode) => (
            <Button
              key={mode}
              label={mode}
              active={mode === dateMode}
              onPress={() => setDateMode(mode)}
            />
          ))}
        </View>
        {dateMode !== 'Без даты' && (
          <>
            <TextInput
              accessibilityLabel={
                dateMode === 'Дедлайн' ? 'Дата дедлайна' : 'Дата выполнения'
              }
              placeholder="ГГГГ-ММ-ДД"
              value={date}
              onChangeText={setDate}
              style={styles.input}
            />
            <Text style={styles.muted}>
              {dateMode === 'Дедлайн'
                ? 'Выполнить не позднее указанной даты.'
                : 'Выполнить в выбранный день.'}
            </Text>
          </>
        )}
        <Button
          label="Добавить в список"
          active
          disabled={
            !title.trim() || (dateMode !== 'Без даты' && !isDiaryDate(date))
          }
          onPress={add}
        />
      </Card>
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
              <Text style={styles.heading}>{task.title}</Text>
              <Text style={styles.muted}>
                {taskDetails(task, schedule)} · Добавлено{' '}
                {task.createdOn ?? task.date}
              </Text>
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
