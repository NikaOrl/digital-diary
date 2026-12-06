import type { ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { styles } from './styles';

export function Button({ label, accessibilityLabel, onPress, active = false, disabled = false, style }: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
    disabled={disabled} onPress={onPress}
    style={[styles.button, style, active && styles.active, disabled && styles.disabled]}>
    <Text style={[styles.buttonLabel, active && styles.activeLabel]}>{label}</Text>
  </Pressable>;
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
    {children}
  </View>;
}
