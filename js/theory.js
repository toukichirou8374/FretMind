// 樂理核心：音名、和弦、音階、和弦進行
export const mod = (n, m = 12) => ((n % m) + m) % m;
export const rand = (n) => Math.floor(Math.random() * n);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
export function weighted(items) {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [it, w] of items) { r -= w; if (r <= 0) return it; }
  return items[items.length - 1][0];
}
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- 音名 ----------
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SOL_SHARP = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const SOL_FLAT = ['Do', 'Reb', 'Re', 'Mib', 'Mi', 'Fa', 'Solb', 'Sol', 'Lab', 'La', 'Sib', 'Si'];
export const FLAT_KEYS = new Set([1, 3, 5, 6, 8, 10]);

let naming = 'letter';
export const setNaming = (n) => { naming = n; };
export const getNaming = () => naming;
const pretty = (s) => s.replace('#', '♯').replace(/(.)b$/, '$1♭');

export function pcName(pc, flat = false, forceLetter = false) {
  const table = naming === 'solfege' && !forceLetter ? (flat ? SOL_FLAT : SOL_SHARP) : (flat ? FLAT : SHARP);
  return pretty(table[mod(pc)]);
}
export const octaveOf = (m) => Math.floor(m / 12) - 1;
export const midiName = (m, flat = false) => pcName(m, flat) + octaveOf(m);
/** 兩種寫法都列出，例如 C♯/D♭ */
export function pcBoth(pc) {
  const a = pcName(pc, false), b = pcName(pc, true);
  return a === b ? a : `${a}/${b}`;
}
/** 依調性決定用升記號或降記號拼寫 pc（key = 大調主音 pc） */
export function useFlat(pc, key = 0) {
  key = mod(key);
  if (FLAT_KEYS.has(key)) return true;
  return [1, 3, 8, 10].includes(mod(pc - key));
}
export const keyName = (k, minor = false) =>
  pcName(k, FLAT_KEYS.has(mod(minor ? k + 3 : k)), true) + (minor ? 'm' : '');

// 譜面拼寫：音名字母(0=C…6=B)、升降、八度
const L_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], A_SHARP = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const L_FLAT = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6], A_FLAT = [0, -1, 0, -1, 0, 0, -1, 0, -1, 0, -1, 0];
export function spell(m, flat = false) {
  const pc = mod(m);
  const letter = (flat ? L_FLAT : L_SHARP)[pc];
  const acc = (flat ? A_FLAT : A_SHARP)[pc];
  const oct = octaveOf(m);
  return { letter, acc, oct, step: oct * 7 + letter };
}

// ---------- 音階 ----------
export const SCALES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  altered: [0, 1, 3, 4, 6, 8, 10],
  halfWhole: [0, 1, 3, 4, 6, 7, 9, 10],
  wholeHalf: [0, 2, 3, 5, 6, 8, 9, 11],
  blues: [0, 3, 5, 6, 7, 10],
};
export const SCALE_NAMES = {
  ionian: 'Ionian', dorian: 'Dorian', mixolydian: 'Mixolydian', aeolian: 'Aeolian', locrian: 'Locrian',
  melodicMinor: 'Melodic minor', altered: 'Altered', halfWhole: 'H-W Diminished', wholeHalf: 'W-H Diminished', blues: 'Blues',
};

