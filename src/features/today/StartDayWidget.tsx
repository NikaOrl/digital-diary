import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Day, type Task } from '../../../diary';
import { startDayRatingLabels, startDayRatings } from '../../data/trackers';
import type { UpdateDiary } from '../../data/types';
import { clearMainTask } from '../../planning/dayPlan';
import { selectStartTask } from '../../planning/startDay';
import { Button } from '../../ui/components';
import { DashboardCard } from '../../ui/DashboardCard';
import { styles } from '../../ui/styles';

export function StartDayWidget({
  setData,
  date,
  day,
  candidates,
  starting,
  main,
  steps,
  openTasks,
}: {
  setData: UpdateDiary;
  date: string;
  day: Day;
  candidates: Task[];
  starting: boolean;
  main?: Task;
  steps: number;
  openTasks: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const startComplete = steps === 3;
  const summary = starting || (startComplete && !editing);
  const suggestions = candidates.slice(0, 3);
  const updateDay = (delta: Day) =>
    setData((current) => ({
      ...current,
      days: { ...current.days, [date]: { ...current.days[date], ...delta } },
    }));

  return (
    <DashboardCard
      title="Старт дня"
      style={!startComplete && local.startPending}
      accessory={
        summary && !starting ? (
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
            {starting || startComplete ? 'Заполнено' : `${steps} из 3`}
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
              <Text style={styles.smallLabel}>{startDayRatingLabels[key]}</Text>
              <View style={styles.row}>
                {startDayRatings.map((value) => (
                  <Button
                    key={value}
                    label={String(value)}
                    accessibilityLabel={`${startDayRatingLabels[key]}: ${value} из 5`}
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
                {suggestions.length
                  ? 'Выбери главное дело. Оно войдёт в план вместе с остальными.'
                  : 'Добавь дело в один из списков.'}
              </Text>
              {suggestions.map((task) => (
                <Button
                  key={task.id}
                  label={task.title}
                  accessibilityLabel={`Выбрать главным — ${task.title}`}
                  onPress={() =>
                    setData((current) =>
                      selectStartTask(current, date, task.id),
                    )
                  }
                />
              ))}
              {suggestions.length === 0 && (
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
    </DashboardCard>
  );
}

const local = StyleSheet.create({
  startPending: {
    borderColor: '#B88BBF',
    borderWidth: 2,
  },
  startCount: {
    backgroundColor: '#ECDDF0',
    color: '#663773',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '800',
  },
});
