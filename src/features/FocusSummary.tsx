import { Text, View } from 'react-native';

import {
  type Diary,
  type FocusCategory,
  focusLabels,
  startOfWeek,
} from '../../diary';
import { Card } from '../ui/components';
import { styles } from '../ui/styles';

export const dailyFocusGoal = 60;

export function FocusSummary({
  focus,
  log,
  today,
}: {
  focus: Diary['focus'];
  log?: Diary['focusLog'];
  today: string;
}) {
  const current = focus[today] ?? 0;
  const start = startOfWeek(today);
  const week = Object.entries(focus).reduce(
    (total, [date, minutes]) =>
      date >= start && date <= today ? total + minutes : total,
    0,
  );
  const remaining = Math.max(0, dailyFocusGoal - current);
  const progress = Math.min(current, dailyFocusGoal);

  const categories = new Map<FocusCategory, number>();
  for (const item of log ?? [])
    if (item.date >= start && item.date <= today)
      categories.set(
        item.category,
        (categories.get(item.category) ?? 0) + item.minutes,
      );
  return (
    <Card
      title="Цель на сегодня"
      journal
      accessory={<Text style={styles.points}>◎</Text>}
    >
      <View style={styles.progressMeta}>
        <Text style={styles.heading}>
          {current} из {dailyFocusGoal} мин
        </Text>
        <Text style={styles.smallLabel}>
          {remaining ? `До цели ещё ${remaining} мин` : 'Цель выполнена'}
        </Text>
      </View>
      <View
        style={styles.rewardTrack}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, now: progress, max: dailyFocusGoal }}
      >
        <View
          style={[
            styles.trackFill,
            {
              width: `${(progress / dailyFocusGoal) * 100}%`,
              backgroundColor: '#A76FB2',
              opacity: 1,
            },
          ]}
        />
      </View>
      <Text style={styles.smallLabel}>За неделю · {week} мин</Text>
      {!!categories.size && (
        <View style={styles.row}>
          {[...categories].map(([name, minutes]) => (
            <Text key={name} style={styles.smallLabel}>
              {focusLabels[name]} · {minutes} мин
            </Text>
          ))}
        </View>
      )}
    </Card>
  );
}
