// Web Audio 合成器：吉他(Karplus-Strong)、鋼琴、電鋼琴(FM)、貝斯、鼓組與排程器
import { mtof, clamp } from './theory.js';

let ctx = null, master, comp, revIn, mainBus, noiseBuf, pianoWave;
let volume = 0.8;
const ksCache = new Map();

function init() {
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = volume;
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4;
  comp.attack.value = 0.003; comp.release.value = 0.2;
  const shelf = ctx.createBiquadFilter(); // 削掉刺耳高頻
  shelf.type = 'highshelf'; shelf.frequency.value = 4500; shelf.gain.value = -6;
  master.connect(shelf);
  shelf.connect(comp);
  comp.connect(ctx.destination);
  const conv = ctx.createConvolver();
  conv.buffer = impulse(1.7, 3);
  revIn = ctx.createGain();
  revIn.gain.value = 0.16;
  revIn.connect(conv);
  conv.connect(master);
  mainBus = createBus();
  const len = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const n = 24, real = new Float32Array(n), imag = new Float32Array(n);
  for (let i = 1; i < n; i++) imag[i] = (1 / Math.pow(i, 1.55)) * (i === 2 ? 1.25 : i === 3 ? 1.1 : 1);
  pianoWave = ctx.createPeriodicWave(real, imag);
}
function impulse(dur, decay) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}
export function ready() { if (!ctx) init(); return ctx; }
export function unlock() {
  ready();
  if (ctx.state !== 'running') ctx.resume();
  try { // iOS：播放一段無聲 buffer 解鎖
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch { /* ignore */ }
}
export const now = () => ready().currentTime;
export function latency() { ready(); return (ctx.outputLatency || 0) + (ctx.baseLatency || 0); }
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
/** 最終輸出（錄音時把伴奏也錄進去用） */
export function outputNode() { ready(); return comp; }
export function createBus(gain = 1) {
  ready();
  const g = ctx.createGain();
  g.gain.value = gain;
  g.connect(master);
  g.connect(revIn);
  return g;
}

// ---------- Karplus-Strong ----------
const KS = {
  guitar: { tau: 1.0, bright: 0.3, lp: 0.2, dur: 3, amp: 0.8 },
  bass: { tau: 1.3, bright: 0.22, lp: 0.12, dur: 2.4, amp: 1.0 },
};
function renderKS(freq, kind) {
  const p = KS[kind], sr = ctx.sampleRate;
  const N = Math.max(2, Math.floor(sr / freq - 0.5));
  const len = Math.floor(sr * p.dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const out = buffer.getChannelData(0);
  const ring = new Float32Array(N);
  let y = 0, mean = 0;
  for (let i = 0; i < N; i++) { y += p.bright * ((Math.random() * 2 - 1) - y); ring[i] = y; mean += y; }
  mean /= N;
  for (let i = 0; i < N; i++) ring[i] -= mean;
  const d = Math.exp(-1 / (freq * p.tau));
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const a = ring[idx], nx = idx + 1 === N ? 0 : idx + 1;
    ring[idx] = d * 0.5 * (a + ring[nx]);
    out[i] = a;
    idx = nx;
  }
  let z = 0, peak = 0;
  for (let i = 0; i < len; i++) { z += p.lp * (out[i] - z); out[i] = z; peak = Math.max(peak, Math.abs(z)); }
  const g = peak > 0 ? 0.9 / peak : 1, fade = Math.min(4096, len);
  for (let i = 0; i < len; i++) out[i] *= g * (i > len - fade ? (len - i) / fade : 1);
  return { buffer, rate: freq / (sr / (N + 0.5)) };
}

function handle(g, nodes) {
  return {
    stop(at) {
      const t = Math.max(at ?? ctx.currentTime, ctx.currentTime);
      if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(t);
      else { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); }
      g.gain.setTargetAtTime(0, t, 0.025);
      for (const n of nodes) { try { n.stop(t + 0.25); } catch { /* ignore */ } }
    },
  };
}

function ks(midi, t, dur, vel, dest, kind) {
  const key = kind + midi;
  let e = ksCache.get(key);
  if (!e) { e = renderKS(mtof(midi), kind); ksCache.set(key, e); }
  const src = ctx.createBufferSource();
  src.buffer = e.buffer;
  src.playbackRate.value = e.rate;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vel * KS[kind].amp, t);
  g.gain.setTargetAtTime(0, t + dur, 0.06);
  src.connect(g);
  g.connect(dest);
  src.start(t);
  src.stop(Math.min(t + dur + 0.5, t + e.buffer.duration / e.rate));
  return handle(g, [src]);
}

function piano(midi, t, dur, vel, dest) {
  const f = mtof(midi);
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
  o1.setPeriodicWave(pianoWave); o2.setPeriodicWave(pianoWave);
  o1.frequency.value = f; o2.frequency.value = f; o2.detune.value = 6; g2.gain.value = 0.45;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 0.4;
  lp.frequency.setValueAtTime(Math.min(f * 6, 6000), t);
  lp.frequency.setTargetAtTime(Math.min(f * 1.8, 3500), t, 0.25);
  const g = ctx.createGain(), peak = vel * 0.3;
  const tau = clamp(1.5 * Math.pow(261 / f, 0.55), 0.25, 2.8);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.004);
  g.gain.setTargetAtTime(0, t + 0.004, tau);
  g.gain.setTargetAtTime(0, t + dur, 0.08);
  o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(dest);
  const st = t + dur + 0.6;
  o1.start(t); o2.start(t); o1.stop(st); o2.stop(st);
  return handle(g, [o1, o2]);
}

