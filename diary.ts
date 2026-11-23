export const dateKey = (date = new Date()) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

export function shift(date: string, days: number) {
  const value = new Date(date + 'T12:00:00');
  value.setDate(value.getDate() + days);
  return dateKey(value);
}

export type Task = { id: string; title: string; time: string; date: string; done: boolean; source?: { kind: "gmail" | "google-calendar"; externalId: string } };
export type Habit = { id: string; title: string; dates: string[] };
export type Day = { energy?: number; mood?: number; priority?: string; reflection?: string; closed?: boolean };
export type Reward = { id: string; title: string; cost: number; redeemed: boolean };
export type Diary = {
  version: 1;
  tasks: Task[];
  habits: Habit[];
  days: Record<string, Day>;
  rewards: Reward[];
  focus: Record<string, number>;
  timer: number | null;
};

export const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
export const initial: Diary = { version: 1, tasks: [], habits: [], days: {}, rewards: [], focus: {}, timer: null };
export function streak(dates: string[], today: string) {
  let day = dates.includes(today) ? today : shift(today, -1);
  let total = 0;
  const logged = new Set(dates);
  while (logged.has(day)) {
    total++;
    day = shift(day, -1);
  }
  return total;
}

export function balance(data: Diary) {
  return data.tasks.filter(task => task.done).length
    + 5 * Object.values(data.days).filter(day => day.closed).length
    - data.rewards.reduce((sum, reward) => sum + (reward.redeemed ? reward.cost : 0), 0);
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const string = (value: unknown): value is string => typeof value === 'string';
const date = (value: unknown) => string(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value + 'T12:00:00')) && shift(value, 0) === value;
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const rating = (value: unknown) => value === undefined || (count(value) && value >= 1 && value <= 5);

export function decode(raw: string): Diary {
  const value: unknown = JSON.parse(raw);
  if (!record(value) || value.version !== 1 ||
    !Array.isArray(value.tasks) || !value.tasks.every(task => record(task) && string(task.id) &&
      string(task.title) && string(task.time) && date(task.date) && typeof task.done === 'boolean' &&
      (task.source === undefined || (record(task.source) && string(task.source.externalId) &&
        (task.source.kind === 'gmail' || task.source.kind === 'google-calendar')))) ||
    !Array.isArray(value.habits) || !value.habits.every(habit => record(habit) && string(habit.id) &&
      string(habit.title) && Array.isArray(habit.dates) && habit.dates.every(date)) ||
    !Array.isArray(value.rewards) || !value.rewards.every(reward => record(reward) && string(reward.id) &&
      string(reward.title) && count(reward.cost) && reward.cost > 0 && typeof reward.redeemed === 'boolean') ||
    !record(value.days) || !Object.entries(value.days).every(([key, day]) => date(key) && record(day) &&
      rating(day.energy) && rating(day.mood) && (day.priority === undefined || string(day.priority)) &&
      (day.reflection === undefined || string(day.reflection)) &&
      (day.closed === undefined || typeof day.closed === 'boolean')) ||
    !record(value.focus) || !Object.entries(value.focus).every(([key, minutes]) => date(key) && count(minutes)) ||
    (value.timer !== null && !count(value.timer))) {
    throw new Error('Не удалось прочитать резервную копию дневника.');
  }
  return value as Diary;
}
