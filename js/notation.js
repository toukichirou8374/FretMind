// 簡易五線譜 SVG 繪製（高音譜號，4/4）
import { spell } from './theory.js';

const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
};
const G = 9; // 線距
const ACC = { 1: '♯', '-1': '♭', 0: '♮' };
const CLEF = 'M4.5,-31 C9,-37 12,-31 7.5,-24 C3,-17 -6,-11 -6,-1 C-6,8 6,11 8.5,3 C10.5,-4 3,-8 -0.5,-3 C-3,1 0.5,4 2.5,3 M4.5,-31 L1.5,16 C1,22 -5,22 -4.5,16';

/**
 * notes: [{ midi | null(休止符), dur(拍) }]
 * opts: { flat, guitar(高八度記譜), width,
 *         chords:[{bar, beat, sym}]（譜上方的和弦記號）, perLine（每行固定幾小節）, labels:{bar:'A'}（段落記號） }
 * 音符可帶 tie:true（和前一個音連結線）
 * 回傳 { svg, set(i, state), hl(bar) }
 */
export function renderStaff(host, notes, { flat = false, guitar = false, width, chords = null, perLine = 0, labels = null } = {}) {
  host.replaceChildren();
  const avail = Math.max(240, (width || host.clientWidth || 340) - 4);
  // 分小節
  const bars = [];
  let cur = [], acc = 0;
  notes.forEach((n, i) => {
    cur.push({ ...n, i, beat: acc });
    acc += n.dur;
    if (acc >= 4 - 1e-6) { bars.push(cur); cur = []; acc = 0; }
  });
  if (cur.length) bars.push(cur);
  const space = (n) => 20 + n.dur * 17 + (n.midi != null ? 9 : 0);
  const barW = bars.map((b) => b.reduce((s, n) => s + space(n), 0) + 12);
  const clefW = 34;
  const lines = [];
  let line = [], lw = clefW;
  bars.forEach((b, i) => {
    if (line.length && (perLine ? line.length >= perLine : lw + barW[i] > avail)) { lines.push(line); line = []; lw = clefW; }
    line.push(i); lw += barW[i];
  });
  if (line.length) lines.push(line);
  const lineH = G * (chords || labels ? 18 : 12), pad = chords || labels ? 10 : 4;
  const barBox = [];
  let prevHead = null;
  const H = lines.length * lineH + 6;
  const svg = S('svg', { width: avail, height: H, class: 'staff', viewBox: `0 0 ${avail} ${H}` });
  const groups = [];
  lines.forEach((ln, li) => {
    const top = li * lineH + G * pad;
    const yOf = (step) => top + 4 * G - (step - 30) * (G / 2);
    for (let k = 0; k < 5; k++) svg.append(S('line', { x1: 0, x2: avail - 1, y1: top + k * G, y2: top + k * G, class: 'sl' }));
    const cg = S('g', { transform: `translate(14,${top + 3 * G})`, class: 'clef' });
    cg.append(S('path', { d: CLEF }));
    cg.append(S('circle', { cx: -2, cy: 16, r: 2.6 }));
    if (guitar) cg.append(S('text', { x: -1, y: 31, class: 'clef8' }, '8'));
    svg.append(cg);
    // 小節寬度縮放到整行
    const natural = ln.reduce((s, bi) => s + barW[bi], 0);
    const scale = li < lines.length - 1 || perLine || natural > avail - clefW ? (avail - clefW - 2) / natural : 1;
    prevHead = null;
    let x = clefW;
    ln.forEach((bi) => {
      const bar = bars[bi];
      const shown = {};
      let nx = x + 8 * scale;
      const items = bar.map((n) => {
        const w = space(n) * scale;
        const it = { n, x: nx + (n.midi != null ? 9 : 0) * scale + 6, w };
        nx += w;
        return it;
      });
      // 八分音符兩兩連桿
      const beams = [];
      for (let k = 0; k < items.length - 1; k++) {
        const a = items[k].n, bb = items[k + 1].n;
        if (a.midi != null && bb.midi != null && a.dur === 0.5 && bb.dur === 0.5 && Math.abs(a.beat % 1) < 1e-6) { beams.push([k, k + 1]); k++; }
      }
      const beamOf = new Map();
      beams.forEach((pair) => pair.forEach((k) => beamOf.set(k, pair)));
      const stems = {};
      let barMin = top;
      items.forEach((it, k) => {
        const { n } = it;
        const g = S('g', { class: 'note' });
        groups[n.i] = g;
        if (n.midi == null) { drawRest(g, it.x, top, n.dur); svg.append(g); prevHead = null; return; }
        const sp = spell(n.midi + (guitar ? 12 : 0), flat);
        const y = yOf(sp.step);
        barMin = Math.min(barMin, y - (n.dur < 4 && sp.step < 34 ? 3.4 * G : 6));
        // 加線
        for (let st = 28; st >= sp.step; st -= 2) g.append(S('line', { x1: it.x - 8, x2: it.x + 8, y1: yOf(st), y2: yOf(st), class: 'ledger' }));
        for (let st = 40; st <= sp.step; st += 2) g.append(S('line', { x1: it.x - 8, x2: it.x + 8, y1: yOf(st), y2: yOf(st), class: 'ledger' }));
        const prevAcc = shown[sp.step] ?? 0;
        if (sp.acc !== prevAcc) {
          g.append(S('text', { x: it.x - 11, y: y + 4.5, class: 'acc' }, ACC[sp.acc]));
          shown[sp.step] = sp.acc;
        }
        const hollow = n.dur >= 2;
        g.append(S('ellipse', { cx: it.x, cy: y, rx: 5.4, ry: 3.9, transform: `rotate(-20 ${it.x} ${y})`, class: hollow ? 'head hollow' : 'head' }));
        if (n.tie && prevHead) { const yy = Math.max(prevHead.y, y) + 6; g.append(S('path', { d: `M${prevHead.x + 4},${prevHead.y + 5} Q${(prevHead.x + it.x) / 2},${yy + 6} ${it.x - 4},${y + 5}`, class: 'tie' })); }
        prevHead = { x: it.x, y };
        if (n.dur === 1.5 || n.dur === 3) g.append(S('circle', { cx: it.x + 9, cy: y - (sp.step % 2 === 0 ? 3 : 0), r: 1.6, class: 'dot' }));
        if (n.dur < 4) {
          const pair = beamOf.get(k);
          let up = sp.step < 34;
          if (pair) {
            const s0 = spell(items[pair[0]].n.midi + (guitar ? 12 : 0), flat).step, s1 = spell(items[pair[1]].n.midi + (guitar ? 12 : 0), flat).step;
            up = (s0 + s1) / 2 < 34;
          }
          const sx = up ? it.x + 5 : it.x - 5;
          stems[k] = { sx, y, up, g };
          if (!pair) {
            const ey = up ? y - 3.4 * G : y + 3.4 * G;
            g.append(S('line', { x1: sx, x2: sx, y1: y, y2: ey, class: 'stem' }));
            if (n.dur === 0.5) g.append(S('path', { d: up ? `M${sx},${ey} q7,7 6,15` : `M${sx},${ey} q7,-7 6,-15`, class: 'flag' }));
          }
        }
        svg.append(g);
      });
      for (const [a, b] of beams) {
        const A = stems[a], B = stems[b];
        const up = A.up;
        const by = up ? Math.min(A.y, B.y) - 3.2 * G : Math.max(A.y, B.y) + 3.2 * G;
        A.g.append(S('line', { x1: A.sx, x2: A.sx, y1: A.y, y2: by, class: 'stem' }));
        B.g.append(S('line', { x1: B.sx, x2: B.sx, y1: B.y, y2: by, class: 'stem' }));
        svg.append(S('line', { x1: A.sx, x2: B.sx, y1: by, y2: by, class: 'beam' }));
      }
      const x0 = x;
      x += barW[bi] * scale;
      barBox[bi] = { x0, x1: x, top };
      if (chords) for (const c of chords.filter((cc) => cc.bar === bi)) {
        const it = items.find((q) => Math.abs(q.n.beat - c.beat) < 1e-6);
        const cx = it ? it.x - 6 : x0 + 6 + (c.beat / 4) * (x - x0 - 12);
        svg.append(S('text', { x: Math.max(x0 + 3, cx), y: Math.max(top - G * 8, Math.min(top - G * 1.6, barMin - 6)), class: 'chord-sym' }, c.sym));
      }
      if (labels && labels[bi]) {
        svg.append(S('rect', { x: x0 + 1, y: top - G * 9.6, width: 15, height: 14, rx: 3, class: 'sec-box' }));
        svg.append(S('text', { x: x0 + 8.5, y: top - G * 9.6 + 11, class: 'sec-label' }, labels[bi]));
      }
      const last = bi === bars.length - 1;
      svg.append(S('line', { x1: x - 1, x2: x - 1, y1: top, y2: top + 4 * G, class: last ? 'bl end' : 'bl' }));
    });
  });
  // 目前小節的底色（畫在最下層）
  const hls = barBox.map((b) => { const r = S('rect', { x: b.x0, y: b.top - G * 9.8, width: b.x1 - b.x0, height: G * 15, class: 'bar-hl', rx: 4 }); svg.insertBefore(r, svg.firstChild); return r; });
  host.append(svg);
  return {
    svg,
    hl(bar) { hls.forEach((r, i) => r.setAttribute('class', i === bar ? 'bar-hl on' : 'bar-hl')); },
    set(i, state) { const g = groups[i]; if (g) g.setAttribute('class', 'note ' + (state || '')); },
  };
}

function drawRest(g, x, top, dur) {
  const mid = top + 2 * G;
  if (dur >= 4) g.append(S('rect', { x: x - 6, y: top + G, width: 12, height: G / 2, class: 'rest' }));
  else if (dur >= 2) g.append(S('rect', { x: x - 6, y: mid - G / 2, width: 12, height: G / 2, class: 'rest' }));
  else if (dur >= 1) g.append(S('path', { d: `M${x - 2},${mid - 13} l5,6 l-4,5 l5,6 c-4,-2 -7,1 -3,5`, class: 'rest-line' }));
  else {
    g.append(S('circle', { cx: x - 2, cy: mid - 3, r: 2.2, class: 'rest' }));
    g.append(S('path', { d: `M${x - 2},${mid - 1.5} q4,1 5,-2 l-4,12`, class: 'rest-line' }));
  }
}
