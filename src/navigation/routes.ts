const paths = {
  Сегодня: '/',
  'Список дел': '/tasks',
  Прошлое: '/past',
  Привычки: '/habits',
  Нидерландский: '/languages/dutch',
  Английский: '/languages/english',
  Контент: '/content',
  Здоровье: '/health',
  Награды: '/rewards',
  Данные: '/account',
  Разделы: '/sections',
} as const;

export type Destination = keyof typeof paths;
const destinations = Object.keys(paths) as Destination[];
const byPath = new Map<string, Destination>(
  destinations.map((destination) => [paths[destination], destination]),
);

export function routeFromHash(hash: string): Destination {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  return byPath.get(path) ?? 'Сегодня';
}

export function routeHash(destination: Destination) {
  return `#${paths[destination]}`;
}
