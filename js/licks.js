// 經典爵士語彙（自己寫的版本，以 C 為基準，可移到任何調）
// notes: [midi, 拍, 長度]；chords: [和 C 的距離, 和弦性質, 拍數]
import { mod } from './theory.js';
import { L } from './ui.js';

export const LICK_CATS = [
  { v: 'all', label: () => L('全部', 'All', 'すべて') },
  { v: 'iiV', label: () => L('ii–V–I', 'ii–V–I', 'ii–V–I') },
  { v: 'V', label: () => L('屬七→主和弦', 'V → I', 'V → I') },
  { v: 'minor', label: () => L('小調', 'Minor', 'マイナー') },
  { v: 'blues', label: () => L('藍調', 'Blues', 'ブルース') },
  { v: 'end', label: () => L('收尾', 'Endings', 'エンディング') },
  { v: 'line', label: () => L('音階・琶音', 'Scales & arpeggios', 'スケール・アルペジオ') },
];

export const LICKS = [
  { id: 'thelick', cat: 'iiV', name: () => L('The Lick（最有名的爵士樂句）', 'The Lick', 'ザ・リック'),
    why: () => L('級進上行 1-2-3-4，跳回 2 度再落到根音的上方。最後的 D 是 G7 的 5 度，所以一句同時跨過 ii 和 V。', 'Steps up 1-2-3-4, drops back and ends on D – the 5th of G7 – so one line covers both ii and V.', '1-2-3-4 と上行し、戻って D に着地。D は G7 の 5 度なので、1 フレーズで ii と V をまたぐ。'),
    chords: [[2, 'm7', 4], [7, '7', 4]],
    notes: [[62, 0, 0.5], [64, 0.5, 0.5], [65, 1, 0.5], [67, 1.5, 0.5], [64, 2, 1], [60, 3, 0.5], [62, 3.5, 2.5]] },
  { id: 'guide37', cat: 'iiV', name: () => L('7 度→3 度：ii–V–I 的骨架', '7th → 3rd: the ii–V–I skeleton', '7 度→3 度：ii–V–I の骨組み'),
    why: () => L('Dm7 的 7 度（C）往下半音就是 G7 的 3 度（B），G7 再一路下來落在 C 的 3 度（E）。所有 ii–V–I 樂句都建立在這條「導音線」上。', 'Dm7’s 7th (C) slides down a half step to G7’s 3rd (B); G7 then lands on C’s 3rd (E). Every ii–V–I line sits on this guide-tone path.', 'Dm7 の 7 度（C）が半音下がって G7 の 3 度（B）、G7 は C の 3 度（E）へ。すべての ii–V–I はこのガイドトーン・ラインの上にある。'),
    chords: [[2, 'm7', 4], [7, '7', 4], [0, 'maj7', 4]],
    notes: [[65, 0.5, 0.5], [69, 1, 0.5], [72, 1.5, 0.5], [74, 2, 0.5], [72, 2.5, 0.5], [69, 3, 0.5], [72, 3.5, 0.5], [71, 4, 0.5], [72, 4.5, 0.5], [74, 5, 0.5], [77, 5.5, 0.5], [76, 6, 0.5], [74, 6.5, 0.5], [71, 7, 0.5], [67, 7.5, 0.5], [64, 8, 2]] },
  { id: 'end9', cat: 'iiV', name: () => L('短 ii–V，停在 9 度', 'Quick ii–V ending on the 9th', '短い ii–V、9 度で終わる'),
    why: () => L('每個和弦兩拍：Dm7 往下琶音、G7 往上琶音，最後停在 Cmaj7 的 9 度（D）——比停在根音更有爵士味。', 'Two beats each: Dm7 arpeggio down, G7 up, ending on Cmaj7’s 9th (D) – jazzier than the root.', '各 2 拍：Dm7 を下降、G7 を上昇し、Cmaj7 の 9 度（D）で終わる。ルートより断然ジャズらしい。'),
    chords: [[2, 'm7', 2], [7, '7', 2], [0, 'maj7', 4]],
    notes: [[69, 0, 0.5], [65, 0.5, 0.5], [62, 1, 0.5], [65, 1.5, 0.5], [71, 2, 0.5], [74, 2.5, 0.5], [77, 3, 0.5], [76, 3.5, 0.5], [74, 4, 3]] },
  { id: 'turn', cat: 'iiV', name: () => L('I–VI–ii–V 迴轉樂句', 'I–VI–ii–V turnaround line', 'I–VI–ii–V ターンアラウンド'),
    why: () => L('每兩拍換一個和弦，每次都用半音或全音接到下一個和弦的 3 度或 7 度：D→C♯（A7 的 3 度）、E→F（Dm7 的 3 度）、E→F（G7 的 7 度）。', 'A new chord every two beats, each entered by a step into its 3rd or 7th: D→C♯ (3rd of A7), E→F (3rd of Dm7), E→F (7th of G7).', '2 拍ごとにコードが変わり、毎回ステップで次の 3 度か 7 度へ：D→C♯、E→F、E→F。'),
    chords: [[0, 'maj7', 2], [9, '7b9', 2], [2, 'm7', 2], [7, '7', 2], [0, 'maj7', 4]],
    notes: [[64, 0, 0.5], [67, 0.5, 0.5], [71, 1, 0.5], [74, 1.5, 0.5], [73, 2, 0.5], [70, 2.5, 0.5], [67, 3, 0.5], [64, 3.5, 0.5], [65, 4, 0.5], [69, 4.5, 0.5], [72, 5, 0.5], [76, 5.5, 0.5], [77, 6, 0.5], [74, 6.5, 0.5], [71, 7, 0.5], [67, 7.5, 0.5], [64, 8, 2]] },
  { id: 'bebopdom', cat: 'V', name: () => L('Bebop 屬七音階下行', 'Bebop dominant scale down', 'ビバップ・ドミナント下行'),
    why: () => L('從 G 往下，在根音和 ♭7 之間多一個半音（F♯），讓每個正拍都剛好是和弦音（G、F、D、B）。', 'Down from G with an extra half step (F♯) between root and ♭7, so every downbeat lands on a chord tone (G, F, D, B).', 'G から下行し、ルートと ♭7 の間に半音（F♯）を足すと、表拍がすべてコードトーン（G・F・D・B）になる。'),
    chords: [[7, '7', 4], [0, 'maj7', 4]],
    notes: [[79, 0, 0.5], [78, 0.5, 0.5], [77, 1, 0.5], [76, 1.5, 0.5], [74, 2, 0.5], [72, 2.5, 0.5], [71, 3, 0.5], [74, 3.5, 0.5], [76, 4, 2]] },
  { id: 'encl3', cat: 'V', name: () => L('包圍音：落在 3 度', 'Enclosure into the 3rd', 'エンクロージャー：3 度へ'),
    why: () => L('目標音 E 的上方（F）和下方半音（D♯）先各彈一次，再落在 E。聽起來像「繞一圈才到」，是 bebop 最核心的技巧。', 'Play the note above (F) and the half step below (D♯) the target E, then land on it. It circles the target – the core bebop device.', '目標の E の上（F）と半音下（D♯）を弾いてから E に着地。ビバップの核心テクニック。'),
    chords: [[7, '7', 4], [0, '6', 4]],
    notes: [[67, 0.5, 0.5], [71, 1, 0.5], [74, 1.5, 0.5], [77, 2, 0.5], [74, 2.5, 0.5], [77, 3, 0.5], [75, 3.5, 0.5], [76, 4, 2]] },
  { id: 'enclroot', cat: 'V', name: () => L('包圍音：落在根音', 'Enclosure into the root', 'エンクロージャー：ルートへ'),
    why: () => L('G7 的琶音之後，用 D–C♯–B 從上下包住 C。C♯ 是半音、B 是 G7 的 3 度，兩邊夾住目標。', 'After a G7 arpeggio, D–C♯–B surround the target C from above and below.', 'G7 のアルペジオの後、D–C♯–B で C を上下から挟む。'),
    chords: [[7, '7', 4], [0, 'maj7', 4]],
    notes: [[67, 0.5, 0.5], [71, 1, 0.5], [74, 1.5, 0.5], [77, 2, 0.5], [74, 2.5, 0.5], [73, 3, 0.5], [71, 3.5, 0.5], [72, 4, 2]] },
  { id: 'b9arp', cat: 'V', name: () => L('從 3 度起的 ♭9 琶音', '♭9 arpeggio from the 3rd', '3 度からの ♭9 アルペジオ'),
    why: () => L('G7 從 3 度往上彈 B–D–F–A♭，其實就是減七和弦。A♭（♭9）讓屬和弦更緊張，最後用 D♯ 半音解決到 E。', 'From G7’s 3rd: B–D–F–A♭ is a diminished arpeggio. The A♭ (♭9) adds tension, released via D♯ into E.', 'G7 の 3 度から B–D–F–A♭（減七）。A♭（♭9）で緊張を作り、D♯ から E へ解決。'),
    chords: [[7, '7b9', 4], [0, 'maj7', 4]],
    notes: [[71, 0.5, 0.5], [74, 1, 0.5], [77, 1.5, 0.5], [80, 2, 0.5], [79, 2.5, 0.5], [77, 3, 0.5], [75, 3.5, 0.5], [76, 4, 2]] },
  { id: 'p1235', cat: 'V', name: () => L('1-2-3-5 樂句', 'The 1-2-3-5 cell', '1-2-3-5 パターン'),
    why: () => L('1-2-3-5 是 Coltrane 常用的四音小單位：好記、好移調，換和弦時直接把它搬到新的根音上就好。', '1-2-3-5 is a four-note cell Coltrane used constantly – easy to remember and to move to any chord.', '1-2-3-5 はコルトレーンが多用した 4 音のセル。覚えやすく、どのコードにも移せる。'),
    chords: [[7, '7', 4], [0, 'maj7', 4]],
    notes: [[67, 0, 0.5], [69, 0.5, 0.5], [71, 1, 0.5], [74, 1.5, 0.5], [77, 2, 0.5], [74, 2.5, 0.5], [71, 3, 0.5], [69, 3.5, 0.5], [72, 4, 0.5], [76, 4.5, 1.5]] },
  { id: 'minoriiv', cat: 'minor', name: () => L('小調 ii–V–i', 'Minor ii–V–i', 'マイナー ii–V–i'),
    why: () => L('Dm7♭5 往上下琶音，C 往下半音到 G7♭9 的 3 度（B），接著彈 ♭9 琶音（B–D–F–A♭），最後落在 Cm 的 ♭3。', 'Dm7♭5 arpeggio, C slides down to B (3rd of G7♭9), then the ♭9 arpeggio, landing on Cm’s ♭3.', 'Dm7♭5 のアルペジオ、C が半音下がって G7♭9 の 3 度（B）、♭9 アルペジオを経て Cm の ♭3 へ。'),
    chords: [[2, 'm7b5', 4], [7, '7b9', 4], [0, 'm6', 4]],
    notes: [[62, 0, 0.5], [65, 0.5, 0.5], [68, 1, 0.5], [72, 1.5, 0.5], [74, 2, 0.5], [72, 2.5, 0.5], [68, 3, 0.5], [72, 3.5, 0.5], [71, 4, 0.5], [74, 4.5, 0.5], [77, 5, 0.5], [80, 5.5, 0.5], [79, 6, 0.5], [77, 6.5, 0.5], [74, 7, 0.5], [71, 7.5, 0.5], [72, 8, 1], [75, 9, 2]] },
  { id: 'dorian', cat: 'minor', name: () => L('Dorian 的 6 度', 'The Dorian 6th', 'ドリアンの 6 度'),
    why: () => L('小七和弦上最有特色的音是 6 度（Dm7 上的 B）。這句往上琶音、往下音階，最後用 B 點出 Dorian 的顏色。', 'The signature note over a minor 7th chord is the 6th (B over Dm7). Arpeggio up, scale down, and the B brings out the Dorian colour.', 'マイナー 7th で最も特徴的なのは 6 度（Dm7 上の B）。上行アルペジオと下行スケールの後、B でドリアンの色を出す。'),
    chords: [[2, 'm7', 8]],
    notes: [[69, 0.5, 0.5], [72, 1, 0.5], [74, 1.5, 0.5], [77, 2, 0.5], [76, 2.5, 0.5], [74, 3, 0.5], [72, 3.5, 0.5], [69, 4, 0.5], [71, 4.5, 0.5], [69, 5, 1.5]] },
  { id: 'blues1', cat: 'blues', name: () => L('藍調：♭3 滑到 3', 'Blues: ♭3 bending into 3', 'ブルース：♭3 から 3 へ'),
    why: () => L('E♭→E 是藍調的招牌：在大調和弦上先彈小三度再滑到大三度。第二小節用同樣的想法回答。', 'E♭→E is the blues signature: minor 3rd sliding into the major 3rd over a major chord. Bar 2 answers with the same idea.', 'E♭→E はブルースの代名詞。メジャーコード上で短 3 度から長 3 度へ。2 小節目で同じアイデアを返す。'),
    chords: [[0, '7', 8]],
    notes: [[63, 0.5, 0.5], [64, 1, 0.5], [67, 1.5, 0.5], [70, 2, 0.5], [69, 2.5, 0.5], [67, 3, 1], [72, 4.5, 0.5], [70, 5, 0.5], [67, 5.5, 0.5], [63, 6, 0.5], [64, 6.5, 0.5], [60, 7, 1]] },
  { id: 'bluesend', cat: 'blues', name: () => L('藍調收尾（♭5 下行）', 'Blues ending (♭5 descent)', 'ブルースの締め（♭5 下行）'),
    why: () => L('C–B♭–G–F♯–F–E♭–E–C：經過 ♭5（F♯）一路往下，最後 E♭→E→C 收在根音。藍調曲最常聽到的結尾。', 'C–B♭–G–F♯–F–E♭–E–C: down through the ♭5, then E♭→E→C to finish – the classic blues ending.', 'C–B♭–G–F♯–F–E♭–E–C：♭5 を通って下行し、E♭→E→C で締める定番。'),
    chords: [[0, '7', 4], [0, '7', 4]],
    notes: [[72, 0.5, 0.5], [70, 1, 0.5], [67, 1.5, 0.5], [66, 2, 0.5], [65, 2.5, 0.5], [63, 3, 0.5], [64, 3.5, 0.5], [60, 4, 2]] },
  { id: 'end6', cat: 'end', name: () => L('收尾停在 6 度', 'Ending on the 6th', '6 度で終わる'),
    why: () => L('G7 的音往下走，最後停在 C6 的 6 度（A）。搖擺曲很常這樣收：比停在根音輕巧、有餘韻。', 'G7 tones walk down and stop on C6’s 6th (A) – the light, swinging way to end a tune.', 'G7 の音を下りて C6 の 6 度（A）で止まる。スウィングの軽やかな終わり方。'),
    chords: [[7, '7', 4], [0, '6', 4]],
    notes: [[74, 0, 0.5], [71, 0.5, 0.5], [77, 1, 0.5], [76, 1.5, 0.5], [74, 2, 0.5], [71, 2.5, 0.5], [67, 3, 1], [69, 4, 3]] },
  { id: 'maj3579', cat: 'line', name: () => L('maj7 琶音 3-5-7-9', 'maj7 arpeggio 3-5-7-9', 'maj7 アルペジオ 3-5-7-9'),
    why: () => L('從 3 度開始的琶音（E–G–B–D）其實是 Em7，放在 C 上就是 Cmaj9 的聲音。「從 3 度起彈琶音」是讓和弦變豐富最簡單的方法。', 'An arpeggio from the 3rd (E–G–B–D) is Em7 – over C it sounds like Cmaj9. Starting arpeggios from the 3rd is the easiest way to sound richer.', '3 度から始めるアルペジオ（E–G–B–D）は Em7。C の上では Cmaj9 の響き。'),
    chords: [[0, 'maj7', 8]],
    notes: [[64, 0.5, 0.5], [67, 1, 0.5], [71, 1.5, 0.5], [74, 2, 1], [72, 3, 0.5], [71, 3.5, 0.5], [67, 4, 2]] },
  { id: 'bebopmaj', cat: 'line', name: () => L('Bebop 大調音階', 'Bebop major scale', 'ビバップ・メジャー'),
    why: () => L('大調音階在 5 度和 6 度之間加一個半音（A♭），往下彈時正拍都會是 C6 的和弦音（C、A、G、E）。', 'The major scale with an extra half step (A♭) between 5 and 6, so descending downbeats are C6 chord tones (C, A, G, E).', 'メジャースケールの 5 と 6 の間に半音（A♭）を足すと、下行時の表拍が C6 のコードトーンになる。'),
    chords: [[0, '6', 8]],
    notes: [[72, 0, 0.5], [71, 0.5, 0.5], [69, 1, 0.5], [68, 1.5, 0.5], [67, 2, 0.5], [65, 2.5, 0.5], [64, 3, 0.5], [62, 3.5, 0.5], [60, 4, 2]] },
];

