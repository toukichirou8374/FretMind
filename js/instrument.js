// 虛擬指板 / 鋼琴鍵盤
import { mod, pcName, octaveOf, QUAL, chordPcs, degLabel, scaleOf } from './theory.js';
import * as audio from './audio.js';

const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
};
export const TUNING = [64, 59, 55, 50, 45, 40]; // 0 = 高音 E 弦（畫在最上面）
const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);
const INLAY = [3, 5, 7, 9, 15, 17, 19, 21];

const KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16 };

export class InstrumentView {
  constructor(host, getSettings) {
    this.host = host;
    this.get = getSettings;
    this.layers = new Map();
    this.listeners = new Set();
    this.held = new Map();
    this.kbOct = 60;
    this.render();
    let to;
    window.addEventListener('resize', () => { clearTimeout(to); to = setTimeout(() => this.render(), 150); });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }
  get type() { return this.get().instrument; }
  get voice() { return this.type === 'guitar' ? 'guitar' : 'piano'; }
  onPress(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  range() {
    const s = this.get();
    return this.type === 'guitar' ? { lo: TUNING[5] + s.fretFrom, hi: TUNING[0] + s.fretTo } : { lo: s.pianoLo, hi: s.pianoHi };
  }
  has(m) { const r = this.range(); return m >= r.lo && m <= r.hi; }
  /** 在可用範圍內，找出最接近 ref 的某音高類 */
  nearestPc(pc, ref) {
    const r = this.range();
    let best = null;
    for (let m = r.lo; m <= r.hi; m++) if (mod(m) === mod(pc) && (best === null || Math.abs(m - ref) < Math.abs(best - ref))) best = m;
    return best;
  }
  positions(midi) {
    if (this.type !== 'guitar') return [{ midi }];
    const s = this.get(), out = [];
    TUNING.forEach((open, st) => { const f = midi - open; if (f >= s.fretFrom && f <= s.fretTo) out.push({ s: st, f }); });
    return out;
  }
  emit(midi, pos, opt = {}) {
    audio.unlock();
    const time = opt.time ?? audio.now();
    if (this.get().tapSound && !this.muted && !opt.silent) {
      const key = pos && pos.s != null ? 's' + pos.s : 'k' + midi;
      const prev = this.held.get(key);
      if (prev) prev.stop();
      this.held.set(key, audio.playNote(midi, { voice: this.voice, dur: this.type === 'guitar' ? 2.4 : 1.5, vel: 0.85 }));
    }
    for (const fn of [...this.listeners]) fn(midi, { pos, time });
  }
  /** 真實樂器（麥克風）偵測到的音：猜一個最可能的指板位置（靠近上一個位置） */
  micNote(midi, time) {
    let pos = { midi };
    if (this.type === 'guitar') {
      const s = this.get(), all = [];
      TUNING.forEach((open, st) => { const f = midi - open; if (f >= 0 && f <= 24) all.push({ s: st, f, inRange: f >= s.fretFrom && f <= s.fretTo }); });
      if (!all.length) return;
      const ref = this.lastMicPos;
      all.sort((a, b) => (b.inRange - a.inRange) || (ref ? Math.abs(a.f - ref.f) - Math.abs(b.f - ref.f) : a.f - b.f));
      pos = { s: all[0].s, f: all[0].f, guess: true, alts: all.filter((p) => p.inRange).map(({ s: st, f }) => ({ s: st, f })) };
      this.lastMicPos = pos;
    }
    this.flash(midi, 'press', pos.s != null ? pos : undefined);
    this.emit(midi, pos, { time, silent: true });
  }
  onKey(e) {
    if (this.type !== 'piano' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/input|select|textarea/i.test(document.activeElement?.tagName || '')) return;
    if (!document.getElementById('dock') || document.getElementById('dock').hidden) return;
    const k = e.key.toLowerCase();
    if (k === 'z') { this.kbOct = Math.max(36, this.kbOct - 12); return; }
    if (k === 'x') { this.kbOct = Math.min(84, this.kbOct + 12); return; }
    if (k in KEYMAP) { const m = this.kbOct + KEYMAP[k]; this.emit(m, { midi: m }); this.flash(m, 'press'); }
  }

  // ---------- 標記 ----------
  mark(layer, marks) { this.layers.set(layer, marks); this.drawMarks(); }
  clear(layer) { if (layer) this.layers.delete(layer); else this.layers.clear(); this.drawMarks(); }
  /** 整個調的音階（灰色，主音紅色）：彈完後畫在已彈音符底下，看出樂句在音階裡的位置 */
  static keyScaleMarks(key, minor = false) {
    const rels = minor ? [0, 2, 3, 5, 7, 8, 11] : [0, 2, 4, 5, 7, 9, 11];
    const labs = minor ? ['1', '2', '♭3', '4', '5', '♭6', '7'] : ['1', '2', '3', '4', '5', '6', '7'];
    return rels.map((r, i) => ({ pc: key + r, cls: r === 0 ? 'root' : 'sc', label: labs[i] }));
  }
  /** 以和弦產生提示標記 */
  static chordMarks(root, q, { mode = 'scale', label = 'degree', ctxFlat = false } = {}) {
    const iv = QUAL[q].iv, out = [];
    const lab = (rel) => (label === 'name' ? pcName(root + rel, ctxFlat) : label === 'none' ? '' : null);
    const deg = (rel) => lab(rel) ?? degLabel(rel, q);
    if (mode === 'scale') {
      for (const rel of scaleOf(q)) if (!iv.includes(rel)) out.push({ pc: root + rel, cls: 'sc', label: deg(rel) });
    }
    for (const rel of iv) {
      const guide = [3, 4, 10, 11].includes(rel) || (q === 'dim7' && rel === 9) || (q === '6' && rel === 9) || (q === 'm6' && rel === 9);
      if (mode === 'guide' && !guide && rel !== 0) continue;
      out.push({ pc: root + rel, cls: rel === 0 ? 'root' : guide ? 'gt' : 'ct', label: deg(rel) });
    }
    return out;
  }
  resolve(mk) {
    if (this.type === 'guitar') {
      if (mk.pos) return [mk.pos];
      if (mk.midi != null) return this.positions(mk.midi);
      const s = this.get(), out = [];
      TUNING.forEach((open, st) => { for (let f = s.fretFrom; f <= s.fretTo; f++) if (mod(open + f) === mod(mk.pc)) out.push({ s: st, f }); });
      return out;
    }
    const r = this.range();
    if (mk.midi != null) return mk.midi >= r.lo && mk.midi <= r.hi ? [{ midi: mk.midi }] : [];
    const out = [];
    for (let m = r.lo; m <= r.hi; m++) if (mod(m) === mod(mk.pc)) out.push({ midi: m });
    return out;
  }
  drawMarks() {
    if (!this.markG) return;
    this.markG.replaceChildren();
    for (const marks of this.layers.values()) {
      for (const mk of marks) {
        for (const p of this.resolve(mk)) {
          const c = this.center(p);
          if (!c) continue;
          const g = S('g', { class: 'mk ' + (mk.cls || '') });
          g.append(S('circle', { cx: c.x, cy: c.y, r: mk.cls === 'sc' || mk.cls === 'next' ? c.r * 0.78 : c.r }));
          const label = mk.label ?? pcName(mk.midi ?? mk.pc, mk.flat);
          if (label) g.append(S('text', { x: c.x, y: c.y + 0.5, 'font-size': Math.min(13, c.r * (label.length > 2 ? 0.78 : 1.0)) }, label));
          this.markG.append(g);
        }
      }
    }
  }
  /** 短暫閃爍：cls = ok | bad | press */
  flash(midi, cls = 'press', pos) {
    if (!this.flashG) return;
    const ps = pos && (pos.s != null || pos.midi != null) ? [pos] : this.resolve({ midi });
    for (const p of ps) {
      const c = this.center(p);
      if (!c) continue;
      const el = S('circle', { cx: c.x, cy: c.y, r: c.r * 1.05, class: 'fl ' + cls });
      this.flashG.append(el);
      setTimeout(() => el.remove(), 480);
    }
  }
  /** 依序秀出位置（教學用） */
  /** 捲到某個音；有給位置（pos）就捲到那個位置，不然捲到第一個找得到的位置 */
  scrollTo(midi, pos) {
    const p = pos && pos.s != null ? pos : this.resolve({ midi })[0];
    if (!p) return;
    const c = this.center(p), sc = this.host.querySelector('.inst-scroll');
    if (!sc || !c) return;
    const left = c.x - sc.clientWidth / 2;
    if (c.x < sc.scrollLeft + 30 || c.x > sc.scrollLeft + sc.clientWidth - 30) sc.scrollTo({ left, behavior: 'smooth' });
  }

  // ---------- 繪製 ----------
  render() {
    const scroller = this.host.querySelector('.inst-scroll');
    const keep = scroller ? scroller.scrollLeft : null;
    this.host.replaceChildren();
    if (this.type === 'guitar') this.renderGuitar(); else this.renderPiano();
    this.drawMarks();
    const sc = this.host.querySelector('.inst-scroll');
    if (keep != null && this.lastType === this.type) sc.scrollLeft = keep;
    else if (this.type === 'piano') { const c = this.center({ midi: 60 }); if (c) sc.scrollLeft = Math.max(0, c.x - sc.clientWidth / 2); }
    this.lastType = this.type;
  }
  spacing() {
    const vh = window.innerHeight;
    return Math.round(Math.max(24, Math.min(40, vh * 0.05)));
  }
  renderGuitar() {
    const s = this.get(), f0 = s.fretFrom, f1 = s.fretTo, lh = s.leftHanded;
    const W = Math.max(280, this.host.clientWidth || 360);
    const sp = this.spacing();
    const openW = f0 === 0 ? 38 : 0;
    const nF = f1 - Math.max(f0, 1) + 1;
    const cw = Math.max(46, (W - openW - 6) / nF);
    const totalW = Math.round(openW + nF * cw + 6);
    const H = sp * 6;
    const cell = {};
    let x = 0;
    if (f0 === 0) { cell[0] = { x: 0, w: openW }; x = openW; }
    for (let f = Math.max(f0, 1); f <= f1; f++) { cell[f] = { x, w: cw }; x += cw; }
    const mx = (cx, w = 0) => (lh ? totalW - cx - w : cx);
    const sy = (st) => sp * (st + 0.5);
    this.center = (p) => {
      if (p.s == null || !cell[p.f]) return null;
      const c = cell[p.f];
      return { x: mx(c.x + c.w / 2), y: sy(p.s), r: Math.min(sp * 0.42, c.w * 0.36) };
    };
    const svg = S('svg', { width: totalW, height: H, class: 'board', viewBox: `0 0 ${totalW} ${H}` });
    const boardX = openW, boardW = nF * cw;
    svg.append(S('rect', { x: mx(boardX, boardW), y: 0, width: boardW, height: H, class: 'wood' }));
    for (let f = Math.max(f0, 1); f <= f1; f++) {
      const c = cell[f];
      if (INLAY.includes(f)) svg.append(S('circle', { cx: mx(c.x + c.w / 2), cy: H / 2, r: 5, class: 'inlay' }));
      if (f === 12 || f === 24) {
        svg.append(S('circle', { cx: mx(c.x + c.w / 2), cy: sp * 1.5 + sp * 0.5, r: 5, class: 'inlay' }));
        svg.append(S('circle', { cx: mx(c.x + c.w / 2), cy: sp * 3.5 + sp * 0.5, r: 5, class: 'inlay' }));
      }
      svg.append(S('line', { x1: mx(c.x + c.w), x2: mx(c.x + c.w), y1: sp * 0.3, y2: H - sp * 0.3, class: 'fret' }));
    }
    const edgeX = f0 === 0 ? openW : 0;
    svg.append(S('line', { x1: mx(edgeX), x2: mx(edgeX), y1: sp * 0.3, y2: H - sp * 0.3, class: f0 === 0 ? 'nut' : 'fret' }));
    for (let st = 0; st < 6; st++) {
      svg.append(S('line', { x1: mx(0), x2: mx(totalW - 4), y1: sy(st), y2: sy(st), class: 'string', 'stroke-width': 0.8 + st * 0.35 }));
    }
    if (s.allNames) {
      const g = S('g', { class: 'allnames' });
      for (let st = 0; st < 6; st++) for (let f = f0; f <= f1; f++) {
        const c = this.center({ s: st, f });
        g.append(S('text', { x: c.x, y: c.y + 0.5 }, pcName(TUNING[st] + f)));
      }
      svg.append(g);
    }
    const hits = S('g', { class: 'hits' });
    for (let st = 0; st < 6; st++) for (let f = f0; f <= f1; f++) {
      const c = cell[f];
      hits.append(S('rect', { x: mx(c.x, c.w), y: sp * st, width: c.w, height: sp, 'data-s': st, 'data-f': f }));
    }
    svg.append(hits);
    this.markG = S('g', { class: 'marks' });
    this.flashG = S('g', { class: 'flashes' });
    svg.append(this.markG, this.flashG);
    // iOS：快速連點不要被當成「點兩下放大」，長按不要跳出選單
    svg.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    svg.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('[data-s]');
      if (!t) return;
      e.preventDefault();
      const st = +t.dataset.s, f = +t.dataset.f, midi = TUNING[st] + f;
      this.flash(midi, 'press', { s: st, f });
      this.emit(midi, { s: st, f });
    });
    const nums = S('svg', { width: totalW, height: 18, class: 'nums' });
    for (let f = f0; f <= f1; f++) {
      const c = cell[f];
      nums.append(S('text', { x: mx(c.x + c.w / 2), y: 13, class: INLAY.includes(f) || f === 12 ? 'dot' : '' }, f));
    }
    const sc = document.createElement('div');
    sc.className = 'inst-scroll';
    sc.append(svg, nums);
    this.host.append(sc);
  }
  renderPiano() {
    const s = this.get();
    let lo = s.pianoLo, hi = s.pianoHi;
    while (!WHITE.has(mod(lo))) lo--;
    while (!WHITE.has(mod(hi))) hi++;
    const whites = [];
    for (let m = lo; m <= hi; m++) if (WHITE.has(mod(m))) whites.push(m);
    const W = Math.max(280, this.host.clientWidth || 360);
    const ww = Math.max(34, W / whites.length);
    const wh = Math.round(Math.max(120, Math.min(200, this.spacing() * 5.4)));
    const bw = ww * 0.62, bh = wh * 0.62;
    const totalW = Math.round(whites.length * ww);
    const pos = {};
    whites.forEach((m, i) => { pos[m] = { x: i * ww, w: ww, black: false }; });
    for (let m = lo; m <= hi; m++) if (!WHITE.has(mod(m))) pos[m] = { x: pos[m - 1].x + ww - bw / 2, w: bw, black: true };
    this.center = (p) => {
      const k = pos[p.midi];
      if (!k) return null;
      return k.black ? { x: k.x + bw / 2, y: bh - bw * 0.62, r: bw * 0.4 } : { x: k.x + ww / 2, y: wh - ww * 0.62, r: Math.min(ww * 0.36, 15) };
    };
    const svg = S('svg', { width: totalW, height: wh + 2, class: 'piano' });
    const hits = S('g', { class: 'keys' });
    for (const m of whites) {
      hits.append(S('rect', { x: pos[m].x + 0.5, y: 0, width: ww - 1, height: wh, rx: 4, class: 'wk', 'data-m': m }));
      if (mod(m) === 0) hits.append(S('text', { x: pos[m].x + ww / 2, y: wh - 6, class: 'clabel' }, 'C' + octaveOf(m)));
    }
    for (let m = lo; m <= hi; m++) if (pos[m].black) hits.append(S('rect', { x: pos[m].x, y: 0, width: bw, height: bh, rx: 3, class: 'bk', 'data-m': m }));
    svg.append(hits);
    if (s.allNames) {
      const g = S('g', { class: 'allnames piano-names' });
      for (const m of whites) { const c = this.center({ midi: m }); g.append(S('text', { x: c.x, y: c.y - c.r - 6 }, pcName(m))); }
      svg.append(g);
    }
    this.markG = S('g', { class: 'marks' });
    this.flashG = S('g', { class: 'flashes' });
    svg.append(this.markG, this.flashG);
    // iOS：快速連點不要被當成「點兩下放大」，長按不要跳出選單
    svg.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    svg.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('[data-m]');
      if (!t) return;
      e.preventDefault();
      const m = +t.dataset.m;
      this.flash(m, 'press', { midi: m });
      this.emit(m, { midi: m });
    });
    const sc = document.createElement('div');
    sc.className = 'inst-scroll';
    sc.append(svg);
    const strip = document.createElement('div');
    strip.className = 'scroll-strip';
    strip.style.width = totalW + 'px';
    sc.append(strip);
    this.host.append(sc);
  }
}

