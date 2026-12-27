import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const { outputFiles } = await build({
  absWorkingDir: root,
  stdin: {
    contents: `
      export { initial } from './diary';
      export { prepareDiaryAssistant } from './src/features/voice/prepareDiaryAssistant';
      export { createInboxTask } from './src/planning/dayPlan';
      export { prepareTaskCreation } from './src/planning/taskCreation';
    `,
    resolveDir: root,
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
});
const { initial, prepareDiaryAssistant, createInboxTask, prepareTaskCreation } =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
  );

const today = '2026-01-15';
const home = { id: 'home', title: 'Дом', planMode: 'manual' };
const emptyDiary = () => ({ ...initial, tasks: [], lists: [home] });

function assistant(start = emptyDiary(), household) {
  let data = start;
  const setData = (update) => {
    data = update(data);
  };
  const prepare = () =>
    prepareDiaryAssistant({
      data,
      today,
      calendar: { events: [] },
      google: {},
      household,
      setData,
      timerBusy: false,
      openTimer() {},
    }).prepareAction;
  return {
    get data() {
      return data;
    },
    setData,
    draft(fields, requestId = 'draft-1') {
      return prepare()(
        { type: 'create_task_draft', targets: [], taskDraft: fields },
        requestId,
      );
    },
    legacy(type, targets) {
      return prepare()({ type, targets }, 'legacy');
    },
  };
}

test('previews a named-list task with its details and does not create it until apply', async () => {
  const diary = assistant();
  const change = diary.draft({
    kind: 'manual',
    title: 'Заказать корм',
    description: 'Две упаковки',
    listName: 'Дом',
    date: '2026-01-16',
  });
  assert.equal(typeof change, 'object');
  for (const field of [
    'Заказать корм',
    'Две упаковки',
    'Дом',
    'Обычное',
    'Без исполнителя',
    '2026-01-16',
  ]) {
    assert.ok(change.description.includes(field), field);
  }
  assert.deepEqual(diary.data.tasks, []);
  await change.apply();
  assert.deepEqual(diary.data.tasks, [
    {
      id: 'draft-1',
      title: 'Заказать корм',
      description: 'Две упаковки',
      listId: 'home',
      schedule: { kind: 'date', date: '2026-01-16' },
      date: today,
      createdOn: today,
      done: false,
      completion: { kind: 'manual' },
      time: '',
      inPlan: false,
    },
  ]);
});

test('exposes the actual diary day for assistant date parsing', () => {
  const assistant = prepareDiaryAssistant({
    data: emptyDiary(),
    today,
    calendar: { events: [] },
    google: {},
    setData() {},
    timerBusy: false,
    openTimer() {},
  });
  assert.equal(assistant.today, today);
});

test('previews the default timer duration in the inbox and saves a focus task', async () => {
  const diary = assistant();
  const change = diary.draft({ kind: 'timer', title: 'Разобрать фото' });
  assert.match(change.description, /Список: Дела/);
  assert.match(change.description, /Минут за подход: 60/);
  await change.apply();
  assert.deepEqual(diary.data.tasks[0].completion, {
    kind: 'focus',
    minutes: 60,
  });
  assert.equal(diary.data.tasks[0].listId, undefined);
  assert.equal(diary.data.tasks[0].schedule, undefined);
});

test('rejects invalid timer durations and incompatible dates', () => {
  const diary = assistant();
  for (const focusMinutes of [0, 1441, 1.5]) {
    assert.match(
      diary.draft({ kind: 'timer', title: 'Разобрать фото', focusMinutes }),
      /1 до 1440/,
    );
  }
  assert.match(
    diary.draft({ kind: 'timer', title: 'Разобрать фото', deadline: today }),
    /дат/i,
  );
});

test('legacy timer creation preserves its explicit list and duration', async () => {
  const diary = assistant();
  await diary
    .legacy('create_timer_task', ['Разобрать фото', 'Дом', '45'])
    .apply();
  assert.equal(diary.data.tasks[0].listId, 'home');
  assert.deepEqual(diary.data.tasks[0].completion, {
    kind: 'focus',
    minutes: 45,
  });
});

test('stores each period boundary independently of the fixed date', async () => {
  const startsOn = '2026-02-01';
  const deadline = '2026-02-28';
  for (const [fields, expected] of [
    [{}, undefined],
    [{ startsOn }, { kind: 'period', startsOn, date: undefined }],
    [{ deadline }, { kind: 'deadline', date: deadline }],
    [
      { startsOn, deadline },
      { kind: 'period', startsOn, date: deadline },
    ],
  ]) {
    const diary = assistant();
    const change = diary.draft({
      kind: 'manual',
      title: 'Починить кран',
      ...fields,
    });
    for (const date of Object.values(fields))
      assert.ok(change.description.includes(date));
    await change.apply();
    assert.deepEqual(diary.data.tasks[0].schedule, expected);
  }
});

