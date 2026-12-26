import { TaskRowBadge } from '../ui/TaskRow';

export const taskKindBadges = {
  manual: { label: 'Обычное', tone: 'neutral' },
  focus: { label: 'По таймеру', tone: 'lavender' },
  recurring: { label: 'Повторяющееся', tone: 'mint' },
} as const;

export function TaskKindBadge({ kind }: { kind: keyof typeof taskKindBadges }) {
  return <TaskRowBadge {...taskKindBadges[kind]} />;
}
