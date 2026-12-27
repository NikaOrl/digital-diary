import {
  defaultDailyFocusMinutes,
  type Diary,
  id,
  isDiaryDate,
  maxRecurrenceInterval,
  recurrenceUnits,
  type RecurringTask,
  type Task,
} from '../../diary';
import type { UpdateDiary } from '../data/types';
import type { useHousehold } from '../data/useHousehold';
import { createInboxTask } from './dayPlan';
import {
  diaryLists,
  inboxId,
  isListArchived,
  isShoppingList,
  listPlanMode,
} from './taskLists';

export type TaskCreationDraft = {
  kind: 'manual' | 'timer' | 'recurring';
  title: string;
  description?: string;
  listId?: string;
  assigneeId?: string;
  schedule?: Task['schedule'];
  focusMinutes?: number;
  recurrence?: { count?: number; unit?: RecurringTask['unit'] };
};

export const defaultTaskRecurrence = { count: 1, unit: 'months' } as const;
export class TaskCreationError extends Error {}

const kindLabels = {
  manual: 'Обычное',
  timer: 'По таймеру',
  recurring: 'Повторяющееся',
};
const unitLabels = { days: 'дн.', weeks: 'нед.', months: 'мес.', years: 'г.' };
const householdUnavailable =
  'Не удалось проверить семью. Проверь подключение и попробуй ещё раз.';

function destination(
  data: Diary,
  listId: string,
  today: string,
  schedule: Task['schedule'],
) {
  const list = diaryLists(data).find((item) => item.id === listId);
  if (!list) return 'Список недоступен. Выбери другой список дел.';
  if (isListArchived(list, today))
    return `Список «${list.title}» в архиве. Выбери другой список дел.`;
  if (isShoppingList(data, list))
    return `«${list.title}» — список покупок. Выбери список дел.`;
  if (
    schedule?.kind === 'date' &&
    list.startsOn &&
    schedule.date < list.startsOn
  )
    return `Выбери дату не раньше начала списка: ${list.startsOn}.`;
  return list;
}

