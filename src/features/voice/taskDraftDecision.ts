export function taskDraftDecision(
  text: string,
  hasDraft: boolean,
  isReady: boolean,
): 'save' | 'cancel' | undefined {
  if (!hasDraft) return;
  const command = text
    .toLowerCase()
    .trim()
    .replace(/[.!?…]+$/u, '')
    .trim();
  if (/^(?:отмена|отмени|не сохраняй)$/u.test(command)) return 'cancel';
  if (
    isReady &&
    /^(?:да[, ]+)?(?:сохрани|сохранить|подтверждаю)$/u.test(command)
  )
    return 'save';
}