test('rejects invalid dates, reversed periods and mixing schedule modes', () => {
  const diary = assistant({
    ...emptyDiary(),
    lists: [{ ...home, startsOn: '2026-02-01' }],
  });
  const draft = (fields) =>
    diary.draft({
      kind: 'manual',
      title: 'Починить кран',
      listName: 'Дом',
      ...fields,
    });
  assert.match(draft({ date: '2026-01-14' }), /2026-01-14.*прош/i);
  assert.match(draft({ date: '2026-02-30' }), /2026-02-30/);
  assert.match(draft({ date: '2026-01-20' }), /2026-02-01/);
  assert.match(
    draft({ startsOn: '2026-02-02', deadline: '2026-02-01' }),
    /Дедлайн/,
  );
  assert.match(draft({ date: '2026-02-01', deadline: '2026-02-02' }), /или/);
});

test('never substitutes the inbox for unknown, ambiguous, archived or shopping lists', () => {
  const diary = assistant({
    ...emptyDiary(),
    lists: [
      home,
      { ...home, id: 'also-home' },
      { ...home, title: 'Старый', id: 'old', archivedOn: today },
    ],
  });
  const draft = (listName) =>
    diary.draft({ kind: 'manual', title: 'Починить кран', listName });
  assert.match(draft('Дом'), /Уточни.*Дом/);
  assert.match(draft('Старый'), /архив/);
  assert.match(draft('Продукты'), /покупок/);
  assert.match(draft('Нет такого'), /Нет такого/);
  assert.deepEqual(diary.data.tasks, []);
});

test('creates recurring definitions with the specified interval or the manual defaults', async () => {
  for (const [fields, interval, unit, label] of [
    [{}, 1, 'months', 'мес.'],
    [{ recurrenceCount: 1, recurrenceUnit: 'days' }, 1, 'days', 'дн.'],
    [{ recurrenceCount: 2, recurrenceUnit: 'weeks' }, 2, 'weeks', 'нед.'],
    [{ recurrenceCount: 999, recurrenceUnit: 'years' }, 999, 'years', 'г.'],
  ]) {
    const diary = assistant();
    const change = diary.draft({
      kind: 'recurring',
      title: 'Почистить фильтр',
      description: 'На кухне',
      listName: 'Дом',
      ...fields,
    });
    assert.ok(change.description.includes(`${interval} ${label}`));
    await change.apply();
    await change.apply();
    assert.deepEqual(diary.data.tasks, []);
    assert.deepEqual(diary.data.recurringTasks, [
      {
        id: 'draft-1',
        title: 'Почистить фильтр',
        description: 'На кухне',
        listId: 'home',
        interval,
        unit,
        assigneeId: undefined,
      },
    ]);
  }
});

test('rejects invalid repeat counts and recurrence fields on other task kinds', () => {
  const diary = assistant();
  for (const recurrenceCount of [0, 1000, 1.5]) {
    assert.match(
      diary.draft({
        kind: 'recurring',
        title: 'Почистить фильтр',
        recurrenceCount,
      }),
      /1 до 999/,
    );
  }
  assert.match(
    diary.draft({
      kind: 'manual',
      title: 'Почистить фильтр',
      recurrenceUnit: 'weeks',
    }),
    /повтор/,
  );
});

function family(members) {
  const saves = [];
  return {
    members,
    tasks: [],
    saves,
    latestMembers: members,
    latestDiary: emptyDiary(),
    session: {
      async householdMembers() {
        return familyState.latestMembers;
      },
      async load() {
        return { data: familyState.latestDiary };
      },
      async saveHouseholdTask(input) {
        saves.push(input);
        return { id: 'shared-task' };
      },
    },
    async refresh() {},
    connect() {
      familyState = this;
      return this;
    },
  };
}
let familyState;
const alice = { owner_id: 'alice', display_name: 'Алиса' };

test('stores a named household assignment with the selected list and deduplicates confirmations', async () => {
  const household = family([alice]).connect();
  household.latestDiary = {
    ...emptyDiary(),
    lists: [{ ...home, planMode: 'off' }],
  };
  const diary = assistant(household.latestDiary, household);
  const change = diary.draft({
    kind: 'timer',
    title: 'Разобрать фото',
    listName: 'Дом',
    assigneeName: 'алиса',
    focusMinutes: 45,
    description: 'На телефоне',
  });
  assert.match(change.description, /Исполнитель: Алиса/);
  assert.deepEqual(household.saves, []);
  await Promise.all([change.apply(), change.apply()]);
  assert.deepEqual(household.saves, [
    {
      title: 'Разобрать фото',
      schedule: undefined,
      assignee: 'alice',
      listId: 'home',
      autoPlan: false,
      focusMinutes: 45,
      description: 'На телефоне',
      originalId: 'draft-1',
    },
  ]);
  assert.deepEqual(diary.data.tasks, []);
});

