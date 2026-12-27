import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: [
    fileURLToPath(
      new URL('../src/features/voice/localTaskRefinement.ts', import.meta.url),
    ),
  ],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const { refineLocalTaskDraft } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);

const today = '2026-01-15';
const manual = {
  kind: 'manual',
  title: 'Починить микроволновку',
  description: 'Докупить отвёртку',
  startsOn: '2026-02-01',
  deadline: '2026-02-28',
};
const draft = (text, previous = manual) =>
  refineLocalTaskDraft(text, previous, today)?.action?.taskDraft;

test('adds a deadline without dropping availability or description', () => {
  assert.deepEqual(draft('нет, дедлайн до апреля'), {
    ...manual,
    deadline: '2026-03-31',
  });
});

test('can remove optional fields and switch the scheduling mode', () => {
  const { deadline, ...rest } = manual;
  assert.deepEqual(draft('убери дедлайн'), rest);
  assert.deepEqual(draft('на завтра'), {
    kind: 'manual',
    title: manual.title,
    description: manual.description,
    date: '2026-01-16',
  });
});

test('switches task types and can correct timer duration', () => {
  const timer = {
    kind: 'timer',
    title: manual.title,
    description: manual.description,
  };
  assert.deepEqual(draft('сделай по таймеру'), timer);
  assert.deepEqual(draft('нет, 45 минут', timer), {
    ...timer,
    focusMinutes: 45,
  });
});
