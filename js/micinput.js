// 真實樂器輸入：從麥克風或導線（音訊介面）偵測單音的音高與起音
// 演算法：YIN 音高偵測（降取樣到約 24 kHz 以減少運算）＋能量起音偵測
import * as audio from './audio.js';

const FRAME = 2048;        // 原始取樣窗
const MIN_F = 70, MAX_F = 1400;

export function yin(x, sr) {
  // x 已降取樣；回傳 { f0, clarity }
  const W = Math.floor(x.length / 2);
  const tauMin = Math.floor(sr / MAX_F), tauMax = Math.min(W - 1, Math.ceil(sr / MIN_F));
  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const v = x[i] - x[i + tau]; s += v * v; }
    d[tau] = s;
  }
  // 累積平均正規化差分
  let run = 0;
  const c = new Float32Array(tauMax + 1);
  c[0] = 1;
  for (let tau = 1; tau <= tauMax; tau++) { run += d[tau]; c[tau] = run ? (d[tau] * tau) / run : 1; }
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (c[t] < 0.15) { while (t + 1 <= tauMax && c[t + 1] < c[t]) t++; tau = t; break; }
  }
  if (tau < 0) { // 沒有低於門檻：取全域最小值，但要求夠清楚
    let best = tauMin;
    for (let t = tauMin; t <= tauMax; t++) if (c[t] < c[best]) best = t;
    if (c[best] > 0.25) return { f0: 0, clarity: 0 };
    tau = best;
  }
  // 前一個音還在響時（和新音混在一起）容易抓到低八度：如果 1/2、1/3 週期也夠週期性，就選比較高的音
  for (const k of [3, 2]) {
    const t2 = Math.round(tau / k);
    if (t2 < tauMin) continue;
    let m = t2;
    for (let t = Math.max(tauMin, t2 - 2); t <= Math.min(tauMax, t2 + 2); t++) if (c[t] < c[m]) m = t;
    if (c[m] < Math.max(0.3, c[tau] + 0.15)) { tau = m; break; }
  }
  // 拋物線內插
  const a = c[tau - 1] ?? c[tau], b = c[tau], e = c[tau + 1] ?? c[tau];
  const den = a + e - 2 * b;
  const shift = den ? (a - e) / (2 * den) : 0;
  return { f0: sr / (tau + shift), clarity: 1 - b };
}

class Mic {
  constructor() {
    this.on = false;
    this.listeners = new Set();
    this.levelListeners = new Set();
  }
  get supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
  onNote(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  onLevel(fn) { this.levelListeners.add(fn); return () => this.levelListeners.delete(fn); }
  async start() {
    if (this.on) return true;
    const ctx = audio.ready();
    if (ctx.state !== 'running') await ctx.resume();
    // 樂器要關掉通話用的處理（回音消除、降噪、自動增益），不然音會被吃掉
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    this.source = ctx.createMediaStreamSource(this.stream);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 55;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = FRAME;
    this.source.connect(hp);
    hp.connect(this.analyser);
    this.buf = new Float32Array(FRAME);
    this.down = new Float32Array(FRAME / 2);
    this.st = { floor: 0.002, cand: null, candN: 0, candT: 0, cur: null, silent: 0, recent: [], attackT: -1, emittedAt: -1 };
    this.timer = setInterval(() => this.tick(), 12);
    this.on = true;
    return true;
  }
  stop() {
    if (!this.on) return;
    clearInterval(this.timer);
    this.stream.getTracks().forEach((t) => t.stop());
    try { this.source.disconnect(); } catch { /* ignore */ }
    this.on = false;
    this.levelListeners.forEach((fn) => fn(0, null));
  }
  tick() {
    const ctx = audio.ready();
    this.analyser.getFloatTimeDomainData(this.buf);
    const x = this.buf, y = this.down;
    let rms = 0;
    for (let i = 0; i < y.length; i++) { y[i] = (x[2 * i] + x[2 * i + 1]) * 0.5; rms += y[i] * y[i]; }
    rms = Math.sqrt(rms / y.length);
    const s = this.st, now = ctx.currentTime;
    const gate = Math.max(0.006, s.floor * 3.5);
    if (rms < gate) s.floor = s.floor * 0.98 + rms * 0.02; // 追蹤環境噪音
    // 起音：能量比最近 ~80ms 的低點大很多（同一個音重彈也抓得到）
    s.recent.push(rms); if (s.recent.length > 7) s.recent.shift();
    const prevFrame = s.recent.length > 1 ? s.recent[s.recent.length - 2] : 0;
    if (rms > gate * 1.5 && rms > Math.min(...s.recent.slice(0, -1)) * 1.4 && rms > prevFrame * 1.12 && now - s.attackT > 0.08) s.attackT = now;

    let midi = null;
    if (rms >= gate) {
      const { f0, clarity } = yin(y, ctx.sampleRate / 2);
      if (f0 && clarity > 0.78) midi = Math.round(69 + 12 * Math.log2(f0 / 440));
    }
    this.levelListeners.forEach((fn) => fn(rms, midi));
    if (midi == null) {
      if (++s.silent >= 4) { s.cur = null; s.cand = null; s.candN = 0; }
      return;
    }
    s.silent = 0;
    // 剛起音的 30ms 內，分析窗裡還混著前一個音：先不判斷音高（時間點仍用起音時刻）
    if (now - s.attackT < 0.03) { s.cand = null; s.candN = 0; return; }
    if (midi !== s.cand) { s.cand = midi; s.candN = 1; s.candT = now; return; }
    s.candN++;
    const freshAttack = s.attackT - s.emittedAt > 0.06 && now - s.attackT < 0.15;
    // 跳超過一個八度通常是兩個音混在一起的誤判：要穩定久一點才算
    const need = s.cur != null && Math.abs(midi - s.cur) > 12 ? 6 : freshAttack ? 2 : 3;
    if (s.candN >= need && (midi !== s.cur || freshAttack)) {
      s.cur = midi;
      s.emittedAt = now;
      // 偵測需要時間：分析窗約 43ms、確認兩格，往回推算起音時間
      const t = now - s.attackT < 0.15 ? s.attackT - 0.02 : s.candT - 0.03;
      this.listeners.forEach((fn) => fn(midi, t));
    }
  }
}
export const mic = new Mic();
