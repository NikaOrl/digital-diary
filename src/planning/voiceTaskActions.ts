import {
  type Diary,
  isDiaryDate,
  type Task,
  taskAvailableOn,
} from '../../diary';
import { timedPlacementOrigin } from '../data/focusReference';
import {
  householdPlacementId,
  householdTaskId,
  householdTaskSchedule,
} from '../data/household';
import type { UpdateDiary } from '../data/types';
import type { useHousehold } from '../data/useHousehold';
import {
  addToDay,
  dayPlanLimit,
  deleteTask,
  makePlannedTaskMain,
  removeFromDay,
  tasksForDay,
  updateTask,
} from './dayPlan';
import { nextOccurrence } from './recurrence';
import { markRecurringPlanTask, recurringPlacementId } from './recurringPlan';
import { recurringPlacement } from './recurringPlan';
import {
  diaryLists,
  listMoveTargets,
  moveListItem,
  taskListId,
  taskSchedule,
} from './taskLists';
import { type PrepareVoiceAction, uniqueVoiceMatch } from './voiceActions';
import { matchSpokenTask } from './voicePlanReplacement';

const taskCommands = [
  'complete_task',
  'reopen_task',
  'rename_task',
  'move_task',
  'assign_task',
  'add_task_to_today',
  'remove_task_from_today',
  'make_task_main',
  'delete_task',
  'schedule_task',
] as const;
type TaskCommand = (typeof taskCommands)[number];

export function isVoiceTaskCommand(type: string): type is TaskCommand {
  return taskCommands.some((command) => command === type);
}

