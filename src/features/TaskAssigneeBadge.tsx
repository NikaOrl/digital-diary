import type { HouseholdMember } from '../data/household';
import { TaskRowBadge } from '../ui/TaskRow';

const assigneeTones = ['lavender', 'mint'] as const;

export function TaskAssigneeBadge({
  members,
  assigneeId,
}: {
  members: HouseholdMember[];
  assigneeId?: string | null;
}) {
  const index = members.findIndex((member) => member.owner_id === assigneeId);
  const assignee = members[index];
  return (
    <TaskRowBadge
      label={assignee?.display_name ?? 'Без исполнителя'}
      accessibilityLabel={`Исполнитель: ${assignee?.display_name ?? 'без исполнителя'}`}
      tone={assignee ? assigneeTones[index % assigneeTones.length] : 'neutral'}
    />
  );
}
