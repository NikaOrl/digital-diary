import { Text } from 'react-native';

import type { HabitIcon } from '../../diary';
export const stickers: Record<HabitIcon, [string, string, string, string]> = {
  sprout: ['❋', '#DCEBC9', '#3B652C', 'Росток'],
  languages: ['Aa', '#ECDCF4', '#68457E', 'Языки'],
  book: ['▤', '#D8EDF4', '#295E75', 'Книга'],
  walk: ['♧', '#DCEBC9', '#3B652C', 'Прогулка'],
  moon: ['☾', '#E5E3F7', '#574682', 'Луна'],
  heart: ['♡', '#F6D9D8', '#823E46', 'Сердце'],
  star: ['✧', '#F7E1AC', '#714617', 'Звезда'],
};
export function HabitBadge({
  icon = 'sprout',
  tiny = false,
}: {
  icon?: HabitIcon;
  tiny?: boolean;
}) {
  const [glyph, bg, color] = stickers[icon];
  return (
    <Text
      accessible={false}
      style={{
        backgroundColor: bg,
        color,
        borderRadius: tiny ? 3 : 8,
        paddingHorizontal: tiny ? 2 : 6,
        fontWeight: '800',
        fontSize: tiny ? 9 : 15,
      }}
    >
      {glyph}
    </Text>
  );
}
