import {
  createContext,
  type ReactNode,
  useContext,
  useSyncExternalStore,
} from 'react';
import {
  Platform,
  Pressable,
  type PressableProps,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';

import { DialogPending } from './dialogPending';

const TabletControls = createContext(false);
const touchQuery = '(any-pointer: coarse)';

function watchTouch(onChange: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const query = window.matchMedia(touchQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function hasTouchPointer() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.(touchQuery).matches)
  );
}

export function TabletControlsProvider({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const touch = useSyncExternalStore(watchTouch, hasTouchPointer, () => false);
  const tablet = width >= 600 && (Platform.OS !== 'web' || touch);
  return (
    <TabletControls.Provider value={tablet}>{children}</TabletControls.Provider>
  );
}

export function TouchPressable({
  dense = false,
  style,
  disabled,
  ...props
}: PressableProps & { dense?: boolean }) {
  const tablet = useContext(TabletControls);
  const pending = useContext(DialogPending);
  return (
    <Pressable
      {...props}
      disabled={disabled || pending}
      style={(state) => [
        typeof style === 'function' ? style(state) : style,
        tablet && (dense ? hit.areaHeight : hit.area),
        pending && !disabled && hit.pending,
      ]}
    />
  );
}

const hit = StyleSheet.create({
  area: { minWidth: 48, minHeight: 48 },
  pending: { opacity: 0.5 },
  areaHeight: { minHeight: 48 },
});