/** 吉他 voicing 搜尋：回傳 [{s,f}] */
export function guitarVoicing(root, q, fretFrom = 0, fretTo = 12) {
  const pcs = chordPcs(root, q), need = new Set(pcs);
  const fifth = mod(root + 7);
  let best = null, bestCost = Infinity;
  for (const rs of [5, 4, 3]) {
    for (let f = fretFrom; f <= fretTo; f++) {
      if (mod(TUNING[rs] + f) !== mod(root)) continue;
      const lo = Math.max(fretFrom, f - 3), hi = Math.min(fretTo, f + 3);
      const choice = new Array(6).fill(null);
      choice[rs] = f;
      const dfs = (st) => {
        if (st < 0) { evaluate(); return; }
        choice[st] = null; dfs(st - 1);
        for (let ff = lo; ff <= hi; ff++) {
          if (!need.has(mod(TUNING[st] + ff))) continue;
          choice[st] = ff; dfs(st - 1);
        }
        choice[st] = null;
      };
      const evaluate = () => {
        const played = [];
        for (let st = 5; st >= 0; st--) if (choice[st] != null) played.push({ s: st, f: choice[st] });
        if (played.length < Math.min(3, pcs.length)) return;
        const got = new Set(played.map((p) => mod(TUNING[p.s] + p.f)));
        for (const pc of need) if (!got.has(pc) && !(pc === fifth && pcs.length >= 4)) return;
        const frets = played.map((p) => p.f).filter((x) => x > 0);
        const span = frets.length ? Math.max(...frets) - Math.min(...frets) : 0;
        if (span > 3) return;
        let inner = 0, seen = false;
        for (let st = rs; st >= 0; st--) {
          if (choice[st] != null) seen = true;
          else if (seen && played.some((p) => p.s < st)) inner++;
        }
        if (inner > 1) return;
        const dbl = played.length - got.size;
        const cost = span * 0.6 + inner * 1.5 + dbl * 0.9 + Math.abs(played.length - Math.min(pcs.length, 5)) * 0.7 + (rs === 3 ? 0.6 : 0) + Math.abs(f - 5) * 0.08 + Math.random() * 0.3;
        if (cost < bestCost) { bestCost = cost; best = played.map((p) => ({ ...p })); }
      };
      dfs(rs - 1);
    }
  }
  return best || [];
}
