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
  master.connect(comp);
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
  guitar: { tau: 1.0, bright: 0.42, lp: 0.32, dur: 3, amp: 0.75 },
  bass: { tau: 1.3, bright: 0.28, lp: 0.16, dur: 2.4, amp: 1.0 },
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
  lp.frequency.setValueAtTime(Math.min(f * 10, 15000), t);
  lp.frequency.setTargetAtTime(Math.min(f * 2.4, 9000), t, 0.3);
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
  mg.gain.setValueAtTime(f * 1.5 * vel, t);
  mg.gain.setTargetAtTime(f * 0.2, t, 0.16);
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

/** 播放單音。voice: guitar | piano | ep | bass */
export function playNote(midi, { time, dur = 1, vel = 0.8, voice = 'piano', dest } = {}) {
  ready();
  const t = Math.max(time ?? ctx.currentTime, ctx.currentTime);
  dest = dest || mainBus;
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
      noise(t, dest, 'highpass', 6000, 0.2 * vel, 0.55);
      noise(t, dest, 'bandpass', 3400, 0.08 * vel, 0.25, 3);
      break;
    case 'hat': noise(t, dest, 'highpass', 7500, 0.22 * vel, 0.06); break;
    case 'chh': noise(t, dest, 'highpass', 9000, 0.12 * vel, 0.035); break;
    case 'kick': tone(t, dest, 'sine', 120, 45, 0.55 * vel, 0.28); break;
    case 'rim':
      tone(t, dest, 'triangle', 1750, 1750, 0.16 * vel, 0.03);
      noise(t, dest, 'bandpass', 2600, 0.12 * vel, 0.025, 2);
      break;
    case 'click': tone(t, dest, 'square', vel >= 1 ? 1700 : 1150, vel >= 1 ? 1700 : 1150, 0.08, 0.05); break;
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
