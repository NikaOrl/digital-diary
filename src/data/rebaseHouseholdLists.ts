import type { Diary } from '../../diary';
import { diaryLists } from '../planning/taskLists';

function same(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object')
    return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const a = left as Record<string, unknown>;
  const b = right as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
    same(a[key], b[key]),
  );
}

function mergeRows<Row extends { id: string }>(
  base: Row[],
  draft: Row[],
  remote: Row[],
) {
  const baseById = new Map(base.map((row) => [row.id, row]));
  const draftById = new Map(draft.map((row) => [row.id, row]));
  const remoteById = new Map(remote.map((row) => [row.id, row]));
  for (const id of new Set([...baseById.keys(), ...draftById.keys()])) {
    const before = baseById.get(id);
    const local = draftById.get(id);
    const server = remoteById.get(id);
    if (same(before, local)) continue;
    if (!same(before, server) && !same(local, server)) return undefined;
    if (local) remoteById.set(id, local);
    else remoteById.delete(id);
  }
  return [...remoteById.values()];
}

function privateDiary({
  listCatalog: _catalog,
  lists: _lists,
  shoppingItems: _shopping,
  recurringTasks: _recurring,
  ...privateData
}: Diary) {
  return privateData;
}

export function rebaseHouseholdLists(base: Diary, draft: Diary, remote: Diary) {
  if (!same(privateDiary(base), privateDiary(remote))) return;
  const before = diaryLists(base);
  const local = diaryLists(draft);
  const server = diaryLists(remote);
  const catalog = same(before, local)
    ? server
    : same(before, server) || same(local, server)
      ? local
      : undefined;
  const shoppingItems = mergeRows(
    base.shoppingItems ?? [],
    draft.shoppingItems ?? [],
    remote.shoppingItems ?? [],
  );
  const recurringTasks = mergeRows(
    base.recurringTasks ?? [],
    draft.recurringTasks ?? [],
    remote.recurringTasks ?? [],
  );
  if (!catalog || !shoppingItems || !recurringTasks) return;
  const listIds = new Set(catalog.map((list) => list.id));
  if (
    [...shoppingItems, ...recurringTasks].some(
      (item) => !listIds.has(item.listId),
    )
  )
    return;
  return { ...draft, listCatalog: catalog, shoppingItems, recurringTasks };
}
