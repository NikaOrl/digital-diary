let context: AudioContext | undefined;

export function prepareFocusSignal() {
  if (typeof AudioContext === 'undefined') return;
  try {
    context ??= new AudioContext();
    void context.resume().catch(() => undefined);
  } catch {
    // Sound is optional if the browser blocks audio.
  }
}

export function playFocusSignal() {
  if (!context || context.state !== 'running') return;
  const audio = context;
  [523, 659, 784].forEach((frequency, index) => {
    const start = audio.currentTime + index * 0.18;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.13, start + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.29);
    tone.onended = () => {
      tone.disconnect();
      volume.disconnect();
    };
  });
}
