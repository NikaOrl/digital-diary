import type { ReactNode } from 'react';
import {
  Pressable,
  type StyleProp,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

import { styles } from './styles';

export function Button({
  label,
  accessibilityLabel,
  onPress,
  active = false,
  disabled = false,
  style,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        style,
        active && styles.active,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonLabel, active && styles.activeLabel]}>
        {label}
      </Text>
    </Pressable>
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
