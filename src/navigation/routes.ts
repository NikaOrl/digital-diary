const routes = {
  today: { path: '/', label: 'Сегодня' },
  tasks: { path: '/tasks', label: 'Список дел' },
  calendar: { path: '/calendar', label: 'Календарь' },
  trackers: { path: '/trackers', label: 'Трекеры' },
  habits: { path: '/habits', label: 'Привычки' },
  dutch: { path: '/languages/dutch', label: 'Нидерландский' },
  english: { path: '/languages/english', label: 'Английский' },
  content: { path: '/content', label: 'Контент' },
  health: { path: '/health', label: 'Здоровье' },
  rewards: { path: '/rewards', label: 'Награды' },
  account: { path: '/account', label: 'Данные' },
  sections: { path: '/sections', label: 'Далее' },
} as const;

export type Destination = keyof typeof routes;

const destinations = Object.keys(routes) as Destination[];
const byPath = new Map<string, Destination>(
  destinations.map((destination) => [routes[destination].path, destination]),
);
byPath.set('/past', 'calendar');

export function routeFromHash(hash: string): Destination {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  return byPath.get(path) ?? 'today';
}

export function routeHash(destination: Destination) {
  return `#${routes[destination].path}`;
}

export function routeLabel(destination: Destination) {
  return routes[destination].label;
}
