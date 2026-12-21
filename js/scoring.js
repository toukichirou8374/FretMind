// 即興演奏分析與評分
import { mod, QUAL, scaleOf, guideTones, degLabel, clamp } from './theory.js';
import { L } from './ui.js';

const band = (v, lo, hi, soft) => (v >= lo && v <= hi ? 1 : v < lo ? clamp(1 - (lo - v) / soft, 0, 1) : clamp(1 - (v - hi) / soft, 0, 1));

/**
 * notes: [{ beat, midi }]（beat 從第一個和弦開始計算，可跨多個 chorus）
 * segs: [{ gStart, beats, root, q, sym }]
 */
export function analyzeImprov(notes, segs, { totalBeats, blues = false, keyPc = 0 } = {}) {
  notes = notes.filter((n) => n.beat >= -0.5 && n.beat < totalBeats + 0.5).sort((a, b) => a.beat - b.beat);
  const N = notes.length;
  if (N < 6) {
    return { total: 0, grade: '-', tooFew: true, count: N, metrics: [], tips: [L('音符太少，無法評分。試著每個和弦至少彈 2–3 個音。', 'Too few notes to score. Try playing at least 2–3 notes per chord.', '音が少なすぎて採点できません。各コードで最低 2〜3 音は弾いてみましょう。')], perNote: [], chordReport: [] };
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

  // 1. 和聲契合
  const w = { chord: 1, tension: 0.9, blue: 0.85 };
  const harmony = per.reduce((s, p) => s + (p.cls === 'outside' ? (p.resolved ? 0.75 : 0.15) : w[p.cls]) - (p.avoid ? 0.3 : 0), 0) / N;
  // 2. 強拍目標音
  let strongs = per.filter((p) => p.strong);
  if (strongs.length < 3) strongs = per.filter((p) => p.onBeat);
  const targeting = strongs.length ? strongs.reduce((s, p) => s + (p.cls === 'chord' ? (p.guide ? 1.1 : 1) : p.cls === 'tension' ? 0.6 : p.cls === 'blue' ? 0.6 : 0), 0) / strongs.length : 0.5;
  // 3. 換和弦銜接
  const changes = [];
  for (let i = 1; i < segs.length; i++) {
    const s = segs[i];
    if (s.root === segs[i - 1].root && s.q === segs[i - 1].q) continue;
    const first = per.find((p) => p.beat >= s.gStart - 0.3 && p.beat < s.gStart + 1.2);
    if (!first) continue;
    const prev = per[per.indexOf(first) - 1];
    let v = first.cls === 'chord' ? (first.guide ? 1 : 0.85) : first.cls === 'tension' ? 0.6 : first.cls === 'blue' ? 0.5 : 0.1;
    if (prev && first.beat - prev.beat < 1.6 && Math.abs(first.midi - prev.midi) <= 2) v = Math.min(1, v + 0.2);
    changes.push(v);
  }
  const voiceLeading = changes.length ? changes.reduce((a, c) => a + c, 0) / changes.length : 0.6;
  // 4. 樂句與留白
  const phrases = [];
  let cur = [per[0]];
  for (let i = 1; i < N; i++) {
    if (per[i].beat - per[i - 1].beat > 1.5) { phrases.push(cur); cur = []; }
    cur.push(per[i]);
  }
  phrases.push(cur);
  const sounding = phrases.reduce((s, ph) => s + (ph[ph.length - 1].beat - ph[0].beat) + 0.75, 0);
  const silence = clamp(1 - sounding / totalBeats, 0, 1);
  const longest = Math.max(...phrases.map((p) => p.length));
  const density = N / totalBeats;
  let phrasing = band(silence, 0.2, 0.55, 0.3) * 0.6 + band(phrases.length / (totalBeats / 8), 0.6, 2.2, 1.2) * 0.25 + (longest > 24 ? 0 : 0.15);
  if (density < 0.25) phrasing *= 0.75;
  // 5. 旋律線條
  const ints = [];
  for (let i = 1; i < N; i++) if (per[i].beat - per[i - 1].beat <= 1.5) ints.push(per[i].midi - per[i - 1].midi);
  const span = Math.max(...per.map((p) => p.midi)) - Math.min(...per.map((p) => p.midi));
  const steps = ints.filter((d) => d !== 0 && Math.abs(d) <= 2).length / Math.max(1, ints.length);
  const repeats = ints.filter((d) => d === 0).length / Math.max(1, ints.length);
  let turns = 0;
  for (let i = 1; i < ints.length; i++) if (ints[i] * ints[i - 1] < 0) turns++;
  const turnRatio = turns / Math.max(1, ints.length - 1);
  const melody = 0.3 * clamp(span / 12, 0, 1) + 0.35 * band(steps, 0.45, 0.82, 0.35) + 0.15 * band(repeats, 0, 0.2, 0.3) + 0.2 * band(turnRatio, 0.15, 0.55, 0.3);
  // 6. 節奏
  const iois = [];
  for (let i = 1; i < N; i++) { const d = per[i].beat - per[i - 1].beat; if (d <= 2.1) iois.push(d); }
  const GRID = [1 / 3, 0.5, 2 / 3, 1, 1.5, 2];
  const used = new Set(iois.map((d) => GRID.reduce((b, g) => (Math.abs(g - d) < Math.abs(b - d) ? g : b), GRID[0])));
  const offRatio = per.filter((p) => p.offbeat).length / N;
  const rhythm = 0.5 * clamp((used.size - 1) / 3, 0, 1) + 0.5 * band(offRatio, 0.25, 0.6, 0.3);

  const metrics = [
    { id: 'harmony', name: L('和聲契合', 'Harmonic fit', 'ハーモニーの適合'), v: harmony, wt: 0.25, detail: L(`和弦音 ${pct(per, 'chord')}・延伸音 ${pct(per, 'tension')}・外音 ${pct(per, 'outside')}`, `Chord ${pct(per, 'chord')} · Tension ${pct(per, 'tension')} · Outside ${pct(per, 'outside')}`, `コードトーン ${pct(per, 'chord')}・テンション ${pct(per, 'tension')}・アウト ${pct(per, 'outside')}`) },
    { id: 'targeting', name: L('強拍目標音', 'Strong-beat targets', '強拍のターゲット'), v: targeting, wt: 0.2, detail: L('第 1、3 拍落在和弦音的比例', 'Chord tones on beats 1 & 3', '1・3 拍目がコードトーンに着地した割合') },
    { id: 'voice', name: L('換和弦銜接', 'Chord-change voice leading', 'コードチェンジのつなぎ'), v: voiceLeading, wt: 0.15, detail: L(`檢查了 ${changes.length} 個換和弦點`, `${changes.length} chord changes checked`, `${changes.length} 箇所のコードチェンジを確認`) },
    { id: 'phrasing', name: L('樂句與留白', 'Phrasing & space', 'フレーズと間'), v: phrasing, wt: 0.15, detail: L(`${phrases.length} 個樂句・留白 ${Math.round(silence * 100)}%`, `${phrases.length} phrases · ${Math.round(silence * 100)}% space`, `${phrases.length} フレーズ・休符 ${Math.round(silence * 100)}%`) },
    { id: 'melody', name: L('旋律線條', 'Melodic line', 'メロディーライン'), v: melody, wt: 0.15, detail: L(`音域 ${span} 半音・級進 ${Math.round(steps * 100)}%`, `Range ${span} semitones · ${Math.round(steps * 100)}% steps`, `音域 ${span} 半音・順次進行 ${Math.round(steps * 100)}%`) },
    { id: 'rhythm', name: L('節奏變化', 'Rhythmic variety', 'リズムの変化'), v: rhythm, wt: 0.1, detail: L(`反拍起音 ${Math.round(offRatio * 100)}%`, `${Math.round(offRatio * 100)}% off-beat attacks`, `裏拍からの発音 ${Math.round(offRatio * 100)}%`) },
  ];
  if (!changes.length) metrics.splice(2, 1); // 單一和弦 vamp：沒有換和弦可評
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

  const tips = [];
  const low = metrics.slice().sort((a, b) => a.score - b.score);
  for (const m of low.slice(0, 3)) {
    if (m.score >= 80) break;
    tips.push(tipFor(m.id, { silence, density, span, steps, repeats, offRatio, used: used.size }));
  }
  const worst = chordReport[0];
  if (worst && worst.n >= 3 && worst.out / worst.n > 0.3) tips.push(L(`在 ${worst.sym} 上的外音最多（${Math.round((worst.out / worst.n) * 100)}%）。下次在這個和弦先只彈它的 3、7 度。`, `Most outside notes were on ${worst.sym} (${Math.round((worst.out / worst.n) * 100)}%). Next time, play only its 3rd and 7th there first.`, `${worst.sym} でアウトの音が最も多くなりました（${Math.round((worst.out / worst.n) * 100)}%）。次はこのコードでまず 3 度と 7 度だけを弾いてみましょう。`));
  const good = metrics.filter((m) => m.score >= 85).map((m) => m.name);
  const praise = good.length ? L(`做得好：${good.join('、')}`, `Strong points: ${good.join(', ')}`, `よかった点：${good.join('、')}`) : '';
  const next = recommend(low[0].id);
  return { total, grade, metrics, tips, praise, next, perNote: per, chordReport, count: N, phrases: phrases.length };
}
const pct = (per, cls) => Math.round((per.filter((p) => p.cls === cls).length / per.length) * 100) + '%';

function tipFor(id, x) {
  switch (id) {
    case 'harmony': return L('外音比例偏高。每個和弦先找出 3 度與 7 度，把和弦音當作「落腳點」，外音只當作經過音。', 'Too many unresolved outside notes. Find the 3rd and 7th of each chord first and use chord tones as landing points.', 'アウトの音が多めです。各コードの 3 度と 7 度を先に見つけ、コードトーンを「着地点」に、それ以外は経過音として使いましょう。');
    case 'targeting': return L('第 1、3 拍常落在非和弦音。練習「目標音」：讓每小節第一拍落在和弦的 3 或 7 度，再往前往後加裝飾。', 'Beats 1 & 3 often land on non-chord tones. Practice target notes: land beat 1 of each bar on the 3rd or 7th.', '1・3 拍目がコードトーン以外になりがちです。「ターゲットノート」の練習：各小節の 1 拍目をコードの 3 度か 7 度に着地させ、その前後に飾りを足しましょう。');
    case 'voice': return L('換和弦時可以銜接得更順。試著用半音或全音，從上一個音走到下一個和弦的 3 或 7 度（導音線）。', 'Smooth out chord changes: move by a half or whole step into the next chord’s 3rd or 7th (guide-tone lines).', 'コードチェンジをもっと滑らかに。半音か全音で、次のコードの 3 度か 7 度へ進みましょう（ガイドトーン・ライン）。');
    case 'phrasing':
      if (x.silence < 0.2) return L('幾乎沒有留白，像一直在講話。試試「彈兩小節、休兩小節」，讓樂句有呼吸。', 'Almost no space – like talking without breathing. Try “play two bars, rest two bars”.', 'ほとんど間がなく、息継ぎせずに話しているようです。「2 小節弾いて 2 小節休む」でフレーズに呼吸を。');
      if (x.density < 0.25) return L('音有點少。可以每個和弦都說一句短短的話（2–5 個音），再慢慢加長。', 'Quite sparse. Try a short 2–5 note phrase on each chord, then lengthen them.', '音が少なめです。各コードで 2〜5 音の短いフレーズを弾き、少しずつ長くしていきましょう。');
      return L('試著讓樂句長短有變化：一句短、一句長，句尾停在和弦音上。', 'Vary phrase length – one short, one long – and end phrases on chord tones.', 'フレーズの長さに変化をつけましょう：短く、長く。フレーズの終わりはコードトーンで。');
    case 'melody':
      if (x.span < 9) return L(`音域只有 ${x.span} 個半音。試著讓線條跨過兩個把位或一個八度以上。`, `Range is only ${x.span} semitones. Let your line travel across positions or more than an octave.`, `音域が ${x.span} 半音しかありません。ポジションをまたいだり、1 オクターブ以上動くラインにしてみましょう。`);
      if (x.steps < 0.45) return L('跳進太多。爵士線條以級進為主：加入經過音、半音趨近音，再偶爾跳進。', 'Too many leaps. Jazz lines are mostly stepwise – add passing and chromatic approach tones.', '跳躍が多すぎます。ジャズのラインは順次進行が基本：経過音や半音アプローチを加え、跳躍はときどきに。');
      if (x.repeats > 0.2) return L('重複同一個音太多次，試著讓線條上下起伏。', 'Too many repeated notes – give the line more contour.', '同じ音の連打が多すぎます。ラインに上下の起伏をつけましょう。');
      return L('試著讓線條有方向：往上爬一段，再轉彎往下。', 'Give the line direction: climb, then turn around.', 'ラインに方向性を：しばらく上がってから、向きを変えて下りましょう。');
    case 'rhythm': return L('節奏變化少。混合八分音符、三連音和反拍起音（切分），會更有搖擺感。', 'Little rhythmic variety. Mix eighths, triplets and off-beat starts for more swing.', 'リズムの変化が少なめです。8 分音符・3 連符・裏拍始まり（シンコペーション）を混ぜるとスウィング感が出ます。');
    default: return '';
  }
}
function recommend(id) {
  const map = {
    harmony: { ja: '「コード構成」でコードトーンを身につけ、「アシスト・アドリブ」でコードトーンのみ表示にしましょう。', mode: 'chord', zh: '先到「和弦構成」練熟和弦音，再用「輔助即興」只顯示和弦音。', en: 'Drill chord tones in “Chord builder”, then use Assisted improv with chord tones only.' },
    targeting: { ja: '「アシスト・アドリブ」で「3/7 度ガイドトーンのみ」を選び、各小節の 1 拍目はガイドトーンだけを弾きましょう。', mode: 'assist', zh: '用「輔助即興」選擇「只顯示 3/7 導音」，每小節第一拍只彈導音。', en: 'Use Assisted improv with “guide tones only” and land beat 1 on them.' },
    voice: { ja: '「アシスト・アドリブ」で「次のコードを予告」をオンにし、コードが変わる半拍前に次のガイドトーンへ移る練習を。', mode: 'assist', zh: '用「輔助即興」開啟「預告下一和弦」，練習在換和弦前半拍移到新和弦的導音。', en: 'Turn on “next chord preview” in Assisted improv and move to the new guide tone early.' },
    phrasing: { ja: '「コール＆レスポンス」で「聴いて、返す」呼吸感を練習しましょう。', mode: 'callresp', zh: '試試「Call & Response」，練習「聽一句、回一句」的呼吸感。', en: 'Try Call & Response to practice breathing between phrases.' },
    melody: { ja: '「フレーズ模倣」のレベル 4〜5 で、アプローチやエンクロージャーのラインを吸収しましょう。', mode: 'phrase', zh: '多做「樂句模仿」等級 4–5，吸收趨近音與包圍音的線條。', en: 'Do Phrase imitation levels 4–5 to absorb approach and enclosure lines.' },
    rhythm: { ja: '「コール＆レスポンス」でリズムを真似し、そのリズムを自分のアドリブに使いましょう。', mode: 'callresp', zh: '在「Call & Response」中模仿節奏，再把那些節奏用在自己的即興裡。', en: 'Copy rhythms in Call & Response, then reuse them in your own solos.' },
  };
  return map[id];
}
