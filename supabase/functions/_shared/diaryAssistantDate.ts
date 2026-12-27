export type TaskDateField = 'date' | 'startsOn' | 'deadline';

const months = [
  'январь января январе',
  'февраль февраля феврале',
  'март марта марте',
  'апрель апреля апреле',
  'май мая мае',
  'июнь июня июне',
  'июль июля июле',
  'август августа августе',
  'сентябрь сентября сентябре',
  'октябрь октября октябре',
  'ноябрь ноября ноябре',
  'декабрь декабря декабре',
].map((forms) => forms.split(' '));

const dayOffsets = new Map([
  ['вчера', -1],
  ['сегодня', 0],
  ['завтра', 1],
  ['послезавтра', 2],
]);

export const taskDateStart = String.raw`(?:\d|(?:${[...months.flat(), ...dayOffsets.keys(), 'через', 'конца'].join('|')})(?![а-яё]))`;

const intervalUnits = new Map<string, 'days' | 'weeks' | 'months' | 'years'>([
  ['день', 'days'],
  ['дня', 'days'],
  ['дней', 'days'],
  ['сутки', 'days'],
  ['суток', 'days'],
  ['неделю', 'weeks'],
  ['недели', 'weeks'],
  ['недель', 'weeks'],
  ['месяц', 'months'],
  ['месяца', 'months'],
  ['месяцев', 'months'],
  ['год', 'years'],
  ['года', 'years'],
  ['лет', 'years'],
]);

const spokenCounts = new Map([
  ['ноль', 0],
  ['один', 1],
  ['одна', 1],
  ['одну', 1],
  ['два', 2],
  ['две', 2],
  ['три', 3],
  ['четыре', 4],
  ['пять', 5],
  ['шесть', 6],
  ['семь', 7],
  ['восемь', 8],
  ['девять', 9],
  ['десять', 10],
]);

export function parseSpokenCount(text: string) {
  return /^\d+$/.test(text)
    ? Number(text)
    : (spokenCounts.get(text.toLowerCase()) ?? NaN);
}

export function parseSpokenInterval(text: string) {
  const parts = /^(?:(\S+) )?([а-яё]+)$/iu.exec(text);
  if (!parts) return;
  const unit = intervalUnits.get(parts[2].toLowerCase());
  if (unit) return { count: parts[1] ? parseSpokenCount(parts[1]) : 1, unit };
}

function monthNumber(word: string) {
  return months.findIndex((forms) => forms.includes(word)) + 1;
}

function calendarDate(year: number, month: number, day: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function isoDate(year: number, month: number, day: number) {
  if (year < 1 || year > 9999) return;
  const date = calendarDate(year, month, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return;
  return date.toISOString().slice(0, 10);
}

export function isDiaryDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const [year, month, day] = value.split('-').map(Number);
  return isoDate(year, month, day) === value;
}

function dateString(date: Date) {
  return isoDate(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
  );
}

function resolveRelative(value: string, today: string) {
  const [year, month, day] = today.split('-').map(Number);
  const offset = dayOffsets.get(value);
  if (offset !== undefined)
    return dateString(calendarDate(year, month, day + offset));
  if (!value.startsWith('через ')) return;
  const interval = parseSpokenInterval(value.slice('через '.length));
  if (
    !interval ||
    !Number.isSafeInteger(interval.count) ||
    interval.count > 9999
  )
    return;
  const { count, unit } = interval;
  if (unit === 'weeks')
    return dateString(calendarDate(year, month, day + 7 * count));
  if (unit === 'days')
    return dateString(calendarDate(year, month, day + count));
  const targetMonth = unit === 'months' ? month + count : month + 12 * count;
  const lastDay = calendarDate(year, targetMonth + 1, 0).getUTCDate();
  return dateString(calendarDate(year, targetMonth, Math.min(day, lastDay)));
}

/** Resolve a spoken date against the same local calendar day the diary uses. */
export function normalizeTaskDraftDate(
  raw: string,
  field: TaskDateField,
  today?: string,
): string | undefined {
  const source = raw
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
  const before = /^(?:дедлайн )?до /.test(source);
  const end = /^(?:дедлайн )?(?:до )?конца /.test(source);
  const value = source.replace(/^(?:дедлайн )?(?:до |с |на )?(?:конца )?/, '');
  if (isDiaryDate(value) && !end) return value;
  const year = isDiaryDate(today) ? Number(today.slice(0, 4)) : undefined;
  if (!end) {
    const dotted = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(value);
    if (dotted)
      return isoDate(
        dotted[3] ? Number(dotted[3]) : (year ?? 0),
        Number(dotted[2]),
        Number(dotted[1]),
      );
    const named =
      /^(\d{1,2})(?:-го|-е)? ([а-я]+)(?: (\d{4})(?: г\.?| года)?)?$/.exec(
        value,
      );
    if (named)
      return isoDate(
        named[3] ? Number(named[3]) : (year ?? 0),
        monthNumber(named[2]),
        Number(named[1]),
      );
    if (isDiaryDate(today)) {
      const relative = resolveRelative(value, today);
      if (relative) return relative;
    }
  }
  const monthOnly = /^([а-я]+)(?: (\d{4})(?: г\.?| года)?)?$/.exec(value);
  if (!monthOnly || field === 'date') return;
  const month = monthNumber(monthOnly[1]);
  const explicitYear = monthOnly[2] ? Number(monthOnly[2]) : year;
  if (!month || !explicitYear) return;
  if (field === 'startsOn' && !before && !end)
    return isoDate(explicitYear, month, 1);
  if (field === 'deadline')
    return dateString(calendarDate(explicitYear, month + (end ? 1 : 0), 0));
}
