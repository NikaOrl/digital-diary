import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import {
  type Diary,
  id,
  isDiaryDate,
  type Task,
  taskDoneForDay,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import {
  addToDay,
  dayLimit,
  hasPlanSpace,
  oldestFirst,
  planned,
  removeFromDay,
  taskDetails,
  tasksForDay,
} from '../planning/dayPlan';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

const dates = ['Без даты', 'На дату', 'Дедлайн'] as const;
type DateMode = (typeof dates)[number];

export function TaskList({
  data,
  setData,
  today,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
}) {
  const [title, setTitle] = useState('');
  const [dateMode, setDateMode] = useState<DateMode>('Без даты');
  const [date, setDate] = useState(today);
  const [newest, setNewest] = useState(false);
  const plan = tasksForDay(data, today);
  const main = data.days[today]?.mainTaskId;
  const full = plan.length >= dayLimit;
  const items = oldestFirst(
    data.tasks.filter((task) => task.inPlan === false || task.date >= today),
  );
  if (newest) items.reverse();

  function add() {
    if (!title.trim() || (dateMode !== 'Без даты' && !isDiaryDate(date)))
      return;
    const schedule: Task['schedule'] =
      dateMode === 'Без даты'
        ? undefined
        : { kind: dateMode === 'На дату' ? 'date' : 'deadline', date };
    const task: Task = {
      id: id(),
      title: title.trim(),
      date: today,
      createdOn: today,
      done: false,
      completion: { kind: 'manual' },
      time: '',
      inPlan: false,
      schedule,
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
      <Card title="Все дела">
        <View style={styles.row}>
          <Button
            label={newest ? 'Сначала новые' : 'Сначала старые'}
            onPress={() => setNewest((value) => !value)}
          />
          <Text style={styles.points}>
            Сегодня: {plan.length} / {dayLimit}
          </Text>
        </View>
        {full && (
          <Text style={styles.muted}>
            План заполнен. Убери одно из дел, чтобы добавить другое.
          </Text>
        )}
        {!items.length && (
          <Text style={styles.muted}>В списке пока нет дел.</Text>
        )}
        {items.map((task) => {
          const onDay = planned(task, today);
          const futureDate =
            task.schedule?.kind === 'date' && task.schedule.date > today
              ? task.schedule.date
              : undefined;
          const destination = futureDate ?? today;
          const destinationFull = !hasPlanSpace(data, task, destination);
          return (
            <View key={task.id} style={styles.task}>
              <Text style={styles.heading}>{task.title}</Text>
              <Text style={styles.muted}>
                {taskDetails(task)} · Добавлено {task.createdOn ?? task.date}
              </Text>
              {task.done ? (
                <Text style={styles.muted}>
                  {task.source?.kind === 'content'
                    ? 'Публикация готова'
                    : 'Выполнено'}
                </Text>
              ) : (
                <View style={styles.row}>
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
                  {task.inPlan === false && task.source?.kind !== 'content' && (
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
              )}
            </View>
          );
        })}
      </Card>
    </>
  );
}
