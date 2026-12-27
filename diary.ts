import {
  focusReference,
  focusReferenceForEntry,
  focusTaskIndex,
} from './src/data/focusReference';
import { isTrackerPalette, type Tracker } from './src/data/trackers';

export const dateKey = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

export const diaryDayStartHour = 6;

export function diaryDateKey(date = new Date()) {
  const civilDate = dateKey(date);
  return date.getHours() < diaryDayStartHour ? shift(civilDate, -1) : civilDate;
}

export function shift(date: string, days: number) {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return dateKey(value);
}

export type TaskCompletion =
  { kind: 'manual' } | { kind: 'focus'; minutes: number };

export const defaultDailyFocusMinutes = 60;
const legacyContentMinutes = 25;

export type PlanMode = 'manual' | 'deadline' | 'off';

export type DiaryList = {
  id: string;
  title: string;
  planMode: PlanMode;
  archivedOn?: string;
  startsOn?: string;
  deadline?: string;
};

export const recurrenceUnits = ['days', 'weeks', 'months', 'years'] as const;
type RecurrenceUnit = (typeof recurrenceUnits)[number];
export const maxRecurrenceInterval = 999;
export type RecurringTask = {
  id: string;
  description?: string;
  listId: string;
  title: string;
  interval: number;
  unit: RecurrenceUnit;
  assigneeId?: string;
  completedOn?: string;
};

export type ShoppingItem = {
  id: string;
  listId: string;
  title: string;
  quantity?: string;
  needed: boolean;
};

export type TaskSchedule =
  | { kind: 'date' | 'deadline'; date: string }
  | { kind: 'period'; startsOn: string; date?: string };

export function taskStartDate(schedule: TaskSchedule | undefined) {
  if (schedule?.kind === 'date') return schedule.date;
  if (schedule?.kind === 'period') return schedule.startsOn;
}

export function taskAvailableOn(
  schedule: TaskSchedule | undefined,
  day: string,
) {
  const startsOn = taskStartDate(schedule);
  return !startsOn || startsOn <= day;
}

export type Task = {
  id: string;
  description?: string;
  title: string;
  time: string;
  date: string;
  done: boolean;
  inPlan?: boolean;
  listId?: string;
  skipAutoPlanOn?: string;
  createdOn?: string;
  completedOn?: string;
  completion?: TaskCompletion;
  focusActive?: boolean;
  schedule?: TaskSchedule;
  transferredTo?: string;
  source?: {
    kind: 'gmail' | 'google-calendar' | 'content';
    externalId: string;
  };
};
export type Habit = {
  id: string;
  title: string;
  dates: string[];
  anchor?: string;
  icon?: HabitIcon;
  color?: string;
  createdOn?: string;
  archivedOn?: string;
};
export type Day = {
  planGenerated?: boolean;
  mainTaskId?: string;
  energy?: number;
  mood?: number;
  priority?: string;
  reflection?: string;
  word?: string;
  wins?: string[];
  closed?: boolean;
};
type Reward = {
  id: string;
  title: string;
  cost: number;
  redeemed: boolean;
};
export type Word = {
  id: string;
  term: string;
  translation: string;
  emoji: string;
};
const channels = ['Instagram', 'YouTube', 'Telegram'] as const;
type Channel = (typeof channels)[number];
type Publication = {
  id: string;
  title: string;
  channel: Channel;
  date: string;
  published: boolean;
};
type Idea = { id: string; title: string; link: string; notes: string };
export type HealthDay = {
  water?: number;
  meals?: string;
  sleep?: string;
  symptoms?: string;
  workout?: string;
  periodStart?: boolean;
};
export const habitIcons = [
  'sprout',
  'languages',
  'book',
  'walk',
  'moon',
  'heart',
  'star',
  'water',
  'workout',
  'stretch',
  'bike',
  'sun',
  'coffee',
  'food',
  'journal',
  'music',
  'focus',
  'home',
  'medication',
  'mindfulness',
] as const;
export type HabitIcon = (typeof habitIcons)[number];
export const contentChannels = [
  'Polarsteps',
  'Instagram',
  'Видео',
  'Телеграм',
] as const;
export type ContentChannel = (typeof contentChannels)[number];
export type Trip = {
  id: string;
  title: string;
  createdOn: string;
  tripDate?: string;
  notes: Partial<Record<ContentChannel, string>>;
};
type Workout = {
  id: string;
  title: string;
  date: string;
  time: string;
  minutes: number;
};
type WorkoutTimer = Omit<Workout, 'minutes'> & { startedAt: number };
export const focusLabels = {
  personal: 'Личное',
  dutch: 'Нидерландский',
  english: 'Английский',
  content: 'Контент',
  study: 'Учёба',
  blog: 'Блог',
} as const;
export type FocusCategory = keyof typeof focusLabels;
const focusCategories = Object.keys(focusLabels) as FocusCategory[];
export type StudyLanguage = 'dutch' | 'english';
type SeasonPlan = { goals: string[]; later: string };
type BingoCell = { title: string; done: boolean };