export function prepareTaskCreation({
  data,
  draft,
  today,
  setData,
  requestId,
  household,
  revalidate = false,
}: {
  data: Diary;
  draft: TaskCreationDraft;
  today: string;
  setData: UpdateDiary;
  requestId?: string;
  household?: ReturnType<typeof useHousehold> | null;
  revalidate?: boolean;
}) {
  const title = draft.title.trim();
  if (!title) return 'Укажи название дела.';
  const { schedule } = draft;
  if (draft.kind !== 'manual' && schedule)
    return 'Даты можно указать только для обычного дела.';
  if (draft.kind !== 'timer' && draft.focusMinutes !== undefined)
    return 'Минуты за подход можно указать только для дела по таймеру.';
  if (draft.kind !== 'recurring' && draft.recurrence)
    return 'Интервал повтора можно указать только для повторяющегося дела.';
  const focusMinutes =
    draft.kind === 'timer'
      ? (draft.focusMinutes ?? defaultDailyFocusMinutes)
      : undefined;
  if (
    focusMinutes !== undefined &&
    (!Number.isInteger(focusMinutes) || focusMinutes < 1 || focusMinutes > 1440)
  )
    return 'Укажи целое число минут за подход от 1 до 1440.';
  const interval = draft.recurrence?.count ?? defaultTaskRecurrence.count;
  const unit = draft.recurrence?.unit ?? defaultTaskRecurrence.unit;
  if (
    !Number.isInteger(interval) ||
    interval < 1 ||
    interval > maxRecurrenceInterval
  )
    return `Укажи целый интервал повтора от 1 до ${maxRecurrenceInterval}.`;
  if (!recurrenceUnits.includes(unit))
    return 'Укажи единицу повтора: дни, недели, месяцы или годы.';
  const startsOn = schedule?.kind === 'period' ? schedule.startsOn : undefined;
  const deadline = schedule?.kind === 'date' ? undefined : schedule?.date;
  for (const date of [startsOn, schedule?.date]) {
    if (date === undefined) continue;
    if (!isDiaryDate(date))
      return `Дата «${date}» недействительна. Укажи календарную дату.`;
    if (date < today)
      return `Дата ${date} уже прошла. Выбери сегодняшнюю дату или позже.`;
  }
  if (startsOn && deadline && startsOn > deadline)
    return 'Дедлайн должен быть в дату начала или позже.';
  const resolvedList = destination(
    data,
    draft.listId ?? inboxId,
    today,
    schedule,
  );
  if (typeof resolvedList === 'string') return resolvedList;
  const list = resolvedList;
  const session = household?.session;
  if (session && (!household?.members || household.error))
    return householdUnavailable;
  const shared = Boolean(session && household?.members?.length);
  const assignee = household?.members?.find(
    (person) => person.owner_id === draft.assigneeId,
  );
  if (draft.assigneeId && (!shared || !assignee))
    return 'Исполнитель недоступен. Выбери участника семьи или оставь дело без исполнителя.';

  const description = draft.description?.trim() || undefined;
  const taskId = requestId ?? id();
  const recurring: RecurringTask | undefined =
    draft.kind === 'recurring'
      ? {
          id: taskId,
          title,
          description,
          listId: list.id,
          interval,
          unit,
          assigneeId: assignee?.owner_id,
        }
      : undefined;
  const task: Task = {
    ...createInboxTask(title, today, schedule, taskId),
    description,
    listId: list.id === inboxId ? undefined : list.id,
    ...(focusMinutes !== undefined && {
      completion: { kind: 'focus', minutes: focusMinutes },
    }),
  };

  async function save() {
    let activeList = list;
    if (revalidate && session) {
      const members = await session.householdMembers().catch(() => {
        throw new TaskCreationError(householdUnavailable);
      });
      if (
        assignee &&
        !members.some((person) => person.owner_id === assignee.owner_id)
      )
        throw new TaskCreationError(
          'Исполнитель больше недоступен. Выбери другого участника семьи.',
        );
      if (shared !== Boolean(members.length))
        throw new TaskCreationError(
          'Состав семьи изменился. Обнови дневник и проверь черновик.',
        );
      if (shared) {
        const latest = await session.load().catch(() => {
          throw new TaskCreationError(
            'Не удалось проверить список. Проверь подключение и попробуй ещё раз.',
          );
        });
        const latestList = destination(latest.data, list.id, today, schedule);
        if (typeof latestList === 'string')
          throw new TaskCreationError(latestList);
        activeList = latestList;
      }
    }
    if (shared && session && !recurring) {
      try {
        const saved = await session.saveHouseholdTask({
          title,
          description,
          schedule,
          assignee: assignee?.owner_id ?? null,
          listId: activeList.id,
          autoPlan: listPlanMode(activeList, today) !== 'off',
          focusMinutes,
          ...(requestId
            ? { originalId: requestId }
            : focusMinutes !== undefined
              ? { focusActive: true }
              : {}),
        });
        if (!saved?.id) throw new Error('Task unavailable');
      } catch (error) {
        throw new TaskCreationError(
          'Не удалось сохранить общее дело. Проверь список, исполнителя и подключение, затем попробуй ещё раз.',
          { cause: error },
        );
      }
      await household?.refresh();
      return;
    }
    setData((current) => {
      const target = destination(current, list.id, today, schedule);
      if (typeof target === 'string') throw new TaskCreationError(target);
      if (recurring) {
        const tasks = current.recurringTasks ?? [];
        return tasks.some((item) => item.id === taskId)
          ? current
          : { ...current, recurringTasks: [...tasks, recurring] };
      }
      return current.tasks.some((item) => item.id === taskId)
        ? current
        : { ...current, tasks: [...current.tasks, task] };
    });
  }

  let saving: Promise<void> | undefined;
  return {
    description: [
      `Список: ${list.title}`,
      `Тип: ${kindLabels[draft.kind]}`,
      `Название: ${title}`,
      `Описание: ${description ?? '—'}`,
      `Исполнитель: ${assignee?.display_name ?? 'Без исполнителя'}`,
      ...(focusMinutes !== undefined
        ? [`Минут за подход: ${focusMinutes}`]
        : recurring
          ? [`Интервал после выполнения: ${interval} ${unitLabels[unit]}`]
          : schedule?.kind === 'date'
            ? [`Дата выполнения: ${schedule.date}`]
            : [
                `Доступно с: ${startsOn ?? '—'}`,
                `Дедлайн: ${deadline ?? '—'}`,
              ]),
    ].join('\n'),
    apply: () =>
      (saving ??= save().catch((error: unknown) => {
        saving = undefined;
        throw error;
      })),
  };
}
