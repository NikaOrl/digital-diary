import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { Diary, Task } from '../../diary';
import {
  householdPlacementId,
  householdTaskCompletion,
  householdTaskId,
  householdTaskSchedule,
} from './household';
import type { CloudSession } from './supabase';

export function useHousehold(session: CloudSession | undefined, today: string) {
  const [members, setMembers] =
    useState<Awaited<ReturnType<CloudSession['householdMembers']>>>();
  const [tasks, setTasks] = useState<
    Awaited<ReturnType<CloudSession['householdTasks']>>
  >([]);
  const [assignedRecurring, setAssignedRecurring] = useState<
    Awaited<ReturnType<CloudSession['assignedRecurringTasks']>>
  >([]);
  const [recurringClaims, setRecurringClaims] = useState<
    Awaited<ReturnType<CloudSession['householdRecurringClaims']>>
  >([]);
  const [error, setError] = useState(false);
  const assignedRequest = useRef<Promise<void> | undefined>(undefined);
  const refreshAssigned = useCallback(async () => {
    if (!session) return;
    if (assignedRequest.current) return assignedRequest.current;
    const pending = session.assignedRecurringTasks().then(setAssignedRecurring);
    assignedRequest.current = pending;
    try {
      await pending;
    } finally {
      if (assignedRequest.current === pending)
        assignedRequest.current = undefined;
    }
  }, [session]);
  const refresh = useCallback(async () => {
    if (!session) return;
    try {
      const people = await session.householdMembers();
      setTasks(people.length ? await session.householdTasks() : []);
      if (people.length) {
        await Promise.all([
          refreshAssigned().catch(() => {}),
          session
            .householdRecurringClaims(today)
            .then(setRecurringClaims)
            .catch(() => {}),
        ]);
      } else {
        setRecurringClaims([]);
        setAssignedRecurring([]);
      }
      setMembers(people);
      setError(false);
    } catch {
      setMembers([]);
      setError(true);
    }
  }, [refreshAssigned, session, today]);
  useEffect(() => {
    if (!session) return;
    void refresh();
    const update = () => {
      void refresh();
    };
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    if (Platform.OS === 'web') window.addEventListener('online', update);
    return () => {
      foreground.remove();
      if (Platform.OS === 'web') window.removeEventListener('online', update);
    };
  }, [refresh, session]);
  return {
    members,
    tasks,
    assignedRecurring,
    recurringClaims,
    session,
    refresh,
    refreshAssigned,
    error,
  };
}

export const Household = createContext<ReturnType<typeof useHousehold> | null>(
  null,
);

function ownCompletion(
  row: Awaited<ReturnType<CloudSession['householdTasks']>>[number],
  ownerId: string,
  day: string,
) {
  return row.completed_by === ownerId && row.completed_on === day;
}

export function mergeHouseholdPlan(
  diary: Diary,
  rows: Awaited<ReturnType<CloudSession['householdTasks']>>,
  today: string,
  ownerId: string,
  relocated: ReadonlySet<string>,
): Diary {
  const placements = new Map(
    rows.map((row) => [row.id, householdPlacementId(row.id, today)]),
  );
  const existing = new Set(diary.tasks.map((task) => task.id));
  const additions: Task[] = rows.flatMap((row) => {
    const id = householdPlacementId(row.id, today);
    if (existing.has(id)) return [];
    const done = ownCompletion(row, ownerId, today);
    return [
      {
        id,
        title: row.title,
        description: row.description ?? undefined,
        listId: row.list_id,
        time: '',
        date: today,
        done,
        completedOn: done ? today : undefined,
        completion: householdTaskCompletion(row),
        focusActive: row.focus_minutes
          ? (row.focus_active ?? undefined)
          : undefined,
        inPlan: true,
        schedule: householdTaskSchedule(row),
      },
    ];
  });
  const updates = new Map(
    rows.map((row) => [householdPlacementId(row.id, today), row]),
  );
  let changed = Boolean(additions.length);
  const stale = new Set(
    diary.tasks
      .filter(
        (task) =>
          task.date === today &&
          householdTaskId(task.id) &&
          !updates.has(task.id),
      )
      .map((task) => task.id),
  );
  for (const task of diary.tasks) {
    if (task.date === today && relocated.has(task.id)) stale.add(task.id);
  }
  const mainTaskId = diary.days[today]?.mainTaskId;
  const replacement = rows.find(
    (row) =>
      row.origin_owner_id === ownerId && row.origin_task_id === mainTaskId,
  );
  const days =
    mainTaskId && stale.has(mainTaskId)
      ? {
          ...diary.days,
          [today]: {
            ...diary.days[today],
            mainTaskId: replacement
              ? householdPlacementId(replacement.id, today)
              : undefined,
          },
        }
      : diary.days;
  if (stale.size) changed = true;
  const tasks = diary.tasks
    .filter((task) => !stale.has(task.id))
    .map((task): Task => {
      const row = updates.get(task.id);
      if (row) {
        const schedule = householdTaskSchedule(row);
        const done = ownCompletion(row, ownerId, today);
        const completion = householdTaskCompletion(row);
        if (
          task.title === row.title &&
          task.description === (row.description ?? undefined) &&
          task.focusActive ===
            (row.focus_minutes ? (row.focus_active ?? undefined) : undefined) &&
          task.listId === row.list_id &&
          task.done === done &&
          (task.completion?.kind === 'focus'
            ? task.completion.minutes
            : undefined) === (row.focus_minutes ?? undefined) &&
          task.schedule?.kind === schedule?.kind &&
          task.schedule?.date === schedule?.date &&
          (task.schedule?.kind !== 'period' ||
            (schedule?.kind === 'period' &&
              task.schedule.startsOn === schedule.startsOn))
        )
          return task;
        changed = true;
        return {
          ...task,
          title: row.title,
          description: row.description ?? undefined,
          listId: row.list_id,
          done,
          schedule,
          completedOn: done ? today : undefined,
          completion,
          focusActive: row.focus_minutes
            ? (row.focus_active ?? undefined)
            : undefined,
        };
      }
      const source = householdTaskId(task.id);
      const placement = source && placements.get(source);
      if (placement && task.date < today && !task.done && !task.transferredTo) {
        changed = true;
        return { ...task, transferredTo: placement };
      }
      return task;
    });
  return changed ? { ...diary, days, tasks: [...tasks, ...additions] } : diary;
}
