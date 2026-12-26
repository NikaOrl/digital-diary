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
  iconStyle,
}: {
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  iconStyle?: StyleProp<TextStyle>;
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
          style={[
            styles.buttonLabel,
            local.icon,
            active && styles.activeLabel,
            iconStyle,
          ]}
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
  accessory,
  headerStyle,
  style,
}: {
  title: string;
  children: ReactNode;
  accessory?: ReactNode;
  headerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.card, style]}>
      <View style={[styles.cardHeader, headerStyle]}>
        <Text accessibilityRole="header" style={styles.journalHeading}>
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
