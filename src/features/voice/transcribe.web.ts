const sampleRate = 16_000;
let worker: Worker | undefined;

export function disposeTranscriber() {
  worker?.terminate();
  worker = undefined;
}

async function decodeRecording(recording: Blob) {
  const decoder = new AudioContext();
  try {
    const decoded = await decoder.decodeAudioData(
      await recording.arrayBuffer(),
    );
    const mono = new OfflineAudioContext(
      1,
      Math.max(1, Math.ceil(decoded.duration * sampleRate)),
      sampleRate,
    );
    const source = mono.createBufferSource();
    source.buffer = decoded;
    source.connect(mono.destination);
    source.start();
    return (await mono.startRendering()).getChannelData(0);
  } finally {
    await decoder.close();
  }
}

export async function transcribe(
  recording: Blob,
  signal: AbortSignal,
  onRecognizing: () => void,
) {
  const audio = await decodeRecording(recording);
  signal.throwIfAborted();
  const workerUrl = new URL(
    './voice-runtime/whisper-worker.js',
    window.location.href,
  );
  const active = (worker ??= new Worker(workerUrl, { type: 'module' }));

  return new Promise<string>((resolve, reject) => {
    function cleanup() {
      active.removeEventListener('message', receive);
      active.removeEventListener('error', fail);
      signal.removeEventListener('abort', cancel);
    }

    function fail() {
      cleanup();
      disposeTranscriber();
      reject(new Error('Whisper could not process the recording.'));
    }

    function cancel() {
      cleanup();
      disposeTranscriber();
      reject(signal.reason);
    }

    function receive(event: MessageEvent<{ type: string; text?: string }>) {
      if (event.data.type === 'ready') onRecognizing();
      if (event.data.type === 'error') fail();
      if (event.data.type === 'result') {
        cleanup();
        resolve(event.data.text ?? '');
      }
    }

    active.addEventListener('message', receive);
    active.addEventListener('error', fail);
    signal.addEventListener('abort', cancel, { once: true });
    active.postMessage(audio, [audio.buffer]);
  });
}