/** 移到某個調，放進音域 [lo, hi] */
export function lickIn(lick, key, lo, hi) {
  const shift = ((mod(key) + 6) % 12) - 6;
  let ns = lick.notes.map(([m, beat, dur]) => ({ midi: m + shift, beat, dur }));
  const top = Math.max(...ns.map((n) => n.midi)), bot = Math.min(...ns.map((n) => n.midi));
  let oct = 0;
  while (top + oct > hi && bot + oct - 12 >= lo - 3) oct -= 12;
  while (bot + oct < lo) oct += 12;
  ns = ns.map((n) => ({ ...n, midi: n.midi + oct }));
  let t = 0;
  const chords = lick.chords.map(([rel, q, beats]) => { const c = { root: mod(key + rel), q, rel, start: t, beats, bar: Math.floor(t / 4) }; t += beats; return c; });
  return { notes: ns, chords, beats: Math.ceil(t / 4) * 4 };
}

/** 給五線譜用：補休止符、在小節線切開並加上連結線 */
export function staffSeq(notes, beats) {
  const STD = [4, 3, 2, 1.5, 1, 0.5, 0.25], out = [];
  const push = (midi, start, dur) => {
    let t = start, left = dur, first = true;
    while (left > 1e-6) {
      const barEnd = (Math.floor(t / 4 + 1e-9) + 1) * 4, room = Math.min(left, barEnd - t);
      const d = STD.find((x) => x <= room + 1e-6) || room;
      out.push({ midi, dur: d, tie: midi != null && !first, src: midi != null && first ? start : null });
      first = false; t += d; left -= d;
    }
  };
  let t = 0;
  notes.forEach((n) => { if (n.beat > t + 1e-6) push(null, t, n.beat - t); const d = Math.min(n.dur, beats - n.beat); push(n.midi, n.beat, d); t = n.beat + d; });
  if (t < beats - 1e-6) push(null, t, beats - t);
  return out;
}

