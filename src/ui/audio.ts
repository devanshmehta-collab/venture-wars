/** Locally synthesised sound effects (Web Audio). No samples, no copyrighted material. */
let ctx: AudioContext | null = null;
let enabled = true;
let volume = 0.5;

export function configureAudio(on: boolean, vol: number) { enabled = on; volume = vol; }
function ac(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}
function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.2, delay = 0, slideTo?: number) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * volume), t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}
const chord = (notes: number[], dur: number, type: OscillatorType, gain: number, stagger = 0) => notes.forEach((n, i) => tone(n, dur, type, gain, i * stagger));

export const sfx = {
  click: () => tone(520, 0.05, 'triangle', 0.08),
  arrive: () => { tone(110, 0.5, 'sine', 0.3, 0, 90); tone(220, 0.35, 'triangle', 0.1, 0.12); tone(330, 0.45, 'sine', 0.08, 0.2); },
  offer: () => { tone(660, 0.12, 'triangle', 0.16); tone(880, 0.2, 'triangle', 0.14, 0.1); },
  notify: () => tone(740, 0.16, 'sine', 0.14),
  deal: () => chord([392, 494, 587, 784], 0.7, 'triangle', 0.14, 0.09),
  fail: () => { tone(300, 0.3, 'sawtooth', 0.09, 0, 150); tone(180, 0.5, 'sine', 0.13, 0.1, 110); },
  report: () => { chord([262, 330, 392], 0.5, 'sine', 0.12, 0.12); tone(523, 0.8, 'triangle', 0.1, 0.4); },
  achievement: () => chord([523, 659, 784, 1047], 0.55, 'triangle', 0.13, 0.08),
  bid: () => { tone(494, 0.09, 'square', 0.07); tone(740, 0.14, 'triangle', 0.13, 0.08); },
  tension: () => { tone(98, 0.9, 'sawtooth', 0.05, 0, 92); tone(147, 0.9, 'sine', 0.06, 0.05, 140); },
  cash: () => { tone(1568, 0.07, 'triangle', 0.09); tone(2093, 0.12, 'triangle', 0.08, 0.06); tone(1319, 0.2, 'sine', 0.06, 0.12); },
  crash: () => { tone(120, 0.7, 'sawtooth', 0.12, 0, 45); tone(70, 0.9, 'sine', 0.16, 0.05, 38); },
  insight: () => { tone(880, 0.1, 'sine', 0.1); tone(1175, 0.18, 'sine', 0.09, 0.09); },
  tick: () => tone(1200, 0.025, 'square', 0.04),
  rank: () => { tone(330, 0.12, 'triangle', 0.1); tone(440, 0.14, 'triangle', 0.1, 0.1); },
  whoosh: () => tone(300, 0.35, 'sine', 0.05, 0, 900),
  finish: () => { chord([262, 330, 392, 523], 1.1, 'triangle', 0.13, 0.15); chord([392, 494, 587, 784], 1.4, 'sine', 0.1, 0.15); },
};
