let enabled = true;
let ctx: AudioContext | null = null;

export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

function audio(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(
  audioCtx: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  volume = 0.04,
  type: OscillatorType = 'triangle'
): void {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, audioCtx.currentTime + start);
  gain.gain.setValueAtTime(0, audioCtx.currentTime + start);
  gain.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + start + 0.012);
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    audioCtx.currentTime + start + duration
  );
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(audioCtx.currentTime + start);
  osc.stop(audioCtx.currentTime + start + duration + 0.02);
}

export type SoundName = 'click' | 'dice' | 'diceStop' | 'win' | 'lose' | 'conquer' | 'merge' | 'select' | 'drawTick';

export function playSound(name: SoundName): void {
  const audioCtx = audio();
  if (!audioCtx) return;
  switch (name) {
    case 'click':
      {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const start = audioCtx.currentTime;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(380, start);
        osc.frequency.exponentialRampToValueAtTime(300, start + 0.075);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.01872, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.1);
      }
      break;
    case 'select':
      tone(audioCtx, 660, 0, 0.05, 0.0312, 'sine');
      break;
    case 'drawTick':
      tone(audioCtx, 300, 0, 0.035, 0.01872, 'triangle');
      break;
    case 'dice':
      {
        tone(audioCtx, 390 + Math.random() * 120, 0, 0.075, 0.022, 'triangle');
      }
      break;
    case 'diceStop':
      tone(audioCtx, 660 + Math.random() * 90, 0, 0.11, 0.035, 'sine');
      tone(audioCtx, 990 + Math.random() * 80, 0.025, 0.13, 0.012, 'sine');
      break;
    case 'win':
      [523.25, 659.25, 783.99].forEach((f, i) =>
        tone(audioCtx, f, i * 0.1, 0.24, 0.05, 'triangle')
      );
      break;
    case 'conquer':
      [392, 523.25, 659.25, 783.99].forEach((f, i) =>
        tone(audioCtx, f, i * 0.07, 0.2, 0.045, 'triangle')
      );
      break;
    case 'merge':
      {
        const start = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(190, start);
        osc.frequency.exponentialRampToValueAtTime(540, start + 0.42);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.045, start + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.62);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.64);
        tone(audioCtx, 392, 0.18, 0.36, 0.028, 'triangle');
        tone(audioCtx, 587.33, 0.32, 0.42, 0.023, 'sine');
      }
      break;
    case 'lose':
      [392, 329.63, 261.63].forEach((f, i) =>
        tone(audioCtx, f, i * 0.12, 0.28, 0.05, 'sawtooth')
      );
      break;
  }
}
