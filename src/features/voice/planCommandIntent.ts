import type { AssistantAction } from '../../../supabase/functions/_shared/diaryAssistantAction';

const removeVerb =
  /(?:^|[\s,.;])(?:убери(?:те)?|сними(?:те)?|исключи(?:те)?|удали(?:те)?)\s+/iu;
const addVerb =
  /(?:^|[\s,.;])(?:добавь(?:те)?|поставь(?:те)?|перенеси(?:те)?|внеси(?:те)?)\s+/iu;
const fromToday =
  /(?:^|\s+)из\s+(?:плана\s+на\s+сегодня|плана\s+сегодня|сегодняшн(?:его\s+(?:дня|плана)|их\s+дел)|плана\s+дня)(?=$|\s|[,.;!?])/iu;
const toToday =
  /(?:^|\s+)(?:в\s+план\s+на\s+сегодня|в\s+сегодняшн(?:ий\s+(?:день|план)|ие\s+дела)|на\s+сегодня)(?=$|\s|[,.;!?])/iu;

function titleOf(text: string) {
  return text
    .replace(
      /^(?:(?:пожалуйста|дело|задачу|вместо\s+(?:этого|него|неё|нее))[\s,:]+)+/iu,
      '',
    )
    .replace(/^[\s«"'„]+|[\s»"'“.,;!?]+$/gu, '')
    .trim();
}

function splitAt(text: string, marker: RegExp) {
  const match = marker.exec(text);
  if (!match) return;
  return {
    before: text.slice(0, match.index),
    after: text.slice(match.index + match[0].length),
  };
}

function targetOf(text: string, marker: RegExp) {
  const parts = splitAt(text, marker);
  if (!parts) return;
  return titleOf(parts.before) || titleOf(parts.after);
}

export function explicitPlanCommand(
  message: string,
): AssistantAction | undefined {
  const removed = splitAt(message, removeVerb);
  const added = splitAt(message, addVerb);
  if (removed && added) {
    const clause = splitAt(removed.after, addVerb)?.before;
    const source =
      clause && targetOf(clause.replace(/[,;]?\s+и\s*$/iu, ''), fromToday);
    const destination =
      targetOf(added.after, toToday) ||
      (/(?:^|\s)вместо\s+(?:этого|него|не[ёе])\s+/iu.test(added.after) &&
        titleOf(added.after));
    if (source && destination)
      return { type: 'replace_task_today', targets: [source, destination] };
    return;
  }
  if (removed) {
    const title = targetOf(removed.after, fromToday);
    if (title) return { type: 'remove_task_from_today', targets: [title] };
  }
  if (added) {
    const title = targetOf(added.after, toToday);
    if (title) return { type: 'add_task_to_today', targets: [title] };
  }
}

export function keepPlanIntent(
  message: string,
  actions: AssistantAction[],
): AssistantAction[] {
  const explicit = explicitPlanCommand(message);
  if (!explicit) return actions;
  // A grocery action or an unrelated third action makes this a compound request.
  if (
    actions.some(
      ({ type }) =>
        ![
          'create_task',
          'add_task_to_today',
          'remove_task_from_today',
          'replace_task_today',
        ].includes(type),
    )
  )
    return actions;
  // The parsed action can have a cleaner title. Keep it when it already expresses the correct intent.
  if (actions.length === 1 && actions[0].type === explicit.type) return actions;
  if (explicit.type === 'replace_task_today') {
    const remove = actions.find(
      ({ type }) => type === 'remove_task_from_today',
    );
    const add = actions.find(({ type }) => type === 'add_task_to_today');
    if (remove && add)
      return [
        { type: explicit.type, targets: [remove.targets[0], add.targets[0]] },
      ];
  }
  return [explicit];
}
