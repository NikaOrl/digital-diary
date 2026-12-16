import type { Diary } from '../../diary';

export const trackerPalettes = {
  forest: ['#C6D9A6', '#6D9A6A', '#285842', '#D4AA59', '#8F6541', '#657580'],
  twilight: ['#DFC8E7', '#A181BB', '#5D457A', '#F3B788', '#AA645B', '#506982'],
  ocean: ['#BBDDE3', '#69A8BC', '#315C85', '#76A884', '#E3B66B', '#886B9A'],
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

export function startDayTrackers(days: Diary['days']): Tracker[] {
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
