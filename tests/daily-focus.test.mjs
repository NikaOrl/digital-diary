import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../diary.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
});
const { initial, decode, logFocus, dailyTaskCompletion, removeFocusEntry } =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
  );

test('manual time adds to a timer once per task and day, including restored history', () => {
  const date = '2026-12-26';
  const timer = {
    id: '1',
    taskId: 'work',
    date,
    category: 'personal',
    source: 'timer',
    minutes: 10,
  };
  const manual = { ...timer, id: '2', source: 'manual', minutes: 15 };
  const logged = logFocus(logFocus(initial, timer), manual);
  assert.equal(logFocus(logged, manual), logged);
  const restored = decode(
    JSON.stringify({ ...logged, focusLog: [timer, manual] }),
  );
  assert.deepEqual(restored.focusLog, [{ ...manual, minutes: 25 }]);
  const other = logFocus(restored, { ...timer, id: '3', taskId: 'other' });
  const next = logFocus(other, { ...timer, id: '4', date: '2026-12-27' });
  assert.equal(next.focusLog.length, 3);
  assert.equal(removeFocusEntry(next, manual.id).focus[date], 10);
});

test('daily content upgrades legacy defaults and keeps custom goals', () => {
  for (const [minutes, goal] of [
    [20, 60],
    [25, 60],
    [45, 45],
  ]) {
    assert.equal(
      dailyTaskCompletion({
        source: { kind: 'content' },
        completion: { kind: 'focus', minutes },
      }).minutes,
      goal,
    );
  }
});
