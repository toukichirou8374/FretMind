// 樂句產生器：用爵士語彙（琶音、bebop 下行、包圍音、半音趨近、導音連接）組合出短句
import { mod, pick, rand, QUAL, scaleOf, chordSym, guideTones } from './theory.js';

const LEVELS = {
  1: { n: [3, 3], prog: 'I', simple: true },
  2: { n: [4, 4], prog: 'one', simple: true },
  3: { n: [5, 6], prog: 'one' },
  4: { n: [7, 8], prog: 'iiV', approach: 0.6 },
  5: { n: [9, 11], prog: 'iiVI', approach: 0.85 },
};
const DIA = [[0, 'maj7'], [2, 'm7'], [5, 'maj7'], [7, '7'], [9, 'm7']];
const fam = (q) => (/^m|dim/.test(q) && q !== 'maj7' && q !== 'maj' ? 'min' : /^7/.test(q) ? 'dom' : 'maj');

// 語彙：相對根音的半音數（可以超過 12 或小於 0）
const CELLS = {
  simple: {
    maj: [[0, 2, 4], [4, 2, 0], [0, 4, 7], [7, 4, 0], [4, 7, 11], [0, 2, 4, 7], [7, 4, 2, 0], [4, 7, 11, 7]],
    min: [[0, 2, 3], [3, 2, 0], [0, 3, 7], [7, 3, 0], [3, 7, 10], [0, 2, 3, 7], [7, 3, 2, 0], [3, 7, 10, 7]],
    dom: [[0, 2, 4], [4, 2, 0], [0, 4, 7], [7, 4, 0], [4, 7, 10], [0, 2, 4, 7], [10, 7, 4, 0], [4, 7, 10, 7]],
  },
  maj: [
    [4, 7, 11, 14, 11, 7],        // 3-5-7-9 琶音再折返
    [0, 2, 4, 7, 9, 7],           // 1-2-3-5 小句
    [14, 11, 7, 4, 2, 4],         // 9 下行到 3
    [7, 9, 11, 14, 12, 11],       // 5-6-7-9
    [9, 7, 4, 2, 0, 2, 4],        // 6-5-3-2-1 再上 3
    [11, 7, 4, 0, -1, 0],         // 7 下行，半音下方包圍根音
  ],
  min: [
    [3, 7, 10, 14, 10, 7],        // ♭3-5-♭7-9
    [0, 2, 3, 5, 2, -2, 0],       // 經典小調樂句
    [10, 7, 3, 0, 2, 3],          // ♭7 下行琶音
    [14, 12, 10, 7, 5, 3],        // 9-8-♭7-5-4-♭3
    [7, 5, 3, 2, 0, -2, 0],
    [3, 5, 7, 10, 12, 14],
  ],
  dom: [
    [12, 11, 10, 9, 7, 4],        // bebop 屬七下行（8-7-♭7-6-5-3）
    [4, 7, 10, 13, 10, 7],        // 3-5-♭7-♭9（♭9 琶音）
    [10, 7, 4, 2, 0, -2],         // ♭7-5-3-2-1-♭7
    [7, 4, 2, 1, 0, -2],          // 5-3-2-♭2-1（半音經過）
    [4, 2, 1, 0, -2, -3, -2],     // 3 下行經過半音
    [2, 4, 7, 10, 9, 7],
  ],
};

function chordsFor(level, key) {
  const lv = LEVELS[level];
  let list, bars = 1;
  if (lv.prog === 'I') list = [[0, 'maj7', 4]];
  else if (lv.prog === 'one') { const [r, q] = pick(DIA); list = [[r, q, 4]]; }
  else if (lv.prog === 'iiV') { list = [[2, 'm7', 4], [7, Math.random() < 0.4 ? '7b9' : '7', 4]]; bars = 2; }
  else { list = [[2, 'm7', 2], [7, Math.random() < 0.5 ? '7' : '7b9', 2], [0, 'maj7', 4]]; bars = 2; }
  let beat = 0;
  return { bars, chords: list.map(([rel, q, beats]) => { const root = mod(key + rel); const c = { root, q, rel, start: beat, beats, sym: chordSym(root, q, key) }; beat += beats; return c; }) };
}

/** 一段和弦內的節奏（八分音符單位）：開頭可能休一個八分（反拍進）、中間八分音符、最後一音較長 */
function segRhythm(k, E, { first, last, simple }) {
  const out = [];
  let lead = 0;
  if (first && E >= 4) lead = simple ? pick([0, 1, 2]) : pick([1, 1, 2, 0]); // 爵士樂句常從反拍開始
  if (lead) out.push(-lead);
  let left = E - lead;
  const minLast = last ? 2 : 1;
  k = Math.max(1, Math.min(k, left - minLast + 1));
  const d = new Array(k).fill(1);
  left -= k;
  if (simple) { // 簡單等級：多用四分音符
    for (let i = 0; i < k - 1 && left > 0; i++) if (Math.random() < 0.6) { d[i]++; left--; }
  } else if (left > 0 && k >= 4 && Math.random() < 0.35) { const i = 1 + rand(k - 2); d[i]++; left--; } // 中間一個四分音符
  if (last) {
    // 最後一音：一半機率提前半拍（切分），其餘留休止
    const tail = Math.min(left, pick([2, 3, 4, 6]));
    d[k - 1] += tail; left -= tail;
  } else { d[k - 1] += left; left = 0; }
  out.push(...d);
  if (left > 0) out.push(-left);
  return out;
}

