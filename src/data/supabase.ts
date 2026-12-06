import { decode, initial, type Diary } from '../../diary';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
export const cloudConfigured = Boolean(url && key);

type Credentials = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string };
};

export type Snapshot = { revision: number; data: Diary };
export type PendingChange = { id: string; data: Diary };

async function request<T>(path: string, body?: object, token?: string): Promise<T> {
  if (!url || !key) throw new Error('Облачное хранилище не настроено.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        apikey: key,
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Ошибка сервера (${response.status}).`);
    if (response.status === 204 || path === '/auth/v1/otp') return undefined as T;
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

export function sendCode(email: string) {
  return request<void>('/auth/v1/otp', { email, create_user: false });
}

export async function verifyCode(email: string, token: string) {
  let credentials = await request<Credentials>('/auth/v1/verify', { email, token, type: 'email' });
  let renewalAt = Date.now() + (credentials.expires_in - 60) * 1000;
  let refreshing: Promise<void> | undefined;

  async function accessToken() {
    if (Date.now() >= renewalAt) {
      refreshing ??= request<Credentials>('/auth/v1/token?grant_type=refresh_token', {
        refresh_token: credentials.refresh_token,
      }).then(next => {
        credentials = next;
        renewalAt = Date.now() + (next.expires_in - 60) * 1000;
      }).finally(() => { refreshing = undefined; });
      await refreshing;
    }
    return credentials.access_token;
  }

  return {
    ownerId: credentials.user.id,
    email: credentials.user.email,
    async load(): Promise<Snapshot> {
      const [row] = await request<{ diary: unknown; revision: number }[]>(
        '/rest/v1/diary_snapshots?select=diary,revision&limit=1', undefined, await accessToken(),
      );
      return row ? { revision: row.revision, data: decode(JSON.stringify(row.diary)) }
        : { revision: 0, data: initial };
    },
    async save(revision: number, change: PendingChange) {
      return request<boolean>('/rest/v1/rpc/save_diary', {
        expected_revision: revision, contents: change.data, change_key: change.id,
      }, await accessToken());
    },
  };
}

export type CloudSession = Awaited<ReturnType<typeof verifyCode>>;
