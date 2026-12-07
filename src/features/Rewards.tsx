import { StyleSheet, Text, View } from 'react-native';

import {
  balance,
  type Diary,
  formatPoints,
  startOfWeek,
  taskDoneForDay,
} from '../../diary';
import { Card } from '../ui/components';
import { SectionColumns } from '../ui/SectionColumns';
import { styles } from '../ui/styles';

const hours = (minutes: number) =>
  `${Math.floor(minutes / 60)} ч${minutes % 60 ? ` ${minutes % 60} мин` : ''}`;
function Progress({
  amount,
  total,
  color,
}: {
  amount: number;
  total: number;
  color: string;
}) {
  const now = Math.min(amount, total);
  return (
    <View
      style={local.bar}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now }}
    >
      <View
        style={[
          local.fill,
          { width: `${(now / total) * 100}%`, backgroundColor: color },
        ]}
      />
    </View>
  );
}
export function Rewards({ data, today }: { data: Diary; today: string }) {
  const points = balance(data);
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const week = startOfWeek(today);
  const study = (prefix: string) =>
    (data.focusLog ?? []).reduce(
      (sum, item) =>
        item.category === 'dutch' && item.date.startsWith(prefix)
          ? sum + item.minutes
          : sum,
      0,
    );
  const weekly = Object.entries(data.days).filter(
    ([date, day]) =>
      date >= week &&
      date <= today &&
      day.mainTaskId &&
      data.tasks.some(
        (task) =>
          task.id === day.mainTaskId &&
          task.date === date &&
          taskDoneForDay(data, task, date),
      ),
  ).length;
  const workouts = (data.workouts ?? []).filter((item) =>
    item.date.startsWith(month),
  ).length;
  const publications = new Set(
    data.tasks
      .filter(
        (task) =>
          task.source?.kind === 'content' &&
          task.done &&
          !task.transferredTo &&
          (task.completedOn ?? task.date).startsWith(year),
      )
      .map((task) => task.source?.externalId),
  ).size;
  const monthGoals = [
    { name: 'Нидерландский', actual: study(month), goal: 600, time: true },
    { name: 'Тренировки', actual: workouts, goal: 8, unit: 'занятий' },
  ];
  const yearGoals = [
    { name: 'Нидерландский', actual: study(year), goal: 6000, time: true },
    {
      name: 'Контент о поездках',
      actual: publications,
      goal: 24,
      unit: 'публикаций',
    },
  ];
  const count = (goals: typeof monthGoals) =>
    goals.filter((goal) => goal.actual >= goal.goal).length;
  const entries = [
    {
      name: 'Искра недели',
      period: 'Неделя',
      glyph: '✧',
      actual: weekly,
      total: 5,
      rule: '5 дней с выполненным главным делом',
      bg: '#E7EECF',
      color: '#647D48',
    },
    {
      name: 'Сиреневый компас',
      period: 'Месяц',
      glyph: '◈',
      actual: count(monthGoals),
      total: 2,
      rule: 'Выполнить обе цели месяца',
      bg: '#EAE0F4',
      color: '#724B88',
    },
    {
      name: 'Северная звезда',
      period: 'Год',
      glyph: '☆',
      actual: count(yearGoals),
      total: 2,
      rule: 'Выполнить обе цели года',
      bg: '#E3EEF1',
      color: '#406C75',
    },
  ];
  const goalCard = (
    title: string,
    period: string,
    goals: typeof monthGoals,
  ) => (
    <Card
      title={title}
      journal
      accessory={
        <Text style={styles.sectionLabel}>{period.toUpperCase()}</Text>
      }
    >
      {goals.map((goal, index) => (
        <View key={goal.name} style={styles.task}>
          <View style={styles.progressMeta}>
            <Text style={styles.taskTitle}>{goal.name}</Text>
            <Text style={styles.smallLabel}>
              {goal.time
                ? `${hours(goal.actual)} / ${hours(goal.goal)}`
                : `${goal.actual} / ${goal.goal} ${goal.unit}`}
            </Text>
          </View>
          <Progress
            amount={goal.actual}
            total={goal.goal}
            color={index ? '#7EAB66' : '#AA81BC'}
          />
        </View>
      ))}
    </Card>
  );
  return (
    <>
      <Card
        title="Баллы за всё время"
        accessory={<Text style={styles.points}>{formatPoints(points)}</Text>}
      >
        <Text style={styles.muted}>Одно выполненное дело = один балл.</Text>
      </Card>
      <Card title="Коллекция наград" journal>
        <Text style={styles.muted}>
          Награды открываются автоматически за выполненные цели.
        </Text>
        <View style={local.collection}>
          {entries.map((item) => (
            <View
              key={item.name}
              style={[
                local.reward,
                { backgroundColor: item.bg, borderColor: item.color },
              ]}
            >
              <Text
                style={[
                  local.seal,
                  { color: item.color, borderColor: item.color },
                ]}
              >
                {item.glyph}
              </Text>
              <View style={local.blurb}>
                <Text style={styles.sectionLabel}>
                  {item.period.toUpperCase()} ·{' '}
                  {item.actual >= item.total
                    ? 'ПОЛУЧЕНО'
                    : item.actual
                      ? 'В ПРОЦЕССЕ'
                      : 'ЕЩЁ НЕ ОТКРЫТО'}
                </Text>
                <Text
                  style={[
                    styles.journalHeading,
                    { color: item.color, fontSize: 18 },
                  ]}
                >
                  {item.name}
                </Text>
                <Text style={styles.smallLabel}>{item.rule}</Text>
                <Progress
                  amount={item.actual}
                  total={item.total}
                  color={item.color}
                />
                <Text style={styles.muted}>
                  {item.actual} / {item.total}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </Card>
      <SectionColumns
        primary={goalCard(
          'Цели месяца',
          new Intl.DateTimeFormat('ru', {
            month: 'long',
            year: 'numeric',
          }).format(new Date(`${today}T12:00:00`)),
          monthGoals,
        )}
        secondary={goalCard('Цели года', year, yearGoals)}
      />
    </>
  );
}
const local = StyleSheet.create({
  collection: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reward: {
    flexGrow: 1,
    flexBasis: 251,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  seal: {
    width: 46,
    height: 46,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 24,
    textAlign: 'center',
    lineHeight: 43,
    fontSize: 30,
    backgroundColor: '#FFFFFFA0',
  },
  blurb: { flex: 1, gap: 4 },
  bar: { height: 6, borderRadius: 6, backgroundColor: '#DDE4D5' },
  fill: { height: 6, borderRadius: 6 },
});
