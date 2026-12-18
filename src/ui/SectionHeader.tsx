import type { ReactNode } from 'react';
import {
  Image,
  type ImageSourcePropType,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import type { Destination } from '../navigation/routes';
import { journalPalette } from './journalPalette';
import { styles } from './styles';

type Stamp = { symbol: string; color: string } | { image: ImageSourcePropType };

const stamps: Record<Destination, Stamp> = {
  today: { symbol: '☀', color: '#F9E2AD' },
  tasks: { symbol: '☷', color: journalPalette.wash },
  calendar: { image: require('./assets/Z0x1TF.png') },
  habits: { symbol: '❋', color: '#F9E1A5' },
  trackers: { symbol: '▥', color: journalPalette.wash },

  dutch: { symbol: 'Nl', color: '#F5D6BC' },
  english: { symbol: 'En', color: '#D5E6F3' },
  content: { image: require('./assets/QZNCq.png') },
  health: { symbol: '♡', color: '#D8EACB' },
  rewards: { symbol: '✧', color: journalPalette.goldWash },
  account: { symbol: '☁', color: '#DDEBC9' },
  sections: { symbol: '⊞', color: '#EAD9EF' },
};

export function SectionHeader({
  title,
  subtitle,
  section,
  action,
  hideStamp = false,
}: {
  title: string;
  subtitle: string;
  section?: Destination;
  action?: ReactNode;
  hideStamp?: boolean;
}) {
  const { width } = useWindowDimensions();
  const wide = width >= 920;
  const compact = width < 360;
  const stamp = !hideStamp && section && stamps[section];

  return (
    <View
      style={[
        styles.hero,
        header.frame,
        compact && header.frameCompact,
        wide && header.frameWide,
        hideStamp && header.frameWithActions,
        section === 'today' && styles.todayHero,
        section === 'calendar' && styles.calendarHero,
        section === 'content' && styles.contentHero,
      ]}
    >
      <View style={header.copy}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[
            styles.headline,
            header.title,
            compact && header.titleCompact,
            wide && styles.headlineWide,
          ]}
        >
          {title}
        </Text>
        <Text
          numberOfLines={wide ? 1 : 2}
          style={[styles.muted, header.subtitle]}
        >
          {subtitle}
        </Text>
      </View>
      {(stamp || action) && (
        <View style={[header.aside, wide && header.asideWide]}>
          {wide && action}
          {stamp &&
            ('image' in stamp ? (
              <Image
                accessible={false}
                source={stamp.image}
                style={[header.art, wide && header.artWide]}
              />
            ) : (
              <Text
                accessible={false}
                aria-hidden
                style={[
                  styles.sectionStamp,
                  !wide && header.stamp,
                  { backgroundColor: stamp.color },
                ]}
              >
                {stamp.symbol}
              </Text>
            ))}
          {!wide && action}
        </View>
      )}
    </View>
  );
}

const header = StyleSheet.create({
  frame: {
    height: 96,
    paddingHorizontal: 14,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 22,
  },
  frameWide: {
    height: 104,
    paddingHorizontal: 26,
    paddingVertical: 12,
    gap: 16,
    borderRadius: 28,
  },
  frameWithActions: { height: 112 },
  frameCompact: { paddingHorizontal: 12, gap: 8 },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 27, lineHeight: 34 },
  titleCompact: { fontSize: 22, lineHeight: 29 },
  subtitle: { lineHeight: 17 },
  aside: { alignItems: 'center', gap: 4 },
  asideWide: { flexDirection: 'row', gap: 16 },
  art: { width: 40, height: 40, resizeMode: 'contain' },
  artWide: { width: 76, height: 76 },
  stamp: { width: 36, height: 36, lineHeight: 32, fontSize: 16 },
});
