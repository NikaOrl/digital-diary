import { Platform, StyleSheet, Text, View } from 'react-native';

import { type Tracker, trackerPalettes } from '../../data/trackers';
import { styles } from '../../ui/styles';
import { TouchPressable } from '../../ui/TouchPressable';

export function TrackerChoices({
  tracker,
  day,
  onChoice,
}: {
  tracker: Tracker;
  day?: string;
  onChoice?: (optionId?: string) => void;
}) {
  const selected = day ? tracker.entries[day] : undefined;

  return (
    <View style={styles.row}>
      {tracker.options.map((option, index) => {
        const active = selected === option.id;
        const swatch = (
          <View
            style={[
              local.swatch,
              { backgroundColor: trackerPalettes[tracker.palette][index] },
            ]}
          />
        );
        return onChoice ? (
          <TouchPressable
            key={option.id}
            accessibilityRole="button"
            accessibilityLabel={`${tracker.title}: ${option.title}`}
            accessibilityState={{ selected: active }}
            {...(Platform.OS === 'web' && { 'aria-pressed': active })}
            onPress={() => onChoice(active ? undefined : option.id)}
            style={[
              styles.button,
              local.row,
              local.choice,
              active && styles.active,
            ]}
          >
            {swatch}
            <Text style={[styles.buttonLabel, active && styles.activeLabel]}>
              {option.title}
            </Text>
          </TouchPressable>
        ) : (
          <View
            key={option.id}
            style={[local.row, local.legend, active && styles.active]}
          >
            {swatch}
            <Text style={[styles.smallLabel, active && styles.activeLabel]}>
              {option.title}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const local = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: 7 },
  legend: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8 },
  choice: {
    minHeight: 44,
    minWidth: 44,
    maxWidth: '100%',
  },
  swatch: { width: 12, height: 12, borderRadius: 3 },
});
