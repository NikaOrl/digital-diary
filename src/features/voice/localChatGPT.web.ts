export type LocalSession = {
  status: 'disconnected' | 'connecting' | 'connected' | 'reauth_required';
  sharing: boolean;
};

export function supportsLocalChatGPT() {
  return (
    typeof window !== 'undefined' &&
    window.location.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
    window.location.port === '8081'
  );
}

async function request<T>(
  path: string,
  options: { body?: object; signal?: AbortSignal } = {},
): Promise<T> {
  const result = await fetch(`http://127.0.0.1:8788/${path}`, {
    cache: 'no-store',
    ...(options.body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options.body),
    }),
    signal: options.signal,
  });
  const body = await result.json();
  if (!result.ok) throw new Error(body.error);
  return body as T;
}

export const readLocalSession = (signal: AbortSignal) =>
  request<LocalSession>('session', { signal });

export const connectLocal = () =>
  request<LocalSession>('connect', { body: {} });

export const cancelLocalConnection = () =>
  request<unknown>('cancel-connect', { body: {} });

export const disconnectLocal = () =>
  request<LocalSession>('disconnect', { body: {} });

export const sendLocalMessage = (message: string, context?: string) =>
  request<{ text: string; action?: { type: 'create_task'; title: string } }>(
    'message',
    { body: { message, context } },
  );

export function localChatError(error: unknown) {
  if (error instanceof TypeError) {
    return 'Локальный сервис недоступен. Запусти npm run chatgpt:local.';
  }
  const code = error instanceof Error ? error.message : '';
  if (code === 'cancelled') return '';
  if (code === 'sign_in') return 'Подключи свой аккаунт ChatGPT заново.';
  if (code === 'no_models')
    return 'Для этого аккаунта пока нет доступной модели.';
  if (code === 'subscription_sharing_user_not_eligible') {
    return 'OpenAI не разрешил использовать план этого аккаунта в приложении.';
  }
  return 'Не удалось выполнить запрос к ChatGPT. Проверь подключение и попробуй снова.';
}
