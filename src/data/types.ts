import type { Diary } from '../../diary';

export type UpdateDiary = (update: (current: Diary) => Diary) => void;
