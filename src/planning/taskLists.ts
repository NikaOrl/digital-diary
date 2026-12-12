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
    (list): list is Extract<DiaryList, { planMode: unknown }> =>
      list.id === (task.listId ?? inboxId) && 'planMode' in list,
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

export function moveDiaryListFirst(diary: Diary, listId: string): Diary {
  const lists = diaryLists(diary);
  const list = lists.find((entry) => entry.id === listId);
  if (!list || list === lists[0]) return diary;
  return {
    ...diary,
    listCatalog: [list, ...lists.filter((entry) => entry !== list)],
  };
}

export function listMoveTargets(diary: Diary, source: DiaryList): DiaryList[] {
  return diaryLists(diary).filter(
    (entry) => entry.kind === source.kind && entry.id !== source.id,
  );
}

export function moveListItem(
  diary: Diary,
  itemId: string,
  source: DiaryList,
  targetId: string,
): Diary {
  const currentSource = diaryLists(diary).find((list) => list.id === source.id);
  if (
    currentSource?.kind !== source.kind ||
    !listMoveTargets(diary, currentSource).some(
      (entry) => entry.id === targetId,
    )
  )
    return diary;

  if (source.kind === 'shopping') {
    const item = diary.shoppingItems?.find(
      (entry) => entry.id === itemId && entry.listId === source.id,
    );
    if (
      !item ||
      findShoppingItem(diary.shoppingItems ?? [], { ...item, listId: targetId })
    )
      return diary;
    return {
      ...diary,
      shoppingItems: diary.shoppingItems?.map((entry) =>
        entry.id === item.id ? { ...entry, listId: targetId } : entry,
      ),
    };
  }
  if (source.kind === 'recurring') {
    return {
      ...diary,
      recurringTasks: diary.recurringTasks?.map((entry) =>
        entry.id === itemId && entry.listId === source.id
          ? { ...entry, listId: targetId }
          : entry,
      ),
    };
  }
  return {
    ...diary,
    tasks: diary.tasks.map((task) =>
      (task.id === itemId || task.id.startsWith(`timed:${itemId}:`)) &&
      taskListId(diary, task) === source.id
        ? { ...task, listId: targetId }
        : task,
    ),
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
    recurringTasks: diary.recurringTasks?.filter(
      (task) => task.listId !== listId,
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

export function sortTasksBySchedule(
  diary: Diary,
  tasks: Task[],
  createdAt?: ReadonlyMap<string, string>,
) {
  return [...tasks].sort((left, right) => {
    const leftDate = taskSchedule(diary, left)?.date;
    const rightDate = taskSchedule(diary, right)?.date;
    if (leftDate && !rightDate) return -1;
    if (!leftDate && rightDate) return 1;
    const due = leftDate && rightDate ? leftDate.localeCompare(rightDate) : 0;
    const added = (task: Task) =>
      createdAt?.get(task.id) ?? task.createdOn ?? task.date;
    return due || added(left).localeCompare(added(right));
  });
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
