import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from './components';

export function DialogActions({ children }: { children: ReactNode }) {
  return <View style={local.row}>{children}</View>;
}

export function DialogActionButton({
  tone = 'neutral',
  ...props
}: Pick<ComponentProps<typeof Button>, 'onPress' | 'disabled'> & {
  label: string;
  tone?: 'neutral' | 'primary' | 'danger';
}) {
  return (
    <Button
      {...props}
      style={[
        local.button,
        tone === 'primary' && local.primary,
        tone === 'danger' && local.danger,
      ]}
      labelStyle={[
        local.label,
        tone === 'primary' && local.primaryLabel,
        tone === 'danger' && local.dangerLabel,
      ]}
    />
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  button: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingHorizontal: 6,
    paddingVertical: 8,
    alignSelf: 'stretch',
    justifyContent: 'center',
    backgroundColor: '#F1F4EC',
  },
  label: { textAlign: 'center', fontSize: 13, lineHeight: 18 },
  primary: { backgroundColor: '#36542D' },
  primaryLabel: { color: '#FFFDF6' },
  danger: { backgroundColor: '#F5E5E1' },
  dangerLabel: { color: '#813935' },
});
