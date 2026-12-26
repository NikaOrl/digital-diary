import { type Diary, habitsOn, toggleHabitDate } from '../../diary';
import type { AssistantAction } from '../../supabase/functions/_shared/diaryAssistantAction';
import {
  recordDayRating,
  recordTracker,
  type StartDayRating,
} from '../data/trackers';
import { markRecurringPlanTask, recurringPlacementId } from './recurringPlan';
import {
  applyShoppingRequest,
  diaryLists,
  findShoppingItem,
  isShoppingList,
  listMoveTargets,
  matchShoppingRequest,
  moveDiaryListFirst,
  moveListItem,
  renameShoppingItem,
  saveDiaryList,
} from './taskLists';

export type PrepareVoiceAction = (
  action: AssistantAction,
  requestId: string,
) => string | { description: string; apply: () => void | Promise<void> };

export type VoiceChange = {
  description: string;
  update: (data: Diary) => Diary;
};

function key(title: string) {
  return title
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('ru')
    .replaceAll('ё', 'е');
}

export function uniqueVoiceMatch<Item extends { title: string }>(
  items: readonly Item[],
  title: string,
) {
  const name = key(title);
  const exact = items.filter((item) => key(item.title) === name);
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  if (name.length < 5) return;
  const partial = items.filter((item) => key(item.title).includes(name));
  return partial.length === 1 ? partial[0] : undefined;
}

