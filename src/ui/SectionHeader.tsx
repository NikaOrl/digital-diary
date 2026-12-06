import { Text, View } from 'react-native';
import { styles } from './styles';

const stamps: Record<string, [string, string]> = {
  'Список дел': ['☷', '#DDEBC9'], Прошлое: ['▦', '#EAD9EF'], Привычки: ['❋', '#F9E1A5'],
  Нидерландский: ['Nl', '#F5D6BC'], Английский: ['En', '#D5E6F3'], Контент: ['✉', '#DEC7F2'],
  Здоровье: ['♡', '#D8EACB'], Награды: ['☆', '#F5DC9D'], Разделы: ['⊞', '#EAD9EF'],
};

export function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const stamp = stamps[title];
  return <View style={[styles.hero, title === 'Контент' && styles.contentHero]}>
    <View style={styles.headerRow}><View style={styles.headerCopy}>
      <Text style={styles.sectionLabel}>{title === 'Контент' ? 'ПОЧТА ИЗ ПУТЕШЕСТВИЙ' : 'ТИХИЙ ДЕНЬ'}</Text>
      <Text accessibilityRole="header" style={styles.headline}>{title}</Text>
      <Text style={styles.muted}>{subtitle}</Text>
    </View>{stamp && <Text accessible={false} style={[styles.sectionStamp, { backgroundColor: stamp[1] }]}>{stamp[0]}</Text>}</View>
  </View>;
}
