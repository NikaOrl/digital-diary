import { Text, View } from 'react-native';

import { defaultDailyFocusMinutes, type Diary, startOfWeek } from '../../diary';
import type { FocusEntry } from '../data/focusReference';
import { styles } from '../ui/styles';

export function FocusProgress({
  focus,
  log,
  titleForEntry,
  today,
  goal = defaultDailyFocusMinutes,
  currentMinutes,
}: {
  focus: Diary['focus'];
  log?: Diary['focusLog'];
  titleForEntry: (entry: FocusEntry) => string;
  today: string;
  goal?: number;
  currentMinutes?: number;
}) {
  const current = currentMinutes ?? focus[today] ?? 0;
  const start = startOfWeek(today);
  const week = Object.entries(focus).reduce(
    (total, [date, minutes]) =>
      date >= start && date <= today ? total + minutes : total,
    0,
  );
  const remaining = Math.max(0, goal - current);
  const progress = Math.min(current, goal);

  const work = new Map<string, number>();
  for (const entry of log ?? []) {
    if (entry.date < start || entry.date > today) continue;
    const title = titleForEntry(entry);
    work.set(title, (work.get(title) ?? 0) + entry.minutes);
  }
  return (
    <>
      {goal > 0 && (
        <>
          <View style={styles.progressMeta}>
            <Text style={styles.heading}>
              {current} из {goal} мин
            </Text>
            <Text style={styles.smallLabel}>
              {remaining ? `До цели ещё ${remaining} мин` : 'Цель выполнена'}
            </Text>
          </View>
          <View
            style={styles.rewardTrack}
            accessibilityRole="progressbar"
            accessibilityLabel="Цель фокуса на сегодня"
            accessibilityValue={{ min: 0, now: progress, max: goal }}
          >
            <View
              style={[
                styles.trackFill,
                {
                  width: `${(progress / goal) * 100}%`,
                  backgroundColor: '#A76FB2',
                  opacity: 1,
                },
              ]}
            />
          </View>
        </>
      )}
      <Text style={styles.smallLabel}>За неделю · {week} мин</Text>
      {!!work.size && (
        <View style={styles.row}>
          {[...work].map(([name, minutes]) => (
            <Text key={name} style={styles.smallLabel}>
              {name} · {minutes} мин
            </Text>
          ))}
        </View>
      )}
    </>
  );
}
