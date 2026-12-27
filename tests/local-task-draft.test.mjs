import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseLocalTaskDraft } from '../supabase/functions/_shared/diaryAssistantLocalTask.ts';
const today = '2026-01-15';
const parse = (message) => {
  return parseLocalTaskDraft(message, today);
};
const draft = (message) => {
  const result = parse(message);
  assert.equal(result?.actions?.length, 1, result?.text);
  assert.equal(result.action.type, 'create_task_draft');
  assert.deepEqual(result.action.targets, []);
  return result.action.taskDraft;
};

test('local creation command handles a corrected title and description', () => {
  assert.deepEqual(
    draft(
      'Эй, добавь купить… нет, починить микроволновку, в описании оставь «докупить отвёртку», актуально с февраля, дедлайн до марта.',
    ),
    {
      kind: 'manual',
      title: 'Починить микроволновку',
      description: 'Докупить отвёртку',
      startsOn: '2026-02-01',
      deadline: '2026-02-28',
    },
  );
});

test('local creation command recognizes a named list and quoted punctuation', () => {
  assert.deepEqual(
    draft(
      'В список “Дом” добавь “Заказать корм”, описание “Две упаковки, на пробу”, на завтра',
    ),
    {
      kind: 'manual',
      title: 'Заказать корм',
      listName: 'Дом',
      description: 'Две упаковки, на пробу',
      date: '2026-01-16',
    },
  );
});

test('local creation command recognizes timers and assignment', () => {
  assert.deepEqual(
    draft(
      'Добавь по таймеру «Разобрать фото», 45 минут за подход, исполнитель Анна',
    ),
    {
      kind: 'timer',
      title: 'Разобрать фото',
      focusMinutes: 45,
      assigneeName: 'Анна',
    },
  );
  assert.deepEqual(draft('Создай дело «Уборка», без исполнителя'), {
    kind: 'manual',
    title: 'Уборка',
    assigneeName: 'Без исполнителя',
  });
});

test('local creation command recognizes recurrence intervals in each unit', () => {
  for (const [spoken, recurrenceCount, recurrenceUnit] of [
    ['день', 1, 'days'],
    ['две недели', 2, 'weeks'],
    ['999 месяцев', 999, 'months'],
    ['3 года', 3, 'years'],
  ]) {
    assert.deepEqual(
      draft(
        `Добавь «Почистить фильтр», повторять через ${spoken} после выполнения`,
      ),
      {
        kind: 'recurring',
        title: 'Почистить фильтр',
        recurrenceCount,
        recurrenceUnit,
      },
    );
  }
});

test('local creation command asks for the invalid field rather than returning an action', () => {
  for (const [message, expected] of [
    ['Добавь дело', /назови/i],
    ['Добавь дело «Позвонить», дедлайн до лета', /дедлайн/],
    ['Добавь по таймеру «Разобрать фото», 0 минут за подход', /1 до 1440/],
    [
      'Добавь по таймеру «Разобрать фото», дедлайн завтра',
      /только для обычных/,
    ],
    ['Добавь «Почистить фильтр», каждый понедельник', /после выполнения/],
    [
      'Добавь «Почистить фильтр», повторять через 1000 лет после выполнения',
      /1 до 999/,
    ],
  ]) {
    const result = parse(message);
    assert.equal(result?.action, undefined);
    assert.match(result?.text, expected);
  }
});

test('non-creation commands fall through to the existing assistant', () => {
  for (const message of [
    'Как дела?',
    'Сохрани',
    'Закрой дело «Уборка»',
    'Добавь «Уборка» в план на сегодня',
    'В план на сегодня добавь «Уборка»',
    'Добавь «Уборка» в сегодняшние дела',
    'Добавь уборку на сегодня',
    'Добавь «Уборка» на сегодня',
    'Добавь продукты «Сыр»',
    'Создай список «Дом»',
    'Нужно купить хлеб',
    'Добавь купить хлеб',
  ])
    assert.equal(parse(message), undefined, message);
});

test('explicit creation can use today as a fixed date', () => {
  assert.deepEqual(draft('Добавь новое дело «Уборка» на сегодня'), {
    kind: 'manual',
    title: 'Уборка',
    date: today,
  });
});

test('local creation supports a quoted list immediately after the verb', () => {
  assert.deepEqual(draft('Добавь в список «Дом» дело «Уборка»'), {
    kind: 'manual',
    title: 'Уборка',
    listName: 'Дом',
  });
});

test('a date range can use explicit prepositions without separate labels', () => {
  assert.deepEqual(draft('Создай дело «Уборка» с февраля до марта'), {
    kind: 'manual',
    title: 'Уборка',
    startsOn: '2026-02-01',
    deadline: '2026-02-28',
  });
});

test('relative dates support spelled-out counts', () => {
  assert.deepEqual(draft('Создай дело «Уборка», на через две недели'), {
    kind: 'manual',
    title: 'Уборка',
    date: '2026-01-29',
  });
});

test('unquoted description keeps its own date words', () => {
  assert.deepEqual(
    draft(
      'Добавь дело «Позвонить», в описании оставь свериться с планом до марта, дедлайн до апреля',
    ),
    {
      kind: 'manual',
      title: 'Позвонить',
      description: 'Свериться с планом до марта',
      deadline: '2026-03-31',
    },
  );
});

test('leaves groceries, time logs and compound commands to the assistant', () => {
  for (const message of [
    'Добавь в продукты молоко',
    'Запиши 15 минут фокуса на ремонт',
    'Добавь в продукты мандарины и молоко, а дело “Рождественские украшения” отметь выполненным',
    'Добавь в календарь баню на завтра',
  ])
    assert.equal(parse(message), undefined, message);
});

test('dictation needs no comma before minutes or a relative date', () => {
  for (const message of [
    'Добавь дело по таймеру Читать 30 минут',
    'Добавь по таймеру Читать на 30 минут',
    'Добавь по таймеру Читать, на 30 минут',
  ])
    assert.deepEqual(draft(message), {
      kind: 'timer',
      title: 'Читать',
      focusMinutes: 30,
    });
  assert.deepEqual(draft('Добавь дело починить кран через две недели'), {
    kind: 'manual',
    title: 'Починить кран',
    date: '2026-01-29',
  });
  assert.equal(
    draft('Добавь дело починить кран повторять через две недели')
      .recurrenceCount,
    2,
  );
  assert.equal(
    draft('Добавь дело починить кран дедлайн через две недели').deadline,
    '2026-01-29',
  );
});
