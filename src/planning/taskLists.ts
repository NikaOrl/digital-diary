import {
  type Diary,
  type DiaryList,
  type ShoppingItem,
  type Task,
} from '../../diary';

export const inboxId = 'inbox';

const startingLists: readonly DiaryList[] = [
  { id: inboxId, title: 'Дела', kind: 'tasks', planMode: 'manual' },
  { id: 'groceries', title: 'Продукты', kind: 'shopping' },
  { id: 'home-purchases', title: 'Покупки для дома', kind: 'shopping' },
];

export function diaryLists(diary: Diary): DiaryList[] {
  return diary.listCatalog ?? [...startingLists, ...(diary.lists ?? [])];
}

function taskList(diary: Diary, task: Task) {
  return diaryLists(diary).find(
    (list): list is Extract<DiaryList, { kind: 'tasks' }> =>
      list.id === (task.listId ?? inboxId) && list.kind === 'tasks',
  );
}

export function saveDiaryList(diary: Diary, entry: DiaryList): Diary {
  const lists = diaryLists(diary);
  return {
    ...diary,
    listCatalog: lists.some((list) => list.id === entry.id)
      ? lists.map((list) => (list.id === entry.id ? entry : list))
      : [...lists, entry],
  };
}

export function removeDiaryList(diary: Diary, listId: string): Diary {
  const lists = diaryLists(diary);
  if (listId === inboxId || !lists.some((list) => list.id === listId))
    return diary;

  const removed = new Set(
    diary.tasks.filter((task) => task.listId === listId).map((task) => task.id),
  );
  const days = Object.fromEntries(
    Object.entries(diary.days).map(([date, day]) => [
      date,
      day.mainTaskId && removed.has(day.mainTaskId)
        ? { ...day, mainTaskId: undefined }
        : day,
    ]),
  );
  const timer =
    diary.timerTaskId && removed.has(diary.timerTaskId)
      ? {
          timer: null,
          timerTaskId: undefined,
          timerDate: undefined,
          timerMinutes: undefined,
          timerRemaining: undefined,
        }
      : {};
  return {
    ...diary,
    listCatalog: lists.filter((list) => list.id !== listId),
    tasks: diary.tasks.filter((task) => !removed.has(task.id)),
    shoppingItems: diary.shoppingItems?.filter(
      (item) => item.listId !== listId,
    ),
    days,
    ...timer,
  };
}

export function taskListId(diary: Diary, task: Task) {
  return taskList(diary, task)?.id ?? inboxId;
}

export function taskPlanMode(diary: Diary, task: Task) {
  return taskList(diary, task)?.planMode ?? 'manual';
}

export function taskSchedule(diary: Diary, task: Task): Task['schedule'] {
  const deadline = taskList(diary, task)?.deadline;
  return (
    task.schedule ??
    (deadline ? { kind: 'deadline', date: deadline } : undefined)
  );
}

const normalizedTitle = (title: string) =>
  title.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');

export function findShoppingItem(
  items: readonly ShoppingItem[],
  draft: Pick<ShoppingItem, 'listId' | 'title'>,
  exceptId?: string,
) {
  const title = normalizedTitle(draft.title);
  return items.find(
    (item) =>
      item.id !== exceptId &&
      item.listId === draft.listId &&
      normalizedTitle(item.title) === title,
  );
}

export function renameShoppingItem(
  diary: Diary,
  item: ShoppingItem,
  title: string,
): Diary {
  const shoppingItems = diary.shoppingItems ?? [];
  const name = title.trim();
  if (
    !name ||
    findShoppingItem(shoppingItems, { ...item, title: name }, item.id)
  )
    return diary;
  return {
    ...diary,
    shoppingItems: shoppingItems.map((entry) =>
      entry.id === item.id && entry.listId === item.listId
        ? { ...entry, title: name }
        : entry,
    ),
  };
}

export function addNeededItem(diary: Diary, item: ShoppingItem): Diary {
  if (!item.title.trim()) return diary;
  const items = diary.shoppingItems ?? [];
  const existing = findShoppingItem(items, item);
  if (!existing) return { ...diary, shoppingItems: [...items, item] };
  if (existing.needed) return diary;
  return {
    ...diary,
    shoppingItems: items.map((current) =>
      current.id === existing.id ? { ...current, needed: true } : current,
    ),
  };
}
