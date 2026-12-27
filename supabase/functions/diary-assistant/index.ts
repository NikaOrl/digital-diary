import { isDiaryDate } from '../_shared/diaryAssistantDate.ts';
import { answer, ProviderError, transcript } from './openai.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const audioFormats: Readonly<Record<string, string>> = {
  'audio/webm': 'webm',
  'audio/mp4': 'mp4',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mpeg': 'mp3',
};
const maxAudio = 6 * 1024 * 1024;
const maxText = 40_000;

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

async function quota(authorization: string, operation: string) {
  const response = await fetch(
    `${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/reserve_diary_assistant`,
    {
      method: 'POST',
      headers: {
        Authorization: authorization,
        apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ operation_name: operation }),
      signal: AbortSignal.timeout(8000),
    },
  );
  if (response.status === 401 || response.status === 403) return 'forbidden';
  if (!response.ok) throw new Error('Quota unavailable');
  return response.json();
}

async function limitedBody(request: Request, limit: number) {
  if (Number(request.headers.get('content-length')) > limit || !request.body)
    return;
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) return new Blob(chunks);
    size += value.byteLength;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      return;
    }
    chunks.push(Uint8Array.from(value));
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS')
    return new Response(null, { headers: cors });
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer '))
    return json({ error: 'forbidden' }, 401);
  const operation = new URL(request.url).searchParams.get('operation');
  if (
    operation !== 'status' &&
    operation !== 'message' &&
    operation !== 'transcribe'
  )
    return json({ error: 'invalid_request' }, 400);

  try {
    if ((await quota(authorization, 'status')) !== 'ok')
      return json({ error: 'forbidden' }, 403);
    const key = Deno.env.get('OPENAI_API_KEY');
    if (!key) return json({ error: 'not_configured' }, 503);
    if (operation === 'status') return json({ available: true });

    const body = await limitedBody(
      request,
      operation === 'message' ? maxText : maxAudio + 65_536,
    );
    if (!body) return json({ error: 'too_large' }, 413);
    let execute: () => Promise<unknown>;
    if (operation === 'transcribe') {
      const contentType = request.headers.get('content-type') ?? '';
      const form = await new Response(body, {
        headers: { 'Content-Type': contentType },
      })
        .formData()
        .catch(() => null);
      const audio = form?.get('audio');
      const extension =
        audio instanceof File
          ? audioFormats[audio.type.split(';')[0]]
          : undefined;
      if (
        !(audio instanceof File) ||
        !extension ||
        !audio.size ||
        audio.size > maxAudio
      )
        return json({ error: 'invalid_audio' }, 400);
      execute = () => transcript(key, audio, extension);
    } else {
      const payload = await body
        .text()
        .then((text) => JSON.parse(text))
        .catch(() => null);
      const message =
        typeof payload?.message === 'string' ? payload.message.trim() : '';
      const context =
        typeof payload?.context === 'string' ? payload.context : '';
      const today: unknown = payload?.today;
      if (
        !message ||
        message.length > 4000 ||
        context.length > 3000 ||
        (today !== undefined && !isDiaryDate(today))
      )
        return json({ error: 'invalid_request' }, 400);
      execute = () => answer(key, message, context, today);
    }

    const reserved = await quota(authorization, operation);
    if (reserved !== 'ok')
      return json(
        { error: reserved === 'quota' ? 'quota' : 'forbidden' },
        reserved === 'quota' ? 429 : 403,
      );
    return json(await execute());
  } catch (error) {
    if (
      error instanceof ProviderError &&
      [401, 403, 429].includes(error.status)
    )
      return json({ error: 'provider_unavailable' }, 503);
    return json({ error: 'assistant_unavailable' }, 502);
  }
});
