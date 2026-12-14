// Sound effects and a simple background beat, made with the Web Audio API (no audio files).
const MUTE_KEY = 'neon-muted';
let ctx = null;
let master = null;
let muted = localStorage.getItem(MUTE_KEY) === '1';
let beatTimer = null;
let nextBeat = 0;
let beatIndex = 0;
let bpm = 120;

/** Must be called from a user gesture (tap / key) – browsers block audio before that. */
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function isMuted() { return muted; }

export function setMuted(value) {
  muted = value;
  localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  if (master) master.gain.value = muted ? 0 : 0.5;
}

function tone(freq, endFreq, dur, type = 'square', vol = 0.15, when = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const noiseBuffers = new Map(); // made once per length, then reused

function noiseBuffer(dur) {
  if (!noiseBuffers.has(dur)) {
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    noiseBuffers.set(dur, buf);
  }
  return noiseBuffers.get(dur);
}

function noise(dur, vol, when = 0, highpass = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const buf = noiseBuffer(dur);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  let node = src;
  if (highpass) {
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = highpass;
    node = src.connect(f);
  }
  node.connect(gain).connect(master);
  src.start(t);
}

export const sfx = {
  jump: () => tone(320, 640, 0.09, 'square', 0.08),
  coin: () => { tone(988, 988, 0.06, 'square', 0.07); tone(1319, 1319, 0.12, 'square', 0.07, 0.06); },
  orb: () => tone(500, 1400, 0.15, 'sine', 0.18),
  pad: () => tone(180, 1200, 0.25, 'sawtooth', 0.1),
  milestone: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.1, 'triangle', 0.15, i * 0.07)),
  death: () => { noise(0.4, 0.35); tone(220, 40, 0.4, 'sawtooth', 0.15); },
};

// ----- Background beat: kick on every beat, hi-hat in between, bass on the off-beat -----
function scheduleBeats() {
  if (!ctx) return;
  const spb = 60 / bpm / 2; // eighth notes
  while (nextBeat < ctx.currentTime + 0.15) {
    const when = nextBeat - ctx.currentTime;
    if (!muted) {
      if (beatIndex % 2 === 0) tone(150, 40, 0.18, 'sine', 0.5, when);           // kick
      else noise(0.04, 0.06, when, 7000);                                         // hi-hat
      if (beatIndex % 4 === 3) tone(110, 110, 0.12, 'triangle', 0.12, when);      // bass
    }
    nextBeat += spb;
    beatIndex++;
  }
}

export function startBeat() {
  if (!ctx || beatTimer) return;
  nextBeat = ctx.currentTime + 0.05;
  beatIndex = 0;
  beatTimer = setInterval(scheduleBeats, 50);
}

export function stopBeat() {
  clearInterval(beatTimer);
  beatTimer = null;
}

/** The beat speeds up with the game. */
export function setTempo(speed) {
  bpm = 110 + (speed - 9.5) * 6;
}
