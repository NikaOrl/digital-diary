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
  return [...startingLists, ...(diary.lists ?? [])];
}

export function isStartingList(id: string) {
  return startingLists.some((list) => list.id === id);
}

function taskList(diary: Diary, task: Task) {
  return diary.lists?.find(
    (list): list is Extract<DiaryList, { kind: 'tasks' }> =>
      list.id === task.listId && list.kind === 'tasks',
  );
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

export function addNeededItem(diary: Diary, item: ShoppingItem): Diary {
  if (!item.title.trim()) return diary;
  const items = diary.shoppingItems ?? [];
  const existing = items.find(
    (current) =>
      current.listId === item.listId &&
      normalizedTitle(current.title) === normalizedTitle(item.title),
  );
  if (!existing) return { ...diary, shoppingItems: [...items, item] };
  if (existing.needed) return diary;
  return {
    ...diary,
    shoppingItems: items.map((current) =>
      current.id === existing.id ? { ...current, needed: true } : current,
    ),
  };
}
