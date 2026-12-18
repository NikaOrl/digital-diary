import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Habit } from '../../diary';
import { HabitBadge, habitTint } from './HabitBadge';
import { styles } from './styles';

export function HabitRow({
  habit,
  actions,
}: {
  habit: Habit;
  actions?: ReactNode;
}) {
  return (
    <View
      style={[
        local.row,
        { backgroundColor: habitTint(habit.icon, habit.color) },
      ]}
    >
      <HabitBadge icon={habit.icon} />
      <View style={local.copy}>
        <Text style={[styles.taskTitle, local.title]}>{habit.title}</Text>
        {!!habit.anchor && (
          <Text style={styles.smallLabel}>{habit.anchor}</Text>
        )}
      </View>
      {actions}
    </View>
  );
}

const local = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 54,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 12,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { flex: 0, minWidth: 0, fontSize: 16, fontWeight: '700' },
});
