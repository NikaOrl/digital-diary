import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { type Diary, type HealthDay, shift } from '../../diary';
import { useCalendarMonth } from '../data/googleCalendar';
import type { UpdateDiary } from '../data/types';
import { Button, Card } from '../ui/components';
import { MonthGrid } from '../ui/MonthGrid';
import { SectionColumns } from '../ui/SectionColumns';
import { SectionHeader } from '../ui/SectionHeader';
import { styles } from '../ui/styles';
import { CalendarSchedule } from './CalendarSchedule';
import { WorkoutCard } from './WorkoutCard';

const dayFormat = new Intl.DateTimeFormat('ru', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const dateLabel = (date: string) =>
  dayFormat.format(new Date(`${date}T12:00:00`));
const daysBetween = (start: string, end: string) =>
  (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
  86400000;

function cycleEstimate(starts: string[], selected: string) {
  const history = starts.filter((date) => date <= selected).slice(0, 4);
  const [latest] = history;
  if (!latest)
    return 'Отметь первый день менструации, чтобы начать отслеживание.';
  const day = daysBetween(latest, selected) + 1;
  if (day === 1) return 'День 1 · начало менструации';
  const intervals = history
    .slice(1)
    .map((date, index) => daysBetween(date, history[index]));
  if (
    intervals.length < 2 ||
    Math.max(...intervals) - Math.min(...intervals) > 7 ||
    intervals.some((interval) => interval < 21 || interval > 35)
  ) {
    return `День ${day} · для оценки фазы нужны несколько циклов похожей длины.`;
  }
  const length = Math.round(
    intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length,
  );
  const remaining = length - day + 1;
  if (remaining <= 0)
    return `День ${day} · отметь следующее начало, когда оно наступит.`;
  if (day <= 7) return `День ${day} · начало цикла.`;
  const phase =
    remaining > 16
      ? 'фолликулярная фаза'
      : remaining >= 10
        ? 'период возможной овуляции'
        : 'лютеиновая фаза';
  return `День ${day} · по календарю возможна ${phase === 'период возможной овуляции' ? 'овуляция' : phase}.`;
}

export function Health({
  data,
  setData,
  today,
  now,
}: {
  data: Diary;
  setData: UpdateDiary;
  today: string;
  now: number;
}) {
  const [selected, setSelected] = useState(today);
  const health = data.health ?? {};
  const entry = health[selected] ?? {};
  const calendar = useCalendarMonth(selected);
  const starts = Object.keys(health)
    .filter((date) => health[date].periodStart)
    .sort()
    .reverse();

  function update(change: (previous: HealthDay) => HealthDay, date = selected) {
    setData((current) => ({
      ...current,
      health: {
        ...current.health,
        [date]: change(current.health?.[date] ?? {}),
      },
    }));
  }

  return (
    <>
      <SectionHeader title="Здоровье" subtitle={dateLabel(selected)} />
      <View style={styles.row}>
        <Button
          label="←"
          accessibilityLabel="Предыдущий день здоровья"
          onPress={() => setSelected(shift(selected, -1))}
        />
        <Button
          label="Сегодня"
          accessibilityLabel="Сегодня в здоровье"
          active={selected === today}
          onPress={() => setSelected(today)}
        />
        <Button
          label="→"
          accessibilityLabel="Следующий день здоровья"
          onPress={() => setSelected(shift(selected, 1))}
        />
      </View>
      <SectionColumns
        primary={
          <>
            <CalendarSchedule
              calendar={calendar}
              date={selected}
              mode="health"
            />
            <WorkoutCard
              key={selected}
              data={data}
              setData={setData}
              today={today}
              selected={selected}
              now={now}
            />
            <Card title="Питание и сон">
              <TextInput
                accessibilityLabel="Питание"
                placeholder="Что ела сегодня?"
                multiline
                style={[styles.input, styles.multiline]}
                value={entry.meals ?? ''}
                onChangeText={(meals) =>
                  update((previous) => ({ ...previous, meals }))
                }
              />
              <TextInput
                accessibilityLabel="Сон"
                placeholder="Сколько спала и как выспалась?"
                style={styles.input}
                value={entry.sleep ?? ''}
                onChangeText={(sleep) =>
                  update((previous) => ({ ...previous, sleep }))
                }
              />
            </Card>
            {!!entry.workout && (
              <Card title="Тренировка из прежнего дневника">
                <Text selectable style={styles.muted}>
                  {entry.workout}
                </Text>
              </Card>
            )}
          </>
        }
        secondary={
          <>
            <Card title="Цикл и самочувствие">
              <Text style={styles.muted}>
                {cycleEstimate(starts, selected)}
              </Text>
              {starts.length > 1 && (
                <Text style={styles.muted}>
                  Последние начала ·{' '}
                  {starts.slice(0, 3).map(dateLabel).join(' · ')}
                </Text>
              )}
              <Button
                label={
                  entry.periodStart
                    ? 'Снять отметку начала'
                    : 'Отметить начало менструации'
                }
                active={Boolean(entry.periodStart)}
                disabled={selected > today}
                onPress={() =>
                  update((previous) => ({
                    ...previous,
                    periodStart: !previous.periodStart,
                  }))
                }
              />
              <TextInput
                accessibilityLabel="Симптомы и самочувствие"
                placeholder="Симптомы и самочувствие"
                multiline
                style={[styles.input, styles.multiline]}
                value={entry.symptoms ?? ''}
                onChangeText={(symptoms) =>
                  update((previous) => ({ ...previous, symptoms }))
                }
              />
              <Text style={styles.muted}>
                Оценка фазы приблизительная. План питания и тренировок можно
                вести здесь с учётом своего самочувствия.
              </Text>
            </Card>
            <MonthGrid
              title="Календарь цикла"
              selected={selected}
              marks={new Map(starts.map((date) => [date, 'Начало']))}
              select={setSelected}
              move={setSelected}
            />
          </>
        }
      />
    </>
  );
}