export function prepareVoiceChange(
  diary: Diary,
  action: AssistantAction['type'],
  targets: readonly string[],
  today: string,
  requestId: string,
  quantities?: AssistantAction['quantities'],
): VoiceChange | string | undefined {
  const [target, argument] = targets;
  switch (action) {
    case 'need_groceries': {
      const list = diaryLists(diary).find((item) => item.id === 'groceries');
      if (!list) return 'Список «Продукты» недоступен.';
      const products = targets.map((title, index) => ({
        id: `${requestId}-${index}`,
        listId: list.id,
        title: title[0].toLocaleUpperCase('ru') + title.slice(1),
        quantity: quantities?.[index] ?? undefined,
        needed: true,
      }));
      const matches = products.map((product) =>
        matchShoppingRequest(diary.shoppingItems ?? [], product),
      );
      if (matches.some((match) => match.ambiguous))
        return 'В списке есть несколько вариантов этого товара. Уточни, какую позицию обновить.';
      const labels = products.map((product, index) => {
        const { item, product: next } = matches[index];
        const quantity = next.quantity ? ` · ${next.quantity}` : '';
        return `${item ? next.title : product.title}${quantity}`;
      });
      return {
        description: `${list.title} · нужно купить: ${labels.join(', ')}`,
        update: (current) =>
          diaryLists(current).some((item) => item.id === list.id)
            ? products.reduce(applyShoppingRequest, current)
            : current,
      };
    }
    case 'buy_groceries': {
      const products = targets.map((title) =>
        uniqueVoiceMatch(
          (diary.shoppingItems ?? []).filter(
            (item) => item.listId === 'groceries',
          ),
          title,
        ),
      );
      if (products.some((item) => !item))
        return 'Уточни названия продуктов как в списке.';
      const ids = new Set(products.map((item) => item?.id));
      return {
        description: `Отметить купленными: ${products.map((item) => item?.title).join(', ')}`,
        update: (current) => ({
          ...current,
          shoppingItems: current.shoppingItems?.map((item) =>
            ids.has(item.id) && item.listId === 'groceries'
              ? { ...item, needed: false }
              : item,
          ),
        }),
      };
    }
    case 'rename_grocery':
    case 'move_grocery':
    case 'delete_grocery': {
      const item = uniqueVoiceMatch(diary.shoppingItems ?? [], target);
      if (!item) return 'Уточни название покупки как в списке.';
      if (action === 'delete_grocery')
        return {
          description: `Удалить покупку «${item.title}»`,
          update: (current) => ({
            ...current,
            shoppingItems: current.shoppingItems?.filter(
              (entry) => entry.id !== item.id,
            ),
          }),
        };
      if (action === 'rename_grocery') {
        if (
          findShoppingItem(
            diary.shoppingItems ?? [],
            { ...item, title: argument },
            item.id,
          )
        )
          return 'В этом списке уже есть покупка с таким названием.';
        return {
          description: `Переименовать «${item.title}» → «${argument}»`,
          update: (current) => renameShoppingItem(current, item, argument),
        };
      }
      const source = diaryLists(diary).find((list) => list.id === item.listId);
      const destination =
        source &&
        uniqueVoiceMatch(
          listMoveTargets(diary, source).filter((list) =>
            isShoppingList(diary, list),
          ),
          argument,
        );
      if (!source || !destination)
        return 'Укажи название другого списка покупок.';
      if (
        findShoppingItem(diary.shoppingItems ?? [], {
          ...item,
          listId: destination.id,
        })
      )
        return 'В выбранном списке уже есть такая покупка.';
      return {
        description: `Перенести «${item.title}» → ${destination.title}`,
        update: (current) =>
          moveListItem(current, item.id, source, destination.id),
      };
    }
    case 'rename_list':
    case 'move_list_first': {
      const list = uniqueVoiceMatch(diaryLists(diary), target);
      if (!list) return 'Уточни название списка.';
      return action === 'rename_list'
        ? {
            description: `Переименовать список «${list.title}» → «${argument}»`,
            update: (current) => {
              const latest = diaryLists(current).find(
                (entry) => entry.id === list.id,
              );
              return latest
                ? saveDiaryList(current, { ...latest, title: argument })
                : current;
            },
          }
        : {
            description: `Поставить список «${list.title}» первым`,
            update: (current) => moveDiaryListFirst(current, list.id),
          };
    }
    case 'record_tracker':
    case 'clear_tracker': {
      const tracker = uniqueVoiceMatch(diary.trackers ?? [], target);
      if (!tracker) return 'Уточни название трекера.';
      const option =
        action === 'record_tracker'
          ? uniqueVoiceMatch(tracker.options, argument)
          : undefined;
      if (action === 'record_tracker' && !option)
        return 'Уточни вариант ответа для трекера.';
      return {
        description: option
          ? `${tracker.title} · ${option.title}`
          : `Очистить сегодняшнюю отметку «${tracker.title}»`,
        update: (current) =>
          recordTracker(current, tracker.id, today, today, option?.id),
      };
    }
    case 'complete_recurring':
    case 'reopen_recurring': {
      const task = uniqueVoiceMatch(diary.recurringTasks ?? [], target);
      if (!task) return 'Уточни название регулярного дела.';
      const done = action === 'complete_recurring';
      return {
        description: `${done ? 'Выполнить' : 'Вернуть'} регулярное дело «${task.title}»`,
        update: (current) => ({
          ...markRecurringPlanTask(
            current,
            recurringPlacementId(task.id, today),
            today,
            done,
          ),
          recurringTasks: current.recurringTasks?.map((item) =>
            item.id === task.id
              ? {
                  ...item,
                  completedOn: done
                    ? item.completedOn === today
                      ? item.completedOn
                      : today
                    : undefined,
                }
              : item,
          ),
        }),
      };
    }
    case 'complete_habit':
    case 'uncheck_habit': {
      const habit = uniqueVoiceMatch(habitsOn(diary, today), target);
      const done = action === 'complete_habit';
      if (!habit)
        return 'Не удалось однозначно найти привычку. Назови её как в дневнике.';
      return {
        description: `${done ? 'Отметить' : 'Снять отметку'} привычки «${habit.title}» за сегодня`,
        update: (current) => {
          const active = habitsOn(current, today).find(
            (item) => item.id === habit.id,
          );
          return active && active.dates.includes(today) !== done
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
    default:
      return undefined;
  }
}
