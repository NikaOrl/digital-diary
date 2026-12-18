export const assistantActionTypes = [
  'create_task',
  'need_groceries',
  'complete_habit',
  'record_energy',
  'record_mood',
] as const;

export type AssistantAction = {
  type: (typeof assistantActionTypes)[number];
  targets: string[];
};

export type AssistantReply = { text: string; action?: AssistantAction };

export function parseAssistantAction(
  value: unknown,
): AssistantAction | undefined {
  if (!value || typeof value !== 'object') return;
  const { type, targets } = value as Partial<AssistantAction>;
  if (!type || !assistantActionTypes.includes(type) || !Array.isArray(targets))
    return;
  if (!targets.length || targets.length > (type === 'need_groceries' ? 12 : 1))
    return;
  if (
    targets.some(
      (item) =>
        typeof item !== 'string' || !item.trim() || item.trim().length > 250,
    )
  )
    return;
  return { type, targets: targets.map((item) => item.trim()) };
}
