// 即興演奏分析與評分
// 原則：「音沒彈錯」只是及格；高分要靠選音（導音、解決）、時間感、樂句與動機發展。
import { mod, QUAL, scaleOf, guideTones, degLabel, chordToneName, clamp } from './theory.js';
import { L } from './ui.js';

const band = (v, lo, hi, soft) => (v >= lo && v <= hi ? 1 : v < lo ? clamp(1 - (lo - v) / soft, 0, 1) : clamp(1 - (v - hi) / soft, 0, 1));
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/**
 * notes: [{ beat, midi }]（beat 從第一個和弦開始計算，可跨多個 chorus）
 * segs: [{ gStart, start, beats, root, q, sym, chorus }]
 * opts: totalBeats, blues, keyPc, sw（反拍八分音符的位置，直八 = 0.5）, spb（每拍秒數）, assisted
 */
export function analyzeImprov(notes, segs, { totalBeats, blues = false, keyPc = 0, sw = 0.5, spb = 0.5, assisted = false } = {}) {
  notes = notes.filter((n) => n.beat >= -0.5 && n.beat < totalBeats + 0.5).sort((a, b) => a.beat - b.beat);
  const N = notes.length;
  if (N < 6) {
    return { total: 0, grade: '-', tooFew: true, count: N, metrics: [], moments: [], tips: [L('音符太少，無法評分。試著每個和弦至少彈 2–3 個音。', 'Too few notes to score. Try playing at least 2–3 notes per chord.', '音が少なすぎて採点できません。各コードで最低 2〜3 音は弾いてみましょう。')], perNote: [], chordReport: [] };
  }
  const segAt = (b) => segs.find((s) => b + 0.25 >= s.gStart && b + 0.25 < s.gStart + s.beats) || (b < 0 ? segs[0] : segs[segs.length - 1]);
  const per = notes.map((n) => {
    const s = segAt(n.beat);
    const rel = mod(n.midi - s.root);
    const Q = QUAL[s.q];
    let cls;
    if (Q.iv.includes(rel)) cls = 'chord';
    else if (scaleOf(s.q).includes(rel)) cls = 'tension';
    else if (blues && [3, 6, 10].includes(mod(n.midi - keyPc))) cls = 'blue';
    else cls = 'outside';
    const guide = guideTones(s.q).includes(rel);
    const rb = Math.round(n.beat), near = Math.abs(n.beat - rb) < 0.2;
    const strong = near && mod(rb, 4) % 2 === 0;
    const frac = n.beat - Math.floor(n.beat);
    return { ...n, seg: s, rel, cls, guide, strong, onBeat: near, offbeat: frac > 0.35 && frac < 0.82, avoid: (Q.avoid || []).includes(rel) && strong, deg: degLabel(rel, s.q) };
  });
  per.forEach((p, i) => {
    if (p.cls !== 'outside') return;
    const nx = per[i + 1];
    p.resolved = !!(nx && nx.beat - p.beat <= 1.5 && Math.abs(nx.midi - p.midi) <= 2 && (nx.cls === 'chord' || nx.cls === 'tension'));
  });
  const where = (beat) => { // 第幾遍、第幾小節、第幾拍
    const s = segAt(beat), local = beat - (s.gStart - s.start);
    return { chorus: s.chorus || 0, bar: Math.floor(Math.max(0, local) / 4) + 1, beat: Math.floor(mod(Math.round(local * 4) / 4, 4)) + 1 };
  };
  const name = (p) => chordToneName(p.seg.root, p.rel, p.seg.q);

  // 1. 和聲：音在調內只是基本。全部都在和弦/音階內最多 80 分，用「會解決的半音趨近音」增加色彩才能更高
  const inside = avg(per.map((p) => (p.cls === 'outside' ? (p.resolved ? 1 : 0) : p.cls === 'chord' ? 1 : p.cls === 'tension' ? 0.9 : 0.85) - (p.avoid ? 0.5 : 0)));
  const color = per.filter((p) => p.cls === 'outside' && p.resolved).length / N;
  const harmony = clamp(inside, 0, 1) * (0.8 + 0.2 * band(color, 0.05, 0.3, 0.08));

  // 2. 強拍目標音：導音（3、7 度）才是滿分，根音、5 度只算部分
  let strongs = per.filter((p) => p.strong);
  if (strongs.length < 3) strongs = per.filter((p) => p.onBeat);
  const tval = (p) => (p.guide ? 1 : p.cls === 'chord' ? (p.rel === 0 ? 0.6 : 0.5) : p.cls === 'tension' ? 0.35 : p.cls === 'blue' ? 0.4 : p.resolved ? 0.2 : 0);
  const targeting = strongs.length ? avg(strongs.map(tval)) : 0.3;

  // 3. 換和弦：新和弦的第一個音要是導音，而且最好用級進（≤ 2 半音）從上一個音走過去
  const changes = [];
  for (let i = 1; i < segs.length; i++) {
    const s = segs[i];
    if (s.root === segs[i - 1].root && s.q === segs[i - 1].q) continue;
    const first = per.find((p) => p.beat >= s.gStart - 0.2 && p.beat < s.gStart + 1.2); // 換和弦前的趨近音算前一個音
    if (!first) continue; // 在換和弦時休息也可以，不扣分
    const prev = per[per.indexOf(first) - 1];
    const rel = mod(first.midi - s.root), Q = QUAL[s.q];
    const isGuide = guideTones(s.q).includes(rel), isChord = Q.iv.includes(rel), isScale = scaleOf(s.q).includes(rel);
    let v = isGuide ? 0.75 : isChord ? 0.45 : isScale ? 0.25 : 0.05;
    const stepIn = !!(prev && first.beat - prev.beat < 1.6 && Math.abs(first.midi - prev.midi) <= 2 && first.midi !== prev.midi);
    if (stepIn) v += 0.25;
    changes.push({ v: Math.min(1, v), seg: s, first, prev, isGuide, stepIn, rel });
  }
  const voiceLeading = avg(changes.map((c) => c.v));

  // 4. 時間感：音離節拍格線（八分音符／三連音）多遠。會先扣掉手機觸控的固定延遲，只看穩不穩
  const grid = sw > 0.51 ? [0, 1 / 3, sw, 1] : [0, 0.25, 0.5, 0.75, 1];
  const devs = per.map((p) => { const f = p.beat - Math.floor(p.beat); const g = grid.reduce((b, x) => (Math.abs(x - f) < Math.abs(b - f) ? x : b), 0); return f - g; });
  const bias = clamp(median(devs), -0.15, 0.15);
  const errMs = avg(devs.map((d) => Math.abs(d - bias))) * spb * 1000;
  const timeFeel = clamp(1 - (errMs - 22) / 60, 0, 1);

  // 5. 樂句：留白、句子長短變化、句尾停在和弦音
  const phrases = [];
  let cur = [per[0]];
  for (let i = 1; i < N; i++) {
    if (per[i].beat - per[i - 1].beat > 1.4) { phrases.push(cur); cur = []; }
    cur.push(per[i]);
  }
  phrases.push(cur);
  const sounding = phrases.reduce((s, ph) => s + (ph[ph.length - 1].beat - ph[0].beat) + 0.75, 0);
  const silence = clamp(1 - sounding / totalBeats, 0, 1);
  const density = N / totalBeats;
  const realPh = phrases.filter((ph) => ph.length >= 3);
  const endVal = (p) => (p.guide || p.rel === 0 ? 1 : p.cls === 'chord' ? 0.75 : p.cls === 'tension' ? 0.35 : 0);
  const endings = realPh.length ? avg(realPh.map((ph) => endVal(ph[ph.length - 1]))) : 0;
  const lens = realPh.map((ph) => ph[ph.length - 1].beat - ph[0].beat + 0.5);
  const cv = lens.length >= 2 ? Math.sqrt(avg(lens.map((x) => (x - avg(lens)) ** 2))) / avg(lens) : 0;
  let phrasing = 0.35 * band(silence, 0.25, 0.55, 0.25) + 0.15 * band(phrases.length / (totalBeats / 8), 0.6, 2, 1) + 0.3 * endings + 0.2 * band(cv, 0.3, 1.2, 0.3);
  if (density < 0.25) phrasing *= 0.75;

  // 6. 動機發展：某一小節有沒有「回應」前面出現過的動機（同樣的音程形狀＋節奏，可移調、可差一個半音）
  // 只看有特色的形狀（有大跳或節奏不平均），單純的音階上下行不算
  const q6 = (d) => Math.round(d * 6) / 6;
  const straight = (b0) => { const b = b0 - bias, fl = Math.floor(b), f = b - fl; return sw > 0.51 && Math.abs(f - sw) < 0.15 ? fl + 0.5 : b; }; // 搖擺八分音符拉直再比較
  const grams = [];
  for (let i = 0; i + 3 < N; i++) {
    const g = [1, 2, 3].map((k) => ({ d: per[i + k].midi - per[i + k - 1].midi, r: q6(straight(per[i + k].beat) - straight(per[i + k - 1].beat)) }));
    if (g.some((x) => x.r > 2 || x.d === 0)) continue;
    const distinct = g.some((x) => Math.abs(x.d) >= 5) || new Set(g.map((x) => x.r)).size > 1;
    if (distinct) grams.push({ g, bar: Math.floor(per[i].beat / 4) });
  }
  const same = (x, y) => x.every((p, k) => Math.sign(p.d) === Math.sign(y[k].d) && Math.abs(p.d - y[k].d) <= 1 && p.r === y[k].r);
  const barsWith = [...new Set(per.map((p) => Math.floor(p.beat / 4)))];
  let relatedN = 0;
  for (const bar of barsWith.slice(1)) if (grams.some((x) => x.bar === bar && grams.some((y) => y.bar < bar && same(x.g, y.g)))) relatedN++;
  const motifRatio = barsWith.length >= 3 ? relatedN / (barsWith.length - 1) : 0;
  const motif = barsWith.length >= 3 ? band(motifRatio, 0.25, 0.85, 0.25) : 0.2;

  // 7. 旋律線條
  const ints = [];
  for (let i = 1; i < N; i++) if (per[i].beat - per[i - 1].beat <= 1.5) ints.push(per[i].midi - per[i - 1].midi);
  const span = Math.max(...per.map((p) => p.midi)) - Math.min(...per.map((p) => p.midi));
  const steps = ints.filter((d) => d !== 0 && Math.abs(d) <= 2).length / Math.max(1, ints.length);
  const repeats = ints.filter((d) => d === 0).length / Math.max(1, ints.length);
  let turns = 0;
  for (let i = 1; i < ints.length; i++) if (ints[i] * ints[i - 1] < 0) turns++;
  const turnRatio = turns / Math.max(1, ints.length - 1);
  const melody = 0.25 * clamp(span / 12, 0, 1) + 0.45 * band(steps, 0.5, 0.85, 0.3) + 0.1 * band(repeats, 0, 0.15, 0.25) + 0.2 * band(turnRatio, 0.15, 0.5, 0.3);

  // 8. 節奏變化
  const iois = [];
  for (let i = 1; i < N; i++) { const d = per[i].beat - per[i - 1].beat; if (d <= 2.1) iois.push(d); }
  const GRID = [1 / 3, 0.5, 2 / 3, 1, 1.5, 2];
  const used = new Set(iois.map((d) => GRID.reduce((b, g) => (Math.abs(g - d) < Math.abs(b - d) ? g : b), GRID[0])));
  const offRatio = per.filter((p) => p.offbeat).length / N;
  const rhythm = 0.5 * clamp((used.size - 1) / 3, 0, 1) + 0.5 * band(offRatio, 0.25, 0.6, 0.3);

  const pc = (x) => Math.round(x * 100) + '%';
  const metrics = [
    { id: 'targeting', name: L('強拍目標音', 'Strong-beat targets', '強拍のターゲット'), v: targeting, wt: 0.16, detail: L(`第 1、3 拍落在 3/7 導音：${pc(strongs.filter((p) => p.guide).length / Math.max(1, strongs.length))}`, `Beats 1 & 3 on a 3rd/7th: ${pc(strongs.filter((p) => p.guide).length / Math.max(1, strongs.length))}`, `1・3 拍目が 3/7 度：${pc(strongs.filter((p) => p.guide).length / Math.max(1, strongs.length))}`) },
    { id: 'voice', name: L('換和弦銜接', 'Chord-change voice leading', 'コードチェンジのつなぎ'), v: voiceLeading, wt: 0.14, detail: L(`${changes.length} 個換和弦點中，用級進走到導音：${changes.filter((c) => c.isGuide && c.stepIn).length} 個`, `${changes.filter((c) => c.isGuide && c.stepIn).length} of ${changes.length} changes reached a guide tone by step`, `${changes.length} 箇所中、順次進行でガイドトーンへ：${changes.filter((c) => c.isGuide && c.stepIn).length}`) },
    { id: 'time', name: L('時間感', 'Time feel', 'タイム感'), v: timeFeel, wt: 0.12, detail: L(`離拍子格線平均 ${Math.round(errMs)} ms`, `Average ${Math.round(errMs)} ms off the grid`, `グリッドからの平均ずれ ${Math.round(errMs)} ms`) },
    { id: 'phrasing', name: L('樂句與留白', 'Phrasing & space', 'フレーズと間'), v: phrasing, wt: 0.14, detail: L(`${phrases.length} 個樂句・留白 ${pc(silence)}・句尾在和弦音 ${pc(endings)}`, `${phrases.length} phrases · ${pc(silence)} space · ${pc(endings)} good endings`, `${phrases.length} フレーズ・休符 ${pc(silence)}・コードトーンで終止 ${pc(endings)}`) },
    { id: 'motif', name: L('動機發展', 'Motif development', 'モチーフの展開'), v: motif, wt: 0.1, detail: barsWith.length >= 3 ? L(`${barsWith.length - 1} 個小節中，有 ${relatedN} 個回應前面的動機`, `${relatedN} of ${barsWith.length - 1} bars echo an earlier idea`, `${barsWith.length - 1} 小節中 ${relatedN} 小節がモチーフを展開`) : L('彈得太少，看不出發展', 'Too little playing to show development', '演奏が少なく展開が見えない') },
    { id: 'melody', name: L('旋律線條', 'Melodic line', 'メロディーライン'), v: melody, wt: 0.1, detail: L(`音域 ${span} 半音・級進 ${pc(steps)}`, `Range ${span} semitones · ${pc(steps)} steps`, `音域 ${span} 半音・順次進行 ${pc(steps)}`) },
    { id: 'harmony', name: L('和聲與色彩', 'Harmony & colour', 'ハーモニーと色彩'), v: harmony, wt: assisted ? 0.05 : 0.14, detail: L(`和弦音 ${pc(per.filter((p) => p.cls === 'chord').length / N)}・會解決的半音 ${pc(color)}・沒解決的外音 ${pc(per.filter((p) => p.cls === 'outside' && !p.resolved).length / N)}`, `Chord tones ${pc(per.filter((p) => p.cls === 'chord').length / N)} · resolved chromatics ${pc(color)} · unresolved ${pc(per.filter((p) => p.cls === 'outside' && !p.resolved).length / N)}`, `コードトーン ${pc(per.filter((p) => p.cls === 'chord').length / N)}・解決する半音 ${pc(color)}・未解決のアウト ${pc(per.filter((p) => p.cls === 'outside' && !p.resolved).length / N)}`) },
    { id: 'rhythm', name: L('節奏變化', 'Rhythmic variety', 'リズムの変化'), v: rhythm, wt: 0.06, detail: L(`反拍起音 ${pc(offRatio)}`, `${pc(offRatio)} off-beat attacks`, `裏拍からの発音 ${pc(offRatio)}`) },
  ];
  if (!changes.length) metrics.splice(1, 1); // 單一和弦 vamp：沒有換和弦可評
  metrics.forEach((m) => { m.score = Math.round(clamp(m.v, 0, 1) * 100); });
  const wsum = metrics.reduce((s, m) => s + m.wt, 0);
  const total = Math.round(metrics.reduce((s, m) => s + m.score * m.wt, 0) / wsum);
  const grade = total >= 90 ? 'S' : total >= 80 ? 'A' : total >= 68 ? 'B' : total >= 55 ? 'C' : 'D';

  // 各和弦的外音
  const byChord = new Map();
  per.forEach((p) => {
    const k = p.seg.sym;
    const e = byChord.get(k) || { sym: k, n: 0, out: 0, gt: 0 };
    e.n++; if (p.cls === 'outside' && !p.resolved) e.out++; if (p.guide) e.gt++;
    byChord.set(k, e);
  });
  const chordReport = [...byChord.values()].sort((a, b) => b.out / b.n - a.out / a.n);

  // ---------- 具體時刻：指出「哪一小節、哪個音、可以怎麼改」 ----------
  const moments = [];
  const at = (beat) => { const w = where(beat); return (w.chorus ? L(`第 ${w.chorus + 1} 遍`, `Chorus ${w.chorus + 1}, `, `${w.chorus + 1} コーラス目`) : '') + L(`第 ${w.bar} 小節`, `bar ${w.bar}`, `${w.bar} 小節目`); };
  for (const c of changes.filter((c) => c.v < 0.7)) {
    const from = c.prev && c.first.beat - c.prev.beat < 1.6 ? c.prev.midi : c.first.midi;
    // 最接近上一個音的導音
    let best = null;
    for (const g of guideTones(c.seg.q)) for (let m = from - 6; m <= from + 6; m++) if (mod(m - c.seg.root) === g && (!best || Math.abs(m - from) < Math.abs(best - from))) best = m;
    const fp = { seg: c.seg, rel: c.rel }, bp = { seg: c.seg, rel: mod(best - c.seg.root) };
    const dist = Math.abs(best - from);
    moments.push({ beat: c.first.beat, kind: 'change', text: L(
      `${at(c.seg.gStart)}換到 ${c.seg.sym}：你彈 ${name(fp)}（${degLabel(c.rel, c.seg.q)}）。改彈 ${name(bp)}（${degLabel(bp.rel, c.seg.q)}）${c.prev ? `，從前一個音只要移 ${dist} 個半音` : ''}，換和弦會清楚很多。`,
      `${at(c.seg.gStart)}, into ${c.seg.sym}: you played ${name(fp)} (${degLabel(c.rel, c.seg.q)}). Try ${name(bp)} (${degLabel(bp.rel, c.seg.q)})${c.prev ? ` – only ${dist} semitone(s) from your previous note` : ''}; the change will sound much clearer.`,
      `${at(c.seg.gStart)}、${c.seg.sym} へ：${name(fp)}（${degLabel(c.rel, c.seg.q)}）を弾きました。${name(bp)}（${degLabel(bp.rel, c.seg.q)}）にすると${c.prev ? `、前の音から ${dist} 半音の移動で` : ''}コードチェンジがはっきりします。`) });
  }
  for (const p of per.filter((p) => p.strong && ((p.cls === 'outside' && !p.resolved) || p.avoid))) {
    moments.push({ beat: p.beat, kind: 'clash', text: L(
      `${at(p.beat)}第 ${where(p.beat).beat} 拍：${name(p)}（${p.deg}）在 ${p.seg.sym} 的強拍上很衝突${p.avoid ? '（避免音）' : '，下一個音也沒有解決'}。把它放到反拍、再往下半音或全音走到和弦音。`,
      `${at(p.beat)}, beat ${where(p.beat).beat}: ${name(p)} (${p.deg}) clashes on a strong beat of ${p.seg.sym}${p.avoid ? ' (avoid note)' : ' and doesn’t resolve'}. Put it on an off-beat and step into a chord tone.`,
      `${at(p.beat)} ${where(p.beat).beat} 拍目：${name(p)}（${p.deg}）が ${p.seg.sym} の強拍でぶつかっています${p.avoid ? '（アボイドノート）' : '。次の音でも解決していません'}。裏拍に置いて、半音か全音でコードトーンへ進みましょう。`) });
  }
  for (const ph of realPh) {
    const last = ph[ph.length - 1];
    if (endVal(last) < 0.5) moments.push({ beat: last.beat, kind: 'ending', text: L(
      `${at(last.beat)}：這句停在 ${name(last)}（${last.deg}），聽起來像話沒說完。句尾停在 3 度或 7 度會更完整。`,
      `${at(last.beat)}: this phrase ends on ${name(last)} (${last.deg}) and sounds unfinished. End on the 3rd or 7th instead.`,
      `${at(last.beat)}：フレーズが ${name(last)}（${last.deg}）で終わり、言いかけのように聞こえます。3 度か 7 度で終えるとまとまります。`) });
    if (ph.length >= 16) moments.push({ beat: ph[0].beat, kind: 'breath', text: L(
      `${at(ph[0].beat)}到${at(last.beat)}：連續 ${ph.length} 個音沒有換氣。在中間休息一拍以上，句子會更有說服力。`,
      `${at(ph[0].beat)} to ${at(last.beat)}: ${ph.length} notes without a breath. Rest a beat or more in the middle.`,
      `${at(ph[0].beat)}〜${at(last.beat)}：${ph.length} 音を息継ぎなしで弾いています。途中で 1 拍以上休みましょう。`) });
  }
  const order = { change: 0, clash: 1, ending: 2, breath: 3 };
  moments.sort((a, b) => order[a.kind] - order[b.kind] || a.beat - b.beat);
  const shown = moments.slice(0, 5).sort((a, b) => a.beat - b.beat);

  const tips = [];
  const low = metrics.slice().sort((a, b) => a.score - b.score);
  for (const m of low.slice(0, 3)) {
    if (m.score >= 80) break;
    tips.push(tipFor(m.id, { silence, density, span, steps, repeats, offRatio, errMs, endings }));
  }
  const good = metrics.filter((m) => m.score >= 85).map((m) => m.name);
  const praise = good.length ? L(`做得好：${good.join('、')}`, `Strong points: ${good.join(', ')}`, `よかった点：${good.join('、')}`) : '';
  const next = recommend(low[0].id);
  return { total, grade, metrics, tips, praise, next, moments: shown, momentCount: moments.length, perNote: per, chordReport, count: N, phrases: phrases.length };
}

