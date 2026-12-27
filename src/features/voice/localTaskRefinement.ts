import {
  type AssistantReply,
  type AssistantTaskDraft,
  parseAssistantTaskDraft,
} from '../../../supabase/functions/_shared/diaryAssistantAction';
import { parseLocalTaskDraft } from '../../../supabase/functions/_shared/diaryAssistantLocalTask';

export function refineLocalTaskDraft(
  text: string,
  previous: AssistantTaskDraft,
  today: string,
): AssistantReply | undefined {
  const command = text
    .trim()
    .replace(/^нет[\s,.:]+/iu, '')
    .replace(/[.!?…]+$/u, '')
    .trim();
  const draft = { ...previous };
  const clear =
    /^(?:убери|очисти|удали|отмени)\s+(описание|дедлайн|дату|период|доступность|исполнителя)$/iu
      .exec(command)?.[1]
      ?.toLowerCase();
  const kind =
    /^(?:(?:сделай|измени тип на)\s+)?(обычное|по таймеру|повторяющееся)$/iu
      .exec(command)?.[1]
      ?.toLowerCase();
  if (clear === 'описание') delete draft.description;
  else if (clear === 'дедлайн') delete draft.deadline;
  else if (clear === 'дату') delete draft.date;
  else if (clear === 'доступность') delete draft.startsOn;
  else if (clear === 'исполнителя') draft.assigneeName = 'Без исполнителя';
  else if (clear === 'период') {
    delete draft.startsOn;
    delete draft.deadline;
  } else if (kind) {
    draft.kind =
      kind === 'обычное'
        ? 'manual'
        : kind === 'по таймеру'
          ? 'timer'
          : 'recurring';
    if (draft.kind !== 'manual') {
      delete draft.date;
      delete draft.startsOn;
      delete draft.deadline;
    }
    if (draft.kind !== 'timer') delete draft.focusMinutes;
    if (draft.kind !== 'recurring') {
      delete draft.recurrenceCount;
      delete draft.recurrenceUnit;
    }
  } else {
    const title = /^(?:название|назови|переименуй в)\s*[: ]\s*(.+)$/iu.exec(
      command,
    )?.[1];
    if (title) draft.title = title.replace(/^[«“"]|[»”"]$/gu, '');
    else {
      if (
        !/^(?:\S+ минут(?:а|ы|у)?|в список|описание|в описании|исполнитель|назначь|без исполнителя|доступно с|актуально с|начало с|с|дедлайн|до|на|через|повторять через|повторяй через)(?=$|[\s:])/iu.test(
          command,
        )
      )
        return;
      const kindLabel =
        previous.kind === 'timer'
          ? 'по таймеру'
          : previous.kind === 'recurring'
            ? 'повторяющееся'
            : 'обычное';
      const parsed = parseLocalTaskDraft(
        `Добавь ${kindLabel} дело «Черновик», ${command}`,
        today,
      );
      if (!parsed) return;
      if (parsed.action?.type !== 'create_task_draft') return parsed;
      const patch = parsed.action.taskDraft;
      if (patch.date) {
        delete draft.startsOn;
        delete draft.deadline;
      }
      if (patch.startsOn || patch.deadline) delete draft.date;
      Object.assign(draft, patch, { title: previous.title });
    }
  }
  const { action, clarification } = parseAssistantTaskDraft(draft, today);
  return action
    ? { text: 'Проверь обновлённый черновик.', action, actions: [action] }
    : { text: clarification, actions: [] };
}
