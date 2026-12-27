import type { AssistantAction } from '../../../supabase/functions/_shared/diaryAssistantAction';

export type AssistantTurn = { user: string; assistant: string };

const messageLimit = 4000;

export function replyToAssistant(
  message: string,
  previous?: AssistantTurn,
  pending: readonly AssistantAction[] = [],
): string {
  const text = message.trim();
  if (!previous || !text) return text.slice(0, messageLimit);
  const header =
    'Продолжи диалог. Если новое сообщение исправляет черновик, верни обновлённый список целиком. Сохрани пункты, которых уточнение не касается. Исключи то, что пользователь попросил не добавлять. Исключение из черновика не означает удаление из дневника.';
  const userLabel = '\nПредыдущая команда: ';
  const assistantLabel = '\nОтвет помощника: ';
  const pendingLabel = '\nПредложенные изменения, ещё не сохранены: ';
  const pendingText = pending
    .map((action) => {
      const { type, targets, quantities } = action;
      return type === 'create_task_draft'
        ? `${type}: ${JSON.stringify(action.taskDraft)}`
        : `${type}: ${targets.map((target, index) => (quantities?.[index] ? `${target} (${quantities[index]})` : target)).join(' · ')}`;
    })
    .join('\n')
    .slice(0, 1300);
  const draft = pendingText ? pendingLabel + pendingText : '';
  const replyLabel = '\nНовое уточнение: ';
  const remaining =
    messageLimit -
    header.length -
    userLabel.length -
    assistantLabel.length -
    replyLabel.length -
    draft.length;
  const followUp = text.slice(0, remaining - 400);
  const historyPerSide = Math.floor((remaining - followUp.length) / 2);
  return (
    header +
    userLabel +
    previous.user.slice(-historyPerSide) +
    assistantLabel +
    previous.assistant.slice(0, historyPerSide) +
    draft +
    replyLabel +
    followUp
  );
}
