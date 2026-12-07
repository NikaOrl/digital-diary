import { type ComponentProps, useRef, useState } from 'react';
import { Platform, ScrollView } from 'react-native';

import { type Destination, routeHash } from './routes';

function storageKey(destination: Destination) {
  return `digital-diary:scroll:v1:${routeHash(destination)}`;
}

function readPosition(destination: Destination) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 0;
  try {
    const value = Number(
      window.sessionStorage.getItem(storageKey(destination)),
    );
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  } catch {
    return 0;
  }
}

function savePosition(destination: Destination, offset: number) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      storageKey(destination),
      String(Math.max(0, offset)),
    );
  } catch {
    /* Scrolling still works if storage is disabled. */
  }
}

type Props = Omit<
  ComponentProps<typeof ScrollView>,
  'onLayout' | 'onContentSizeChange' | 'onScroll'
> & {
  destination: Destination;
  ready: boolean;
};

export function SectionScrollView({ destination, ready, ...props }: Props) {
  const scroll = useRef<ScrollView>(null);
  const viewport = useRef(0);
  const content = useRef(0);
  const restored = useRef(false);
  const [saved] = useState(() => readPosition(destination));

  function restore() {
    if (!ready || !viewport.current || !content.current || restored.current)
      return;
    restored.current = true;
    if (saved)
      scroll.current?.scrollTo({
        y: Math.min(saved, Math.max(0, content.current - viewport.current)),
        animated: false,
      });
  }

  return (
    <ScrollView
      {...props}
      ref={scroll}
      nativeID="diary-section-scroll"
      scrollEventThrottle={32}
      onLayout={(event) => {
        viewport.current = event.nativeEvent.layout.height;
        restore();
      }}
      onContentSizeChange={(_width, height) => {
        content.current = height;
        restore();
      }}
      onScroll={(event) => {
        if (restored.current)
          savePosition(destination, event.nativeEvent.contentOffset.y);
      }}
    />
  );
}
