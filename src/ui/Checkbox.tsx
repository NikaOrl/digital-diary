import type { KeyboardEvent, ReactNode } from 'react';
import {
  Platform,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import { TouchPressable } from './TouchPressable';

export function Checkbox({
  checked,
  label,
  onToggle,
  children,
  style,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <TouchPressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      aria-checked={checked}
      accessibilityState={{ checked }}
      onPress={onToggle}
      {...(Platform.OS === 'web' && {
        onKeyDown: (event: KeyboardEvent) => {
          if (event.key !== ' ') return;
          event.preventDefault();
          if (!event.repeat) onToggle();
        },
      })}
      style={({ pressed }) => [
        local.target,
        Boolean(children) && local.withLabel,
        style,
        pressed && local.pressed,
      ]}
    >
      <View aria-hidden style={[local.box, checked && local.checked]}>
        {checked && <View style={local.tick} />}
      </View>
      {children}
    </TouchPressable>
  );
}

const local = StyleSheet.create({
  target: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
  },
  withLabel: { justifyContent: 'flex-start', gap: 12 },
  pressed: { opacity: 0.72 },
  box: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#708366',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { borderColor: '#37582B', backgroundColor: '#37582B' },
  tick: {
    width: 8,
    height: 14,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderColor: '#FFFFFF',
    marginTop: -3,
    transform: [{ rotate: '45deg' }],
  },
});
