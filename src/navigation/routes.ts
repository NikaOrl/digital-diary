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

export type TaskTab = 'active' | 'scheduled' | 'completed';
export type TaskRoute = {
  view?: 'list' | 'archive' | 'assigned';
  listId?: string;
  tab?: TaskTab;
};

export function taskRouteFromHash(hash: string): TaskRoute {
  const [, section, view, id, tab] = hash.replace(/^#/, '').split('/');
  if (section !== 'tasks') return {};
  if (view === 'assigned') return { view };
  if (view !== 'archive' && view !== 'list') return {};
  if (!id) return { view };
  try {
    return {
      view,
      listId: decodeURIComponent(id),
      tab: tab === 'scheduled' || tab === 'completed' ? tab : 'active',
    };
  } catch {
    return { view };
  }
}

export function taskRouteHash({
  view = 'list',
  listId,
  tab = 'active',
}: TaskRoute) {
  const root = routeHash('tasks');
  if (view === 'assigned') return `${root}/assigned`;
  if (!listId) return view === 'archive' ? `${root}/archive` : root;
  return `${root}/${view}/${encodeURIComponent(listId)}/${tab}`;
}

export function routeFromHash(hash: string): Destination {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  if (path.startsWith('/tasks/')) return 'tasks';
  return byPath.get(path) ?? 'today';
}

export function routeHash(destination: Destination) {
  return `#${routes[destination].path}`;
}

export function routeLabel(destination: Destination) {
  return routes[destination].label;
}
