import { createContext, useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { Diary, Task } from '../../diary';
import { householdPlacementId, householdTaskId } from './household';
import type { CloudSession } from './supabase';

export function useHousehold(session?: CloudSession) {
  const [members, setMembers] =
    useState<Awaited<ReturnType<CloudSession['householdMembers']>>>();
  const [tasks, setTasks] = useState<
    Awaited<ReturnType<CloudSession['householdTasks']>>
  >([]);
  const [error, setError] = useState(false);
  const refresh = useCallback(async () => {
    if (!session) return;
    try {
      const people = await session.householdMembers();
      setTasks(people.length ? await session.householdTasks() : []);
      setMembers(people);
      setError(false);
    } catch {
      setMembers([]);
      setError(true);
    }
  }, [session]);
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
  return { members, tasks, session, refresh, error };
}

export const Household = createContext<ReturnType<typeof useHousehold> | null>(
  null,
);

export function mergeHouseholdPlan(
  diary: Diary,
  rows: Awaited<ReturnType<CloudSession['claimHouseholdTasks']>>,
  today: string,
): Diary {
  const placements = new Map(
    rows.map((row) => [row.id, householdPlacementId(row.id, today)]),
  );
  const existing = new Set(diary.tasks.map((task) => task.id));
  const additions: Task[] = rows.flatMap((row) => {
    const id = householdPlacementId(row.id, today);
    if (existing.has(id)) return [];
    return [
      {
        id,
        title: row.title,
        time: '',
        date: today,
        done: Boolean(row.completed_on),
        completedOn: row.completed_on ?? undefined,
        inPlan: true,
        schedule:
          row.schedule_kind && row.schedule_date
            ? { kind: row.schedule_kind, date: row.schedule_date }
            : undefined,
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
  const day = diary.days[today];
  const days =
    day?.mainTaskId && stale.has(day.mainTaskId)
      ? { ...diary.days, [today]: { ...day, mainTaskId: undefined } }
      : diary.days;
  if (stale.size) changed = true;
  const tasks = diary.tasks
    .filter((task) => !stale.has(task.id))
    .map((task) => {
      const row = updates.get(task.id);
      if (row) {
        const schedule: Task['schedule'] =
          row.schedule_kind && row.schedule_date
            ? { kind: row.schedule_kind, date: row.schedule_date }
            : undefined;
        const done = Boolean(row.completed_on);
        if (
          task.title === row.title &&
          task.done === done &&
          task.schedule?.kind === schedule?.kind &&
          task.schedule?.date === schedule?.date
        )
          return task;
        changed = true;
        return {
          ...task,
          title: row.title,
          done,
          schedule,
          completedOn: row.completed_on ?? undefined,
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
