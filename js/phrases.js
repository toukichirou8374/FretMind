// 樂句產生器：依難度產生爵士風格的短句
import { mod, pick, rand, QUAL, scaleOf, chordSym, guideTones } from './theory.js';

const LEVELS = {
  1: { notes: [3, 3], bars: 1, prog: 'I', quarter: true, maxLeap: 4, chroma: 0 },
  2: { notes: [4, 4], bars: 1, prog: 'one', quarter: true, maxLeap: 5, chroma: 0 },
  3: { notes: [5, 6], bars: 1, prog: 'one', quarter: false, maxLeap: 7, chroma: 0.05 },
  4: { notes: [6, 8], bars: 2, prog: 'iiV', quarter: false, maxLeap: 7, chroma: 0.25 },
  5: { notes: [8, 11], bars: 2, prog: 'iiVI', quarter: false, maxLeap: 9, chroma: 0.35 },
};
const DIA = [[0, 'maj7'], [2, 'm7'], [5, 'maj7'], [7, '7'], [9, 'm7']];

function chordsFor(level, key, bars) {
  const L = LEVELS[level];
  const T = bars * 4;
  let list;
  if (L.prog === 'I') list = [[0, 'maj7', T]];
  else if (L.prog === 'one') { const [r, q] = pick(DIA); list = [[r, q, T]]; }
  else if (L.prog === 'iiV') list = [[2, 'm7', T / 2], [7, '7', T / 2]];
  else list = T >= 8 ? [[2, 'm7', 2], [7, Math.random() < 0.5 ? '7' : '7b9', 2], [0, 'maj7', T - 4]] : [[2, 'm7', 1], [7, '7', 1], [0, 'maj7', T - 2]];
  let beat = 0;
  return list.map(([rel, q, beats]) => {
    const root = mod(key + rel);
    const c = { root, q, rel, start: beat, beats, sym: chordSym(root, q, key) };
    beat += beats;
    return c;
  });
}

/** 一小節的節奏（以八分音符為單位，總和 8） */
function barRhythm(k, quarter) {
  const ok = new Set([1, 2, 3, 4, 6, 8]);
  if (quarter) {
    if (k >= 4) return { d: [2, 2, 2, 2].slice(0, k), rest: 8 - 2 * Math.min(k, 4) };
    if (k === 3) return pick([{ d: [2, 2, 4], rest: 0 }, { d: [2, 2, 2], rest: 2 }, { d: [3, 1, 4], rest: 0 }]);
    if (k === 2) return { d: [4, 4], rest: 0 };
    return { d: [8], rest: 0 };
  }
  const d = new Array(k).fill(1);
  let extra = 8 - k, guard = 30;
  while (extra > 0 && guard-- > 0) {
    if (Math.random() < 0.4) break;
    const i = Math.random() < 0.5 ? k - 1 : rand(k);
    if (ok.has(d[i] + 1) && (d[i] + 1 <= 4 || i === k - 1)) { d[i] += 1; extra--; }
  }
  // 讓非最後一音保持合理的長度
  return { d, rest: extra };
}
function restSplit(eighths, pos) {
  // 依目前位置切成合理的休止符
  const out = [];
  while (eighths > 0) {
    let r = 1;
    if (pos % 2 === 0 && eighths >= 2) r = 2;
    if (pos % 4 === 0 && eighths >= 4) r = 4;
    if (pos === 0 && eighths >= 8) r = 8;
    out.push(r / 2);
    eighths -= r; pos += r;
  }
  return out;
}

/**
 * level 1–5；range = [lo, hi]（實際音高）；bars 可強制為 2 小節
 * 回傳 { notes:[{midi,dur,beat}], chords, key, beats }
 */
