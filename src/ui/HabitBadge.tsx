import { StyleSheet, Text, View } from 'react-native';

import type { HabitIcon } from '../../diary';

const icons: Record<
  HabitIcon,
  [glyph: string, label: string, background: string]
> = {
  sprout: ['❧', 'Росток', '#DCEBC9'],
  languages: ['Aa', 'Языки', '#ECDCF4'],
  book: ['▤', 'Чтение', '#D8EDF4'],
  walk: ['↟', 'Прогулка', '#DCEBC9'],
  moon: ['☾', 'Сон', '#E5E3F7'],
  heart: ['♡', 'Забота о себе', '#F6D9D8'],
  star: ['✧', 'Звезда', '#F7E1AC'],
  water: ['♢', 'Вода', '#D8EDF4'],
  workout: ['↟↟', 'Тренировка', '#DCEBC9'],
  stretch: ['≋', 'Растяжка', '#F6D9D8'],
  bike: ['⚬⚬', 'Велосипед', '#D8EDF4'],
  sun: ['☼', 'Утро', '#F7E1AC'],
  coffee: ['♨', 'Кофе', '#F3E2D2'],
  food: ['❋', 'Питание', '#DCEBC9'],
  journal: ['✎', 'Дневник', '#ECDCF4'],
  music: ['♪', 'Музыка', '#E5E3F7'],
  focus: ['◷', 'Фокус', '#F7E1AC'],
  home: ['⌂', 'Дом', '#DCEBC9'],
  medication: ['✚', 'Лекарства', '#F6D9D8'],
  mindfulness: ['◎', 'Медитация', '#ECDCF4'],
};

export const habitIconLabel = (icon: HabitIcon) => icons[icon][1];
export const habitTint = (icon: HabitIcon = 'sprout') => icons[icon][2];

export function HabitBadge({
  icon = 'sprout',
  small = false,
}: {
  icon?: HabitIcon;
  small?: boolean;
}) {
  const [glyph] = icons[icon];
  return (
    <View aria-hidden style={[local.badge, small && local.smallBadge]}>
      <Text style={[local.glyph, small && local.smallGlyph]}>{glyph}</Text>
    </View>
  );
}

const local = StyleSheet.create({
  badge: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  glyph: {
    color: '#304B35',
    fontSize: 24,
    lineHeight: 32,
    textAlign: 'center',
  },
  smallBadge: { width: 22, height: 22 },
  smallGlyph: { fontSize: 14, lineHeight: 18 },
});