// ---------- 和弦 ----------
export const QUAL = {
  maj: { sym: '', iv: [0, 4, 7], scale: 'ionian', avoid: [5] },
  min: { sym: 'm', iv: [0, 3, 7], scale: 'dorian' },
  maj7: { sym: 'maj7', iv: [0, 4, 7, 11], scale: 'ionian', avoid: [5] },
  6: { sym: '6', iv: [0, 4, 7, 9], scale: 'ionian', avoid: [5] },
  m7: { sym: 'm7', iv: [0, 3, 7, 10], scale: 'dorian' },
  m6: { sym: 'm6', iv: [0, 3, 7, 9], scale: 'melodicMinor' },
  mMaj7: { sym: 'm(maj7)', iv: [0, 3, 7, 11], scale: 'melodicMinor' },
  7: { sym: '7', iv: [0, 4, 7, 10], scale: 'mixolydian', avoid: [5] },
  '7sus4': { sym: '7sus4', iv: [0, 5, 7, 10], scale: 'mixolydian' },
  '7b9': { sym: '7(♭9)', iv: [0, 4, 7, 10, 1], scale: 'halfWhole' },
  '7alt': { sym: '7alt', iv: [0, 4, 10], scale: 'altered' },
  m7b5: { sym: 'm7♭5', iv: [0, 3, 6, 10], scale: 'locrian' },
  dim7: { sym: 'dim7', iv: [0, 3, 6, 9], scale: 'wholeHalf' },
};
export const scaleOf = (q) => SCALES[QUAL[q].scale];
export const chordPcs = (root, q) => QUAL[q].iv.map((i) => mod(root + i));
export const chordSym = (root, q, ctxKey = root) => pcName(root, useFlat(root, ctxKey), true) + QUAL[q].sym;

