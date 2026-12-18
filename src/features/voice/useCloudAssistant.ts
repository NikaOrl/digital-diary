import { useContext, useEffect, useState } from 'react';

import { Household } from '../../data/useHousehold';

export function useCloudAssistant(enabled: boolean) {
  const session = useContext(Household)?.session;
  const [status, setStatus] = useState<{ ownerId: string; error: string }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!session || !enabled) return;
    const controller = new AbortController();
    const update = (error: string) => {
      if (!controller.signal.aborted)
        setStatus({ ownerId: session.ownerId, error });
    };
    void session.assistant('status', undefined, controller.signal).then(
      () => update(''),
      (error: unknown) => update(cloudAssistantError(error)),
    );
    return () => controller.abort();
  }, [attempt, enabled, session]);

  const current = status?.ownerId === session?.ownerId ? status : undefined;
  return {
    session,
    connected: Boolean(session && current && !current.error),
    error: current?.error,
    retry: () => {
      setStatus(undefined);
      setAttempt((value) => value + 1);
    },
  };
}

export function cloudAssistantError(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  switch (code) {
    case 'task_change_rejected':
      return 'План или дело изменились. Проверь их и попробуй снова.';
    case 'write_permission':
      return 'Подключи Google Календарь заново с правом редактирования.';
    case 'calendar_read_only':
      return 'Не удалось найти календарь с правом записи. Проверь его название.';
    case 'not_configured':
      return 'Облачный помощник пока не подключён.';
    case 'forbidden':
      return 'Облачный помощник доступен участникам семьи после входа.';
    case 'quota':
      return 'На сегодня лимит помощника исчерпан. Попробуй завтра.';
    case 'provider_unavailable':
      return 'OpenAI сейчас не принимает запросы. Проверь баланс и ключ API.';
    case 'invalid_audio':
    case 'too_large':
      return 'Не удалось прочитать запись. Попробуй сделать её короче.';
    default:
      return 'Не удалось связаться с помощником. Попробуй ещё раз.';
  }
}
