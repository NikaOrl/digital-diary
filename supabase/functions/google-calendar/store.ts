import { fetchWithTimeout, HttpError, type Settings } from './config.ts';

export type Connection = {
  encrypted_token: string;
  calendar_ids: string[] | null;
  connection_id: string;
};

export async function ownerFor(config: Settings, authorization: string | null) {
  if (!authorization?.startsWith('Bearer '))
    throw new HttpError(401, 'sign_in');
  const response = await fetchWithTimeout(`${config.url}/auth/v1/user`, {
    headers: { apikey: config.serviceKey, Authorization: authorization },
  });
  if (!response.ok)
    throw new HttpError(response.status >= 500 ? 502 : 401, 'sign_in');
  const user = (await response.json()) as { id?: string };
  if (!user.id) throw new HttpError(401, 'sign_in');
  return user.id;
}

export async function db<T>(
  config: Settings,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetchWithTimeout(`${config.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
  if (!response.ok) throw new HttpError(502, 'storage_error');
  if (response.status === 204 || response.headers.get('content-length') === '0')
    return undefined as T;
  const content = await response.text();
  return content ? JSON.parse(content) : (undefined as T);
}

export const connections = 'google_calendar_connections';
export const attempts = 'google_calendar_oauth';

export function ownerFilter(owner: string) {
  return `owner_id=eq.${encodeURIComponent(owner)}`;
}
