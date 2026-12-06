import { Text, View } from 'react-native';
import { startOfWeek, type Diary } from '../../diary';
import { Card } from '../ui/components';
import { styles } from '../ui/styles';

export const dailyFocusGoal = 60;

export function FocusSummary({ focus, today }: { focus: Diary['focus']; today: string }) {
  const current = focus[today] ?? 0;
  const start = startOfWeek(today);
  const week = Object.entries(focus).reduce((total, [date, minutes]) =>
    date >= start && date <= today ? total + minutes : total, 0);
  const remaining = Math.max(0, dailyFocusGoal - current);
  const progress = Math.min(current, dailyFocusGoal);

  return <Card title="Цель на сегодня">
    <Text style={styles.heading}>{current} из {dailyFocusGoal} мин</Text>
    <View style={styles.rewardTrack} accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, now: progress, max: dailyFocusGoal }}>
      <View style={[styles.trackFill, { width: `${progress / dailyFocusGoal * 100}%` }]} />
    </View>
    <Text style={styles.muted}>{remaining ? `До цели ещё ${remaining} мин` : 'Цель на день выполнена'}</Text>
    <Text style={styles.points}>За неделю · {week} мин</Text>
  </Card>;
}
