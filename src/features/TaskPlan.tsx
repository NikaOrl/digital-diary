import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { type Diary, id, shift, type Task } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { dayLimit, tasksForDay } from '../planning/dayPlan';
import { Button, Card } from '../ui/components';
import { styles } from '../ui/styles';

const validTime = /^([01]\d|2[0-3]):[0-5]\d$/;

function moveTime(task: Task, date: string): Task {
  if (task.date !== date || task.done || !validTime.test(task.time))
    return task;
  const [hours, minutes] = task.time.split(':').map(Number);
  const total = hours * 60 + minutes + 15;
  const time = [Math.floor(total / 60) % 24, total % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
  return { ...task, time, date: total >= 1440 ? shift(date, 1) : date };
}

const timeSections = [
  { label: 'Утро', matches: (time: string) => Boolean(time) && time < '12:00' },
  {
    label: 'День',
    matches: (time: string) => time >= '12:00' && time < '18:00',
  },
  { label: 'Вечер', matches: (time: string) => time >= '18:00' },
  { label: 'Без времени', matches: (time: string) => !time },
];

export function TaskPlan({
  data,
  setData,
  date,
  isToday = false,
}: {
  data: Diary;
  setData: UpdateDiary;
  date: string;
  isToday?: boolean;
}) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const full = tasksForDay(data, date).length >= dayLimit;
  const canSave = Boolean(
    (editing || !full) && title.trim() && (!time || validTime.test(time)),
  );
  const tasks = tasksForDay(data, date).sort((left, right) =>
    (left.time || '24:00').localeCompare(right.time || '24:00'),
  );
  const updateTask = (taskId: string, delta: Partial<Task>) =>
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((task) =>
        task.id === taskId ? { ...task, ...delta } : task,
      ),
    }));
  const clearTaskForm = () => {
    setTitle('');
    setTime('');
    setEditing(null);
  };

  function saveTask() {
    if (!canSave) return;
    if (editing) updateTask(editing, { title: title.trim(), time });
    else {
      const task = { id: id(), title: title.trim(), time, date, done: false };
      setData((current) =>
        tasksForDay(current, date).length < dayLimit
          ? { ...current, tasks: [...current.tasks, task] }
          : current,
      );
    }
    clearTaskForm();
  }

  function renderTask(task: Task) {
    return (
      <View key={task.id} style={styles.task}>
        <View style={styles.row}>
          <Button
            label={task.done ? '✓' : '○'}
            active={task.done}
            accessibilityLabel={
              (task.done ? 'Снять отметку: ' : 'Выполнить: ') + task.title
            }
            onPress={() => updateTask(task.id, { done: !task.done })}
          />
          <Text style={[styles.taskTitle, task.done && styles.crossed]}>
            {task.time ? `${task.time}  ` : ''}
            {task.title}
          </Text>
        </View>
        <View style={styles.row}>
          <Button
            label="Править"
            onPress={() => {
              setEditing(task.id);
              setTitle(task.title);
              setTime(task.time);
            }}
          />
          {!task.done && task.id !== data.days[date]?.mainTaskId && (
            <Button
              label="На следующий день"
              onPress={() => {
                const target = shift(task.date, 1);
                setData((current) =>
                  tasksForDay(current, target).length < dayLimit &&
                  current.days[date]?.mainTaskId !== task.id
                    ? {
                        ...current,
                        tasks: current.tasks.map((item) =>
                          item.id === task.id
                            ? { ...item, date: target }
                            : item,
                        ),
                      }
                    : current,
                );
                if (editing === task.id) clearTaskForm();
              }}
            />
          )}
          {!task.done && task.id !== data.days[date]?.mainTaskId && (
            <Button
              label="Удалить"
              onPress={() => {
                setData((current) => ({
                  ...current,
                  tasks: current.tasks.filter((item) => item.id !== task.id),
                }));
                if (editing === task.id) clearTaskForm();
              }}
            />
          )}
        </View>
      </View>
    );
  }

  const sections = timeSections
    .map((section) => ({
      label: section.label,
      tasks: tasks.filter((task) => section.matches(task.time)),
    }))
    .filter((section) => section.tasks.length > 0);

  return (
    <Card
      title={
        isToday
          ? 'План на сегодня'
          : `Задачи на ${date.slice(8)}.${date.slice(5, 7)}`
      }
    >
      {isToday &&
        tasks.some((task) => !task.done && validTime.test(task.time)) && (
          <Button
            label="Сдвинуть план на 15 мин"
            onPress={() => {
              setData((current) => ({
                ...current,
                tasks: current.tasks.map((task) => moveTime(task, date)),
              }));
              clearTaskForm();
            }}
          />
        )}
      {!tasks.length && (
        <Text style={styles.muted}>На этот день пока нет задач.</Text>
      )}
      {sections.map((section) => (
        <View key={section.label} style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionLabel}>
            {section.label}
          </Text>
          {section.tasks.map(renderTask)}
        </View>
      ))}
      <TextInput
        accessibilityLabel="Название задачи"
        placeholder="Название задачи"
        style={styles.input}
        value={title}
        onChangeText={setTitle}
      />
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Время задачи"
          placeholder="ЧЧ:ММ"
          style={[styles.input, styles.time]}
          maxLength={5}
          value={time}
          onChangeText={setTime}
        />
        <Button
          label={editing ? 'Сохранить' : 'Добавить задачу'}
          active
          onPress={saveTask}
          disabled={!canSave}
        />
        {editing && <Button label="Отмена" onPress={clearTaskForm} />}
      </View>
    </Card>
  );
}
