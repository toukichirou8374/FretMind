// 曲目：公有領域的曲子（作曲者過世超過 70 年或在美國已是公有領域，且旋律在台灣、日本也已不受保護），以及作者自己的原創曲（own: true）
// 旋律用 ABC 記譜法存放；來源見 samples/CREDITS.md 與 README。
import { mod, QUAL } from './theory.js';

const L0 = (x) => x;
export const SONGS = [
  {
    id: 'saints', title: 'When the Saints Go Marching In', by: 'Traditional', key: 5, tempo: 120,
    form: ['A', 'B'],
    zh: '傳統曲。最適合第一首：只有三個和弦，旋律很好記。', en: 'Traditional. The perfect first tune: three chords and a melody everyone knows.', ja: '伝承曲。最初の 1 曲に最適：コードは 3 つ、メロディも覚えやすい。',
    // 原譜沒有和弦，這裡依常見的爵士版本補上（每小節一個）
    bars: ['G', 'G', 'G', 'G', 'G', 'G', 'G', 'D7', 'D7', 'G', 'G7', 'C', 'Cm6', 'G', 'D7', 'G'],
    abc: `L:1/4
K:G
z GBc | d4 | z GBc | d4 | z GBc |
d2B2 | G2B2 | A4 | z BBA |
G4 | B2d2 | dc3 | z2 Bc |
d2B2 | G2 A2 | G4 |]`,
  },
  {
    id: 'billbailey', title: 'Bill Bailey', by: 'Hughie Cannon (1902)', key: 5, tempo: 140,
    form: ['A', 'B', 'A', 'C'],
    zh: '1902 年的 Dixieland 名曲。旋律常從和弦的 5 度起句，很適合練「找到和弦音」。', en: 'A 1902 Dixieland classic. Phrases start from chord tones – great for finding them on the board.', ja: '1902 年のディキシーランドの名曲。コードトーンから始まるフレーズで、コードトーン探しに最適。',
    fix: { 22: 'F7', 29: 'G7' },
    abc: `L:1/4
K:F
"F"C D2 F | A3/ ^G/ Ac | C D2 F | A4 | C D2 F | A2 c2 | "C7"c E3- | E2 z2 |
"C7"C E2 G | BA Bc | C E2 G | B2 z2 | C E2 G | c2 d2 | "F"d A3- | A2 z2 |
"F"C D2 F | A3/ ^G/ Ac | C D2 F | A2 z C | CC FA | c2 _e2 | "Bb"d4- | d2 z F |
"Bb"F F2 F | "Bbm"G2 F2 | "F"c c2 d | "D7"A2 z A | "G"AG ^FG | "C7"B2 A2 | "F"F4- | F2 z2 |]`,
  },
  {
    id: 'sgb', title: 'Sweet Georgia Brown', by: 'Ben Bernie, Maceo Pinkard (1925)', key: 5, tempo: 160,
    form: ['A', 'B', 'A', 'C'],
    zh: '1925 年。一連串屬七和弦往下接（VI7–II7–V7–I），是練「換和弦時接導音」最好的曲子。', en: '1925. A chain of dominant chords (VI7–II7–V7–I) – the best tune for connecting guide tones.', ja: '1925 年。属七の連鎖（VI7–II7–V7–I）で、ガイドトーンをつなぐ練習に最適。',
    abc: `L:1/4
K:G
"E7"EF ^GE | B^G ^cB | e2 B^G | E3z |
"A7"EF =GE | BG^cB | e2^cB | A3z ||
"D7"DE FD | AF BA | d2 AF | DD/E/- E/D/E |
"Gmaj7"B4- | BD/E/- "D7"E/D/E | "Gmaj7"B3B | "B7"A3z ||
"E7"EF ^GE | B^G ^cB | e2 B^G | E3z |
"A7"EF =GE | BG^cB | e2^cB | A3z ||
"Em"B3/B/-Bz | "B7"A/FB/- BB | "Em"B3/B/-Bz | "B7"A/FB/- Bz |
"G6"DE GB | "E7"d^d eB | "A7"A2 "D7"dB | "G"G2z2 |]`,
  },
  {
    id: 'honeysuckle', title: 'Honeysuckle Rose', by: 'Fats Waller (1929)', key: 5, tempo: 130,
    form: ['A', 'A', 'B', 'A'],
    zh: '1929 年，AABA 32 小節的標準曲式。A 段是 ii–V 來回，B 段（橋段）往四度圈走。', en: '1929, the standard 32-bar AABA form. The A section rocks between ii and V; the bridge moves around the cycle of fourths.', ja: '1929 年、AABA 32 小節の標準形式。A は ii–V の往復、B（ブリッジ）は 4 度進行。',
    abc: `L:1/8
K:F
"Gm7"cB DF "C7"A4|"Gm7"cB DF "C7"A4|"Gm7"cB DF "C7"A2A2|"Gm7"A4 "C7"AG FD|
"F"F2F2 "Dm7/A"F4-|"Bb7"F4 _AG "C7"FD|"F"F4-"Bb7"F4|"Am7"z4 "D7"z4|
"Gm7"cB DF "C7"A4|"Gm7"cB DF "C7"A4|"Gm7"cB DF "C7"A2A2|"Gm7"A4 "C7"AG FD|
"F"F2F2 "Dm7/A"F4-|"Bb7"F4 _AG "C7"FD|"F"F4-"Bb7"F4|"Am7"z4 "C7"z4|]
"F7"F2F2 "Cm7/G"G2G2|"Bdim/Ab"^G2G2 "F7/A"A2A2|"Bb7"z2Bc- "F7/C"cBc2|"Gbdim/Db"_d2cB-"Bb/D"B4|
"G7"G4 "Dm7/A"A4|"Bbdim"B4 "G7/B"=B4|"C7"z2cd- "G7/D"dcd2|"Ebdim"_e2dc- "C7/E"c4|
"Gm7"cB DF "C7"A4|"Gm7"cB DF "C7"A4|"Gm7"cB DF "C7"A2A2|"Gm7"A4 "C7"AG FD|
"F"F2F2 "Dm7/A"F4-|"Bb7"F4 _AG "C7"FD|"F"F4-"Bb7"F4|"Am7"z4 "C7"z4|]`,
  },
];

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const KEYSIG = { C: {}, G: { F: 1 }, D: { F: 1, C: 1 }, A: { F: 1, C: 1, G: 1 }, F: { B: -1 }, Bb: { B: -1, E: -1 }, Eb: { B: -1, E: -1, A: -1 } };