/**
 * level 1–5；range = [lo, hi]（實際音高）
 * 回傳 { notes:[{midi,dur,beat}], chords, key, beats }
 */
export function genPhrase(level, { key = 0, lo = 52, hi = 76 } = {}) {
  const lv = LEVELS[level] || LEVELS[2];
  const { bars, chords } = chordsFor(level, key);
  const total = lv.n[0] + rand(lv.n[1] - lv.n[0] + 1);
  const notes = buildLine(chords, lv, { lo, hi, total });
  return { notes, chords, key, beats: bars * 4 };
}

/**
 * 示範獨奏：在整段進行上，一句 1–2 小節、中間留白，句子之間用導音接起來
 * segs: [{ gStart, beats, root, q }]；回傳 [{ beat, midi, dur }]
 */
export function genSolo(segs, { lo = 52, hi = 76, totalBeats, sw = 0.5 }) {
  const lv = { n: [0, 0], approach: 0.8 };
  const out = [];
  const segAt = (x) => segs.find((g) => x >= g.gStart && x < g.gStart + g.beats) || segs[segs.length - 1];
  const near = (pcs, ref) => { let best = null; for (let m = ref - 6; m <= ref + 6; m++) if (pcs.includes(mod(m)) && (best === null || Math.abs(m - ref) < Math.abs(best - ref))) best = m; return best ?? ref; };
  let b = Math.random() < 0.5 ? 0 : 0.5, prev = null, lastPh = null;
  while (b < totalBeats - 2) {
    const start = Math.floor(b);
    const len = Math.min(pick([4, 8, 8, 6]), totalBeats - start - (out.length ? 0 : 0));
    if (len < 2) break;
    const end = start + len;
    const win = segs.filter((s) => s.gStart < end && s.gStart + s.beats > start).map((s) => {
      const a = Math.max(start, s.gStart), z = Math.min(end, s.gStart + s.beats);
      return { root: s.root, q: s.q, start: a - start, beats: z - a, sym: s.sym };
    }).filter((c) => c.beats >= 1);
    let ph;
    if (lastPh && lastPh.len === len && Math.random() < 0.55) {
      // 動機發展：沿用上一句的節奏與形狀，移到現在的和弦上（模進）
      const c0 = segAt(start + lastPh.notes[0].beat);
      const tgt = near(guideTones(c0.q).map((g) => mod(c0.root + g)), prev ?? lastPh.notes[0].midi);
      let shift = tgt - lastPh.notes[0].midi;
      if (lastPh.notes.some((n) => n.midi + shift > hi)) shift -= 12;
      if (lastPh.notes.some((n) => n.midi + shift < lo)) shift += 12;
      ph = lastPh.notes.map((n, i) => {
        const c = segAt(start + n.beat), sc = scaleOf(c.q).map((x) => mod(c.root + x));
        const last = i === lastPh.notes.length - 1;
        const pcs = last ? [...guideTones(c.q).map((g) => mod(c.root + g)), c.root] : sc;
        return { beat: n.beat, dur: n.dur, midi: pcs.includes(mod(n.midi + shift)) ? n.midi + shift : near(pcs, n.midi + shift) };
      });
    } else {
      const total = Math.round(len * (1.3 + Math.random() * 0.5));
      ph = buildLine(win, lv, { lo, hi, total, prev }).filter((n) => n.midi != null);
    }
    lastPh = { len, notes: ph };
    ph.forEach((n) => { const x = start + n.beat; out.push({ beat: sw > 0.51 && x % 1 === 0.5 ? Math.floor(x) + sw : x, midi: n.midi, dur: n.dur }); });
    if (out.length) prev = out[out.length - 1].midi;
    b = end + pick([1, 2, 2, 3, 4]) - (Math.random() < 0.4 ? 0.5 : 0); // 休息後，有時從前一拍的反拍進
  }
  return out;
}

