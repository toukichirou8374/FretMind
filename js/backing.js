// 伴奏產生器：walking bass、無根音 comping、鼓組（swing / bossa）
import { mod, pick, QUAL, scaleOf, voiceChord } from './theory.js';
import { playNote, playChord, drum } from './audio.js';

export function swingRatio(style, tempo) {
  if (style !== 'swing') return 0.5;
  return tempo > 190 ? 0.56 : tempo > 150 ? 0.6 : 0.65;
}
/** 拍位置（x.5 代表反拍八分音符）→ 實際拍位置（套用搖擺） */
export const swingPos = (b, sw) => {
  const f = b - Math.floor(b);
  return Math.abs(f - 0.5) < 1e-6 ? Math.floor(b) + sw : b;
};

function nearest(pc, ref, lo, hi) {
  let best = null;
  for (let m = lo; m <= hi; m++) if (mod(m) === mod(pc) && (best === null || Math.abs(m - ref) < Math.abs(best - ref))) best = m;
  return best;
}

function walk(ch, next, prev, beats) {
  const LO = 28, HI = 50;
  const notes = [];
  let cur = nearest(ch.root, prev, 31, 45);
  notes.push(cur);
  const target = nearest(next.root, cur, LO + 1, HI - 1);
  const tones = QUAL[ch.q].iv.filter((i) => i !== 1).map((i) => mod(ch.root + i));
  const scale = scaleOf(ch.q).map((i) => mod(ch.root + i));
  for (let i = 1; i < beats; i++) {
    if (i === beats - 1) {
      let ap;
      const r = Math.random();
      if (r < 0.45) ap = target + (cur > target ? 1 : -1);
      else if (r < 0.75) ap = target + pick([1, -1]);
      else ap = nearest(mod(next.root + 7), cur, LO, HI); // 屬音趨近
      if (ap === cur) ap = target + (cur > target ? -1 : 1);
      notes.push(Math.max(LO, Math.min(HI, ap)));
    } else {
      const dir = target >= cur ? 1 : -1;
      const pool = [];
      for (let m = LO; m <= HI; m++) {
        const d = (m - cur) * dir;
        if (d < 1 || d > 7) continue;
        if (tones.includes(mod(m))) pool.push([m, 3]);
        else if (scale.includes(mod(m))) pool.push([m, 1]);
      }
      cur = pool.length ? pool[Math.floor(Math.random() * pool.length)][0] : nearest(tones[1] ?? ch.root, cur, LO, HI);
      notes.push(cur);
    }
  }
  return notes;
}

const COMP4 = [
  [[0, 1.3], [1.5, 0.45]], [[1, 0.5], [3, 0.5]], [[0, 2.6]], [[1.5, 0.45], [3, 0.9]],
  [[0, 0.45], [2.5, 1.2]], [[0.5, 1.2], [2.5, 0.45]],
];
const COMP2 = [[[0, 1.3]], [[0.5, 1.0]], [[0, 0.45], [1.5, 0.45]]];
const BOSSA4 = [[[0, 0.9], [1.5, 0.45], [2.5, 0.9]], [[0, 0.45], [1.5, 1.2], [3, 0.45]]];
const BOSSA2 = [[[0, 0.9], [1.5, 0.45]]];

/**
 * tl: buildTimeline() 的結果
 * 回傳 events（秒）與 segments（每個和弦的起訖時間）
 */
