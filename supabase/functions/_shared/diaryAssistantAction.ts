// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- The Edge build accepts this import, the app typechecker does not.
// @ts-ignore: Deno requires the extension; the app's bundler also resolves it.
import { normalizeTaskDraftDate } from './diaryAssistantDate.ts';

export const assistantActionTypes = [
  'create_task_draft',
  'create_task',
  'need_groceries',
  'complete_habit',
  'record_energy',
  'record_mood',
  'complete_task',
  'reopen_task',
  'rename_task',
  'move_task',
  'assign_task',
  'add_task_to_today',
  'remove_task_from_today',
  'replace_task_today',
  'make_task_main',
  'buy_groceries',
  'rename_grocery',
  'move_grocery',
  'record_tracker',
  'clear_tracker',
  'uncheck_habit',
  'rename_list',
  'move_list_first',
  'delete_task',
  'delete_grocery',
  'schedule_task',
  'complete_recurring',
  'reopen_recurring',
  'start_timer',
  'pause_timer',
  'reset_timer',
  'create_list',
  'set_health',
  'add_word',
  'delete_word',
  'create_trip',
  'complete_content',
  'reopen_content',
  'add_habit',
  'rename_habit',
  'archive_habit',
  'log_focus',
  'create_calendar_event',
  'rename_calendar_event',
  'tag_calendar_event',
  'delete_list',
  'create_timer_task',
  'create_recurring',
  'change_recurrence',
  'create_tracker',
  'rename_tracker',
  'delete_tracker',
  'delete_focus',
] as const;

export type AssistantTaskDraft = {
  kind: 'manual' | 'timer' | 'recurring';
  title: string;
  description?: string;
  listName?: string;
  assigneeName?: string;
  date?: string;
  startsOn?: string;
  deadline?: string;
  focusMinutes?: number;
  recurrenceCount?: number;
  recurrenceUnit?: 'days' | 'weeks' | 'months' | 'years';
};

export type AssistantTaskDraftAction = {
  type: 'create_task_draft';
  targets: [];
  quantities?: never;
  taskDraft: AssistantTaskDraft;
};

export type AssistantAction =
  | AssistantTaskDraftAction
  | {
      type: Exclude<(typeof assistantActionTypes)[number], 'create_task_draft'>;
      targets: string[];
      quantities?: (string | null)[];
    };

export type AssistantReply = {
  text: string;
  actions?: AssistantAction[];
  action?: AssistantAction;
};

type TaskDraftResult =
  | { action: AssistantTaskDraftAction; clarification?: never }
  | { action?: never; clarification: string };

function present(value: unknown) {
  return value !== null && value !== undefined;
}

