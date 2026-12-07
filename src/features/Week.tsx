import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { type Diary, shift, startOfWeek } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { dayLimit, tasksForDay } from '../planning/dayPlan';
import { Button, Card } from '../ui/components';
import { SectionColumns } from '../ui/SectionColumns';
import { styles } from '../ui/styles';
import { SeasonGoals } from './SeasonGoals';
import { TaskPlan } from './TaskPlan';

const dayFormat = new Intl.DateTimeFormat('ru', {
  weekday: 'short',
  day: 'numeric',
});
const rangeFormat = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'long',
});

function calendarDate(date: string) {
  return new Date(`${date}T12:00:00`);
}

export function Week({
  today,
  data,
  setData,
}: {
  today: string;
  data: Diary;
  setData: UpdateDiary;
}) {
  const [selected, setSelected] = useState(today);
  const monday = startOfWeek(selected);
  const sunday = shift(monday, 6);
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    shift(monday, index),
  );
  const weekTasks = data.tasks.filter(
    (task) =>
      task.inPlan !== false && task.date >= monday && task.date <= sunday,
  );
  const completed = weekTasks.filter((task) => task.done).length;

  const movable = tasksForDay(data, selected).filter(
    (task) => !task.done && task.id !== data.days[selected]?.mainTaskId,
  );
  const canMove =
    selected >= today &&
    movable.length > 0 &&
    tasksForDay(data, shift(selected, 1)).length + movable.length <= dayLimit;

  function moveUnfinished() {
    const tomorrow = shift(selected, 1);
    setData((current) => {
      const moves = new Set(
        tasksForDay(current, selected)
          .filter(
            (task) =>
              !task.done && task.id !== current.days[selected]?.mainTaskId,
          )
          .map((task) => task.id),
      );
      if (
        selected < today ||
        tasksForDay(current, tomorrow).length + moves.size > dayLimit
      )
        return current;
      return {
        ...current,
        tasks: current.tasks.map((task) =>
          moves.has(task.id) ? { ...task, date: tomorrow } : task,
        ),
      };
    });
  }

  return (
    <>
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={styles.headline}>
          Неделя
        </Text>
        <Text style={styles.muted}>
          {rangeFormat.format(calendarDate(monday))} —{' '}
          {rangeFormat.format(calendarDate(sunday))}
        </Text>
        <Text style={styles.muted}>
          Выполнено {completed} из {weekTasks.length}
        </Text>
      </View>
      <SectionColumns
        primary={
          <>
            <Card title="Цели недели">
              <TextInput
                accessibilityLabel="Цели недели"
                multiline
                style={[styles.input, styles.multiline]}
                placeholder="Что хочется сделать на этой неделе?"
                value={data.weekGoals?.[monday] ?? ''}
                onChangeText={(goal) =>
                  setData((current) => ({
                    ...current,
                    weekGoals: { ...current.weekGoals, [monday]: goal },
                  }))
                }
              />
            </Card>
            <Card title="План по дням">
              <View style={styles.row}>
                <Button
                  label="←"
                  accessibilityLabel="Предыдущая неделя"
                  onPress={() => setSelected(shift(selected, -7))}
                />
                <Button
                  label="Текущая неделя"
                  onPress={() => setSelected(today)}
                />
                <Button
                  label="→"
                  accessibilityLabel="Следующая неделя"
                  onPress={() => setSelected(shift(selected, 7))}
                />
              </View>
              <View style={styles.weekDays}>
                {weekdays.map((date) => {
                  const label = dayFormat.format(calendarDate(date));
                  const tasks = weekTasks.filter(
                    (task) => task.date === date,
                  ).length;
                  return (
                    <Button
                      key={date}
                      label={tasks ? `${label} · ${tasks}` : label}
                      style={styles.weekDay}
                      active={date === selected}
                      onPress={() => setSelected(date)}
                    />
                  );
                })}
              </View>
            </Card>
            <SeasonGoals date={selected} data={data} setData={setData} />
          </>
        }
        secondary={
          <>
            {selected >= today ? (
              <TaskPlan
                key={selected}
                date={selected}
                data={data}
                setData={setData}
              />
            ) : (
              <Text style={styles.muted}>Прошедшие дни доступны в архиве.</Text>
            )}
            {canMove && (
              <Button
                label="Перенести невыполненные на следующий день"
                onPress={moveUnfinished}
              />
            )}
          </>
        }
      />
    </>
  );
}
