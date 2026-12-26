import { Text, View } from 'react-native';

import { type Diary, type Task, taskDoneForDay } from '../../diary';
import { planned } from '../planning/dayPlan';
import { taskArchivedOn, taskSchedule } from '../planning/taskLists';
import { Card } from '../ui/components';
import { styles } from '../ui/styles';

export function calendarTaskDates(data: Diary, task: Task): string[] {
  if (task.transferredTo) return [];
  const schedule = taskSchedule(data, task);
  return [
    ...new Set(
      [
        ...(task.inPlan !== false ? [task.date] : []),
        ...(schedule?.date ? [schedule.date] : []),
        ...(schedule?.kind === 'period' ? [schedule.startsOn] : []),
      ].filter((day) => !taskArchivedOn(data, task, day)),
    ),
  ];
}

export function CalendarDayPlan({
  data,
  date,
  tasks,
  title,
  showEmpty,
}: {
  data: Diary;
  date: string;
  tasks: Task[];
  title: string;
  showEmpty: boolean;
}) {
  if (!tasks.length && !showEmpty) return null;

  return (
    <Card title={title}>
      {tasks.length ? (
        tasks.map((task) => {
          const schedule = taskSchedule(data, task);
          const timing = schedule?.date === date ? schedule.kind : undefined;
          const labels = [
            planned(task, date) && 'В плане дня',
            timing === 'date' && 'На эту дату',
            (timing === 'deadline' || timing === 'period') && 'Дедлайн',
            schedule?.kind === 'period' &&
              schedule.startsOn === date &&
              'Можно начать',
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
