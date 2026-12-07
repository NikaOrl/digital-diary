import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { type Diary, type Task, taskDoneForDay } from '../../diary';
import { planned } from '../planning/dayPlan';
import { taskSchedule } from '../planning/taskLists';
import { Card } from '../ui/components';
import { styles } from '../ui/styles';

export function calendarTaskDates(data: Diary, task: Task): string[] {
  if (task.transferredTo) return [];
  const schedule = taskSchedule(data, task);
  return [
    ...new Set([
      ...(task.inPlan !== false ? [task.date] : []),
      ...(schedule ? [schedule.date] : []),
    ]),
  ];
}

export function CalendarDayPlan({
  data,
  date,
  tasks,
  title,
  action,
  showEmpty,
}: {
  data: Diary;
  date: string;
  tasks: Task[];
  title: string;
  action?: ReactNode;
  showEmpty: boolean;
}) {
  if (!tasks.length && !showEmpty) return null;

  return (
    <Card title={title} accessory={action}>
      {tasks.length ? (
        tasks.map((task) => {
          const schedule = taskSchedule(data, task);
          const timing = schedule?.date === date ? schedule.kind : undefined;
          const labels = [
            planned(task, date) && 'В плане дня',
            timing === 'date' && 'На эту дату',
            timing === 'deadline' && 'Дедлайн',
            task.time,
            taskDoneForDay(data, task, date) && 'Выполнено',
          ].filter(Boolean);

          return (
            <View key={task.id} style={styles.task}>
              <Text style={styles.taskTitle}>{task.title}</Text>
              <Text style={styles.muted}>{labels.join(' · ')}</Text>
            </View>
          );
        })
      ) : (
        <Text style={styles.muted}>На этот день нет задач и дедлайнов.</Text>
      )}
    </Card>
  );
}