// ---- 熟練度（間隔複習）----
const KEY = 'fretmind.licks';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));
// 通過後下一次複習的間隔（分鐘）：0＝馬上接下一步
const GAP = [0, 0, 0, 10, 60 * 24, 60 * 24 * 3, 60 * 24 * 7, 60 * 24 * 21, 60 * 24 * 60];
export const lickState = (id) => state[id] || { stage: 0, due: 0, keys: [] };
export function lickResult(id, ok, key) {
  const s = { ...lickState(id) };
  if (ok) { s.stage = Math.min(GAP.length - 1, s.stage + 1); if (key != null && !s.keys.includes(key)) s.keys = [...s.keys, key]; }
  else s.stage = Math.max(0, s.stage - 1);
  s.due = Date.now() + GAP[s.stage] * 60000;
  state[id] = s;
  save();
  return s;
}
export const isDue = (id) => { const s = lickState(id); return s.stage > 0 && s.due <= Date.now(); };

/** 即興裡有沒有用到學過的樂句（不管什麼調，音程順序一樣就算） */
export function findLicks(notes) {
  const ns = notes.slice().sort((a, b) => a.beat - b.beat);
  const hits = [];
  for (const lk of LICKS) {
    if (lickState(lk.id).stage < 1) continue;
    const m = lk.notes.map((x) => x[0]);
    const n = Math.min(m.length, 6);
    if (n < 4) continue;
    const iv = m.slice(1, n).map((x, i) => x - m[i]);
    for (let i = 0; i + n <= ns.length; i++) {
      let ok = true;
      for (let k = 0; k < n - 1 && ok; k++) if (ns[i + k + 1].midi - ns[i + k].midi !== iv[k]) ok = false;
      if (ok) { hits.push({ lick: lk, beat: ns[i].beat }); break; }
    }
  }
  return hits;
}
