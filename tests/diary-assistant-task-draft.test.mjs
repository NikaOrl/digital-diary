import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseAssistantAction,
  parseAssistantTaskDraft,
} from '../supabase/functions/_shared/diaryAssistantAction.ts';

const today = '2026-01-15';
const create = (taskDraft) => ({
  type: 'create_task_draft',
  targets: [],
  taskDraft: { kind: 'manual', title: 'Починить микроволновку', ...taskDraft },
});

test('structured drafts resolve named month boundaries from diary today', () => {
  assert.deepEqual(
    parseAssistantAction(
      create({ startsOn: 'с февраля', deadline: 'до марта' }),
      today,
    ),
    create({ startsOn: '2026-02-01', deadline: '2026-02-28' }),
  );
});

test('omitted year means the diary year even for dates in the past', () => {
  assert.deepEqual(
    parseAssistantAction(create({ date: '5 февраля' }), '2026-03-15'),
    create({ date: '2026-02-05' }),
  );
});

test('explicit years override diary year and leap days are validated', () => {
  assert.deepEqual(
    parseAssistantAction(create({ date: '29 февраля 2028 года' }), today),
    create({ date: '2028-02-29' }),
  );
  assert.equal(
    parseAssistantAction(create({ date: '29.02.2026' }), today),
    undefined,
  );
});

test('tomorrow uses diary today and crosses New Year', () => {
  assert.deepEqual(
    parseAssistantAction(create({ date: 'на завтра' }), '2026-12-31'),
    create({ date: '2027-01-01' }),
  );
  assert.equal(parseAssistantAction(create({ date: 'завтра' })), undefined);
});

test('month-edge deadlines include leap day and can cross into the previous year', () => {
  for (const [deadline, expected] of [
    ['до марта 2028', '2028-02-29'],
    ['до конца марта', '2026-03-31'],
    ['до января', '2025-12-31'],
  ]) {
    assert.deepEqual(
      parseAssistantAction(create({ deadline }), today),
      create({ deadline: expected }),
    );
  }
});

test('relative months clamp to the final day of shorter months', () => {
  assert.deepEqual(
    parseAssistantAction(create({ date: 'через месяц' }), '2028-01-31'),
    create({ date: '2028-02-29' }),
  );
});

test('valid timer and recurrence settings survive parsing', () => {
  for (const draft of [
    { kind: 'timer', focusMinutes: 45 },
    { kind: 'recurring', recurrenceCount: 2, recurrenceUnit: 'weeks' },
  ]) {
    assert.deepEqual(parseAssistantAction(create(draft), today), create(draft));
  }
});

test('invalid or incompatible task settings get a field-specific clarification', () => {
  for (const [draft, expected] of [
    [{ kind: 'timer', focusMinutes: 0 }, /1 до 1440/],
    [{ kind: 'timer', focusMinutes: 1441 }, /1 до 1440/],
    [{ kind: 'timer', deadline: 'завтра' }, /только для обычных/],
    [
      { kind: 'recurring', recurrenceCount: 1000, recurrenceUnit: 'weeks' },
      /1 до 999/,
    ],
    [{ kind: 'recurring', recurrenceCount: 2 }, /единицу/],
    [{ kind: 'manual', focusMinutes: 15 }, /таймер/],
    [
      { date: 'завтра', deadline: 'послезавтра' },
      /фиксированную дату или период/,
    ],
  ]) {
    const result = parseAssistantTaskDraft(create(draft).taskDraft, today);
    assert.equal(result.action, undefined);
    assert.match(result.clarification, expected);
  }
});

test('omitted timer or recurrence settings stay unset for app defaults', () => {
  for (const kind of ['timer', 'recurring']) {
    assert.deepEqual(
      parseAssistantAction(create({ kind }), today),
      create({ kind }),
    );
  }
});

test('existing action contracts retain positional targets and grocery quantities', () => {
  for (const action of [
    { type: 'create_task', targets: ['Дело'] },
    { type: 'create_timer_task', targets: ['Дело', 'Дом', '45'] },
    { type: 'create_recurring', targets: ['Дело', 'Дом', '2', 'weeks'] },
    { type: 'add_task_to_today', targets: ['Дело'] },
    { type: 'need_groceries', targets: ['Сыр'], quantities: ['200 г'] },
  ]) {
    assert.deepEqual(parseAssistantAction(action, today), action);
  }
});
