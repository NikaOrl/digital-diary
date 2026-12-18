import { type Diary } from '../../diary';
import { householdPlacementId, householdTaskId } from '../data/household';
import type { UpdateDiary } from '../data/types';
import type { useHousehold } from '../data/useHousehold';
import {
  addRecurringToDay,
  addToDay,
  hasPlanSpace,
  removeFromDay,
  tasksForDay,
} from './dayPlan';
import { recurringPlacement, recurringPlanCandidates } from './recurringPlan';
import { diaryLists, taskSchedule } from './taskLists';
import { type PrepareVoiceAction, uniqueVoiceMatch } from './voiceActions';

function searchKey(title: string) {
  return title
    .toLocaleLowerCase('ru')
    .replaceAll('ё', 'е')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(
      (word) =>
        word && !['в', 'из', 'от', 'у', 'с', 'со', 'на', 'к'].includes(word),
    )
    .map((word) => (word.length > 4 ? word.replace(/[аяую]$/u, '') : word))
    .join(' ');
}

export function matchSpokenTask<Item extends { title: string }>(
  items: readonly Item[],
  title: string,
) {
  const match = uniqueVoiceMatch(items, title);
  if (match) return match;
  const key = searchKey(title);
  if (key.length < 5) return;
  const candidates = items.filter((item) => searchKey(item.title) === key);
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function prepareVoiceReplacement({
  targets,
  data,
  today,
  household,
  setData,
}: {
  targets: readonly string[];
  data: Diary;
  today: string;
  household: ReturnType<typeof useHousehold> | null;
  setData: UpdateDiary;
}): ReturnType<PrepareVoiceAction> {
  const session = household?.session;
  if (session && (!household?.members || household.error))
    return 'Общие дела сейчас недоступны. Попробуй ещё раз.';
  if (!data.days[today]?.planGenerated) return 'Сначала заполни «Старт дня».';

  const plan = tasksForDay(data, today);
  const oldTask = matchSpokenTask(
    plan.filter((task) => !task.transferredTo),
    targets[0],
  );
  if (!oldTask) return 'Уточни, какое дело убрать из плана на сегодня.';
  const sharedRows = household?.tasks ?? [];
  const origins = new Set(
    sharedRows
      .filter((task) => task.origin_owner_id === session?.ownerId)
      .map((task) => task.origin_task_id),
  );
  const privateCandidates = [
    ...data.tasks.filter(
      (task) =>
        task.inPlan === false &&
        !task.done &&
        !task.transferredTo &&
        !householdTaskId(task.id) &&
        !origins.has(task.id),
    ),
    ...recurringPlanCandidates(
      data,
      today,
      session?.ownerId,
      household?.assignedRecurring,
      household?.recurringClaims,
    ),
  ];
  const sharedCandidates = sharedRows.filter(
    (task) => !task.deleted_at && !task.completed_on,
  );
  const candidate = matchSpokenTask(
    [
      ...privateCandidates.map((task) => ({
        title: task.title,
        local: task,
        shared: undefined,
      })),
      ...sharedCandidates.map((task) => ({
        title: task.title,
        local: undefined,
        shared: task,
      })),
    ],
    targets[1],
  );
  if (!candidate)
    return 'Уточни название существующего дела, которое нужно поставить вместо него.';
  const oldSharedId = householdTaskId(oldTask.id);
  const { local, shared } = candidate;
  const nextId = shared ? householdPlacementId(shared.id, today) : local?.id;
  if (!nextId || plan.some((task) => task.id === nextId))
    return 'Это дело уже в сегодняшнем плане.';

  const afterRemoval = removeFromDay(data, oldTask.id, today);
  if (shared) {
    const list = diaryLists(data).find((entry) => entry.id === shared.list_id);
    const reservedByOther =
      shared.claimed_by && shared.claimed_by !== session?.ownerId;
    if (
      !session ||
      reservedByOther ||
      (shared.assignee_id && shared.assignee_id !== session.ownerId)
    )
      return 'Дело назначено или добавлено в план другого участника.';
    if (
      (list?.kind === 'tasks' || list?.kind === 'timer') &&
      list.planMode === 'off'
    )
      return 'Этот список отключён для плана дня.';
    if (
      shared.schedule_kind === 'date' &&
      shared.schedule_date &&
      shared.schedule_date > today
    )
      return 'У этого дела назначена более поздняя дата.';
  }
  if (local) {
    const schedule = taskSchedule(data, local);
    if (
      !hasPlanSpace(afterRemoval, local, today) ||
      (schedule?.kind === 'date' && schedule.date > today)
    )
      return 'Это дело пока нельзя добавить на сегодня.';
  }

  return {
    description: `Заменить в сегодняшнем плане «${oldTask.title}» на «${candidate.title}»`,
    apply: async () => {
      if (session && (oldSharedId || shared)) {
        const saved =
          oldSharedId && shared
            ? await session.replaceHouseholdPlanTask(
                oldSharedId,
                shared.id,
                today,
              )
            : oldSharedId
              ? await session.planHouseholdTask(oldSharedId, today, false)
              : shared &&
                (await session.planHouseholdTask(shared.id, today, true));
        if (!saved) throw new Error('task_change_rejected');
      }
      setData((current) => {
        if (!tasksForDay(current, today).some((task) => task.id === oldTask.id))
          return current;
        const removed = removeFromDay(current, oldTask.id, today);
        if (!local) return removed;
        const placed = recurringPlacement(local.id)
          ? addRecurringToDay(removed, local, today)
          : addToDay(removed, local.id, today);
        return placed === removed && !oldSharedId ? current : placed;
      });
      if (session && (oldSharedId || shared)) await household?.refresh();
    },
  };
}
