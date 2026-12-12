import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from './components';
import { styles } from './styles';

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
    <Modal animationType="none" transparent onRequestClose={onClose}>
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

export function DialogPanel({
  title,
  children,
  onClose,
  journal = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  journal?: boolean;
}) {
  return (
    <View style={[local.panel, journal && styles.journalCard]}>
      <View style={local.header}>
        <Text
          accessibilityRole="header"
          style={[
            journal ? styles.journalHeading : styles.heading,
            local.title,
          ]}
        >
          {title}
        </Text>
        <Button
          icon="×"
          accessibilityLabel="Закрыть окно"
          style={local.close}
          onPress={onClose}
        />
      </View>
      <View style={local.body}>{children}</View>
    </View>
  );
}

const local = StyleSheet.create({
  overlay: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(27, 38, 25, 0.50)',
  },
  dialog: { width: '100%', zIndex: 1 },
  panel: {
    backgroundColor: '#FFFEFB',
    borderColor: '#E1E7DA',
    borderWidth: 1,
    borderRadius: 20,
    boxShadow: '0 20px 70px rgba(13, 30, 12, 0.24)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EBE2',
  },
  title: { flex: 1, fontSize: 19, lineHeight: 25 },
  close: { backgroundColor: 'transparent' },
  body: { padding: 18, gap: 12 },
});
