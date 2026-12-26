import { Image, StyleSheet, Text, View } from 'react-native';

import { journalPalette } from '../../ui/journalPalette';
import { styles } from '../../ui/styles';

export function DragonFlight({
  completed,
  total,
  compact,
}: {
  completed: number;
  total: number;
  compact: boolean;
}) {
  const progress = total ? Math.max(0, Math.min(1, completed / total)) : 0;
  const arrived = progress === 1;
  const position = `${progress * 100}%` as const;
  return (
    <View style={local.progress}>
      <View
        style={[local.scene, compact && local.compactScene]}
        accessibilityRole="progressbar"
        accessibilityLabel="Прогресс дня: дела, привычки и трекеры"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(progress * 100),
        }}
      >
        <View aria-hidden style={local.lane}>
          <View style={local.track}>
            <View style={[local.fill, { width: position }]} />
          </View>
          <View style={local.rail}>
            <Image
              accessible={false}
              source={
                arrived
                  ? require('../../ui/assets/diary-dragon-fire.png')
                  : require('../../ui/assets/diary-dragon.png')
              }
              style={[
                local.dragon,
                arrived && local.fireDragon,
                { left: position },
              ]}
            />
          </View>
        </View>
        <Image
          aria-hidden
          accessible={false}
          source={require('../../ui/assets/diary-castle.png')}
          style={[local.castle, compact && local.compactCastle]}
        />
      </View>
      <Text style={styles.smallLabel}>
        {completed} из {total} шагов · дела, привычки и трекеры
      </Text>
    </View>
  );
}

const local = StyleSheet.create({
  progress: { flex: 1, minWidth: 0, gap: 1 },
  scene: { height: 48, position: 'relative', paddingRight: 62 },
  compactScene: { height: 37 },
  lane: { flex: 1, minWidth: 0, position: 'relative' },
  track: {
    position: 'absolute',
    left: 7,
    right: 0,
    bottom: 3,
    height: 2,
    borderRadius: 2,
    backgroundColor: journalPalette.goldBorder,
  },
  fill: { height: 2, borderRadius: 2, backgroundColor: journalPalette.moss },
  rail: { position: 'absolute', left: 0, right: 59, top: 0, bottom: 0 },
  dragon: {
    position: 'absolute',
    width: 53,
    height: 32,
    bottom: 6,
    resizeMode: 'contain',
  },
  fireDragon: { width: 70 },
  castle: {
    position: 'absolute',
    right: 0,
    bottom: -11,
    width: 62,
    height: 54,
    resizeMode: 'contain',
  },
  compactCastle: { bottom: -17 },
});
