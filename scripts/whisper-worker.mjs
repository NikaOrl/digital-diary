import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;

const model = 'onnx-community/whisper-base';
let recognizer;

self.addEventListener('message', async ({ data }) => {
  try {
    recognizer ??= pipeline('automatic-speech-recognition', model, {
      device: 'wasm',
      dtype: 'q8',
      revision: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
    });
    const recognize = await recognizer;
    self.postMessage({ type: 'ready' });
    const result = await recognize(data, {
      language: 'russian',
      task: 'transcribe',
      chunk_length_s: 25,
      stride_length_s: 4,
    });
    const text =
      (Array.isArray(result) ? result[0]?.text : result.text)?.trim() ?? '';
    self.postMessage({ type: 'result', text });
  } catch {
    recognizer = undefined;
    self.postMessage({ type: 'error' });
  }
});