/** 相對於和弦根音的級數標記 */
export function degLabel(rel, q) {
  rel = mod(rel);
  const iv = QUAL[q]?.iv || [];
  switch (rel) {
    case 0: return 'R';
    case 1: return '♭9';
    case 2: return '9';
    case 3: return iv.includes(4) ? '♯9' : '♭3';
    case 4: return '3';
    case 5: return iv.includes(5) ? '4' : '11';
    case 6: return iv.includes(6) ? '♭5' : '♯11';
    case 7: return '5';
    case 8: return '♭13';
    case 9: return q === 'dim7' ? '°7' : (iv.includes(9) ? '6' : '13');
    case 10: return '♭7';
    default: return '7';
  }
}
/** 依樂理正確拼寫和弦音（例如 Bm7 的 F♯、Cdim7 的 B𝄫 寫成 B♭♭） */
const NAT = [0, 2, 4, 5, 7, 9, 11];
export function chordToneName(root, rel, q) {
  const rs = spell(60 + mod(root), FLAT_KEYS.has(mod(root)));
  const iv = QUAL[q]?.iv || [];
  const r = mod(rel);
  const OFF = [0, 1, 1, iv.includes(4) ? 1 : 2, 2, 3, iv.includes(6) ? 4 : 3, 4, 5, q === 'dim7' ? 6 : 5, 6, 6];
  const letter = (rs.letter + OFF[r]) % 7;
  let acc = mod(root + r - NAT[letter]);
  if (acc > 6) acc -= 12;
  const a = acc > 0 ? '♯'.repeat(acc) : '♭'.repeat(-acc);
  return (naming === 'solfege' ? ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'] : ['C', 'D', 'E', 'F', 'G', 'A', 'B'])[letter] + a;
}
/** 3 度與 7 度（導音 guide tones） */
export function guideTones(q) {
  const iv = QUAL[q].iv;
  const g = [];
  for (const x of [3, 4, 5]) if (iv.includes(x)) { g.push(x); break; }
  for (const x of [10, 11, 9]) if (iv.includes(x)) { g.push(x); break; }
  return g;
}

// ---------- 級數（羅馬數字） ----------
const ROMAN = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
const ROMAN_SUF = { maj: '', min: '', maj7: 'maj7', 6: '6', m7: '7', m6: '6', mMaj7: '(maj7)', 7: '7', '7sus4': '7sus4', '7b9': '7♭9', '7alt': '7alt', m7b5: 'ø7', dim7: '°7' };
const MINORISH = new Set(['min', 'm7', 'm6', 'mMaj7', 'm7b5', 'dim7']);
export function roman(rel, q) {
  let r = ROMAN[mod(rel)];
  if (MINORISH.has(q)) r = r.toLowerCase();
  return r + ROMAN_SUF[q];
}

// 調內級數（聽辨用）
export const DEGREES = [
  { rel: 0, lab: '1', sol: 'Do' }, { rel: 1, lab: '♭2', sol: 'Ra' }, { rel: 2, lab: '2', sol: 'Re' },
  { rel: 3, lab: '♭3', sol: 'Me' }, { rel: 4, lab: '3', sol: 'Mi' }, { rel: 5, lab: '4', sol: 'Fa' },
  { rel: 6, lab: '♯4', sol: 'Fi' }, { rel: 7, lab: '5', sol: 'Sol' }, { rel: 8, lab: '♭6', sol: 'Le' },
  { rel: 9, lab: '6', sol: 'La' }, { rel: 10, lab: '♭7', sol: 'Te' }, { rel: 11, lab: '7', sol: 'Ti' },
];

export const INTERVALS = [
  { s: 0, ja: '同度', zh: '同度', en: 'Unison', short: 'P1' },
  { s: 1, ja: '短2度', zh: '小二度', en: 'minor 2nd', short: 'm2' },
  { s: 2, ja: '長2度', zh: '大二度', en: 'Major 2nd', short: 'M2' },
  { s: 3, ja: '短3度', zh: '小三度', en: 'minor 3rd', short: 'm3' },
  { s: 4, ja: '長3度', zh: '大三度', en: 'Major 3rd', short: 'M3' },
  { s: 5, ja: '完全4度', zh: '完全四度', en: 'Perfect 4th', short: 'P4' },
  { s: 6, ja: '三全音', zh: '三全音', en: 'Tritone', short: 'TT' },
  { s: 7, ja: '完全5度', zh: '完全五度', en: 'Perfect 5th', short: 'P5' },
  { s: 8, ja: '短6度', zh: '小六度', en: 'minor 6th', short: 'm6' },
  { s: 9, ja: '長6度', zh: '大六度', en: 'Major 6th', short: 'M6' },
  { s: 10, ja: '短7度', zh: '小七度', en: 'minor 7th', short: 'm7' },
  { s: 11, ja: '長7度', zh: '大七度', en: 'Major 7th', short: 'M7' },
  { s: 12, ja: 'オクターブ', zh: '八度', en: 'Octave', short: 'P8' },
];

// ---------- 和弦進行（相對調性主音的半音數） ----------
// bar = [[rel, quality, beats?], ...]；省略 beats 則平分 4 拍
const b = (...chords) => chords;
export const PROGRESSIONS = [
  { id: '251', ja: 'ii–V–I（メジャー）', zh: 'ii–V–I（大調）', en: 'ii–V–I (major)', bars: [b([2, 'm7']), b([7, '7']), b([0, 'maj7']), b([0, 'maj7'])] },
  { id: '251fast', ja: '速い ii–V–I（各 2 拍）', zh: '快速 ii–V–I（各兩拍）', en: 'Fast ii–V–I', bars: [b([2, 'm7'], [7, '7']), b([0, 'maj7']), b([2, 'm7'], [7, '7']), b([0, '6'])] },
  { id: '251minor', ja: 'ii–V–i（マイナー）', minor: true, zh: 'ii–V–i（小調）', en: 'ii–V–i (minor)', bars: [b([2, 'm7b5']), b([7, '7b9']), b([0, 'm6']), b([0, 'm6'])] },
  { id: '1625', ja: 'I–VI–ii–V ターンアラウンド', zh: 'I–VI–ii–V 迴轉', en: 'I–VI–ii–V turnaround', bars: [b([0, 'maj7'], [9, '7']), b([2, 'm7'], [7, '7']), b([0, 'maj7'], [9, '7']), b([2, 'm7'], [7, '7'])] },
  { id: '3625', ja: 'iii–VI–ii–V–I', zh: 'iii–VI–ii–V–I', en: 'iii–VI–ii–V–I', bars: [b([4, 'm7']), b([9, '7']), b([2, 'm7']), b([7, '7']), b([0, 'maj7']), b([0, 'maj7']), b([2, 'm7'], [7, '7']), b([0, 'maj7'])] },
  { id: 'blues', ja: 'ジャズ・ブルース 12 小節', blues: true, zh: '爵士藍調 12 小節', en: 'Jazz blues (12 bars)', bars: [b([0, '7']), b([5, '7']), b([0, '7']), b([7, 'm7'], [0, '7']), b([5, '7']), b([6, 'dim7']), b([0, '7']), b([9, '7b9']), b([2, 'm7']), b([7, '7']), b([0, '7'], [9, '7']), b([2, 'm7'], [7, '7'])] },
  { id: 'mblues', ja: 'マイナー・ブルース 12 小節', blues: true, minor: true, zh: '小調藍調 12 小節', en: 'Minor blues (12 bars)', bars: [b([0, 'm7']), b([0, 'm7']), b([0, 'm7']), b([0, 'm7']), b([5, 'm7']), b([5, 'm7']), b([0, 'm7']), b([0, 'm7']), b([8, '7']), b([7, '7alt']), b([0, 'm7']), b([7, '7alt'])] },
  { id: 'rhythmA', ja: 'リズム・チェンジ（A セクション）', zh: 'Rhythm changes（A 段）', en: 'Rhythm changes (A)', bars: [b([0, 'maj7'], [9, '7']), b([2, 'm7'], [7, '7']), b([0, 'maj7'], [9, '7']), b([2, 'm7'], [7, '7']), b([0, 'maj7'], [0, '7']), b([5, 'maj7'], [5, 'm6']), b([0, 'maj7'], [9, '7']), b([2, 'm7'], [7, '7'])] },
  { id: 'cycle', ja: 'ii–V–I 全音ずつ下がる転調', zh: 'ii–V–I 全音下行換調', en: 'ii–V–I down in whole steps', bars: [b([2, 'm7']), b([7, '7']), b([0, 'maj7']), b([0, 'maj7']), b([0, 'm7']), b([5, '7']), b([10, 'maj7']), b([10, 'maj7']), b([10, 'm7']), b([3, '7']), b([8, 'maj7']), b([8, 'maj7'])] },
  { id: 'dorian', ja: 'ドリアン・モーダル vamp', zh: 'Dorian 調式 vamp', en: 'Dorian modal vamp', bars: [b([0, 'm7']), b([0, 'm7']), b([0, 'm7']), b([0, 'm7']), b([0, 'm7']), b([0, 'm7']), b([0, 'm7']), b([0, 'm7'])] },
  { id: 'maj7', ja: 'maj7 一発 vamp（初心者）', zh: '單一 maj7 vamp（新手）', en: 'Single maj7 vamp (beginner)', bars: [b([0, 'maj7']), b([0, 'maj7']), b([0, 'maj7']), b([0, 'maj7'])] },
];

/** 把進行展開成時間軸 */
export function buildTimeline(prog, key) {
  const chords = [];
  let beat = 0;
  const ctxKey = prog.minor ? mod(key + 3) : key;
  prog.bars.forEach((bar, bi) => bar.forEach(([rel, q, beats]) => {
    beats = beats ?? 4 / bar.length;
    const root = mod(key + rel);
    chords.push({ root, q, rel, start: beat, beats, bar: bi, sym: chordSym(root, q, ctxKey), roman: roman(rel, q) });
    beat += beats;
  }));
  return { chords, beats: beat, bars: prog.bars.length, key, ctxKey, minor: !!prog.minor, blues: !!prog.blues, prog };
}

// ---------- 功能和聲隨機進行（聽辨用） ----------
export const POOLS = {
  1: [[0, 'maj7'], [2, 'm7'], [5, 'maj7'], [7, '7'], [9, 'm7']],
  2: [[0, 'maj7'], [2, 'm7'], [4, 'm7'], [5, 'maj7'], [7, '7'], [9, 'm7'], [11, 'm7b5']],
  3: [[0, 'maj7'], [2, 'm7'], [4, 'm7'], [5, 'maj7'], [7, '7'], [9, 'm7'], [11, 'm7b5'],
    [9, '7'], [2, '7'], [4, '7'], [0, '7'], [5, 'm7'], [1, '7'], [10, '7']],
};
function nextChord(prev, pool, last) {
  const [pr, pq] = prev;
  const items = pool.filter(([r, q]) => !(r === pr && q === pq)).map(([r, q]) => {
    const motion = mod(r - pr);
    let w = 1;
    if (motion === 5) w = 4;
    if (pq === '7' && motion === 5) w = 14;
    if (pq === '7' && pr === 1 && r === 0) w = 14; // 三全音代理解決
    if (pq === '7' && motion !== 5 && !(pr === 1 && r === 0)) w *= 0.25;
    if (q === '7' && r !== 7) w *= 0.7;
    if (motion === 2 || motion === 10) w *= 1.3;
    if (r === 0 && q === 'maj7') w *= last ? 8 : 1.1;
    if (r === 7 && q === '7' && last) w *= 3;
    if (q === 'm7b5') w *= 0.6;
    return [[r, q], w];
  });
  return weighted(items);
}
/** 產生隨機但合理的進行：第一小節固定為 I */
export function genProgression(level, nBars, { split = false } = {}) {
  const pool = POOLS[level] || POOLS[1];
  let prev = [0, 'maj7'];
  const bars = [[[0, 'maj7', 4]]];
  for (let i = 1; i < nBars; i++) {
    const last = i === nBars - 1;
    const c = nextChord(prev, pool, last);
    if (split && !last && Math.random() < 0.35) {
      const d = nextChord(c, pool, false);
      bars.push([[c[0], c[1], 2], [d[0], d[1], 2]]);
      prev = d;
    } else {
      bars.push([[c[0], c[1], 4]]);
      prev = c;
    }
  }
  return { id: 'random', bars };
}

// ---------- 伴奏和弦 voicing（無根音） ----------
const VOICINGS = {
  maj7: [[4, 7, 11, 14], [11, 14, 16, 19]], m7: [[3, 7, 10, 14], [10, 14, 15, 19]],
  7: [[4, 9, 10, 14], [10, 14, 16, 21]], m7b5: [[3, 6, 10, 12], [10, 12, 15, 18]],
  dim7: [[3, 6, 9, 12], [9, 12, 15, 18]], '7b9': [[4, 7, 10, 13], [10, 13, 16, 19]],
  '7alt': [[4, 8, 10, 15], [10, 15, 16, 20]], m6: [[3, 7, 9, 14], [9, 14, 15, 19]],
  6: [[4, 7, 9, 14], [9, 14, 16, 19]], '7sus4': [[5, 7, 10, 14], [10, 14, 17, 19]],
  mMaj7: [[3, 7, 11, 14], [11, 14, 15, 19]], maj: [[4, 7, 12], [0, 4, 7]], min: [[3, 7, 12], [0, 3, 7]],
};
export function voiceChord(root, q, prev, lo = 50, hi = 74) {
  let best = null, bestCost = Infinity;
  for (const shape of VOICINGS[q] || VOICINGS.maj7) {
    for (let base = 24; base <= 84; base += 12) {
      const notes = shape.map((i) => mod(root) + base + i);
      if (notes[0] < lo || notes[notes.length - 1] > hi) continue;
      const avg = notes.reduce((a, c) => a + c, 0) / notes.length;
      let cost;
      if (prev && prev.length === notes.length) cost = notes.reduce((s, n, i) => s + Math.abs(n - prev[i]), 0);
      else if (prev) cost = Math.abs(avg - prev.reduce((a, c) => a + c, 0) / prev.length) * 3;
      else cost = Math.abs(avg - 62) * 2;
      cost += Math.random() * 1.5;
      if (cost < bestCost) { bestCost = cost; best = notes; }
    }
  }
  return best || (VOICINGS[q] || VOICINGS.maj7)[0].map((i) => 48 + mod(root) + i);
}
/** 鋼琴用根音位置 voicing */
export function closeVoicing(root, q, base = 48) {
  const r = base + mod(root - base);
  return QUAL[q].iv.map((i) => r + (i === 1 ? 13 : i)).sort((a, b) => a - b);
}