function ep(midi, t, dur, vel, dest) {
  const f = mtof(midi);
  const car = ctx.createOscillator(), md = ctx.createOscillator(), mg = ctx.createGain();
  car.frequency.value = f; md.frequency.value = f;
  mg.gain.setValueAtTime(f * 0.8 * vel, t);
  mg.gain.setTargetAtTime(f * 0.12, t, 0.14);
  md.connect(mg); mg.connect(car.frequency);
  const g = ctx.createGain(), peak = vel * 0.17;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.006);
  g.gain.setTargetAtTime(0, t + 0.006, 1.5);
  g.gain.setTargetAtTime(0, t + dur, 0.09);
  car.connect(g); g.connect(dest);
  const st = t + dur + 0.6;
  car.start(t); md.start(t); car.stop(st); md.stop(st);
  return handle(g, [car, md]);
}

// ---------- 真實錄音取樣 ----------
// 取樣來源與授權見 samples/CREDITS.md（皆為 CC BY 3.0）
const NOTE = { C: 0, Cs: 1, D: 2, Ds: 3, E: 4, F: 5, Fs: 6, G: 7, Gs: 8, A: 9, As: 10, B: 11 };
const SAMPLE_SETS = {
  guitar: { dir: 'guitar', names: 'E2 Fs2 A2 C3 Ds3 Fs3 A3 C4 Ds4 Fs4 A4 C5 Ds5 Fs5 A5 C6', amp: 1.2, release: 0.09 },
  piano: { dir: 'piano', names: 'A1 C2 Ds2 Fs2 A2 C3 Ds3 Fs3 A3 C4 Ds4 Fs4 A4 C5 Ds5 Fs5 A5 C6 Ds6 Fs6 A6 C7', amp: 1.3, release: 0.14 },
  bass: { dir: 'bass', names: 'E1 G1 As1 Cs2 E2 G2 As2 Cs3', amp: 1.2, release: 0.06 },
};
const banks = {}; // voice -> { state: 'loading'|'ready'|'error', list: [{midi, buffer, offset, gain}] }
let useSamples = true;
export function setTone(t) { useSamples = t !== 'synth'; }
const nameToMidi = (n) => { const m = /^([A-G]s?)(\d)$/.exec(n); return NOTE[m[1]] + 12 * (+m[2] + 1); };
/** 下載並解碼某個聲部的取樣（只會做一次） */
export function preload(voice) {
  const set = SAMPLE_SETS[voice];
  if (!set || banks[voice]) return banks[voice]?.promise;
  ready();
  const bank = (banks[voice] = { state: 'loading', list: [] });
  bank.promise = Promise.all(set.names.split(' ').map(async (n) => {
    const res = await fetch(`samples/${set.dir}/${n}.mp3`);
    if (!res.ok) throw new Error(n);
    const data = await res.arrayBuffer();
    const buffer = await new Promise((ok, bad) => ctx.decodeAudioData(data, ok, bad));
    return { midi: nameToMidi(n), buffer, ...trim(buffer) };
  })).then((list) => { bank.list = list.sort((a, b) => a.midi - b.midi); bank.state = 'ready'; })
    .catch(() => { bank.state = 'error'; delete banks[voice]; });
  return bank.promise;
}
// 找出開頭無聲的部分並計算音量正規化
function trim(buffer) {
  const d = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  let i = 0;
  while (i < d.length && Math.abs(d[i]) < peak * 0.02) i++;
  return { offset: Math.max(0, i / buffer.sampleRate - 0.002), gain: peak > 0 ? 0.8 / peak : 1 };
}
function sampled(midi, t, dur, vel, dest, voice, mellow) {
  const bank = banks[voice], set = SAMPLE_SETS[voice];
  let s = bank.list[0];
  for (const x of bank.list) if (Math.abs(x.midi - midi) < Math.abs(s.midi - midi)) s = x;
  const src = ctx.createBufferSource();
  src.buffer = s.buffer;
  src.playbackRate.value = Math.pow(2, (midi - s.midi) / 12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel * set.amp * s.gain, t + 0.004);
  g.gain.setTargetAtTime(0, t + dur, set.release);
  let out = src;
  if (mellow) { // 伴奏和弦：更柔和、退到後面
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2200; lp.Q.value = 0.3;
    src.connect(lp); out = lp;
  }
  out.connect(g);
  g.connect(dest);
  src.start(t, s.offset);
  src.stop(t + dur + set.release * 6 + 0.1);
  return handle(g, [src]);
}
const sampleReady = (voice) => {
  if (!useSamples) return false;
  if (!banks[voice]) preload(voice);
  return banks[voice]?.state === 'ready';
};

