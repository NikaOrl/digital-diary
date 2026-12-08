import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

export function EditorDialog({
  children,
  onClose,
  maxWidth = 520,
}: {
  children: ReactNode;
  onClose: () => void;
  maxWidth?: number;
}) {
  return (
    <Modal animationType="fade" transparent onRequestClose={onClose}>
      <ScrollView
        contentContainerStyle={local.overlay}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          accessible={false}
          focusable={false}
          tabIndex={-1}
          importantForAccessibility="no-hide-descendants"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={[local.dialog, { maxWidth }]}>
          {children}
        </View>
      </ScrollView>
    </Modal>
  );
}

const local = StyleSheet.create({
  overlay: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(32, 27, 24, 0.4)',
  },
  dialog: { width: '100%', zIndex: 1 },
});
