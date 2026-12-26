import { TaskRowBadge } from '../ui/TaskRow';

const badges = {
  manual: { label: 'Обычное', tone: 'neutral' },
  focus: { label: 'По таймеру', tone: 'lavender' },
  recurring: { label: 'Повторяющееся', tone: 'mint' },
} as const;

export function TaskKindBadge({ kind }: { kind: keyof typeof badges }) {
  return <TaskRowBadge {...badges[kind]} />;
}