export type Diary = {
  version: 1;
  tasks: Task[];
  lists?: DiaryList[];
  listCatalog?: DiaryList[];
  shoppingItems?: ShoppingItem[];
  recurringTasks?: RecurringTask[];
  habits: Habit[];
  trackers?: Tracker[];
  restDays?: string[];
  days: Record<string, Day>;
  weekGoals?: Record<string, string>;
  seasonPlans?: Record<string, SeasonPlan>;
  monthlyBingo?: Record<string, BingoCell[]>;
  morningDays?: string[];
  rewards: Reward[];
  focus: Record<string, number>;
  focusLog?: {
    id: string;
    date: string;
    minutes: number;
    category: FocusCategory;
    taskId?: string;
    source?: 'timer' | 'manual';
  }[];
  timerTaskId?: string;
  timerDate?: string;
  trips?: Trip[];
  workouts?: Workout[];
  workoutTimer?: WorkoutTimer;
  languages?: Partial<Record<StudyLanguage, { words: Word[]; text: string }>>;
  timer: number | null;
  timerMinutes?: number;
  timerRemaining?: number;
  focusCategory?: FocusCategory;
  words?: Word[];
  languageText?: string;
  publications?: Publication[];
  ideas?: Idea[];
  health?: Record<string, HealthDay>;
};

export const id = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2);
export const initial: Diary = {
  version: 1,
  tasks: [],
  habits: [],
  days: {},
  rewards: [],
  focus: {},
  timer: null,
};

export function taskCompletion(task: Task): TaskCompletion {
  return (
    task.completion ??
    (task.source?.kind === 'content'
      ? { kind: 'focus', minutes: legacyContentMinutes }
      : { kind: 'manual' })
  );
}

export function dailyTaskCompletion(task: Task): TaskCompletion {
  const completion = taskCompletion(task);
  if (
    task.source?.kind === 'content' &&
    (completion.kind !== 'focus' ||
      completion.minutes === 20 ||
      completion.minutes === legacyContentMinutes)
  ) {
    return { kind: 'focus', minutes: defaultDailyFocusMinutes };
  }
  return completion;
}

export function taskTimerMinutes(data: Diary, taskId: string, day: string) {
  const tasks = focusTaskIndex(data.tasks);
  const reference = focusReference(taskId, tasks.get(taskId));
  return (data.focusLog ?? []).reduce(
    (total, entry) =>
      entry.date === day && focusReferenceForEntry(entry, tasks) === reference
        ? total + entry.minutes
        : total,
    0,
  );
}

export function taskDoneForDay(data: Diary, task: Task, day = task.date) {
  const completion = taskCompletion(task);
  // Older content records marked as done also served as the archived daily result.
  if (
    completion.kind === 'manual' ||
    (!task.completion && task.done && task.inPlan !== false)
  )
    return task.done;
  return (
    task.inPlan !== false &&
    task.date === day &&
    taskTimerMinutes(data, task.id, day) >= completion.minutes
  );
}

