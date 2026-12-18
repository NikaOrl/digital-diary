import { type Diary, habitsOn, toggleHabitDate } from '../../diary';
import type { AssistantAction } from '../../supabase/functions/_shared/diaryAssistantAction';
import { recordDayRating, type StartDayRating } from '../data/trackers';
import { addNeededItem, diaryLists } from './taskLists';

export type PrepareVoiceAction = (
  action: AssistantAction,
  requestId: string,
) => string | { description: string; apply: () => void | Promise<void> };

type VoiceChange = {
  description: string;
  update: (data: Diary) => Diary;
};

function key(title: string) {
  return title
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('ru');
}

function resolveHabit(diary: Diary, title: string, today: string) {
  const habits = habitsOn(diary, today).filter(
    (habit) => key(habit.title) === key(title),
  );
  return habits.length === 1 ? habits[0] : undefined;
}

export function prepareVoiceChange(
  diary: Diary,
  action: Exclude<AssistantAction['type'], 'create_task'>,
  targets: readonly string[],
  today: string,
  requestId: string,
): VoiceChange | string {
  const target = targets[0];
  switch (action) {
    case 'need_groceries': {
      const list = diaryLists(diary).find(
        (item) => item.id === 'groceries' && item.kind === 'shopping',
      );
      if (!list) return 'Список «Продукты» недоступен.';
      const products = targets.map((title, index) => ({
        id: `${requestId}-${index}`,
        listId: list.id,
        title,
        needed: true,
      }));
      return {
        description: `${list.title} · нужно купить: ${targets.join(', ')}`,
        update: (current) =>
          diaryLists(current).some(
            (item) => item.id === list.id && item.kind === 'shopping',
          )
            ? products.reduce(addNeededItem, current)
            : current,
      };
    }
    case 'complete_habit': {
      const habit = resolveHabit(diary, target, today);
      if (!habit)
        return 'Не удалось однозначно найти привычку. Назови её как в дневнике.';
      return {
        description: `Отметить привычку «${habit.title}» за сегодня`,
        update: (current) => {
          const active = habitsOn(current, today).find(
            (item) => item.id === habit.id,
          );
          return active && !active.dates.includes(today)
            ? toggleHabitDate(current, habit.id, today)
            : current;
        },
      };
    }
    case 'record_energy':
    case 'record_mood': {
      if (!/^[1-5]$/.test(target)) return 'Назови оценку от 1 до 5.';
      const field: StartDayRating =
        action === 'record_energy' ? 'energy' : 'mood';
      const value = Number(target);
      return {
        description: `${field === 'energy' ? 'Энергия' : 'Настроение'} на сегодня · ${value} из 5`,
        update: (current) => recordDayRating(current, field, today, value),
      };
    }
  }
}
