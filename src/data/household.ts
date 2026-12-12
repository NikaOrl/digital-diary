export type HouseholdMember = {
  owner_id: string;
  display_name: string;
};

export type HouseholdTask = {
  id: string;
  list_id: string;
  origin_owner_id: string | null;
  origin_task_id: string | null;
  created_at: string;
  title: string;
  schedule_date: string | null;
  schedule_kind: 'date' | 'deadline' | null;
  assignee_id: string | null;
  claimed_by: string | null;
  claimed_day: string | null;
  completed_on: string | null;
};

const placementPrefix = 'household:';

export function householdPlacementId(taskId: string, day: string) {
  return `${placementPrefix}${taskId}:${day}`;
}

export function householdTaskId(placement: string) {
  if (!placement.startsWith(placementPrefix)) return undefined;
  return placement.split(':')[1];
}

export type PlanPriority = { due_on: string | null; created_on: string };
