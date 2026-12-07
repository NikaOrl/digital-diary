import { Image, Text, useWindowDimensions, View } from 'react-native';

import { styles } from './styles';

const stamps: Record<string, [string, string]> = {
  'Список дел': ['☷', '#DDEBC9'],
  Прошлое: ['▦', '#EAD9EF'],
  Привычки: ['❋', '#F9E1A5'],
  Нидерландский: ['Nl', '#F5D6BC'],
  Английский: ['En', '#D5E6F3'],
  Контент: ['✉', '#DEC7F2'],
  Здоровье: ['♡', '#D8EACB'],
  Награды: ['☆', '#F5DC9D'],
  Разделы: ['⊞', '#EAD9EF'],
};

export function SectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  const stamp = stamps[title];
  const { width } = useWindowDimensions();
  const wide = width >= 920;
  const content = title === 'Контент';
  return (
    <View
      style={[
        styles.hero,
        wide && styles.heroWide,
        content && styles.contentHero,
        content && { minHeight: wide ? 190 : 150 },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.sectionLabel}>
            {title === 'Контент' ? 'ПОЧТА ИЗ ПУТЕШЕСТВИЙ' : 'ТИХИЙ ДЕНЬ'}
          </Text>
          <Text
            accessibilityRole="header"
            style={[
              styles.headline,
              wide && styles.headlineWide,
              content && wide && { fontSize: 57, lineHeight: 68 },
            ]}
          >
            {title}
          </Text>
          <Text style={styles.muted}>{subtitle}</Text>
        </View>
        {content ? (
          <Image
            accessible={false}
            source={require('./assets/QZNCq.png')}
            style={{
              width: wide ? 130 : 74,
              height: wide ? 136 : 84,
              resizeMode: 'contain',
            }}
          />
        ) : (
          stamp && (
            <Text
              accessible={false}
              style={[styles.sectionStamp, { backgroundColor: stamp[1] }]}
            >
              {stamp[0]}
            </Text>
          )
        )}
      </View>
    </View>
  );
}