/** 播放單音。voice: guitar | piano | ep | bass */
export function playNote(midi, { time, dur = 1, vel = 0.8, voice = 'piano', dest } = {}) {
  ready();
  const t = Math.max(time ?? ctx.currentTime, ctx.currentTime);
  dest = dest || mainBus;
  if (voice === 'ep' && sampleReady('piano')) return sampled(midi, t, dur, vel * 0.85, dest, 'piano', true);
  if (voice !== 'ep' && sampleReady(voice)) return sampled(midi, t, dur, vel, dest, voice, false);
  if (voice === 'guitar' || voice === 'bass') return ks(midi, t, dur, vel, dest, voice);
  if (voice === 'ep') return ep(midi, t, dur, vel, dest);
  return piano(midi, t, dur, vel, dest);
}
/** 播放和弦；strum = 每個音的間隔秒數 */
export function playChord(midis, { time, dur = 1.6, vel = 0.7, voice = 'piano', strum = 0, dest } = {}) {
  ready();
  const t = Math.max(time ?? ctx.currentTime, ctx.currentTime);
  return midis.map((m, i) => playNote(m, { time: t + i * strum, dur, vel, voice, dest }));
}

// ---------- 鼓組 ----------
function noise(t, dest, type, freq, amp, decay, q = 0.7) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(amp, t);
  g.gain.exponentialRampToValueAtTime(0.0004, t + decay);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(t, Math.random() * 1.5);
  src.stop(t + decay + 0.05);
}
function tone(t, dest, type, f0, f1, amp, decay) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.6);
  g.gain.setValueAtTime(amp, t);
  g.gain.exponentialRampToValueAtTime(0.0004, t + decay);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + decay + 0.05);
}
export function drum(type, time, vel = 1, dest) {
  ready();
  const t = Math.max(time ?? ctx.currentTime, ctx.currentTime);
  dest = dest || mainBus;
  switch (type) {
    case 'ride':
      noise(t, dest, 'bandpass', 5200, 0.13 * vel, 0.5, 0.6);
      noise(t, dest, 'bandpass', 3400, 0.06 * vel, 0.22, 3);
      break;
    case 'hat': noise(t, dest, 'bandpass', 6500, 0.15 * vel, 0.06, 0.8); break;
    case 'chh': noise(t, dest, 'bandpass', 7500, 0.08 * vel, 0.035, 0.8); break;
    case 'kick': tone(t, dest, 'sine', 120, 45, 0.55 * vel, 0.28); break;
    case 'rim':
      tone(t, dest, 'triangle', 1750, 1750, 0.16 * vel, 0.03);
      noise(t, dest, 'bandpass', 2600, 0.12 * vel, 0.025, 2);
      break;
    case 'click': tone(t, dest, 'triangle', vel >= 1 ? 1500 : 1000, vel >= 1 ? 1500 : 1000, 0.12, 0.05); break;
    default: break;
  }
}

// ---------- 排程器 ----------
/** 預讀式排程：events = [{t (秒，相對開始), fn(time, bus)?, ui()?}] */
export class Transport {
  constructor() {
    this.bus = createBus();
    this.timer = null;
    this.timeouts = [];
    this.onEnd = null;
  }
  start(events, delay = 0.15) {
    ready();
    this.events = events.slice().sort((a, b) => a.t - b.t);
    this.i = 0;
    this.t0 = ctx.currentTime + delay;
    this.duration = this.events.length ? this.events[this.events.length - 1].t : 0;
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
    return this.t0;
  }
  tick() {
    const horizon = ctx.currentTime + 0.2, lat = latency();
    while (this.i < this.events.length && this.t0 + this.events[this.i].t < horizon) {
      const e = this.events[this.i++], at = this.t0 + e.t;
      if (e.fn) e.fn(Math.max(at, ctx.currentTime), this.bus);
      if (e.ui) this.timeouts.push(setTimeout(e.ui, Math.max(0, (at - ctx.currentTime + lat) * 1000)));
    }
    if (this.i >= this.events.length && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      const ms = Math.max(0, (this.t0 + this.duration - ctx.currentTime + lat) * 1000) + 60;
      this.timeouts.push(setTimeout(() => { const f = this.onEnd; this.onEnd = null; f && f(); }, ms));
    }
  }
  /** 播放中加入新事件（例如 AI 剛想好的句子） */
  add(evs) {
    if (!this.events || !evs.length) return;
    const rest = this.events.slice(this.i).concat(evs).sort((x, y) => x.t - y.t);
    this.events = this.events.slice(0, this.i).concat(rest);
    this.duration = Math.max(this.duration, ...evs.map((e) => e.t));
    if (!this.timer) this.timer = setInterval(() => this.tick(), 25);
  }
  /** 播放中的時間（秒，相對開始，已補償輸出延遲） */
  elapsed(atAudioTime = ctx.currentTime) { return atAudioTime - latency() - this.t0; }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.timeouts.forEach(clearTimeout);
    this.timeouts = [];
    this.onEnd = null;
    const bus = this.bus;
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    setTimeout(() => { try { bus.disconnect(); } catch { /* ignore */ } }, 600);
  }
}
