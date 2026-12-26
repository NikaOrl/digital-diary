import {
  decode,
  type Diary,
  initial,
  type RecurringTask,
  type Task,
} from '../../diary';
import type { HouseholdMember, HouseholdTask, PlanPriority } from './household';
import { webSessionStorage } from './webSessionStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
export const cloudConfigured = Boolean(url && key);
const savedSession = webSessionStorage(url);
const refreshPath = '/auth/v1/token?grant_type=refresh_token';

class AuthRequestError extends Error {
  constructor(
    status: number,
    readonly code: unknown,
  ) {
    super(`Ошибка восстановления сессии (${status}).`);
  }
}

type Credentials = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: { id: string; email: string };
};

export type Snapshot = { revision: number; data: Diary };
export type PendingChange = { id: string; data: Diary };

async function request<T>(
  path: string,
  body?: object,
  token?: string,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  if (!url || !key) throw new Error('Облачное хранилище не настроено.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url + path, {
      method,
      headers: {
        apikey: key,
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) {
      if (path === refreshPath) {
        const error = await response.json().catch(() => null);
        throw new AuthRequestError(
          response.status,
          error?.error_code ?? error?.code,
        );
      }
      if (path === '/auth/v1/otp') {
        const error = await response.json().catch(() => null);
        const code = error?.error_code ?? error?.code;
        if (code === 'email_address_not_authorized') {
          throw new Error(
            'Supabase разрешает отправлять коды только участникам команды проекта. Введи почту владельца проекта или настрой SMTP.',
          );
        }
        if (
          code === 'otp_disabled' ||
          code === 'signup_disabled' ||
          code === 'user_not_found'
        ) {
          throw new Error(
            'Проверь, есть ли эта почта в Supabase → Authentication → Users.',
          );
        }
        if (response.status === 429)
          throw new Error(
            'Supabase ограничил отправку кодов. Подожди перед повторной попыткой (429).',
          );
        const safeCode =
          typeof code === 'string' && /^[a-z_]+$/.test(code)
            ? ` · ${code}`
            : '';
        throw new Error(
          `Не удалось отправить код (Supabase ${response.status}${safeCode}).`,
        );
      }
      throw new Error(`Ошибка сервера (${response.status}).`);
    }
    if (response.status === 204 || path === '/auth/v1/otp')
      return undefined as T;
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

export function sendCode(email: string) {
  return request<void>('/auth/v1/otp', { email, create_user: false });
}

function startSession(credentials: Credentials) {
  const id = globalThis.crypto?.randomUUID?.() ?? String(Date.now());
  savedSession.write({ id, token: credentials.refresh_token });
  return createSession(credentials, id);
}

export async function verifyCode(email: string, token: string) {
  return startSession(
    await request<Credentials>('/auth/v1/verify', {
      email,
      token,
      type: 'email',
    }),
  );
}

export async function signInWithPassword(email: string, password: string) {
  return startSession(
    await request<Credentials>('/auth/v1/token?grant_type=password', {
      email,
      password,
    }),
  );
}

async function refreshSession(token: string, sessionId: string) {
  try {
    const credentials = await request<Credentials>(refreshPath, {
      refresh_token: token,
    });
    if (savedSession.read()?.token === token)
      savedSession.write({ id: sessionId, token: credentials.refresh_token });
    return credentials;
  } catch (error) {
    const expired =
      error instanceof AuthRequestError &&
      [
        'refresh_token_not_found',
        'refresh_token_already_used',
        'session_not_found',
        'session_expired',
        'invalid_grant',
      ].includes(String(error.code));
    if (!expired) throw error;
    if (savedSession.read()?.token === token) savedSession.clear();
    return null;
  }
}

let restoring: Promise<CloudSession | null> | undefined;

export function restoreCloudSession() {
  if (restoring) return restoring;
  restoring = savedSession
    .lock(async () => {
      const session = savedSession.read();
      if (!session) return null;
      const credentials = await refreshSession(session.token, session.id);
      if (!credentials || savedSession.read()?.id !== session.id) return null;
      return createSession(credentials, session.id);
    })
    .finally(() => {
      restoring = undefined;
    });
  return restoring;
}

export function clearCloudSession() {
  savedSession.clear();
}

function createSession(initialCredentials: Credentials, sessionId: string) {
  const persistent = savedSession.read()?.id === sessionId;
  let credentials = initialCredentials;
  let renewalAt = Date.now() + (credentials.expires_in - 60) * 1000;
  let refreshing: Promise<void> | undefined;

  async function accessToken() {
    if (persistent && savedSession.read()?.id !== sessionId)
      throw new Error('Сессия дневника истекла. Войди снова.');
    if (Date.now() >= renewalAt) {
      refreshing ??= savedSession
        .lock(() => {
          const stored = savedSession.read();
          if (persistent && stored?.id !== sessionId)
            return Promise.resolve(null);
          return refreshSession(
            stored?.token ?? credentials.refresh_token,
            sessionId,
          );
        })
        .then((next) => {
          if (!next) throw new Error('Сессия дневника истекла. Войди снова.');
          credentials = next;
          renewalAt = Date.now() + (next.expires_in - 60) * 1000;
        })
        .finally(() => {
          refreshing = undefined;
        });
      await refreshing;
    }
    return credentials.access_token;
  }

  return {
    async savePushSubscription(subscription: {
      endpoint: string;
      p256dh: string;
      auth: string;
    }) {
      await request<void>(
        '/rest/v1/rpc/save_diary_push_subscription',
        {
          push_endpoint: subscription.endpoint,
          push_p256dh: subscription.p256dh,
          push_auth: subscription.auth,
        },
        await accessToken(),
      );
    },
    async removePushSubscription(endpoint: string) {
      await request<void>(
        `/rest/v1/diary_push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`,
        undefined,
        await accessToken(),
        'DELETE',
      );
    },
    async assistant<T>(
      operation: 'status' | 'message' | 'transcribe',
      body?: FormData | Record<string, unknown>,
      signal?: AbortSignal,
    ): Promise<T> {
      const form = body instanceof FormData;
      const response = await fetch(
        `${url}/functions/v1/diary-assistant?operation=${operation}`,
        {
          method: 'POST',
          headers: {
            apikey: key!,
            Authorization: `Bearer ${await accessToken()}`,
            ...(!form && { 'Content-Type': 'application/json' }),
          },
          body: form ? body : JSON.stringify(body ?? {}),
          signal,
        },
      );
      if (response.status === 404) throw new Error('not_configured');
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          typeof result.error === 'string'
            ? result.error
            : 'assistant_unavailable',
        );
      return result as T;
    },
    async calendar<T>(body: object, signal?: AbortSignal): Promise<T> {
      const controller = new AbortController();
      const cancel = () => controller.abort();
      signal?.addEventListener('abort', cancel, { once: true });
      if (signal?.aborted) cancel();
      const timeout = setTimeout(cancel, 45000);
      try {
        const response = await fetch(`${url}/functions/v1/google-calendar`, {
          method: 'POST',
          headers: {
            apikey: key!,
            Authorization: `Bearer ${await accessToken()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (response.status === 404) throw new Error('not_configured');
        const result = await response.json();
        if (!response.ok)
          throw new Error(
            typeof result.error === 'string'
              ? result.error
              : 'calendar_unavailable',
          );
        return result as T;
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', cancel);
      }
    },
    async householdMembers() {
      return request<HouseholdMember[]>(
        '/rest/v1/diary_household_members?select=owner_id,display_name',
        undefined,
        await accessToken(),
      );
    },
    async assignedRecurringTasks(): Promise<
      (RecurringTask & { ownerId: string })[]
    > {
      const ownerId = credentials.user.id;
      const rows = await request<
        {
          owner_id: string;
          id: string;
          list_id: string;
          title: string;
          description: string | null;
          repeat_every: number;
          repeat_unit: RecurringTask['unit'];
          completed_on: string | null;
        }[]
      >(
        `/rest/v1/diary_recurring_tasks?select=owner_id,id,list_id,title,description,repeat_every,repeat_unit,completed_on&assignee_id=eq.${ownerId}&owner_id=neq.${ownerId}`,
        undefined,
        await accessToken(),
      );
      return rows.map((row) => ({
        ownerId: row.owner_id,
        id: row.id,
        listId: row.list_id,
        title: row.title,
        description: row.description ?? undefined,
        interval: row.repeat_every,
        unit: row.repeat_unit,
        completedOn: row.completed_on ?? undefined,
      }));
    },
    async checkAssignedRecurringTask(
      task: RecurringTask & { ownerId: string },
      completedOn?: string,
    ) {
      return request<boolean>(
        '/rest/v1/rpc/check_assigned_recurring_task',
        {
          task_owner: task.ownerId,
          task_id: task.id,
          previous_date: task.completedOn ?? null,
          completion_date: completedOn ?? null,
        },
        await accessToken(),
      );
    },
    async householdRecurringClaims(today: string) {
      return request<{ task_id: string; owner_id: string }[]>(
        '/rest/v1/rpc/diary_household_recurring_claims',
        { plan_day: today },
        await accessToken(),
      );
    },
    async householdTasks() {
      return request<HouseholdTask[]>(
        '/rest/v1/diary_household_tasks?select=*&order=created_at.asc',
        undefined,
        await accessToken(),
      );
    },
    async generateHouseholdPlan(
      today: string,
      capacity: number,
      privateTasks: PlanPriority[],
      mainId?: string,
    ) {
      return request<HouseholdTask[] | null>(
        '/rest/v1/rpc/generate_diary_household_plan',
        {
          plan_day: today,
          max_tasks: capacity,
          private_tasks: privateTasks,
          main_task: mainId ?? null,
        },
        await accessToken(),
      );
    },
    async saveHouseholdTask({
      id,
      title,
      schedule,
      assignee,
      listId,
      autoPlan,
      originalId,
      originalCreatedOn,
      focusMinutes,
      focusActive,
      description,
    }: {
      id?: string;
      title: string;
      schedule: Task['schedule'];
      assignee: string | null;
      listId: string;
      autoPlan: boolean;
      originalId?: string;
      originalCreatedOn?: string;
      focusMinutes?: number;
      focusActive?: boolean;
      description?: string;
    }) {
      return request<HouseholdTask>(
        '/rest/v1/rpc/save_diary_task',
        {
          task_id: id ?? null,
          task_title: title,
          due_kind:
            schedule?.kind === 'period'
              ? schedule.date
                ? 'deadline'
                : null
              : (schedule?.kind ?? null),
          due_date: schedule?.date ?? null,
          starts_on: schedule?.kind === 'period' ? schedule.startsOn : null,
          assignee,
          target_list: listId,
          auto_schedule: autoPlan,
          original_id: originalId ?? null,
          original_created_on: originalCreatedOn ?? null,
          timer_active: focusActive ?? null,
          ...(description === undefined
            ? {}
            : { task_description: description }),
          ...(focusMinutes === undefined
            ? {}
            : { focus_minutes_per_session: focusMinutes }),
        },
        await accessToken(),
      );
    },
    async replaceHouseholdPlanTask(
      removeId: string,
      addId: string,
      today: string,
    ) {
      return request<boolean>(
        '/rest/v1/rpc/replace_diary_household_plan_task',
        { remove_task_id: removeId, add_task_id: addId, plan_day: today },
        await accessToken(),
      );
    },
    async planHouseholdTask(id: string, today: string, add: boolean) {
      return request<boolean>(
        '/rest/v1/rpc/plan_diary_list_task',
        { task_id: id, plan_day: today, add_to_plan: add },
        await accessToken(),
      );
    },
    async moveHouseholdTask(id: string, sourceId: string, targetId: string) {
      return request<boolean>(
        '/rest/v1/rpc/move_diary_list_task',
        { task_id: id, source_list: sourceId, target_list: targetId },
        await accessToken(),
      );
    },
    async deleteHouseholdTask(id: string) {
      return request<boolean>(
        '/rest/v1/rpc/delete_diary_list_task',
        { task_id: id },
        await accessToken(),
      );
    },
    async finishHouseholdTask(taskId: string, today: string, done: boolean) {
      return request<boolean>(
        '/rest/v1/rpc/set_diary_list_task_completion',
        {
          task_id: taskId,
          completion_day: today,
          complete: done,
        },
        await accessToken(),
      );
    },
    ownerId: credentials.user.id,
    email: credentials.user.email,
    async load(): Promise<Snapshot> {
      const [row] = await request<{ diary: unknown; revision: number }[]>(
        '/rest/v1/diary_snapshots?select=diary,revision&limit=1',
        undefined,
        await accessToken(),
      );
      return row
        ? { revision: row.revision, data: decode(JSON.stringify(row.diary)) }
        : { revision: 0, data: initial };
    },
    async save(revision: number, change: PendingChange) {
      return request<boolean>(
        '/rest/v1/rpc/save_diary',
        {
          expected_revision: revision,
          contents: change.data,
          change_key: change.id,
        },
        await accessToken(),
      );
    },
  };
}

export type CloudSession = ReturnType<typeof createSession>;
