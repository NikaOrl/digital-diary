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
  title
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('ru')
    .replaceAll('ё', 'е');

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

const amount =
  /(?:\d+(?:[.,]\d+)?|один|одна|одно|два|две|три|четыре|пять|пол|полтора|полторы)\s*(?:мл|миллилитр(?:а|ов)?|л|литр(?:а|ов)?|кг|килограмм(?:а|ов)?|г|грамм(?:а|ов)?|шт(?:ук[аи]?)?|бутыл(?:ка|ки|ок)|упаков(?:ка|ки|ок)|пач(?:ка|ки|ек))/u;
const trailingAmount = new RegExp(
  `(?:\\s*[(,–—-]\\s*|\\s+)${amount.source}\\.?\\s*\\)?$`,
  'u',
);
const leadingAmount = new RegExp(`^${amount.source}\\.?\\s+`, 'u');

export function shoppingProduct(
  item: Pick<ShoppingItem, 'title' | 'quantity'>,
) {
  if (item.quantity !== undefined) return item;
  const title = item.title.trim();
  const trailing = trailingAmount.exec(title.toLocaleLowerCase('ru'));
  const leading = leadingAmount.exec(title.toLocaleLowerCase('ru'));
  const fragment = trailing || leading;
  if (!fragment) return { title };
  const quantity = title
    .slice(fragment.index, fragment.index + fragment[0].length)
    .trim()
    .replace(/^[(:,–—-]\s*|\s*\)$/g, '')
    .trim();
  return {
    title: (
      title.slice(0, fragment.index) +
      title.slice(fragment.index + fragment[0].length)
    ).trim(),
    quantity,
  };
}

export function matchShoppingRequest(
  items: readonly ShoppingItem[],
  draft: Pick<ShoppingItem, 'listId' | 'title' | 'quantity'>,
) {
  const product = shoppingProduct(draft);
  const name = normalizedTitle(product.title);
  const matches = items.filter(
    (item) =>
      item.listId === draft.listId &&
      normalizedTitle(shoppingProduct(item).title) === name,
  );
  const exact =
    matches.find(
      (item) => item.needed && normalizedTitle(item.title) === name,
    ) ?? matches.find((item) => normalizedTitle(item.title) === name);
  if (!exact && matches.length > 1) return { ambiguous: true, product };
  const item = exact ?? matches[0];
  const existing = item && shoppingProduct(item);
  return {
    item,
    product: existing
      ? {
          title: existing.title,
          quantity: product.quantity ?? existing.quantity,
        }
      : product,
  };
}

export function applyShoppingRequest(
  diary: Diary,
  request: ShoppingItem,
): Diary {
  const items = diary.shoppingItems ?? [];
  const match = matchShoppingRequest(items, request);
  if (match.ambiguous) return diary;
  const { item: existing, product } = match;
  if (!existing) return addNeededItem(diary, { ...request, ...product });
  if (
    existing.needed &&
    existing.title === product.title &&
    existing.quantity === product.quantity
  )
    return diary;
  return {
    ...diary,
    shoppingItems: items.map((item) =>
      item.id === existing.id ? { ...item, ...product, needed: true } : item,
    ),
  };
}

export function renameShoppingItem(
  diary: Diary,
  item: ShoppingItem,
  title: string,
  quantity?: string,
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
        ? {
            ...entry,
            title: name,
            ...(quantity !== undefined && { quantity: quantity.trim() }),
          }
        : entry,
    ),
  };
}

export function addNeededItem(diary: Diary, item: ShoppingItem): Diary {
  if (!item.title.trim()) return diary;
  const items = diary.shoppingItems ?? [];
  if (
    findShoppingItem(
      items.filter((entry) => entry.needed),
      item,
    )
  )
    return diary;
  const existing = findShoppingItem(items, item);
  if (!existing) return { ...diary, shoppingItems: [...items, item] };
  return {
    ...diary,
    shoppingItems: items.map((current) =>
      current.id === existing.id ? { ...current, needed: true } : current,
    ),
  };
}
