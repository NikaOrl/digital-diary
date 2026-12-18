import {
  Image,
  type ImageSourcePropType,
  StyleSheet,
  View,
} from 'react-native';

import type { HabitIcon } from '../../diary';

const icons: Record<
  HabitIcon,
  [glyph: ImageSourcePropType, label: string, background: string]
> = {
  sprout: [require('./assets/habits/sprout.png'), 'Росток', '#DCEBC9'],
  languages: [require('./assets/habits/languages.png'), 'Языки', '#ECDCF4'],
  book: [require('./assets/habits/book.png'), 'Чтение', '#D8EDF4'],
  walk: [require('./assets/habits/walk.png'), 'Прогулка', '#DCEBC9'],
  moon: [require('./assets/habits/moon.png'), 'Сон', '#E5E3F7'],
  heart: [require('./assets/habits/heart.png'), 'Забота о себе', '#F6D9D8'],
  star: [require('./assets/habits/star.png'), 'Звезда', '#F7E1AC'],
  water: [require('./assets/habits/water.png'), 'Вода', '#D8EDF4'],
  workout: [require('./assets/habits/workout.png'), 'Тренировка', '#DCEBC9'],
  stretch: [require('./assets/habits/stretch.png'), 'Растяжка', '#F6D9D8'],
  bike: [require('./assets/habits/bike.png'), 'Велосипед', '#D8EDF4'],
  sun: [require('./assets/habits/sun.png'), 'Утро', '#F7E1AC'],
  coffee: [require('./assets/habits/coffee.png'), 'Кофе', '#F3E2D2'],
  food: [require('./assets/habits/food.png'), 'Питание', '#DCEBC9'],
  journal: [require('./assets/habits/journal.png'), 'Дневник', '#ECDCF4'],
  music: [require('./assets/habits/music.png'), 'Музыка', '#E5E3F7'],
  focus: [require('./assets/habits/focus.png'), 'Фокус', '#F7E1AC'],
  home: [require('./assets/habits/home.png'), 'Дом', '#DCEBC9'],
  medication: [
    require('./assets/habits/medication.png'),
    'Лекарства',
    '#F6D9D8',
  ],
  mindfulness: [
    require('./assets/habits/mindfulness.png'),
    'Медитация',
    '#ECDCF4',
  ],
};

export const habitIconLabel = (icon: HabitIcon) => icons[icon][1];
export const habitTint = (icon: HabitIcon = 'sprout', color?: string) =>
  color ?? icons[icon][2];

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
      <Image source={glyph} style={[local.glyph, small && local.smallGlyph]} />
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
  glyph: { width: 26, height: 26, resizeMode: 'contain' },
  smallBadge: { width: 22, height: 22 },
  smallGlyph: { width: 17, height: 17 },
});
