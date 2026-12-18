import { Image, StyleSheet, Text, View } from 'react-native';

import { formatPoints } from '../../diary';
import type { PrepareVoiceAction } from '../planning/voiceActions';
import { DashboardCard } from '../ui/DashboardCard';
import { journalPalette } from '../ui/journalPalette';
import { styles } from '../ui/styles';
import { TouchPressable } from '../ui/TouchPressable';
import { DragonFlight } from './today/DragonFlight';
import { VoiceMessage } from './voice/VoiceMessage';

export function DailyProgress({
  completed,
  total,
  points,
  wide,
  context,
  prepareAction,
  openRewards,
}: {
  completed: number;
  total: number;
  points: number;
  wide: boolean;
  context: string;
  prepareAction: PrepareVoiceAction;
  openRewards: () => void;
}) {
  return (
    <DashboardCard
      title="Полёт к замку"
      style={[local.card, wide && local.wide]}
      headerStyle={wide && local.identityWide}
      accessory={
        <TouchPressable
          accessibilityRole="button"
          accessibilityLabel={`Баллы за всё время: ${formatPoints(points)}`}
          onPress={openRewards}
          style={[local.points, wide && local.pointsWide]}
          hitSlop={wide ? 8 : 6}
        >
          <View style={local.pointsBadge}>
            <Image
              aria-hidden
              accessible={false}
              source={require('../ui/assets/diary-sword.png')}
              style={local.sword}
            />
            <Text style={[styles.points, local.pointsLabel]}>
              {formatPoints(points)}
            </Text>
          </View>
        </TouchPressable>
      }
    >
      <View style={wide ? local.progressWide : local.progress}>
        <DragonFlight completed={completed} total={total} compact={wide} />
      </View>
      <VoiceMessage
        context={context}
        prepareAction={prepareAction}
        stretch={!wide}
      />
    </DashboardCard>
  );
}

const local = StyleSheet.create({
  card: { borderColor: journalPalette.goldBorder, paddingVertical: 6, gap: 6 },
  wide: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    gap: 12,
  },
  identityWide: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    flexShrink: 1,
    gap: 0,
  },
  points: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  pointsWide: { minHeight: 28 },
  pointsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: journalPalette.goldWash,
    paddingLeft: 4,
  },
  sword: { width: 23, height: 25, resizeMode: 'contain' },
  pointsLabel: {
    color: journalPalette.goldInk,
    backgroundColor: 'transparent',
    paddingLeft: 1,
  },
  progressWide: { flex: 1, minWidth: 155, paddingBottom: 2 },
  progress: { minHeight: 62 },
});
