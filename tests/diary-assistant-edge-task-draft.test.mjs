import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

async function loadEdge(file) {
  const { outputFiles } = await build({
    entryPoints: [
      fileURLToPath(
        new URL(
          `../supabase/functions/diary-assistant/${file}`,
          import.meta.url,
        ),
      ),
    ],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  });
  return import(
    `data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`
  );
}
const { answer } = await loadEdge('openai.ts');

const today = '2026-12-31';
const legacy = { type: 'complete_task', targets: ['Уборка'] };
const create = (taskDraft) => ({
  type: 'create_task_draft',
  targets: [],
  quantities: null,
  taskDraft: { kind: 'manual', title: 'Починить кран', ...taskDraft },
});

function completedResponse(actions) {
  return Response.json({
    status: 'completed',
    output: [
      {
        type: 'message',
        content: [
          {
            type: 'output_text',
            text: JSON.stringify({ text: 'Проверь изменения.', actions }),
          },
        ],
      },
    ],
  });
}

function providerResponse(t, actions) {
  return t.mock.method(globalThis, 'fetch', async () =>
    completedResponse(actions),
  );
}

test('cloud emits a strict named draft schema and forwards the diary-local day', async (t) => {
  const fetch = providerResponse(t, [create({ date: 'на завтра' })]);
  const reply = await answer(
    'test',
    'Добавь починить кран на завтра',
    'контекст',
    today,
  );
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.match(url, /\/responses$/);
  const payload = JSON.parse(options.body);
  assert.deepEqual(JSON.parse(payload.input), {
    message: 'Добавь починить кран на завтра',
    context: 'контекст',
    today,
  });
  const item = payload.text.format.schema.properties.actions.items;
  assert.ok(item.properties.type.enum.includes('create_task_draft'));
  assert.ok(item.required.includes('taskDraft'));
  const schema = item.properties.taskDraft.anyOf[0];
  assert.deepEqual(schema.required, Object.keys(schema.properties));
  assert.equal(schema.additionalProperties, false);
  assert.equal(reply.action.taskDraft.date, '2027-01-01');
});

test('cloud clarifies invalid draft fields without dropping other valid actions', async (t) => {
  providerResponse(t, [create({ date: 'к лету' }), legacy]);
  const reply = await answer(
    'test',
    'Добавь починить кран к лету и закрой уборку',
    '',
    today,
  );
  assert.match(reply.text, /Уточни дату выполнения/);
  assert.deepEqual(reply.actions, [legacy]);
});

test('Edge HTTP message validates and passes diary today without server-date fallback', async (t) => {
  let handler;
  globalThis.Deno = {
    env: {
      get: (name) =>
        name === 'SUPABASE_URL' ? 'https://test.invalid' : 'test',
    },
    serve: (callback) => {
      handler = callback;
    },
  };
  t.after(() => {
    delete globalThis.Deno;
  });
  await loadEdge('index.ts');

  t.mock.method(globalThis, 'fetch', async (url) =>
    url.startsWith('https://test.invalid')
      ? Response.json('ok')
      : completedResponse([create({ date: 'завтра' })]),
  );
  const send = (payload) =>
    handler(
      new Request('https://test.invalid/diary-assistant?operation=message', {
        method: 'POST',
        headers: { authorization: 'Bearer test' },
        body: JSON.stringify({ message: 'Добавь починить кран', ...payload }),
      }),
    );
  const response = await send({ today });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).action?.taskDraft.date, '2027-01-01');
  const invalid = await send({ today: '2026-02-29' });
  assert.equal(invalid.status, 400);
  const noToday = await send({});
  assert.match((await noToday.json()).text, /Уточни дату выполнения/);
});