export function genPhrase(level, { key = 0, lo = 52, hi = 76, bars } = {}) {
  const L = LEVELS[level] || LEVELS[2];
  const nBars = bars || L.bars;
  const chords = chordsFor(level, key, nBars);
  const n = L.notes[0] + rand(L.notes[1] - L.notes[0] + 1);
  // 分配音符到各小節（只放在前 L.bars 小節）
  const useBars = Math.min(nBars, L.bars);
  const perBar = [];
  if (useBars === 1) perBar.push(n);
  else { const a = Math.ceil(n / 2) + (Math.random() < 0.5 ? 0 : 1); perBar.push(Math.min(8, a), Math.min(8, n - Math.min(8, a))); }
  // 節奏
  const rhythm = []; // {dur, rest}
  for (let b = 0; b < nBars; b++) {
    const k = perBar[b] || 0;
    if (!k) { rhythm.push({ dur: 4, rest: true }); continue; }
    const { d, rest } = barRhythm(k, L.quarter);
    let pos = 0;
    d.forEach((e) => { rhythm.push({ dur: e / 2, rest: false }); pos += e; });
    restSplit(rest, pos).forEach((r) => rhythm.push({ dur: r, rest: true }));
  }
  // 音高
  const chordAt = (beat) => chords.find((c) => beat >= c.start && beat < c.start + c.beats) || chords[chords.length - 1];
  const inRange = (m) => m >= lo && m <= hi;
  const scaleNotes = (c) => { const sc = scaleOf(c.q).map((i) => mod(c.root + i)); const o = []; for (let m = lo; m <= hi; m++) if (sc.includes(mod(m))) o.push(m); return o; };
  const chordNotes = (c) => { const iv = QUAL[c.q].iv.filter((i) => i !== 1).map((i) => mod(c.root + i)); const o = []; for (let m = lo; m <= hi; m++) if (iv.includes(mod(m))) o.push(m); return o; };
  const mid = Math.round((lo + hi) / 2);
  let beat = 0, cur = null, dir = Math.random() < 0.5 ? 1 : -1, lastChord = null;
  const out = [];
  const pending = []; // 預先排好的音（趨近音、包圍音）
  for (const r of rhythm) {
    if (r.rest) { out.push({ midi: null, dur: r.dur, beat }); beat += r.dur; continue; }
    const c = chordAt(beat);
    const cn = chordNotes(c), sn = scaleNotes(c);
    let m;
    if (pending.length) m = pending.shift();
    else if (cur === null) {
      const pool = cn.filter((x) => Math.abs(x - mid) <= 6);
      m = pick(pool.length ? pool : cn);
    } else if (lastChord && c !== lastChord) {
      // 換和弦：走向最近的 3 或 7 度
      const gt = guideTones(c.q).map((i) => mod(c.root + i));
      const cand = cn.filter((x) => gt.includes(mod(x))).sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur));
      m = cand[0] ?? cn[0];
    } else {
      if (cur >= hi - 3) dir = -1;
      else if (cur <= lo + 3) dir = 1;
      else if (Math.random() < 0.28) dir = -dir;
      const roll = Math.random();
      const up = (arr) => arr.filter((x) => (x - cur) * dir > 0).sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur));
      if (roll < L.chroma && level >= 4) {
        // 半音趨近或包圍下一個和弦音
        const target = up(cn)[0];
        if (target != null && Math.abs(target - cur) <= 5) {
          if (Math.random() < 0.5 || !inRange(target + 2)) { m = target - dir; pending.push(target); } // 半音趨近
          else { m = target + 2; pending.push(target - 1, target); }                                // 包圍音
          if (m === cur) { m = null; pending.length = 0; }
        }
      }
      if (m == null) {
        if (roll < 0.55) m = up(sn)[0];                      // 級進
        else if (roll < 0.85) m = up(cn)[0];                 // 琶音
        else { const lp = cn.filter((x) => Math.abs(x - cur) >= 5 && Math.abs(x - cur) <= L.maxLeap); m = lp.length ? pick(lp) : up(sn)[0]; }
        if (m == null) { dir = -dir; m = up(sn)[0]; }
        if (m == null || Math.abs(m - cur) > L.maxLeap) m = sn.sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur))[1];
      }
    }
    if (!inRange(m)) m = cn[0];
    out.push({ midi: m, dur: r.dur, beat });
    cur = m; lastChord = c; beat += r.dur;
  }
  // 結尾音盡量落在和弦音
  const lastIdx = out.map((x) => x.midi != null).lastIndexOf(true);
  if (lastIdx >= 0) {
    const ln = out[lastIdx], c = chordAt(ln.beat);
    const cn = chordNotes(c);
    if (!cn.includes(ln.midi)) {
      const prev = out.slice(0, lastIdx).reverse().find((x) => x.midi != null)?.midi ?? ln.midi;
      ln.midi = cn.sort((a, b) => Math.abs(a - prev) - Math.abs(b - prev))[0] ?? ln.midi;
    }
  }
  // 避免連續同音過多
  for (let i = 1; i < out.length; i++) {
    if (out[i].midi != null && out[i].midi === out[i - 1].midi && Math.random() < 0.7) {
      const c = chordAt(out[i].beat), sn = scaleNotes(c);
      const alt = sn.filter((x) => Math.abs(x - out[i].midi) <= 2 && x !== out[i].midi);
      if (alt.length) out[i].midi = pick(alt);
    }
  }
  return { notes: out, chords, key, beats: nBars * 4 };
}
