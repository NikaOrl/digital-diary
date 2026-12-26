import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from './components';
import { DialogPending } from './dialogPending';
import { styles } from './styles';

export function EditorDialog({
  title,
  children,
  onClose,
  maxWidth = 520,
  journal = false,
  pending = false,
}: {
  title: string;
  children: ReactNode;
  onClose?: () => void;
  maxWidth?: number;
  journal?: boolean;
  pending?: boolean;
}) {
  function dismiss() {
    if (!pending) onClose?.();
  }

  return (
    <Modal animationType="none" transparent onRequestClose={dismiss}>
      <ScrollView
        contentContainerStyle={local.overlay}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          accessible={false}
          focusable={false}
          tabIndex={-1}
          importantForAccessibility="no-hide-descendants"
          disabled={pending || !onClose}
          onPress={dismiss}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          accessibilityState={{ busy: pending }}
          style={[
            local.dialog,
            local.panel,
            journal && styles.journalCard,
            { maxWidth },
          ]}
        >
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
            {onClose && (
              <Button
                icon="×"
                accessibilityLabel="Закрыть окно"
                style={local.close}
                onPress={dismiss}
                disabled={pending}
              />
            )}
          </View>
          {pending && <DialogProgress />}
          <DialogPending.Provider value={pending}>
            <View style={local.body}>{children}</View>
          </DialogPending.Provider>
        </View>
      </ScrollView>
    </Modal>
  );
}

function DialogProgress() {
  const progress = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  const segment = width * 0.32;
  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 950,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
        isInteraction: false,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [progress]);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Выполняется запрос"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={local.progressTrack}
    >
      <Animated.View
        style={[
          local.progressSegment,
          {
            width: segment,
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-segment, width],
                }),
              },
            ],
          },
        ]}
      />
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
  progressTrack: { height: 3, backgroundColor: '#E4EBDD', overflow: 'hidden' },
  progressSegment: { height: 3, backgroundColor: '#557548', borderRadius: 2 },
  body: { padding: 18, gap: 12 },
});
