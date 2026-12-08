import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { clockTime, dateKey, type Diary, id, isDiaryDate } from '../../diary';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { DatePicker } from '../ui/DatePicker';
import { styles } from '../ui/styles';

export function WorkoutCard({
  data,
  setData,
  today,
  selected,
  now,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  selected: string;
  now: number;
}) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(() =>
    new Date(now).toTimeString().slice(0, 5),
  );
  const [date, setDate] = useState(selected);
  const [duration, setDuration] = useState('');
  const [manual, setManual] = useState(false);
  const active = data.workoutTimer;
  const elapsed = active
    ? Math.max(0, Math.floor((now - active.startedAt) / 1000))
    : 0;
  const minutes = Number(duration);
  const valid = !!title.trim() && clockTime(time);
  return (
    <Card title="Записать тренировку">
      {active ? (
        <>
          <Text style={styles.heading}>
            {active.title} · {Math.floor(elapsed / 60)}:
            {String(elapsed % 60).padStart(2, '0')}
          </Text>
          <View style={styles.row}>
            <Button
              label="Завершить"
              active
              onPress={() =>
                setData((current) => {
                  if (
                    !current.workoutTimer ||
                    current.workoutTimer.id !== active.id
                  )
                    return current;
                  const { startedAt, ...entry } = current.workoutTimer;
                  return {
                    ...current,
                    workoutTimer: undefined,
                    workouts: [
                      ...(current.workouts ?? []),
                      {
                        ...entry,
                        minutes: Math.max(
                          1,
                          Math.round((Date.now() - startedAt) / 60000),
                        ),
                      },
                    ],
                  };
                })
              }
            />
            <Button
              label="Отменить таймер"
              onPress={() =>
                setData((current) => ({ ...current, workoutTimer: undefined }))
              }
            />
          </View>
        </>
      ) : (
        <>
          <TextInput
            accessibilityLabel="Название тренировки"
            placeholder="Например, велопрогулка"
            value={title}
            onChangeText={setTitle}
            style={styles.input}
          />
          <TextInput
            accessibilityLabel="Время начала тренировки"
            placeholder="ЧЧ:ММ"
            value={time}
            onChangeText={setTime}
            style={styles.input}
          />
          <View style={styles.row}>
            <Button
              label="Запустить таймер"
              disabled={!title.trim()}
              onPress={() => {
                const startedAt = Date.now();
                const date = new Date(startedAt);
                const workout = {
                  id: id(),
                  title: title.trim(),
                  date: dateKey(date),
                  time: date.toTimeString().slice(0, 5),
                  startedAt,
                };
                setData((current) =>
                  current.workoutTimer
                    ? current
                    : { ...current, workoutTimer: workout },
                );
                setTitle('');
              }}
            />
            <Button
              active={manual}
              label="Внести вручную"
              onPress={() => setManual(!manual)}
            />
          </View>
          {manual && (
            <>
              <DatePicker
                label="Дата тренировки"
                value={date}
                today={today}
                onChange={setDate}
                maxDate={today}
              />
              <TextInput
                accessibilityLabel="Длительность тренировки"
                style={styles.input}
                value={duration}
                onChangeText={setDuration}
                keyboardType="number-pad"
                placeholder="Минуты"
              />
              <Button
                active
                label="Сохранить тренировку"
                disabled={
                  !valid ||
                  !isDiaryDate(date) ||
                  date > today ||
                  !/^\d+$/.test(duration) ||
                  minutes < 1 ||
                  minutes > 1440
                }
                onPress={() => {
                  const entry = {
                    id: id(),
                    title: title.trim(),
                    date,
                    time,
                    minutes,
                  };
                  setData((current) => ({
                    ...current,
                    workouts: [...(current.workouts ?? []), entry],
                  }));
                  setTitle('');
                  setDuration('');
                  setManual(false);
                }}
              />
            </>
          )}
        </>
      )}
      <Text style={styles.muted}>Метка спорта появится в «Календаре».</Text>
      {data.workouts
        ?.filter((entry) => entry.date === selected)
        .map((entry) => (
          <Text key={entry.id} style={styles.points}>
            {entry.time} · {entry.title} · {entry.minutes} мин
          </Text>
        ))}
    </Card>
  );
}
