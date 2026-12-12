import { Image, StyleSheet, Text, View } from 'react-native';

import { formatPoints } from '../../diary';
import { DashboardCard } from '../ui/DashboardCard';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';
import { VoiceMessage } from './voice/VoiceMessage';

export function DailyProgress({
  completed,
  total,
  points,
  wide,
  context,
  addTask,
  openRewards,
}: {
  completed: number;
  total: number;
  points: number;
  wide: boolean;
  context: string;
  addTask: (title: string, requestId: string) => void | Promise<void>;
  openRewards: () => void;
}) {
  const progress = total ? completed / total : 0;

  return (
    <DashboardCard
      title="У Клубочка важная миссия"
      style={wide && local.wide}
      headerStyle={wide && local.identityWide}
      accessory={
        <TouchPressable
          accessibilityRole="button"
          accessibilityLabel={`Баллы за всё время: ${formatPoints(points)}`}
          onPress={openRewards}
          style={local.points}
        >
          <Text style={styles.points}>{formatPoints(points)} за всё время</Text>
        </TouchPressable>
      }
    >
      <View style={wide && local.progressWide}>
        <View
          style={[styles.track, wide && local.trackWide]}
          accessibilityRole="progressbar"
          accessibilityLabel="Прогресс дел"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round(progress * 100),
          }}
        >
          <View style={[styles.yarnTrack, wide && local.yarnTrackWide]}>
            <View style={[styles.yarnFill, { width: `${progress * 100}%` }]} />
          </View>
          <View style={[styles.catRail, wide && local.catRailWide]}>
            <Image
              accessible={false}
              source={require('../ui/assets/MqZ5a.png')}
              style={[
                styles.cat,
                wide && local.catWide,
                { left: `${progress * 100}%` },
              ]}
            />
          </View>
          <Text style={[styles.yarn, wide && local.yarnWide]}>🧶</Text>
        </View>
        <Text style={styles.smallLabel}>
          {completed} из {total} дел на сегодня
        </Text>
      </View>
      <VoiceMessage context={context} compact={wide} addTask={addTask} />
    </DashboardCard>
  );
}

const local = StyleSheet.create({
  wide: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 12,
  },
  identityWide: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    flexShrink: 1,
  },
  points: { alignSelf: 'flex-start' },
  progressWide: { flex: 1, minWidth: 100, paddingBottom: 2 },
  trackWide: { height: 35 },
  yarnTrackWide: { bottom: 5 },
  catRailWide: { right: 49 },
  catWide: { width: 47, height: 36 },
  yarnWide: { fontSize: 16, bottom: 4 },
});