test('rechecks household members and the destination list before confirmation writes', async () => {
  const household = family([alice]).connect();
  const diary = assistant(emptyDiary(), household);
  const assigned = diary.draft({
    kind: 'recurring',
    title: 'Помыть фильтр',
    assigneeName: 'Алиса',
  });
  household.latestMembers = [{ owner_id: 'bob', display_name: 'Борис' }];
  await assert.rejects(assigned.apply(), /Исполнитель.*недоступен/);
  assert.deepEqual(diary.data.recurringTasks ?? [], []);
  household.latestMembers = [alice];
  const unassigned = diary.draft({
    kind: 'manual',
    title: 'Помыть фильтр',
    assigneeName: 'Без исполнителя',
    listName: 'Дом',
  });
  household.latestDiary = {
    ...emptyDiary(),
    lists: [{ ...home, archivedOn: today }],
  };
  await assert.rejects(unassigned.apply(), /архив/);
  assert.deepEqual(household.saves, []);
});

test('distinguishes no assignee from unknown and ambiguous names', async () => {
  const fields = { kind: 'manual', title: 'Помыть фильтр' };
  assert.match(assistant().draft({ ...fields, assigneeName: 'Алиса' }), /семь/);
  const household = family([
    alice,
    { ...alice, owner_id: 'another' },
  ]).connect();
  const diary = assistant(emptyDiary(), household);
  assert.match(
    diary.draft({ ...fields, assigneeName: 'Алиса' }),
    /Уточни.*Алиса/,
  );
  assert.match(
    diary.draft({ ...fields, assigneeName: 'Борис' }),
    /Уточни.*Борис/,
  );
  await diary.draft({ ...fields, assigneeName: 'Без исполнителя' }).apply();
  assert.equal(household.saves[0].assignee, null);
});

test('typed voice drafts prevent active duplicates in the destination without changing manual duplicate behavior', async () => {
  const task = {
    ...createInboxTask('Помыть фильтр', today, undefined, 'existing'),
    listId: home.id,
  };
  const diary = assistant({ ...emptyDiary(), tasks: [task] });
  const fields = { kind: 'manual', title: 'Помыть фильтр' };
  assert.match(diary.draft({ ...fields, listName: 'Дом' }), /уже есть/);
  assert.match(diary.draft(fields).description, /Список: Дела/);
  assert.match(diary.legacy('create_task', [fields.title]), /уже есть/);
  await prepareTaskCreation({
    data: diary.data,
    setData: diary.setData,
    today,
    draft: { ...fields, listId: home.id },
  }).apply();
  assert.equal(diary.data.tasks.length, 2);
});

test('legacy recurring creation rechecks the list on the same confirmation path', async () => {
  const diary = assistant({
    ...emptyDiary(),
    lists: [{ ...home, archivedOn: today }],
  });
  assert.match(
    diary.legacy('create_recurring', ['Помыть фильтр', 'Дом', '2', 'weeks']),
    /архив/,
  );
});

test('rejects a stale local destination and allows retry after restoring it', async () => {
  const diary = assistant();
  const change = diary.draft({
    kind: 'manual',
    title: 'Ремонт',
    listName: 'Дом',
  });
  diary.setData((current) => ({ ...current, lists: [] }));
  await assert.rejects(change.apply(), /недоступен/);
  diary.setData((current) => ({
    ...current,
    lists: [{ ...home, archivedOn: today }],
  }));
  await assert.rejects(change.apply(), /архив/);
  assert.equal(diary.data.tasks.length, 0);
  diary.setData((current) => ({ ...current, lists: [home] }));
  await change.apply();
  assert.equal(diary.data.tasks.length, 1);
});

test('a recurring draft retains its household assignee and rechecks membership', async () => {
  const household = family([alice]).connect();
  const diary = assistant(emptyDiary(), household);
  const change = diary.draft({
    kind: 'recurring',
    title: 'Фильтр',
    listName: 'Дом',
    assigneeName: 'Алиса',
  });
  household.latestMembers = [];
  await assert.rejects(change.apply(), /Исполнитель/);
  household.latestMembers = [alice];
  await change.apply();
  assert.equal(diary.data.recurringTasks.at(-1).assigneeId, 'alice');
  assert.equal(household.saves.length, 0);
});