/** 解析 ABC 的一小部分（夠用就好）：回傳 { notes:[{beat,dur,midi}], chords:[{beat,sym}], beats, keyPc } */
export function parseAbc(text) {
  let unit = 1, key = 'C';
  const body = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^([A-Za-z]):\s*(.*)$/);
    if (m) {
      if (m[1] === 'L') { const [a, b] = m[2].split('/').map(Number); unit = (a / b) * 4; }
      if (m[1] === 'K') key = m[2].trim();
    } else if (!line.startsWith('%')) body.push(line);
  }
  const sig = KEYSIG[key] || {};
  const src = body.join(' ');
  const notes = [], chords = [];
  let beat = 0, acc = {}, tie = false, i = 0;
  const num = () => { let s = ''; while (/[0-9]/.test(src[i] || '')) s += src[i++]; return s; };
  while (i < src.length) {
    const c = src[i];
    if (c === '"') { const j = src.indexOf('"', i + 1); chords.push({ beat, sym: src.slice(i + 1, j) }); i = j + 1; continue; }
    if (c === '|' || c === ']' || c === ':') { acc = {}; i++; continue; }
    if (c === '-') { tie = true; i++; continue; }
    let a = null;
    while ('^_='.includes(src[i]) && src[i]) { a = (a ?? 0) + (src[i] === '^' ? 1 : src[i] === '_' ? -1 : 0); if (src[i] === '=') a = 0; i++; }
    const ch = src[i];
    if (!ch || !/[A-Ga-gzx]/.test(ch)) { i++; continue; }
    i++;
    let midi = null;
    if (ch !== 'z' && ch !== 'x') {
      const up = ch.toUpperCase();
      let oct = ch === up ? 0 : 12;
      while (src[i] === "'" || src[i] === ',') { oct += src[i] === "'" ? 12 : -12; i++; }
      const k = up + (oct / 12);
      if (a != null) acc[k] = a;
      midi = 60 + LETTER[up] + oct + (acc[k] ?? sig[up] ?? 0);
    }
    // 長度：3、3/2、/、//、3/
    let mul = 1;
    const n1 = num();
    if (n1) mul = +n1;
    if (src[i] === '/') {
      let d = 1;
      while (src[i] === '/') { i++; const n2 = num(); d *= n2 ? +n2 : 2; }
      mul /= d;
    }
    const dur = mul * unit;
    if (tie && midi != null && notes.length && notes[notes.length - 1].midi === midi) notes[notes.length - 1].dur += dur;
    else if (midi != null) notes.push({ beat, dur, midi });
    tie = false;
    beat += dur;
  }
  return { notes, chords, beats: beat, keyPc: mod(LETTER[key[0]] + (key[1] === 'b' ? -1 : key[1] === '#' ? 1 : 0)) };
}

/** 和弦記號 → { root, q } */
export function parseChord(sym, keyPc = 0) {
  const m = sym.replace(/\/.*$/, '').match(/^([A-G])([#b]?)(.*)$/);
  if (!m) return null;
  const root = mod(LETTER[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
  const r = m[3];
  const q = r === '' || r.startsWith('add') ? '6' : r === 'm' ? (mod(root - keyPc) === 5 ? 'm6' : 'm7') : r.startsWith('maj') ? 'maj7' : r === 'm7b5' ? 'm7b5' : /^(dim|o)/.test(r) ? 'dim7'
    : r.startsWith('m6') ? 'm6' : r.startsWith('m') ? 'm7' : r === '6' ? '6' : r.includes('b9') ? '7b9' : '7';
  return QUAL[q] ? { root, q } : { root, q: '7' };
}