export function buildBacking(tl, { tempo = 120, style = 'swing', countIn = 1, choruses = 1, drums = true, bass = true, comp = true, ending = true, compIf = null } = {}) {
  const spb = 60 / tempo, sw = swingRatio(style, tempo);
  const ci = countIn * 4;
  const events = [];
  const T = (beat) => beat * spb;
  for (let i = 0; i < ci; i++) {
    const t = T(i);
    events.push({ t, fn: (at, bus) => drum(style === 'swing' ? 'hat' : 'rim', at, i % 4 === 0 ? 1.2 : 0.8, bus) });
    events.push({ t, fn: (at, bus) => drum('click', at, i % 4 === 0 ? 1 : 0.6, bus) });
  }
  const segments = [];
  let prevBass = 40, prevV = null;
  const n = tl.chords.length;
  for (let c = 0; c < choruses; c++) {
    tl.chords.forEach((ch, idx) => {
      const next = tl.chords[(idx + 1) % n];
      const startBeat = ci + c * tl.beats + ch.start;
      segments.push({ ...ch, chorus: c, idx, gStart: c * tl.beats + ch.start, t0: T(startBeat), t1: T(startBeat + ch.beats) });
      if (bass) {
        if (style === 'bossa') {
          const r = nearest(ch.root, prevBass, 31, 45), f5 = nearest(ch.root + 7, r - 5, 28, 50);
          const pat = ch.beats >= 4 ? [[0, r, 1.4], [1.5, f5, 0.45], [2, f5, 1.4], [3.5, r, 0.45]] : [[0, r, 1.4], [1.5, f5, 0.45]];
          for (const [b, m, d] of pat) events.push({ t: T(startBeat + b), fn: (at, bus) => playNote(m, { time: at, dur: d * spb, vel: 0.9, voice: 'bass', dest: bus }) });
          prevBass = r;
        } else {
          const line = walk(ch, next, prevBass, Math.max(1, Math.round(ch.beats)));
          line.forEach((m, i) => events.push({ t: T(startBeat + i), fn: (at, bus) => playNote(m, { time: at, dur: spb * 0.92, vel: i === 0 ? 0.95 : 0.85, voice: 'bass', dest: bus }) }));
          prevBass = line[line.length - 1];
        }
      }
      if (comp && (!compIf || compIf(c * tl.beats + ch.start))) {
        const v = voiceChord(ch.root, ch.q, prevV);
        prevV = v;
        const pats = style === 'bossa' ? (ch.beats >= 4 ? BOSSA4 : BOSSA2) : (ch.beats >= 4 ? COMP4 : COMP2);
        const pat = pick(pats);
        for (const [b, d] of pat) {
          const tb = startBeat + swingPos(b, sw);
          events.push({ t: T(tb) + (Math.random() - 0.5) * 0.012, fn: (at, bus) => playChord(v, { time: at, dur: d * spb, vel: 0.55 + Math.random() * 0.1, voice: 'ep', strum: 0.006, dest: bus }) });
        }
      }
    });
  }
  const totalBeats = choruses * tl.beats;
  if (ending) {
    const first = tl.chords[0];
    const v = voiceChord(first.root, first.q, prevV);
    const r = nearest(first.root, prevBass, 31, 45);
    events.push({ t: T(ci + totalBeats), fn: (at, bus) => {
      if (comp) playChord(v, { time: at, dur: spb * 3, vel: 0.6, voice: 'ep', strum: 0.012, dest: bus });
      if (bass) playNote(r, { time: at, dur: spb * 3, vel: 0.95, voice: 'bass', dest: bus });
    } });
  }
  if (drums) {
    for (let b = 0; b < totalBeats; b++) {
      const gb = ci + b, inBar = b % 4;
      if (style === 'bossa') {
        for (const off of [0, 0.5]) events.push({ t: T(gb + off), fn: (at, bus) => drum('chh', at, off ? 0.6 : 1, bus) });
        const bar2 = Math.floor(b / 4) % 2;
        const rims = bar2 ? [1, 2.5] : [0, 1.5, 3];
        for (const r of rims) if (r >= inBar && r < inBar + 1) events.push({ t: T(gb + r - inBar), fn: (at, bus) => drum('rim', at, 0.9, bus) });
        if (inBar === 0 || inBar === 2) events.push({ t: T(gb), fn: (at, bus) => drum('kick', at, 0.55, bus) });
        if (inBar === 1 || inBar === 3) events.push({ t: T(gb + 0.5), fn: (at, bus) => drum('kick', at, 0.35, bus) });
      } else {
        events.push({ t: T(gb), fn: (at, bus) => drum('ride', at, inBar % 2 ? 1 : 0.85, bus) });
        if (inBar % 2 === 1) {
          events.push({ t: T(gb + sw), fn: (at, bus) => drum('ride', at, 0.55, bus) });
          events.push({ t: T(gb), fn: (at, bus) => drum('hat', at, 0.9, bus) });
        }
        events.push({ t: T(gb), fn: (at, bus) => drum('kick', at, 0.18, bus) });
      }
    }
    if (ending) events.push({ t: T(ci + totalBeats), fn: (at, bus) => { drum('ride', at, 1, bus); drum('kick', at, 0.6, bus); } });
  }
  events.push({ t: T(ci + totalBeats) + (ending ? spb : 0) });
  return { events, segments, spb, sw, countInBeats: ci, totalBeats, startT: T(ci), endT: T(ci + totalBeats) };
}
