let audioCtx: AudioContext | null = null;

function ctx(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

function tone(freq: number, startTime: number, duration: number, volume: number, type: OscillatorType = "sine") {
  const c = ctx();
  if (!c) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.connect(gain);
  gain.connect(c.destination);
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  osc.start(startTime);
  osc.stop(startTime + duration);
}

export function playCorrect() {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  tone(523, now, 0.1, 0.14);
  tone(659, now + 0.07, 0.12, 0.12);
}

export function playWrong() {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.connect(gain);
  gain.connect(c.destination);
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc.start(now);
  osc.stop(now + 0.18);
}

export function playStreakHit() {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  [523, 659, 784].forEach((freq, i) => tone(freq, now + i * 0.08, 0.18, 0.13));
}

export function playMissionClear() {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  [523, 659, 784, 1047].forEach((freq, i) => tone(freq, now + i * 0.11, 0.28, 0.16));
}

export function playMissionFail() {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  [392, 330, 262].forEach((freq, i) => tone(freq, now + i * 0.14, 0.22, 0.14));
}

// A satisfying "pop" for tapping/squashing a threat bubble — distinct from the
// generic correct-answer chime so the tap itself feels physical.
export function playSquash() {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.connect(gain);
  gain.connect(c.destination);
  osc.type = "square";
  osc.frequency.setValueAtTime(180, now);
  osc.frequency.exponentialRampToValueAtTime(40, now + 0.09);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
  osc.start(now);
  osc.stop(now + 0.1);
  tone(880, now + 0.06, 0.09, 0.1);
}

export function playCompromised() {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.connect(gain);
  gain.connect(c.destination);
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(180, now);
  osc.frequency.exponentialRampToValueAtTime(45, now + 0.9);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
  osc.start(now);
  osc.stop(now + 0.95);
}