export function parseAssistantTaskDraft(
  value: unknown,
  today?: string,
): TaskDraftResult {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { clarification: 'Уточни тип и название нового дела.' };
  const raw = value as Record<string, unknown>;
  const { kind } = raw;
  if (kind !== 'manual' && kind !== 'timer' && kind !== 'recurring')
    return {
      clarification: 'Уточни тип дела: обычное, по таймеру или повторяющееся.',
    };
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title || title.length > 250)
    return { clarification: 'Назови новое дело (до 250 символов).' };
  const taskDraft: AssistantTaskDraft = { kind, title };
  for (const [field, label, max] of [
    ['description', 'описание', 4000],
    ['listName', 'название списка', 250],
    ['assigneeName', 'имя исполнителя', 250],
  ] as const) {
    const text = raw[field];
    if (!present(text)) continue;
    if (typeof text !== 'string' || !text.trim() || text.trim().length > max)
      return { clarification: `Уточни ${label} (до ${max} символов).` };
    taskDraft[field] = text.trim();
  }
  for (const [field, label] of [
    ['date', 'дату выполнения'],
    ['startsOn', 'дату начала'],
    ['deadline', 'дедлайн'],
  ] as const) {
    const text = raw[field];
    if (!present(text)) continue;
    if (kind !== 'manual')
      return {
        clarification:
          'Даты доступны только для обычных дел. Выбери обычное дело или убери даты.',
      };
    const date =
      typeof text === 'string' && normalizeTaskDraftDate(text, field, today);
    if (!date)
      return {
        clarification: `Уточни ${label}, например «5 февраля» или «завтра».`,
      };
    taskDraft[field] = date;
  }
  if (taskDraft.date && (taskDraft.startsOn || taskDraft.deadline))
    return {
      clarification:
        'Выбери фиксированную дату или период с началом и/или дедлайном.',
    };
  const { focusMinutes, recurrenceCount, recurrenceUnit } = raw;
  if (present(focusMinutes)) {
    if (kind !== 'timer')
      return {
        clarification: 'Минуты за подход доступны только для дела по таймеру.',
      };
    if (
      typeof focusMinutes !== 'number' ||
      !Number.isInteger(focusMinutes) ||
      focusMinutes < 1 ||
      focusMinutes > 1440
    )
      return {
        clarification: 'Укажи целое число минут за подход от 1 до 1440.',
      };
    taskDraft.focusMinutes = focusMinutes;
  }
  if (present(recurrenceCount) || present(recurrenceUnit)) {
    if (kind !== 'recurring')
      return {
        clarification:
          'Интервал после выполнения доступен только для повторяющегося дела.',
      };
    if (
      typeof recurrenceCount !== 'number' ||
      !Number.isInteger(recurrenceCount) ||
      recurrenceCount < 1 ||
      recurrenceCount > 999
    )
      return {
        clarification: 'Укажи целое число для интервала повтора от 1 до 999.',
      };
    if (
      recurrenceUnit !== 'days' &&
      recurrenceUnit !== 'weeks' &&
      recurrenceUnit !== 'months' &&
      recurrenceUnit !== 'years'
    )
      return {
        clarification: 'Укажи единицу интервала: дни, недели, месяцы или годы.',
      };
    taskDraft.recurrenceCount = recurrenceCount;
    taskDraft.recurrenceUnit = recurrenceUnit;
  }
  return { action: { type: 'create_task_draft', targets: [], taskDraft } };
}

export function parseAssistantAction(
  value: unknown,
  today?: string,
): AssistantAction | undefined {
  if (!value || typeof value !== 'object') return;
  const { type, targets, quantities, taskDraft } = value as {
    type?: AssistantAction['type'];
    targets?: unknown;
    quantities?: unknown;
    taskDraft?: unknown;
  };
  if (!type || !assistantActionTypes.includes(type) || !Array.isArray(targets))
    return;
  if (type === 'create_task_draft') {
    if (targets.length || present(quantities)) return;
    return parseAssistantTaskDraft(taskDraft, today).action;
  }
  const counts: Partial<Record<AssistantAction['type'], number>> = {
    rename_task: 2,
    move_task: 2,
    replace_task_today: 2,
    assign_task: 2,
    rename_grocery: 2,
    move_grocery: 2,
    record_tracker: 2,
    rename_list: 2,
    schedule_task: 3,
    create_list: 2,
    set_health: 2,
    add_word: 3,
    delete_word: 2,
    create_trip: 2,
    rename_habit: 2,
    log_focus: 2,
    create_calendar_event: 5,
    rename_calendar_event: 2,
    tag_calendar_event: 2,
    create_timer_task: 3,
    create_recurring: 4,
    change_recurrence: 3,
    rename_tracker: 2,
    delete_focus: 3,
  };
  if (['need_groceries', 'buy_groceries'].includes(type)) {
    if (!targets.length || targets.length > 12) return;
  } else if (type === 'create_tracker') {
    if (targets.length < 3 || targets.length > 8) return;
  } else if (['pause_timer', 'reset_timer'].includes(type)) {
    if (targets.length) return;
  } else if (targets.length !== (counts[type] ?? 1)) return;
  if (
    targets.some(
      (item) =>
        typeof item !== 'string' || !item.trim() || item.trim().length > 250,
    )
  )
    return;
  if (
    type === 'need_groceries' &&
    quantities !== null &&
    quantities !== undefined &&
    (!Array.isArray(quantities) ||
      quantities.length !== targets.length ||
      quantities.some(
        (value) =>
          value !== null && (typeof value !== 'string' || value.length > 250),
      ))
  )
    return;
  return {
    type,
    targets: targets.map((item) => item.trim()),
    ...(type === 'need_groceries' &&
      Array.isArray(quantities) && {
        quantities: quantities.map((value) => value?.trim() || null),
      }),
  };
}
