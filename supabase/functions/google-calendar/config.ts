export const writeScope = 'https://www.googleapis.com/auth/calendar.events';
export const scopes = [
  writeScope,
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
];

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export function settings() {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const clientId = Deno.env.get('GOOGLE_CALENDAR_CLIENT_ID');
  const clientSecret = Deno.env.get('GOOGLE_CALENDAR_CLIENT_SECRET');
  const redirect = Deno.env.get('GOOGLE_CALENDAR_REDIRECT_URI');
  const encryptionKey = Deno.env.get('GOOGLE_CALENDAR_TOKEN_KEY');
  if (
    !url ||
    !serviceKey ||
    !clientId ||
    !clientSecret ||
    !redirect ||
    !encryptionKey
  ) {
    throw new HttpError(503, 'not_configured');
  }
  return { url, serviceKey, clientId, clientSecret, redirect, encryptionKey };
}

export type Settings = ReturnType<typeof settings>;

export function fetchWithTimeout(url: string | URL, init: RequestInit = {}) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(12000) });
}
