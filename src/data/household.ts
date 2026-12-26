import type { Task } from '../../diary';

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
  deleted_at?: string | null;
  title: string;
  description?: string | null;
  schedule_date: string | null;
  available_from?: string | null;
  schedule_kind: 'date' | 'deadline' | null;
  assignee_id: string | null;
  claimed_by: string | null;
  auto_plan?: boolean;
  skipped_by?: string | null;
  skipped_day?: string | null;
  claimed_day: string | null;
  completed_by?: string | null;
  focus_minutes?: number | null;
  focus_active?: boolean | null;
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

export function householdTaskSchedule(row: HouseholdTask): Task['schedule'] {
  if (row.available_from)
    return {
      kind: 'period',
      startsOn: row.available_from,
      date: row.schedule_date ?? undefined,
    };
  return row.schedule_kind && row.schedule_date
    ? { kind: row.schedule_kind, date: row.schedule_date }
    : undefined;
}

export function householdTaskCompletion(
  row: HouseholdTask,
): Task['completion'] {
  return row.focus_minutes
    ? { kind: 'focus', minutes: row.focus_minutes }
    : undefined;
}

export function householdPlanCandidate(row: HouseholdTask, date: string): Task {
  return {
    id: householdPlacementId(row.id, date),
    title: row.title,
    description: row.description ?? undefined,
    listId: row.list_id,
    date,
    time: '',
    done: false,
    inPlan: false,
    createdOn: row.created_at.slice(0, 10),
    completion: householdTaskCompletion(row),
    focusActive: row.focus_minutes
      ? (row.focus_active ?? undefined)
      : undefined,
    schedule: householdTaskSchedule(row),
  };
}

export type PlanPriority =
  | {
      priority: number;
      due_on: string | null;
      created_on: string;
      timed?: boolean;
    }
  | { timer_already_planned: boolean };
