import type { ReactNode } from 'react';
import {
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';

import { styles } from './styles';
import { TouchPressable } from './TouchPressable';

export function Button({
  label,
  icon,
  accessibilityLabel,
  onPress,
  active = false,
  disabled = false,
  style,
  labelStyle,
}: {
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
} & (
  | { label: string; icon?: string; accessibilityLabel?: string }
  | { label?: never; icon: string; accessibilityLabel: string }
)) {
  return (
    <TouchPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        icon && local.iconButton,
        icon && !label && local.iconOnly,
        style,
        active && styles.active,
        disabled && styles.disabled,
      ]}
    >
      {icon && (
        <Text
          accessible={false}
          style={[styles.buttonLabel, local.icon, active && styles.activeLabel]}
        >
          {icon}
        </Text>
      )}
      {label && (
        <Text
          style={[styles.buttonLabel, active && styles.activeLabel, labelStyle]}
        >
          {label}
        </Text>
      )}
    </TouchPressable>
  );
}

export function Card({
  title,
  children,
  journal,
  accessory,
  style,
}: {
  title: string;
  children: ReactNode;
  journal?: boolean;
  accessory?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.card, journal && styles.journalCard, style]}>
      <View style={styles.cardHeader}>
        <Text
          accessibilityRole="header"
          style={journal ? styles.journalHeading : styles.heading}
        >
          {title}
        </Text>
        {accessory}
      </View>
      {children}
    </View>
  );
}

const local = StyleSheet.create({
  iconButton: { flexDirection: 'row', gap: 7 },
  iconOnly: { minWidth: 44, paddingHorizontal: 8 },
  icon: { fontSize: 22, lineHeight: 26 },
});
