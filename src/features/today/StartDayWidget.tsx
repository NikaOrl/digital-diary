import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Day, type Diary, type Task } from '../../../diary';
import type { UpdateDiary } from '../../data/types';
import {
  addToDay,
  clearMainTask,
  mainTaskSuggestions,
} from '../../planning/dayPlan';
import { Button, Card } from '../../ui/components';
import { styles } from '../../ui/styles';

export function StartDayWidget({
  data,
  setData,
  date,
  day,
  tasks,
  main,
  steps,
  openTasks,
}: {
  data: Diary;
  setData: UpdateDiary;
  date: string;
  day: Day;
  tasks: Task[];
  main?: Task;
  steps: number;
  openTasks: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const startComplete = steps === 3;
  const summary = startComplete && !editing;
  const candidates = mainTaskSuggestions(data, date, tasks);
  const updateDay = (delta: Day) =>
    setData((current) => ({
      ...current,
      days: { ...current.days, [date]: { ...current.days[date], ...delta } },
    }));

  return (
    <Card
      title="Старт дня"
      style={[styles.dashboardCard, !startComplete && local.startPending]}
      accessory={
        summary ? (
          <Button
            label="Изменить"
            style={styles.compactButton}
            onPress={() => setEditing(true)}
          />
        ) : (
          <Text
            style={startComplete ? styles.smallLabel : local.startCount}
            accessibilityLiveRegion="polite"
          >
            {startComplete ? 'Заполнено' : `${steps} из 3`}
          </Text>
        )
      }
    >
      {!startComplete && (
        <Text style={styles.muted}>
          Отметь энергию, настроение и выбери главное дело.
        </Text>
      )}
      {summary ? (
        <>
          <Text style={styles.muted}>
            Энергия {day.energy}/5 · Настроение {day.mood}/5
          </Text>
          <Text style={styles.taskTitle}>{main?.title}</Text>
        </>
      ) : (
        <>
          {(['energy', 'mood'] as const).map((key) => (
            <View key={key} style={styles.group}>
              <Text style={styles.smallLabel}>
                {key === 'energy' ? 'Энергия' : 'Настроение'}
              </Text>
              <View style={styles.row}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <Button
                    key={value}
                    label={String(value)}
                    accessibilityLabel={`${key === 'energy' ? 'Энергия' : 'Настроение'}: ${value} из 5`}
                    style={styles.weatherButton}
                    active={day[key] === value}
                    onPress={() => updateDay({ [key]: value })}
                  />
                ))}
              </View>
            </View>
          ))}
          <Text accessibilityRole="header" style={styles.heading}>
            Главное дело
          </Text>
          {main ? (
            <View style={styles.row}>
              <Text style={styles.taskTitle}>{main.title}</Text>
              <Button
                label="Снять отметку главного дела"
                onPress={() =>
                  setData((current) => clearMainTask(current, date))
                }
              />
            </View>
          ) : (
            <>
              <Text style={styles.muted}>
                {candidates.length
                  ? 'Выбери одно из дел на сегодня.'
                  : 'Добавь дело в один из списков.'}
              </Text>
              {candidates.map((task) => (
                <Button
                  key={task.id}
                  label={task.title}
                  accessibilityLabel={`Выбрать главным — ${task.title}`}
                  onPress={() =>
                    setData((current) => addToDay(current, task.id, date, true))
                  }
                />
              ))}
              {candidates.length === 0 && (
                <Button label="Открыть список дел" onPress={openTasks} />
              )}
            </>
          )}
          {startComplete && (
            <Button
              label="Готово"
              style={styles.compactButton}
              onPress={() => setEditing(false)}
            />
          )}
        </>
      )}
      {!!day.priority && (
        <Text style={styles.muted}>
          Заметка к главному делу · {day.priority}
        </Text>
      )}
    </Card>
  );
}

const local = StyleSheet.create({
  startPending: {
    backgroundColor: '#FFF8DE',
    borderColor: '#D89929',
    borderWidth: 2,
  },
  startCount: {
    backgroundColor: '#F8DC93',
    color: '#523703',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '800',
  },
});
