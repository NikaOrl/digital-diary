import { useEffect, useRef, useState } from 'react';

import type { Diary } from '../../diary';
import {
  clearMainTask,
  dayPlanLimit,
  fillTaskPlan,
  tasksForDay,
} from '../planning/dayPlan';
import { recurringPlanCandidates } from '../planning/recurringPlan';
import {
  markPlanGenerated,
  prepareStartPlan,
  startDayComplete,
} from '../planning/startDay';
import { taskArchivedOn } from '../planning/taskLists';
import {
  dayTaskPriority,
  isPlanTimer,
  relocatedTasks,
  taskPlanCandidates,
} from '../planning/taskSelection';
import { updateContentGoals } from './content';
import {
  householdPlanCandidate,
  householdTaskId,
  type PlanPriority,
} from './household';
import type { CloudSession } from './supabase';
import type { UpdateDiary } from './types';
import { mergeHouseholdPlan, type useHousehold } from './useHousehold';

export function useStartDayPlan(
  data: Diary,
  setData: UpdateDiary,
  today: string,
  ready: boolean,
  household: ReturnType<typeof useHousehold>,
  session?: CloudSession,
) {
  const { members, tasks, assignedRecurring, recurringClaims, refresh, error } =
    household;
  const [failedDay, setFailedDay] = useState<string>();
  const pending = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (ready) setData((current) => updateContentGoals(current, today));
  }, [ready, setData, today, data.tasks]);

  useEffect(() => {
    if (!session || !members?.length || error) return;
    const rows = tasks.filter(
      (task) =>
        !task.deleted_at &&
        task.claimed_day === today &&
        task.claimed_by === session.ownerId,
    );
    setData((current) =>
      current.days[today]?.planGenerated
        ? mergeHouseholdPlan(
            current,
            rows,
            today,
            session.ownerId,
            relocatedTasks(tasks, session.ownerId),
          )
        : current,
    );
  }, [error, members, session, setData, tasks, today]);

  useEffect(() => {
    const mainId = data.days[today]?.mainTaskId;
    const main = mainId && data.tasks.find((task) => task.id === mainId);
    if (ready && main && taskArchivedOn(data, main, today)) {
      setData((current) =>
        current.days[today]?.mainTaskId === main.id &&
        taskArchivedOn(current, main, today)
          ? clearMainTask(current, today)
          : current,
      );
      return;
    }
    if (
      !ready ||
      !mainId ||
      !startDayComplete(data, today) ||
      data.days[today]?.planGenerated ||
      failedDay === today ||
      (session && (!members || error))
    )
      return;
    const sharedMainId = householdTaskId(mainId);
    const relocated = relocatedTasks(tasks, session?.ownerId);
    const recurring = (diary: Diary) =>
      recurringPlanCandidates(
        diary,
        today,
        session?.ownerId,
        assignedRecurring,
        recurringClaims,
      );
    const prepare = (diary: Diary) =>
      prepareStartPlan(
        diary,
        today,
        sharedMainId ? undefined : mainId,
        Boolean(sharedMainId) &&
          !tasksForDay(diary, today).some((task) => task.id === mainId),
        recurring(diary),
      );
    const stillStarting = (diary: Diary) =>
      !diary.days[today]?.planGenerated &&
      diary.days[today]?.mainTaskId === mainId &&
      startDayComplete(diary, today);

    if (!session || !members?.length) {
      setData((current) => {
        if (!stillStarting(current)) return current;
        const prepared = prepare(current);
        if (!prepared.days[today]?.mainTaskId)
          return clearMainTask(current, today);
        return markPlanGenerated(
          fillTaskPlan(prepared, today, relocated, recurring(prepared)),
          today,
        );
      });
      return;
    }

    const key = `${session.ownerId}:${today}`;
    if (pending.current === key) return;
    const prepared = prepare(data);
    if (!prepared.days[today]?.mainTaskId) {
      setData((current) => clearMainTask(current, today));
      return;
    }
    const capacity = Math.max(
      0,
      dayPlanLimit(prepared, today) -
        tasksForDay(prepared, today).filter(
          (task) => !householdTaskId(task.id) && !relocated.has(task.id),
        ).length,
    );
    const priorities: PlanPriority[] = [
      ...taskPlanCandidates(prepared, today, relocated),
      ...recurring(prepared),
    ].map((task) => ({
      ...dayTaskPriority(prepared, task, today),
      timed: isPlanTimer(task),
    }));
    priorities.push({
      timer_already_planned: tasksForDay(prepared, today).some(
        (task) => !householdTaskId(task.id) && isPlanTimer(task),
      ),
    });
    const occupiedIds = new Set(
      tasks
        .filter(
          (row) =>
            row.claimed_by === session.ownerId && row.claimed_day === today,
        )
        .map((row) => row.id),
    );
    if (sharedMainId) occupiedIds.add(sharedMainId);
    pending.current = key;
    void session
      .generateHouseholdPlan(today, capacity, priorities, sharedMainId)
      .then(async (rows) => {
        if (!rows) {
          await refresh();
          setData((current) =>
            stillStarting(current) ? clearMainTask(current, today) : current,
          );
          return;
        }
        await refresh();
        setData((current) => {
          if (!stillStarting(current)) return current;
          const placed = mergeHouseholdPlan(
            prepare(current),
            rows,
            today,
            session.ownerId,
            relocated,
          );
          const withMain =
            sharedMainId && !rows.some((row) => row.id === sharedMainId)
              ? clearMainTask(placed, today)
              : placed;
          return markPlanGenerated(
            fillTaskPlan(withMain, today, relocated, recurring(withMain), {
              existing: tasksForDay(withMain, today).filter((task) => {
                const sharedId = householdTaskId(task.id);
                return !sharedId || occupiedIds.has(sharedId);
              }),
              candidates: rows
                .filter((row) => !occupiedIds.has(row.id))
                .map((row) => householdPlanCandidate(row, today)),
            }),
            today,
          );
        });
      })
      .catch(() => setFailedDay(today))
      .finally(() => {
        if (pending.current === key) pending.current = undefined;
      });
  }, [
    data,
    assignedRecurring,
    recurringClaims,
    error,
    failedDay,
    members,
    ready,
    refresh,
    session,
    setData,
    tasks,
    today,
  ]);

  return {
    failed:
      failedDay === today || Boolean(error && startDayComplete(data, today)),
    retry: () => {
      setFailedDay(undefined);
      if (error) void refresh();
    },
  };
}
