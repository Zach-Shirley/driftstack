// All sound is synthesised with Web Audio: no audio files.
// Music: an original icy arpeggio piece (bell plucks over a slow pad and soft brushed hats).

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'driftstack';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.3;

function impulse(c: AudioContext) {
  const len = c.sampleRate * 2.2;
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver(); verb.buffer = impulse(ctx);
  const wet = ctx.createGain(); wet.gain.value = 0.35; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master); sfxBus.connect(verb);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}

export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

let noiseBuf: AudioBuffer | null = null;
function noise(c: AudioContext) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

// FM bell: crisp glassy pluck
function bell(bus: AudioNode, t: number, f: number, vol: number, dur = 0.9) {
  const c = ctx!;
  const car = c.createOscillator(); car.frequency.value = f;
  const mod = c.createOscillator(); mod.frequency.value = f * 3.5;
  const mg = c.createGain(); mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur);
  mod.connect(mg).connect(car.frequency);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  car.connect(g).connect(bus);
  car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
}
function hiss(bus: AudioNode, t: number, vol: number, dur: number, freq = 7000, type: BiquadFilterType = 'highpass') {
  const c = ctx!;
  const n = c.createBufferSource(); n.buffer = noise(c);
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(bus); n.start(t); n.stop(t + dur + 0.05);
}
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'triangle', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}

export type Sfx = 'move' | 'rotate' | 'lock' | 'drop' | 'hold' | 'clear1' | 'clear2' | 'clear3' | 'avalanche' | 'gem' | 'over' | 'win' | 'click' | 'level';
export function sfx(kind: Sfx) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'move': tone(sfxBus, t, 1800, 0.025, 0.03, 'sine'); break;
    case 'rotate': bell(sfxBus, t, 1568, 0.05, 0.12); break;
    case 'hold': bell(sfxBus, t, 784, 0.06, 0.25); bell(sfxBus, t + 0.06, 1175, 0.05, 0.25); break;
    case 'lock': tone(sfxBus, t, 180, 0.18, 0.12, 'sine', 90); hiss(sfxBus, t, 0.05, 0.06, 3000); break;
    case 'drop': tone(sfxBus, t, 320, 0.2, 0.18, 'sine', 70); hiss(sfxBus, t, 0.12, 0.15, 1500, 'lowpass'); break;
    case 'clear1': [76, 83].forEach((m, i) => bell(sfxBus, t + i * 0.06, mtof(m), 0.12)); hiss(sfxBus, t, 0.1, 0.4); break;
    case 'clear2': [76, 81, 88].forEach((m, i) => bell(sfxBus, t + i * 0.06, mtof(m), 0.12)); hiss(sfxBus, t, 0.12, 0.5); break;
    case 'clear3': [74, 81, 86, 93].forEach((m, i) => bell(sfxBus, t + i * 0.05, mtof(m), 0.12)); hiss(sfxBus, t, 0.14, 0.6); break;
    case 'avalanche':
      tone(sfxBus, t, 110, 0.35, 0.8, 'sine', 40); hiss(sfxBus, t, 0.3, 1.2, 600, 'lowpass');
      [69, 76, 81, 85, 88, 93].forEach((m, i) => bell(sfxBus, t + 0.1 + i * 0.07, mtof(m), 0.13, 1.4));
      break;
    case 'gem': [88, 95, 100].forEach((m, i) => bell(sfxBus, t + i * 0.08, mtof(m), 0.1, 1.2)); break;
    case 'over': [69, 65, 62, 57].forEach((m, i) => bell(sfxBus, t + i * 0.25, mtof(m), 0.12, 1.5)); break;
    case 'win': [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => bell(sfxBus, t + i * 0.07, mtof(m), 0.11, 1.5)); break;
    case 'level': [81, 88].forEach((m, i) => bell(sfxBus, t + i * 0.1, mtof(m), 0.1, 1)); break;
    case 'click': bell(sfxBus, t, 1318, 0.05, 0.12); break;
  }
}

// ---- music ----
let timer = 0, step = 0, next = 0;
let tempo = 96;
export function setTempo(speed: number) { tempo = Math.min(132, 96 + (speed - 1) * 4); }
// D minor-ish: Dm9 – Bbmaj7 – Gm9 – A7sus (as arpeggio pools)
const CHORDS = [[62, 65, 69, 72, 76], [58, 62, 65, 69, 74], [55, 58, 62, 65, 69], [57, 62, 64, 67, 71]];
const PATTERN = [0, 2, 4, 3, 1, 3, 2, 4, 0, 3, 4, 2, 1, 2, 3, 4];
const LEAD = [-1, -1, 81, -1, -1, -1, 79, 77, -1, -1, 76, -1, 74, -1, -1, -1];

function scheduleStep(t: number, s: number) {
  const c = ctx!;
  const st = 60 / tempo / 4; // sixteenths
  const bar = Math.floor(s / 16) % 4;
  const pos = s % 16;
  const chord = CHORDS[bar];
  const cycle = Math.floor(s / 64);
  if (pos % 2 === 0 || cycle % 2 === 1) bell(musicBus, t, mtof(chord[PATTERN[pos]] + 12), 0.035, 0.5);
  if (pos % 4 === 2) hiss(musicBus, t, 0.025, 0.05, 9000);
  if (pos === 0 || pos === 10) tone(musicBus, t, mtof(chord[0] - 24), 0.12, st * 6, 'sine');
  if (pos === 0) {
    for (const m of [chord[0] - 12, chord[2] - 12, chord[4] - 12]) {
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.028, t + 0.6); g.gain.linearRampToValueAtTime(0.0001, t + st * 16);
      o.connect(g).connect(musicBus); o.start(t); o.stop(t + st * 16 + 0.05);
    }
  }
  if (cycle % 4 >= 2 && LEAD[pos] > 0) bell(musicBus, t, mtof(LEAD[pos] - (bar === 3 ? 2 : 0)), 0.05, 1.2);
}

function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += 60 / tempo / 4; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
