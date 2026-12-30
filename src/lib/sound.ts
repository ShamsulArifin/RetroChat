let audioCtx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

function ensureAudio(): AudioContext | null {
  if (!enabled) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playTone(freq: number, duration = 0.06, type: OscillatorType = 'square', gainVal = 0.045, slideTo?: number): void {
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Audio is decorative; ignore autoplay / context errors.
  }
}

export const SFX = {
  key: () => playTone(760 + Math.random() * 120, 0.018, 'square', 0.012),
  send: () => playTone(520, 0.07, 'square', 0.035, 880),
  receive: () => {
    playTone(660, 0.065, 'square', 0.04);
    setTimeout(() => playTone(990, 0.08, 'square', 0.04), 70);
  },
  connect: () => {
    playTone(440, 0.07, 'triangle', 0.05);
    setTimeout(() => playTone(660, 0.07, 'triangle', 0.05), 80);
    setTimeout(() => playTone(880, 0.12, 'triangle', 0.05), 160);
  },
  error: () => playTone(220, 0.12, 'sawtooth', 0.04, 150),
};
