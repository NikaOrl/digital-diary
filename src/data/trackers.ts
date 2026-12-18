import type { Diary } from '../../diary';

export const trackerPalettes = {
  forest: ['#C6D9A6', '#6D9A6A', '#285842', '#D4AA59', '#8F6541', '#657580'],
  twilight: ['#DFC8E7', '#A181BB', '#5D457A', '#F3B788', '#AA645B', '#506982'],
  ocean: ['#BBDDE3', '#69A8BC', '#315C85', '#76A884', '#E3B66B', '#886B9A'],
  dawn: ['#F6CB95', '#EF9B74', '#CF675A', '#A44D75', '#77466F', '#4D496E'],
  lavender: ['#ECE0F6', '#CDA6E6', '#A16BCB', '#7945A5', '#563075', '#38264C'],
  berry: ['#FACAD5', '#EE91B2', '#D6588A', '#A63268', '#77294D', '#4D2038'],
  amber: ['#F7DF9E', '#ECC05C', '#D99234', '#AF651E', '#855023', '#623A2B'],
  moss: ['#DEE5B0', '#B8C67B', '#8FAD53', '#6D8B42', '#506C3B', '#354F2F'],
  glacier: ['#D7EFF4', '#A0D5E4', '#70B8D7', '#418EC0', '#2D639F', '#223D73'],
  coral: ['#FBDDD0', '#F6AE98', '#EF856F', '#D45C56', '#AA4160', '#7F314D'],
  midnight: ['#D9DBF0', '#AFB9E0', '#7D8EC9', '#5267A7', '#384785', '#242C56'],
  terracotta: [
    '#F4D6BF',
    '#DFAF8C',
    '#C78863',
    '#A96245',
    '#844736',
    '#62362C',
  ],
  garden: ['#F1BDCB', '#CE7C9B', '#B9CA92', '#728F64', '#DBAD65', '#737FAD'],
  candy: ['#F7A9C3', '#FFD886', '#9EDAD1', '#9EBFFA', '#C2A3E5', '#F4AE86'],
  graphite: ['#E1E3E9', '#BCC1CD', '#989EAD', '#727B8E', '#525A6E', '#343A4A'],
} as const;

export type TrackerPalette = keyof typeof trackerPalettes;
export type TrackerOption = { id: string; title: string };
export type Tracker = {
  id: string;
  title: string;
  palette: TrackerPalette;
  options: TrackerOption[];
  entries: Record<string, string>;
};

export const startDayRatings = [1, 2, 3, 4, 5] as const;
export const startDayRatingLabels = { energy: 'Энергия', mood: 'Настроение' };

export type StartDayRating = keyof typeof startDayRatingLabels;

export function startDayTrackers(
  days: Diary['days'],
): (Tracker & { id: StartDayRating })[] {
  return (['mood', 'energy'] as const).map((field) => ({
    id: field,
    title: startDayRatingLabels[field],
    palette: field === 'mood' ? 'twilight' : 'forest',
    options: startDayRatings.map((rating) => ({
      id: String(rating),
      title: String(rating),
    })),
    entries: Object.fromEntries(
      Object.entries(days).flatMap(([day, values]) => {
        const rating = values[field];
        return rating === undefined ? [] : [[day, String(rating)]];
      }),
    ),
  }));
}

export function recordDayRating(
  diary: Diary,
  field: StartDayRating,
  day: string,
  rating: number,
): Diary {
  if (
    !startDayRatings.some((value) => value === rating) ||
    diary.days[day]?.[field] === rating
  )
    return diary;
  return {
    ...diary,
    days: { ...diary.days, [day]: { ...diary.days[day], [field]: rating } },
  };
}

export function recordPastRating(
  diary: Diary,
  field: StartDayRating,
  day: string,
  today: string,
  optionId?: string,
): Diary {
  if (day >= today) return diary;
  const rating = startDayRatings.find((value) => String(value) === optionId);
  if (optionId !== undefined && rating === undefined) return diary;
  const current = diary.days[day];
  if (current?.[field] === rating) return diary;

  const days = { ...diary.days };
  const dayEntry = { ...current };
  if (rating === undefined) delete dayEntry[field];
  else dayEntry[field] = rating;

  if (Object.values(dayEntry).some((value) => value !== undefined)) {
    days[day] = dayEntry;
  } else {
    delete days[day];
  }
  return { ...diary, days };
}

export function isTrackerPalette(value: unknown): value is TrackerPalette {
  return typeof value === 'string' && Object.hasOwn(trackerPalettes, value);
}

export function recordTracker(
  diary: Diary,
  trackerId: string,
  day: string,
  today: string,
  optionId?: string,
): Diary {
  if (day > today) return diary;
  const tracker = diary.trackers?.find((item) => item.id === trackerId);
  if (!tracker || tracker.entries[day] === optionId) return diary;
  if (optionId && !tracker.options.some((option) => option.id === optionId))
    return diary;

  const entries = { ...tracker.entries };
  if (optionId) entries[day] = optionId;
  else delete entries[day];

  return {
    ...diary,
    trackers: diary.trackers?.map((item) =>
      item.id === trackerId ? { ...item, entries } : item,
    ),
  };
}
