import {
  type Diary,
  diaryDateKey,
  type DiaryList,
  type ShoppingItem,
  type Task,
  taskAvailableOn,
  taskCompletion,
  taskStartDate,
} from '../../diary';

export const inboxId = 'inbox';

const startingLists: readonly DiaryList[] = [
  { id: inboxId, title: 'Дела', planMode: 'manual' },
  { id: 'groceries', title: 'Продукты', planMode: 'off' },
  {
    id: 'home-purchases',
    title: 'Покупки для дома',
    planMode: 'manual',
  },
];

export function diaryLists(diary: Diary): DiaryList[] {
  return diary.listCatalog ?? [...startingLists, ...(diary.lists ?? [])];
}

function taskList(diary: Diary, task: Task) {
  return diaryLists(diary).find((list) => list.id === (task.listId ?? inboxId));
}

export function isShoppingList(diary: Diary, list: DiaryList) {
  return (
    list.id === 'groceries' ||
    [
      'продукты',
      'рандомные товары',
      'рандомные товары и косметика',
      'косметика',
      'покупки для дома',
    ].includes(list.title.trim().toLocaleLowerCase('ru')) ||
    (diary.shoppingItems ?? []).some((item) => item.listId === list.id)
  );
}

export function isListArchived(list: DiaryList | undefined, day: string) {
  return Boolean(
    (list?.archivedOn && list.archivedOn <= day) ||
    (list?.deadline && list.deadline < day),
  );
}

export function taskArchivedOn(diary: Diary, task: Task, day: string) {
  return (
    task.source?.kind !== 'content' &&
    isListArchived(taskList(diary, task), day)
  );
}

export function listPlanMode(list?: DiaryList, day = diaryDateKey()) {
  if (isListArchived(list, day)) return 'off';
  return list?.planMode ?? 'manual';
}

function listTaskSchedule(
  list: DiaryList | undefined,
  schedule: Task['schedule'],
): Task['schedule'] {
  const startsOn = list?.startsOn;
  if (schedule?.kind === 'date') return schedule;
  const taskStart = taskStartDate(schedule);
  const start =
    startsOn && taskStart
      ? startsOn > taskStart
        ? startsOn
        : taskStart
      : (startsOn ?? taskStart);
  const deadline = schedule?.date ?? list?.deadline;
  if (start) return { kind: 'period', startsOn: start, date: deadline };
  return deadline ? { kind: 'deadline', date: deadline } : undefined;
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

export function listMoveTargets(
  diary: Diary,
  source: DiaryList,
  day = diaryDateKey(),
): DiaryList[] {
  return diaryLists(diary).filter(
    (entry) => entry.id !== source.id && !isListArchived(entry, day),
  );
}

export function moveListItem(
  diary: Diary,
  itemId: string,
  source: DiaryList,
  targetId: string,
  day = diaryDateKey(),
): Diary {
  const currentSource = diaryLists(diary).find((list) => list.id === source.id);
  if (
    !currentSource ||
    !listMoveTargets(diary, currentSource, day).some(
      (entry) => entry.id === targetId,
    )
  )
    return diary;

  if (
    diary.shoppingItems?.some(
      (entry) => entry.id === itemId && entry.listId === source.id,
    )
  ) {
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
  if (
    diary.recurringTasks?.some(
      (entry) => entry.id === itemId && entry.listId === source.id,
    )
  ) {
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

export function taskPlanMode(diary: Diary, task: Task, day = diaryDateKey()) {
  return task.source?.kind === 'content'
    ? 'manual'
    : listPlanMode(taskList(diary, task), day);
}

export function taskSchedule(diary: Diary, task: Task): Task['schedule'] {
  if (task.source?.kind === 'content') return task.schedule;
  return listTaskSchedule(
    taskList(diary, task),
    taskCompletion(task).kind === 'focus' ? undefined : task.schedule,
  );
}

export function taskAvailableForListDay(diary: Diary, task: Task, day: string) {
  if (task.source?.kind === 'content')
    return taskAvailableOn(task.schedule, day);
  const startsOn = taskList(diary, task)?.startsOn;
  return (
    (!startsOn || startsOn <= day) &&
    taskAvailableOn(taskSchedule(diary, task), day)
  );
}

export function taskCanBePlannedOn(diary: Diary, task: Task, day: string) {
  return (
    !taskArchivedOn(diary, task, day) &&
    task.focusActive !== false &&
    taskAvailableForListDay(diary, task, day)
  );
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