export function balance(data: Diary) {
  return data.tasks.filter((task) => taskDoneForDay(data, task)).length;
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const string = (value: unknown): value is string => typeof value === 'string';
const date = (value: unknown): value is string =>
  string(value) &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T12:00:00`)) &&
  shift(value, 0) === value;
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const rating = (value: unknown) =>
  value === undefined || (count(value) && value >= 1 && value <= 5);

function optionalList(
  value: unknown,
  item: (entry: Record<string, unknown>) => boolean,
) {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.every((entry) => record(entry) && string(entry.id) && item(entry)))
  );
}

function healthDay(value: unknown) {
  return (
    record(value) &&
    (value.water === undefined || count(value.water)) &&
    (value.periodStart === undefined ||
      typeof value.periodStart === 'boolean') &&
    ['meals', 'sleep', 'symptoms', 'workout'].every(
      (key) => value[key] === undefined || string(value[key]),
    )
  );
}

function monthRecords(value: unknown, test: (entry: unknown) => boolean) {
  return (
    value === undefined ||
    (record(value) &&
      Object.entries(value).every(
        ([key, entry]) => date(`${key}-01`) && test(entry),
      ))
  );
}

function normalizeWords(words: unknown) {
  if (!Array.isArray(words)) return words;
  return words.map((word: unknown) => {
    if (!record(word) || !Object.hasOwn(word, 'french')) return word;
    const { french, ...fields } = word;
    return { ...fields, term: fields.term ?? french };
  });
}

function normalizeFocusCategory(value: unknown) {
  return (
    focusCategories.find((category) => focusLabels[category] === value) ?? value
  );
}

function normalizeLegacyLists(value: Record<string, unknown>) {
  const catalog = Array.isArray(value.listCatalog)
    ? value.listCatalog
    : value.lists;
  if (!Array.isArray(catalog)) return;
  const legacy = catalog.filter(record);
  const timers = new Set(
    legacy.filter((list) => list.kind === 'timer').map((list) => list.id),
  );
  const recurring = new Set(
    legacy.filter((list) => list.kind === 'recurring').map((list) => list.id),
  );
  const remodel = legacy.some((list) => list.kind !== undefined);

  if (
    remodel &&
    (!Array.isArray(value.listCatalog) ||
      legacy.some((list) => list.id === 'inbox'))
  ) {
    for (const [entries, sources] of [
      [value.tasks, timers],
      [value.recurringTasks, recurring],
    ] as const) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (record(entry) && sources.has(entry.listId)) entry.listId = 'inbox';
      }
    }
    const usedLists = new Set(
      [value.tasks, value.recurringTasks, value.shoppingItems].flatMap(
        (entries) =>
          Array.isArray(entries)
            ? entries.filter(record).map((entry) => entry.listId)
            : [],
      ),
    );
    const retained = catalog.filter(
      (list: unknown) =>
        !record(list) ||
        usedLists.has(list.id) ||
        (!timers.has(list.id) && !recurring.has(list.id)),
    );
    if (Array.isArray(value.listCatalog)) value.listCatalog = retained;
    else value.lists = retained;
  }

  for (const entries of [value.listCatalog, value.lists]) {
    if (!Array.isArray(entries)) continue;
    for (const list of entries) {
      if (!record(list) || list.kind === undefined) continue;
      const title =
        typeof list.title === 'string'
          ? list.title.trim().toLocaleLowerCase('ru')
          : '';
      list.planMode =
        list.id === 'groceries' ||
        [
          'продукты',
          'рандомные товары',
          'рандомные товары и косметика',
          'косметика',
        ].includes(title)
          ? 'off'
          : 'manual';
      delete list.kind;
    }
  }
}

function normalizeSavedDiary(value: Record<string, unknown>) {
  normalizeLegacyLists(value);
  if (record(value.languages)) {
    for (const key of ['dutch', 'english'] as const) {
      const legacyKey = focusLabels[key];
      const legacy = value.languages[legacyKey];
      const current = value.languages[key];
      if (
        record(current) &&
        record(legacy) &&
        Array.isArray(current.words) &&
        Array.isArray(legacy.words)
      ) {
        const currentIds = new Set(
          current.words.filter(record).map((word) => word.id),
        );
        value.languages[key] = {
          ...current,
          words: [
            ...current.words,
            ...legacy.words.filter(
              (word) => !record(word) || !currentIds.has(word.id),
            ),
          ],
        };
      } else if (current === undefined && legacy !== undefined) {
        value.languages[key] = legacy;
      }
      delete value.languages[legacyKey];
      const entry = value.languages[key];
      if (record(entry)) entry.words = normalizeWords(entry.words);
    }
  }
  value.words = normalizeWords(value.words);
  value.focusCategory = normalizeFocusCategory(value.focusCategory);
  if (Array.isArray(value.focusLog)) {
    for (const entry of value.focusLog)
      if (record(entry))
        entry.category = normalizeFocusCategory(entry.category);
  }
}

const validSchedule = (schedule: unknown) =>
  schedule === undefined ||
  (record(schedule) &&
    (schedule.kind === 'period'
      ? date(schedule.startsOn) &&
        (schedule.date === undefined ||
          (date(schedule.date) && schedule.startsOn <= schedule.date))
      : date(schedule.date) &&
        (schedule.kind === 'date' || schedule.kind === 'deadline')));

const validDiaryList = (list: Record<string, unknown>) =>
  string(list.title) &&
  (list.planMode === undefined ||
    list.planMode === 'manual' ||
    list.planMode === 'deadline' ||
    list.planMode === 'off') &&
  (list.archivedOn === undefined || date(list.archivedOn)) &&
  (list.startsOn === undefined || date(list.startsOn)) &&
  (list.deadline === undefined || date(list.deadline));

export function decode(raw: string): Diary {
  const value: unknown = JSON.parse(raw);
  if (record(value)) normalizeSavedDiary(value);
  if (
    !record(value) ||
    value.version !== 1 ||
    !optionalList(
      value.trackers,
      (tracker) =>
        string(tracker.title) &&
        isTrackerPalette(tracker.palette) &&
        Array.isArray(tracker.options) &&
        tracker.options.length >= 1 &&
        tracker.options.length <= 6 &&
        optionalList(tracker.options, (option) => string(option.title)) &&
        record(tracker.entries) &&
        Object.entries(tracker.entries).every(
          ([day, optionId]) =>
            date(day) &&
            (tracker.options as { id: string }[]).some(
              (option) => option.id === optionId,
            ),
        ),
    ) ||
    !optionalList(value.lists, validDiaryList) ||
    !optionalList(value.listCatalog, validDiaryList) ||
    !optionalList(
      value.shoppingItems,
      (item) =>
        string(item.listId) &&
        string(item.title) &&
        (item.quantity === undefined || string(item.quantity)) &&
        typeof item.needed === 'boolean',
    ) ||
    !optionalList(
      value.recurringTasks,
      (task) =>
        string(task.listId) &&
        string(task.title) &&
        typeof task.interval === 'number' &&
        Number.isInteger(task.interval) &&
        task.interval >= 1 &&
        task.interval <= maxRecurrenceInterval &&
        recurrenceUnits.some((unit) => unit === task.unit) &&
        (task.assigneeId === undefined || string(task.assigneeId)) &&
        (task.completedOn === undefined || date(task.completedOn)),
    ) ||
    !Array.isArray(value.tasks) ||
    !value.tasks.every(
      (task) =>
        record(task) &&
        string(task.id) &&
        string(task.title) &&
        string(task.time) &&
        date(task.date) &&
        typeof task.done === 'boolean' &&
        (task.inPlan === undefined || typeof task.inPlan === 'boolean') &&
        (task.listId === undefined || string(task.listId)) &&
        (task.skipAutoPlanOn === undefined || date(task.skipAutoPlanOn)) &&
        (task.createdOn === undefined || date(task.createdOn)) &&
        (task.completedOn === undefined || date(task.completedOn)) &&
        (task.focusActive === undefined ||
          typeof task.focusActive === 'boolean') &&
        (task.completion === undefined ||
          (record(task.completion) &&
            (task.completion.kind === 'manual' ||
              (task.completion.kind === 'focus' &&
                count(task.completion.minutes) &&
                task.completion.minutes > 0)))) &&
        (task.transferredTo === undefined || string(task.transferredTo)) &&
        validSchedule(task.schedule) &&
        (task.source === undefined ||
          (record(task.source) &&
            string(task.source.externalId) &&
            (task.source.kind === 'gmail' ||
              task.source.kind === 'google-calendar' ||
              task.source.kind === 'content'))),
    ) ||
    !Array.isArray(value.habits) ||
    !value.habits.every(
      (habit) =>
        record(habit) &&
        string(habit.id) &&
        string(habit.title) &&
        Array.isArray(habit.dates) &&
        habit.dates.every(date) &&
        (habit.anchor === undefined || string(habit.anchor)) &&
        (habit.icon === undefined ||
          habitIcons.some((icon) => icon === habit.icon)) &&
        (habit.color === undefined ||
          (string(habit.color) && /^#[0-9a-f]{6}$/i.test(habit.color))) &&
        (habit.createdOn === undefined || date(habit.createdOn)) &&
        (habit.archivedOn === undefined || date(habit.archivedOn)),
    ) ||
    !Array.isArray(value.rewards) ||
    !value.rewards.every(
      (reward) =>
        record(reward) &&
        string(reward.id) &&
        string(reward.title) &&
        count(reward.cost) &&
        reward.cost > 0 &&
        typeof reward.redeemed === 'boolean',
    ) ||
    !record(value.days) ||
    !Object.entries(value.days).every(
      ([key, day]) =>
        date(key) &&
        record(day) &&
        rating(day.energy) &&
        rating(day.mood) &&
        (day.mainTaskId === undefined || string(day.mainTaskId)) &&
        (day.planGenerated === undefined ||
          typeof day.planGenerated === 'boolean') &&
        (day.priority === undefined || string(day.priority)) &&
        (day.reflection === undefined || string(day.reflection)) &&
        (day.word === undefined || string(day.word)) &&
        (day.wins === undefined ||
          (Array.isArray(day.wins) &&
            day.wins.length <= 3 &&
            day.wins.every(string))) &&
        (day.closed === undefined || typeof day.closed === 'boolean'),
    ) ||
    !monthRecords(
      value.seasonPlans,
      (entry) =>
        record(entry) &&
        Array.isArray(entry.goals) &&
        entry.goals.length <= 3 &&
        entry.goals.every(string) &&
        string(entry.later),
    ) ||
    !monthRecords(
      value.monthlyBingo,
      (entry) =>
        Array.isArray(entry) &&
        entry.length === 16 &&
        entry.every(
          (cell) =>
            record(cell) &&
            string(cell.title) &&
            typeof cell.done === 'boolean',
        ),
    ) ||
    (value.morningDays !== undefined &&
      (!Array.isArray(value.morningDays) || !value.morningDays.every(date))) ||
    (value.restDays !== undefined &&
      (!Array.isArray(value.restDays) || !value.restDays.every(date))) ||
    (value.weekGoals !== undefined &&
      (!record(value.weekGoals) ||
        !Object.entries(value.weekGoals).every(
          ([key, goal]) =>
            date(key) && startOfWeek(key) === key && string(goal),
        ))) ||
    (value.timerTaskId !== undefined && !string(value.timerTaskId)) ||
    (value.timerDate !== undefined && !date(value.timerDate)) ||
    !optionalList(
      value.trips,
      (trip) =>
        string(trip.title) &&
        date(trip.createdOn) &&
        (trip.tripDate === undefined || date(trip.tripDate)) &&
        record(trip.notes) &&
        Object.values(trip.notes).every(string),
    ) ||
    !optionalList(
      value.workouts,
      (item) =>
        string(item.title) &&
        date(item.date) &&
        clockTime(item.time) &&
        count(item.minutes) &&
        item.minutes > 0,
    ) ||
    (value.workoutTimer !== undefined &&
      (!record(value.workoutTimer) ||
        !string(value.workoutTimer.id) ||
        !string(value.workoutTimer.title) ||
        !date(value.workoutTimer.date) ||
        !clockTime(value.workoutTimer.time) ||
        !count(value.workoutTimer.startedAt))) ||
    !optionalList(
      value.focusLog,
      (item) =>
        date(item.date) &&
        count(item.minutes) &&
        item.minutes > 0 &&
        focusCategories.some((category) => category === item.category) &&
        (item.taskId === undefined || string(item.taskId)) &&
        (item.source === undefined ||
          item.source === 'manual' ||
          item.source === 'timer'),
    ) ||
    (value.languages !== undefined &&
      (!record(value.languages) ||
        !Object.entries(value.languages).every(
          ([key, item]) =>
            (key === 'dutch' || key === 'english') &&
            record(item) &&
            string(item.text) &&
            Array.isArray(item.words) &&
            optionalList(
              item.words,
              (word) =>
                string(word.term) &&
                string(word.translation) &&
                string(word.emoji),
            ),
        ))) ||
    !record(value.focus) ||
    !Object.entries(value.focus).every(
      ([key, minutes]) => date(key) && count(minutes),
    ) ||
    (value.timer !== null && !count(value.timer)) ||
    (value.timerRemaining !== undefined && !count(value.timerRemaining)) ||
    (value.focusCategory !== undefined &&
      !focusCategories.some((category) => category === value.focusCategory)) ||
    (value.timerMinutes !== undefined &&
      (!count(value.timerMinutes) || value.timerMinutes < 1)) ||
    (value.languageText !== undefined && !string(value.languageText)) ||
    !optionalList(
      value.words,
      (word) =>
        string(word.term) && string(word.translation) && string(word.emoji),
    ) ||
    !optionalList(
      value.publications,
      (item) =>
        string(item.title) &&
        date(item.date) &&
        channels.some((channel) => channel === item.channel) &&
        typeof item.published === 'boolean',
    ) ||
    !optionalList(
      value.ideas,
      (item) => string(item.title) && string(item.link) && string(item.notes),
    ) ||
    (value.health !== undefined &&
      (!record(value.health) ||
        !Object.entries(value.health).every(
          ([key, entry]) => date(key) && healthDay(entry),
        )))
  ) {
    throw new Error('Не удалось прочитать резервную копию дневника.');
  }
  const diary = value as Diary;
  if (diary.focusLog)
    diary.focusLog = dailyFocusEntries(diary.tasks, diary.focusLog);
  return diary;
}

export function startOfWeek(date: string) {
  const weekday = new Date(`${date}T12:00:00`).getDay();
  return shift(date, -((weekday + 6) % 7));
}

export function toggleHabitDate(
  diary: Diary,
  habitId: string,
  date: string,
): Diary {
  const habits = diary.habits.map((habit) => {
    if (habit.id !== habitId) return habit;
    const dates = habit.dates.includes(date)
      ? habit.dates.filter((marked) => marked !== date)
      : [...habit.dates, date];
    return { ...habit, dates };
  });
  return { ...diary, habits };
}

const pointPlural = new Intl.PluralRules('ru');

export function formatPoints(points: number) {
  const category = pointPlural.select(points);
  const unit =
    category === 'one' ? 'балл' : category === 'few' ? 'балла' : 'баллов';
  return `${points} ${unit}`;
}

export function saveItem<T extends { id: string }>(items: T[], item: T) {
  return items.some((existing) => existing.id === item.id)
    ? items.map((existing) => (existing.id === item.id ? item : existing))
    : [...items, item];
}

export function wordOfDay(
  words: readonly Word[],
  day: string,
): Word | undefined {
  if (!words.length) return;
  const dayNumber = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000);
  return words[((dayNumber % words.length) + words.length) % words.length];
}

export function clockTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function habitsOn(data: Diary, day: string) {
  return data.habits.filter(
    (h) =>
      (!h.createdOn || h.createdOn <= day) &&
      (!h.archivedOn || h.archivedOn > day),
  );
}

type FocusLogEntry = NonNullable<Diary['focusLog']>[number];

function dailyFocusEntries(tasks: Task[], entries: FocusLogEntry[]) {
  const index = focusTaskIndex(tasks);
  const totals = new Map<string, FocusLogEntry>();
  for (const entry of entries) {
    const reference = focusReferenceForEntry(entry, index);
    const key =
      entry.date +
      (reference ? `:task:${reference}` : `:category:${entry.category}`);
    const previous = totals.get(key);
    // Keep the latest request ID so retrying the last timer stop is a no-op.
    totals.set(key, {
      ...entry,
      taskId: reference,
      minutes: (previous?.minutes ?? 0) + entry.minutes,
    });
  }
  return [...totals.values()];
}

function focusDayTotal(data: Diary, day: string) {
  return (
    data.focus[day] ??
    (data.focusLog ?? []).reduce(
      (sum, item) => (item.date === day ? sum + item.minutes : sum),
      0,
    )
  );
}

export function logFocus(data: Diary, entry: FocusLogEntry): Diary {
  if (data.focusLog?.some((item) => item.id === entry.id)) return data;
  return {
    ...data,
    focusLog: dailyFocusEntries(data.tasks, [...(data.focusLog ?? []), entry]),
    focus: {
      ...data.focus,
      [entry.date]: focusDayTotal(data, entry.date) + entry.minutes,
    },
  };
}

export function changeFocusMinutes(
  data: Diary,
  entryId: string,
  minutes: number,
): Diary {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return data;
  return updateFocusEntryMinutes(data, entryId, minutes);
}

export function removeFocusEntry(data: Diary, entryId: string): Diary {
  return updateFocusEntryMinutes(data, entryId);
}

function updateFocusEntryMinutes(
  data: Diary,
  entryId: string,
  minutes?: number,
): Diary {
  const entry = data.focusLog?.find((item) => item.id === entryId);
  if (!entry || entry.minutes === minutes) return data;
  const total = focusDayTotal(data, entry.date);
  return {
    ...data,
    focusLog:
      minutes === undefined
        ? data.focusLog?.filter((item) => item.id !== entryId)
        : data.focusLog?.map((item) =>
            item.id === entryId ? { ...item, minutes } : item,
          ),
    focus: {
      ...data.focus,
      [entry.date]: Math.max(0, total + (minutes ?? 0) - entry.minutes),
    },
  };
}

export function isDiaryDate(value: string) {
  return date(value);
}