function tipFor(id, x) {
  switch (id) {
    case 'harmony': return L('全部的音都「沒彈錯」只是起點。試著在和弦音前面加一個半音趨近音（例如從 C♯ 走到 D），這就是爵士味的來源。', 'Playing only “correct” notes is just the start. Add a chromatic approach note before chord tones (e.g. C♯ → D) – that’s where the jazz sound comes from.', '「間違えない」だけではスタート地点。コードトーンの前に半音アプローチ（例：C♯→D）を入れると、ジャズらしさが出ます。');
    case 'targeting': return L('第 1、3 拍常常不是 3 度或 7 度。根音和 5 度雖然「沒錯」，但聽不出和弦在變。先練每小節第一拍只彈 3 或 7 度。', 'Beats 1 & 3 are rarely on a 3rd or 7th. Roots and 5ths aren’t wrong, but they don’t show the changes. Practise landing beat 1 on a 3rd or 7th.', '1・3 拍目が 3 度・7 度でないことが多いです。ルートや 5 度は間違いではないけれど、コードの変化が聞こえません。各小節の 1 拍目を 3 度か 7 度に。');
    case 'voice': return L('換和弦時直接跳到新位置。試著從上一個音用半音或全音，走到下一個和弦的 3 或 7 度（導音線），這是爵士即興最重要的技巧。', 'You jump at chord changes. Step by a half or whole tone from your last note into the next chord’s 3rd or 7th – the single most important jazz skill.', 'コードチェンジで跳躍しています。前の音から半音か全音で次のコードの 3 度・7 度へ（ガイドトーン・ライン）。ジャズで最も大切な技術です。');
    case 'time': return L(`音和拍子平均差 ${Math.round(x.errMs)} ms。先只彈八分音符，跟著 ride 鈸「叮、叮-嗒」，每個音都對準再加變化。`, `Notes are on average ${Math.round(x.errMs)} ms off the grid. Play only eighth notes locked to the ride cymbal first, then add variety.`, `音が平均 ${Math.round(x.errMs)} ms ずれています。まず 8 分音符だけでライドシンバルにぴったり合わせ、それから変化を。`);
    case 'phrasing':
      if (x.silence < 0.2) return L('幾乎沒有留白，像一直在講話。試試「彈兩小節、休兩小節」，讓樂句有呼吸。', 'Almost no space – like talking without breathing. Try “play two bars, rest two bars”.', 'ほとんど間がなく、息継ぎせずに話しているようです。「2 小節弾いて 2 小節休む」でフレーズに呼吸を。');
      if (x.density < 0.25) return L('音有點少。可以每個和弦都說一句短短的話（2–5 個音），再慢慢加長。', 'Quite sparse. Try a short 2–5 note phrase on each chord, then lengthen them.', '音が少なめです。各コードで 2〜5 音の短いフレーズを弾き、少しずつ長くしていきましょう。');
      if (x.endings < 0.6) return L('很多句子停在不穩定的音上，聽起來像話沒說完。每句最後一個音停在 3 度、7 度或根音。', 'Many phrases end on unstable notes. Finish each phrase on a 3rd, 7th or root.', '不安定な音で終わるフレーズが多いです。各フレーズの最後は 3 度・7 度・ルートで。');
      return L('試著讓樂句長短有變化：一句短、一句長，句尾停在和弦音上。', 'Vary phrase length – one short, one long – and end phrases on chord tones.', 'フレーズの長さに変化をつけましょう：短く、長く。フレーズの終わりはコードトーンで。');
    case 'motif': return L('每一句都是新的想法，聽起來像隨機。好的即興會「發展」一個動機：先彈一個 3–4 音的小句，下一句用同樣形狀移高或移低、改一兩個音。', 'Every phrase is a new idea, so it sounds random. Develop a motif: play a 3–4 note cell, then repeat its shape higher or lower with a small change.', '毎回新しいアイデアで、ランダムに聞こえます。3〜4 音の短いモチーフを弾き、次のフレーズで同じ形を上下に移したり少し変えたりして「展開」しましょう。');
    case 'melody':
      if (x.span < 9) return L(`音域只有 ${x.span} 個半音。試著讓線條跨過兩個把位或一個八度以上。`, `Range is only ${x.span} semitones. Let your line travel across positions or more than an octave.`, `音域が ${x.span} 半音しかありません。ポジションをまたいだり、1 オクターブ以上動くラインにしてみましょう。`);
      if (x.steps < 0.5) return L('跳來跳去，像在隨便按亮的位置。爵士線條以級進為主：相鄰的音一個接一個走，偶爾才跳。', 'Lots of leaps – like tapping lit-up spots at random. Jazz lines are mostly stepwise: move to neighbouring notes and leap only occasionally.', '跳躍が多く、光っている位置をランダムに押しているようです。ジャズのラインは順次進行が基本。隣の音へ進み、跳躍はときどきに。');
      if (x.repeats > 0.2) return L('重複同一個音太多次，試著讓線條上下起伏。', 'Too many repeated notes – give the line more contour.', '同じ音の連打が多すぎます。ラインに上下の起伏をつけましょう。');
      return L('試著讓線條有方向：往上爬一段，再轉彎往下。', 'Give the line direction: climb, then turn around.', 'ラインに方向性を：しばらく上がってから、向きを変えて下りましょう。');
    case 'rhythm': return L('節奏變化少。混合八分音符、三連音和反拍起音（切分），會更有搖擺感。', 'Little rhythmic variety. Mix eighths, triplets and off-beat starts for more swing.', 'リズムの変化が少なめです。8 分音符・3 連符・裏拍始まり（シンコペーション）を混ぜるとスウィング感が出ます。');
    default: return '';
  }
}
function recommend(id) {
  const map = {
    harmony: { mode: 'phrase', zh: '「樂句模仿」等級 4–5 有很多半音趨近音，模仿它們，再用在自己的即興裡。', en: 'Phrase imitation levels 4–5 are full of chromatic approach notes – copy them, then use them in your solos.', ja: '「フレーズ模倣」レベル 4〜5 には半音アプローチがたくさん。真似してから自分のアドリブに使いましょう。' },
    targeting: { mode: 'assist', zh: '用「輔助即興」選擇「只有 3/7 導音」，每小節第一拍只彈導音。', en: 'Use Assisted improv with “guide tones only” and land beat 1 on them.', ja: '「アシスト・アドリブ」で「3/7 度ガイドトーンのみ」を選び、各小節の 1 拍目はガイドトーンだけを弾きましょう。' },
    voice: { mode: 'assist', zh: '用「輔助即興」開啟「預告下一個和弦」，練習在換和弦前半拍移到新和弦的導音。', en: 'Turn on “next chord preview” in Assisted improv and move to the new guide tone early.', ja: '「アシスト・アドリブ」で「次のコードを予告」をオンにし、コードが変わる半拍前に次のガイドトーンへ移る練習を。' },
    time: { mode: 'callresp', zh: '在「Call & Response」裡跟著樂團模仿節奏，練準拍子。', en: 'Practise locking in with the band in Call & Response.', ja: '「コール＆レスポンス」でバンドに合わせてリズムを真似し、タイムを鍛えましょう。' },
    phrasing: { mode: 'callresp', zh: '試試「Call & Response」，練習「聽一句、回一句」的呼吸感。', en: 'Try Call & Response to practice breathing between phrases.', ja: '「コール＆レスポンス」で「聴いて、返す」呼吸感を練習しましょう。' },
    motif: { mode: 'callresp', zh: '「Call & Response」裡電腦的句子就是動機，試著回答時保留它的形狀再改一點。', en: 'In Call & Response, keep the shape of the computer’s phrase and change one thing when you answer.', ja: '「コール＆レスポンス」で、相手のフレーズの形を残しつつ一部を変えて返してみましょう。' },
    melody: { mode: 'phrase', zh: '多做「樂句模仿」等級 4–5，吸收趨近音與包圍音的線條。', en: 'Do Phrase imitation levels 4–5 to absorb approach and enclosure lines.', ja: '「フレーズ模倣」のレベル 4〜5 で、アプローチやエンクロージャーのラインを吸収しましょう。' },
    rhythm: { mode: 'callresp', zh: '在「Call & Response」中模仿節奏，再把那些節奏用在自己的即興裡。', en: 'Copy rhythms in Call & Response, then reuse them in your own solos.', ja: '「コール＆レスポンス」でリズムを真似し、そのリズムを自分のアドリブに使いましょう。' },
  };
  return map[id];
}
