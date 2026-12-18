export const assistantActionTypes = [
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

export type AssistantAction = {
  type: (typeof assistantActionTypes)[number];
  targets: string[];
  quantities?: (string | null)[];
};

export type AssistantReply = {
  text: string;
  actions?: AssistantAction[];
  action?: AssistantAction;
};

export function parseAssistantAction(
  value: unknown,
): AssistantAction | undefined {
  if (!value || typeof value !== 'object') return;
  const { type, targets, quantities } = value as Partial<AssistantAction>;
  if (!type || !assistantActionTypes.includes(type) || !Array.isArray(targets))
    return;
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
      quantities && {
        quantities: quantities.map((value) => value?.trim() || null),
      }),
  };
}