/** 在一串和弦（start 從 0 起算）上組一句：回傳 [{midi|null, dur, beat}] */
function buildLine(chords, lv, { lo, hi, total, prev: prevIn = null }) {
  // 音符分配到各和弦（依長度）
  const beatsAll = chords.reduce((s, c) => s + c.beats, 0);
  const counts = chords.map((c) => Math.max(2, Math.round((total * c.beats) / beatsAll)));
  const mid = Math.round((lo + hi) / 2);
  const inRange = (m) => m >= lo && m <= hi;
  const scaleNotes = (c) => { const sc = scaleOf(c.q).map((i) => mod(c.root + i)); const o = []; for (let m = lo - 12; m <= hi + 12; m++) if (sc.includes(mod(m))) o.push(m); return o; };
  const nearestPc = (pc, ref) => { let best = null; for (let m = lo; m <= hi; m++) if (mod(m) === mod(pc) && (best === null || Math.abs(m - ref) < Math.abs(best - ref))) best = m; return best ?? ref; };

  const notes = [];
  let beat = 0, prev = prevIn, forced = null; // forced：上一段已經趨近好的目標音
  chords.forEach((c, ci) => {
    const first = ci === 0, last = ci === chords.length - 1;
    const rhythm = segRhythm(counts[ci], c.beats * 2, { first, last, simple: lv.simple });
    const k = rhythm.filter((x) => x > 0).length;
    // 選語彙：換和弦時優先選從導音開始的句子
    const pool = lv.simple ? CELLS.simple[fam(c.q)] : CELLS[fam(c.q)];
    const gts = guideTones(c.q);
    let cands = pool;
    if (forced != null) cands = pool.filter((cell) => mod(cell[0]) === mod(forced - c.root));
    else if (prev != null) { const g = pool.filter((cell) => gts.includes(mod(cell[0]))); if (g.length && Math.random() < 0.8) cands = g; }
    let cell = cands.length ? pick(cands).slice() : [mod(forced - c.root)];
    if (c.q === '7' ) cell = cell.map((x) => (mod(x) === 1 ? x + 1 : x)); // 一般屬七不用 ♭9
    // 長度不夠就沿音階延伸、太長就截斷
    const sc = scaleOf(c.q);
    while (cell.length < k) {
      const lastIv = cell[cell.length - 1], dir = cell.length > 1 && cell[cell.length - 1] < cell[cell.length - 2] ? -1 : 1;
      let nx = lastIv + dir;
      while (!sc.includes(mod(nx))) nx += dir;
      cell.push(nx);
    }
    cell = cell.slice(0, k);
    // 放到音域裡：第一個音靠近上一個音（或中間）
    const ref = prev ?? mid;
    let base = (forced ?? nearestPc(c.root + cell[0], ref)) - cell[0];
    let abs = cell.map((x) => base + x);
    for (let tries = 0; forced == null && tries < 3 && abs.some((m) => !inRange(m)); tries++) {
      const shift = Math.max(...abs) > hi ? -12 : 12;
      abs = abs.map((m) => m + shift);
    }
    abs = abs.map((m, i) => (inRange(m) || (i === 0 && forced != null) ? m : m > hi ? m - 12 : m + 12));
    forced = null;
    // 下一個和弦：用半音趨近或包圍音接到它的導音
    const nx = chords[ci + 1];
    if (nx && lv.approach && k >= 3 && Math.random() < lv.approach) {
      const ng = guideTones(nx.q).map((g) => nearestPc(nx.root + g, abs[k - 3]));
      const tgt = ng.sort((a, b) => Math.abs(a - abs[k - 3]) - Math.abs(b - abs[k - 3]))[0];
      if (inRange(tgt - 1) && inRange(tgt + 2)) {
        if (Math.random() < 0.5) { abs[k - 2] = tgt + 2; abs[k - 1] = tgt - 1; } // 上方音＋下方半音 → 包圍
        else abs[k - 1] = tgt + (abs[k - 2] > tgt ? 1 : -1);                    // 半音趨近
        forced = tgt;
      }
    }
    // 句尾：落在 3 度（或 9 度）
    if (last) {
      const p = abs[k - 2] ?? abs[k - 1];
      const endIv = pick([4, 4, 3, 14, 7].filter((x) => (QUAL[c.q].iv.includes(mod(x)) || x === 14) && mod(c.root + x) !== mod(p)));
      const end = nearestPc(c.root + endIv, p);
      if (Math.abs(end - p) <= 5) abs[k - 1] = end;
      else abs[k - 1] = nearestPc(c.root + gts[0], p);
    }
    let ni = 0;
    for (const r of rhythm) {
      const dur = Math.abs(r) / 2;
      if (r < 0) notes.push({ midi: null, dur, beat });
      else notes.push({ midi: abs[ni++], dur, beat });
      beat += dur;
    }
    prev = abs[k - 1];
  });
  // 避免連續同音
  for (let i = 1; i < notes.length; i++) {
    if (notes[i].midi != null && notes[i].midi === notes[i - 1].midi) {
      const j = i - 1; // 改前一個音，保留句尾與目標音
      const c = chords.find((x) => notes[j].beat >= x.start && notes[j].beat < x.start + x.beats) || chords[0];
      const alt = scaleNotes(c).filter((x) => Math.abs(x - notes[j].midi) <= 2 && x !== notes[j].midi && inRange(x) && (j === 0 || x !== notes[j - 1].midi));
      if (alt.length) notes[j].midi = pick(alt);
    }
  }
  return notes;
}
