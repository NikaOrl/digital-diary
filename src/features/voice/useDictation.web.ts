import { useCallback, useEffect, useRef, useState } from 'react';

import { disposeTranscriber, transcribe } from './transcribe.web';

type Phase = 'idle' | 'permission' | 'recording' | 'loading' | 'transcribing';

type Recording = {
  controller: AbortController;
  recorder?: MediaRecorder;
  stream?: MediaStream;
  timeout?: number;
};

function release(recording: Recording) {
  window.clearTimeout(recording.timeout);
  recording.stream?.getTracks().forEach((track) => track.stop());
}

function cancelRecording(current: { current: Recording | null }) {
  const recording = current.current;
  if (!recording) return;
  current.current = null;
  recording.controller.abort();
  release(recording);
}

function microphoneError(error: unknown) {
  if (error instanceof DOMException && error.name === 'NotAllowedError')
    return 'Разреши доступ к микрофону в настройках сайта.';
  return 'Не удалось включить микрофон. Проверь, что он подключён.';
}

export function useDictation(
  onText: (text: string) => void,
  cloud?: (audio: Blob, signal: AbortSignal) => Promise<string>,
) {
  const callbacks = useRef({ onText, cloud });
  useEffect(() => {
    callbacks.current = { onText, cloud };
  }, [onText, cloud]);
  const current = useRef<Recording | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const supported =
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined' &&
    (Boolean(cloud) ||
      (typeof AudioContext !== 'undefined' &&
        typeof OfflineAudioContext !== 'undefined'));

  const cancel = useCallback(() => {
    cancelRecording(current);
    setError('');
    setPhase('idle');
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', cancel);
    return () => {
      window.removeEventListener('pagehide', cancel);
      cancelRecording(current);
      disposeTranscriber();
    };
  }, [cancel]);

  async function start() {
    if (!supported || current.current) return;
    const recording: Recording = { controller: new AbortController() };
    const { signal } = recording.controller;
    current.current = recording;
    setPhase('permission');
    setError('');

    function finish(message = '') {
      release(recording);
      if (signal.aborted || current.current !== recording) return;
      current.current = null;
      setError(message);
      setPhase('idle');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recording.stream = stream;
      if (signal.aborted) {
        release(recording);
        return;
      }

      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recording.recorder = recorder;
      recorder.addEventListener('dataavailable', ({ data }) => {
        if (data.size) chunks.push(data);
      });
      recorder.addEventListener('error', () =>
        finish('Запись прервалась. Попробуй ещё раз.'),
      );
      recorder.addEventListener('stop', () => {
        release(recording);
        if (signal.aborted || current.current !== recording) return;
        if (!chunks.length) {
          finish('Запись пуста. Попробуй ещё раз.');
          return;
        }
        const audio = new Blob(chunks, {
          type: recorder.mimeType || chunks[0].type,
        });
        const { cloud } = callbacks.current;
        setPhase(cloud ? 'transcribing' : 'loading');
        const result = cloud
          ? cloud(audio, signal)
          : transcribe(audio, signal, () => setPhase('transcribing'));
        void result
          .then((text) => {
            if (signal.aborted) return;
            if (text) callbacks.current.onText(text);
            finish(text ? '' : 'Речь не распознана. Попробуй ещё раз.');
          })
          .catch((error: unknown) =>
            finish(
              cloud && error instanceof Error
                ? error.message
                : 'Не удалось распознать запись. Проверь соединение и попробуй ещё раз.',
            ),
          );
      });
      recorder.start();
      setPhase('recording');
      recording.timeout = window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 60_000);
    } catch (failure) {
      finish(microphoneError(failure));
    }
  }

  function stop() {
    const recorder = current.current?.recorder;
    if (recorder?.state === 'recording') recorder.stop();
  }

  return { cancel, error, phase, start, stop, supported };
}