export function prepareVoiceTask({
  type,
  targets,
  diary,
  today,
  household,
  setData,
}: {
  type: TaskCommand;
  targets: string[];
  diary: Diary;
  today: string;
  household: ReturnType<typeof useHousehold> | null;
  setData: UpdateDiary;
}): ReturnType<PrepareVoiceAction> {
  const [title, value, date] = targets;
  const session = household?.session;
  if (session && (!household?.members || household.error))
    return 'Общие дела сейчас недоступны. Попробуй ещё раз.';
  const group = household?.tasks ?? [];
  const origins = new Set(
    group
      .filter((task) => task.origin_owner_id === session?.ownerId)
      .map((task) => task.origin_task_id),
  );
  const planned = tasksForDay(diary, today);
  if (type === 'remove_task_from_today' || type === 'make_task_main') {
    const task = matchSpokenTask(
      planned.filter((entry) => !entry.transferredTo),
      title,
    );
    if (!task) return 'Уточни название дела из плана на сегодня.';
    const removing = type === 'remove_task_from_today';
    return {
      description: `${removing ? 'Убрать из плана' : 'Сделать главным'} «${task.title}»`,
      apply: async () => {
        const sharedId = householdTaskId(task.id);
        if (
          removing &&
          sharedId &&
          (!session ||
            !(await session.planHouseholdTask(sharedId, today, false)))
        )
          throw new Error('task_change_rejected');
        setData((current) =>
          removing
            ? removeFromDay(current, task.id, today)
            : makePlannedTaskMain(current, task.id, today),
        );
        if (removing && sharedId) await household?.refresh();
      },
    };
  }

  const localTasks = diary.tasks.filter(
    (task) =>
      !task.transferredTo &&
      !householdTaskId(task.id) &&
      !origins.has(task.id) &&
      !timedPlacementOrigin(task.id) &&
      !recurringPlacement(task.id) &&
      task.source?.kind !== 'content' &&
      (task.inPlan === false || task.date >= today),
  );
  const target = matchSpokenTask(
    [
      ...localTasks.map((task) => ({
        title: task.title,
        local: task,
        shared: undefined,
      })),
      ...group
        .filter((task) => !task.deleted_at)
        .map((task) => ({ title: task.title, local: undefined, shared: task })),
    ],
    title,
  );
  const recurring = uniqueVoiceMatch(diary.recurringTasks ?? [], title);
  if (recurring && target)
    return 'Есть обычное и регулярное дело с таким названием. Для регулярного уточни тип команды.';
  if (!target && recurring) {
    const row = diaryLists(diary).find((list) => list.id === recurring.listId);
    const destination =
      row &&
      type === 'move_task' &&
      uniqueVoiceMatch(listMoveTargets(diary, row), value);
    const assignee =
      type === 'assign_task' &&
      uniqueVoiceMatch(
        (household?.members ?? []).map((member) => ({
          title: member.display_name,
          id: member.owner_id,
        })),
        value,
      );
    const action = {
      complete_task: 'Выполнить',
      reopen_task: 'Вернуть',
      rename_task: 'Переименовать',
      move_task: 'Перенести',
      assign_task: 'Назначить',
      delete_task: 'Удалить',
    }[
      type as
        | 'complete_task'
        | 'reopen_task'
        | 'rename_task'
        | 'move_task'
        | 'assign_task'
        | 'delete_task'
    ];
    if (!action) return 'Это изменение для регулярного дела пока недоступно.';
    if (type === 'move_task' && (!row || !destination))
      return 'Укажи название другого списка регулярных дел.';
    if (
      type === 'assign_task' &&
      !assignee &&
      value.toLocaleLowerCase('ru') !== 'без исполнителя'
    )
      return 'Назови исполнителя из семьи или скажи «Без исполнителя».';
    if (
      type === 'complete_task' &&
      (nextOccurrence(recurring) ?? today) > today
    )
      return 'Это регулярное дело уже ждёт своего следующего срока.';
    return {
      description: `${action} регулярное дело «${recurring.title}»${value ? ` · ${value}` : ''}`,
      apply: () =>
        setData((current) => {
          if (row && destination)
            return moveListItem(current, recurring.id, row, destination.id);
          const done = type === 'complete_task';
          const completion = done || type === 'reopen_task';
          const updated = completion
            ? markRecurringPlanTask(
                current,
                recurringPlacementId(recurring.id, today),
                today,
                done,
              )
            : current;
          return {
            ...updated,
            recurringTasks: updated.recurringTasks?.flatMap((item) => {
              if (item.id !== recurring.id) return [item];
              if (type === 'delete_task') return [];
              if (type === 'rename_task') return [{ ...item, title: value }];
              if (type === 'assign_task')
                return [
                  { ...item, assigneeId: assignee ? assignee.id : undefined },
                ];
              return [{ ...item, completedOn: done ? today : undefined }];
            }),
          };
        }),
    };
  }
  if (!target)
    return 'Не удалось однозначно найти дело. Назови его как в списке.';

  const { local, shared } = target;
  const taskId = shared
    ? householdPlacementId(shared.id, today)
    : (local?.id ?? '');
  const row = diaryLists(diary).find(
    (list) =>
      list.id === (shared?.list_id ?? (local && taskListId(diary, local))),
  );
  const description = (verb: string) => `${verb} «${target.title}»`;
  const cloud = async (execute: () => Promise<unknown>) => {
    if ((await execute()) === false) throw new Error('task_change_rejected');
    await household?.refresh();
  };

  switch (type) {
    case 'complete_task':
    case 'reopen_task': {
      const done = type === 'complete_task';
      return {
        description: description(done ? 'Выполнить' : 'Вернуть в активные'),
        apply: () =>
          shared && session
            ? cloud(() => session.finishHouseholdTask(shared.id, today, done))
            : setData((current) => ({
                ...current,
                tasks: current.tasks.map((task) =>
                  task.id === taskId
                    ? { ...task, done, completedOn: done ? today : undefined }
                    : task,
                ),
              })),
      };
    }
    case 'add_task_to_today': {
      if (!diary.days[today]?.planGenerated)
        return 'Сначала заполни «Старт дня».';
      if (
        planned.some(
          (task) =>
            task.id === taskId || timedPlacementOrigin(task.id) === taskId,
        )
      )
        return 'Это дело уже в сегодняшнем плане.';
      const schedule = shared
        ? householdTaskSchedule(shared)
        : local && taskSchedule(diary, local);
      if (!taskAvailableOn(schedule, today))
        return 'Дело станет доступно с указанной даты.';
      if (planned.length >= dayPlanLimit(diary, today))
        return 'На сегодня уже достаточно дел.';
      if (
        (row?.kind === 'tasks' || row?.kind === 'timer') &&
        row.planMode === 'off'
      )
        return 'Этот список отключён для плана дня.';
      const taken = [shared?.assignee_id, shared?.claimed_by].some(
        (member) => member && member !== session?.ownerId,
      );
      if (taken || shared?.completed_on || local?.done)
        return 'Дело недоступно для добавления в твой план.';
      return {
        description: description('Добавить на сегодня'),
        apply: () =>
          shared && session
            ? cloud(() => session.planHouseholdTask(shared.id, today, true))
            : setData((current) => addToDay(current, taskId, today)),
      };
    }
    case 'delete_task':
      return {
        description: description('Удалить дело'),
        apply: () =>
          shared && session
            ? cloud(() => session.deleteHouseholdTask(shared.id))
            : setData((current) => deleteTask(current, taskId)),
      };
    case 'move_task': {
      const list = row && uniqueVoiceMatch(listMoveTargets(diary, row), value);
      if (!row || !list) return 'Укажи название другого списка того же типа.';
      return {
        description: `${description('Перенести')} → ${list.title}`,
        apply: () =>
          shared && session
            ? cloud(() => session.moveHouseholdTask(shared.id, row.id, list.id))
            : setData((current) => moveListItem(current, taskId, row, list.id)),
      };
    }
    case 'rename_task':
    case 'assign_task':
    case 'schedule_task': {
      const assignee = uniqueVoiceMatch(
        (household?.members ?? []).map((member) => ({
          title: member.display_name,
          id: member.owner_id,
        })),
        value,
      );
      if (
        type === 'assign_task' &&
        (!shared ||
          (!assignee && value.toLocaleLowerCase('ru') !== 'без исполнителя'))
      )
        return 'Назови исполнителя из семьи или скажи «Без исполнителя».';
      if (
        type === 'schedule_task' &&
        ((value !== 'date' && value !== 'deadline') ||
          !isDiaryDate(date) ||
          date < today)
      )
        return 'Укажи сегодняшнюю или будущую дату.';
      const schedule: Task['schedule'] =
        type === 'schedule_task'
          ? { kind: value === 'date' ? 'date' : 'deadline', date }
          : shared
            ? householdTaskSchedule(shared)
            : local?.schedule;
      const name = type === 'rename_task' ? value : target.title;
      const caption =
        type === 'rename_task'
          ? `Переименовать в «${name}»`
          : type === 'assign_task'
            ? `Исполнитель · ${assignee?.title ?? 'Без исполнителя'}`
            : `${value === 'date' ? 'Дата выполнения' : 'Дедлайн'} · ${date}`;
      return {
        description: `«${target.title}» · ${caption}`,
        apply: () =>
          shared && session
            ? cloud(() =>
                session.saveHouseholdTask({
                  id: shared.id,
                  title: name,
                  schedule,
                  listId: shared.list_id,
                  autoPlan: shared.auto_plan ?? true,
                  focusMinutes: shared.focus_minutes ?? undefined,
                  assignee:
                    type === 'assign_task'
                      ? (assignee?.id ?? null)
                      : shared.assignee_id,
                }),
              )
            : setData((current) =>
                updateTask(current, taskId, today, name, schedule),
              ),
      };
    }
  }
}
