import assert from 'node:assert/strict';
import { test } from 'node:test';

import { taskDraftDecision } from '../src/features/voice/taskDraftDecision.ts';

test('requires a separate ready draft before a short confirmation can save', () => {
  assert.equal(taskDraftDecision('Да, сохрани.', true, true), 'save');
  assert.equal(taskDraftDecision('Сохрани!', true, false), undefined);
  assert.equal(taskDraftDecision('Сохрани!', false, true), undefined);
  assert.equal(
    taskDraftDecision('В описании оставь «сохрани»', true, true),
    undefined,
  );
});

test('can cancel an invalid draft, without treating edits as cancellation', () => {
  assert.equal(taskDraftDecision('Отмена.', true, false), 'cancel');
  assert.equal(taskDraftDecision('Отмени дедлайн', true, true), undefined);
  assert.equal(taskDraftDecision('Да', true, true), undefined);
});
