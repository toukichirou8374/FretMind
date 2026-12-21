// 「幫我改好」：保留使用者的節奏與旋律走向，只修正有問題的地方
import { mod, QUAL, scaleOf, guideTones, degLabel, chordToneName } from './theory.js';
import { L } from './ui.js';

const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/**
 * notes: [{ beat, midi }]；segs: [{ gStart, start, beats, root, q, sym, chorus }]
 * 回傳 { notes: [{beat, midi}], changes: [{ beat, kind, text }] }
 */
export function improveSolo(notes, segs, { sw = 0.5, totalBeats, lo = 40, hi = 88 } = {}) {
  const segAt = (b) => segs.find((s) => b + 0.25 >= s.gStart && b + 0.25 < s.gStart + s.beats) || (b < 0 ? segs[0] : segs[segs.length - 1]);
  const swingIt = (b) => (sw > 0.51 && Math.abs(b - Math.floor(b) - 0.5) < 1e-6 ? Math.floor(b) + sw : b);
  const where = (beat) => { const s = segAt(beat), local = beat - (s.gStart - s.start); return (s.chorus ? L(`第 ${s.chorus + 1} 遍`, `Chorus ${s.chorus + 1}, `, `${s.chorus + 1} コーラス目`) : '') + L(`第 ${Math.floor(Math.max(0, local) / 4) + 1} 小節`, `bar ${Math.floor(Math.max(0, local) / 4) + 1}`, `${Math.floor(Math.max(0, local) / 4) + 1} 小節目`); };
  const nm = (midi, s) => `${chordToneName(s.root, mod(midi - s.root), s.q)}（${degLabel(mod(midi - s.root), s.q)}）`;
  const changes = [];

  // 1. 時間：對齊到（搖擺）八分音符。先扣掉觸控的固定延遲
  const src = notes.filter((n) => n.beat > -0.6 && n.beat < totalBeats + 0.3).slice().sort((a, b) => a.beat - b.beat);
  const grid = sw > 0.51 ? [0, sw, 1] : [0, 0.5, 1];
  const devs = src.map((n) => { const f = n.beat - Math.floor(n.beat); const g = grid.reduce((b, x) => (Math.abs(x - f) < Math.abs(b - f) ? x : b), 0); return f - g; });
  const bias = Math.max(-0.15, Math.min(0.15, median(devs)));
  let out = [];
  let timeFixes = 0;
  for (const n of src) {
    const b = n.beat - bias, fl = Math.floor(b), f = b - fl;
    const g = grid.reduce((best, x) => (Math.abs(x - f) < Math.abs(best - f) ? x : best), 0);
    const straight = Math.max(0, fl + (g === 1 ? 1 : g === 0 ? 0 : 0.5));
    if (out.length && out[out.length - 1].sb === straight) continue; // 擠在同一格的音只留一個
    if (Math.abs(n.beat - bias - swingIt(straight)) > 0.12) timeFixes++;
    out.push({ sb: straight, midi: n.midi, orig: n.midi, pos: n.pos });
  }
  if (timeFixes) changes.push({ beat: -1, kind: 'time', text: L(`把 ${timeFixes} 個沒對準拍子的音，對齊到搖擺八分音符上。`, `Aligned ${timeFixes} notes that were off the beat to the swing-eighth grid.`, `拍からずれていた ${timeFixes} 音を、スウィングの 8 分音符に揃えました。`) });

  // 2. 換氣：連續太長的句子，在中間挖一個空隙
  const phrasesOf = (arr) => { const ph = []; let cur = []; arr.forEach((n, i) => { if (i && n.sb - arr[i - 1].sb > 1.4) { ph.push(cur); cur = []; } cur.push(n); }); if (cur.length) ph.push(cur); return ph; };
  for (const ph of phrasesOf(out)) {
    if (ph.length < 16) continue;
    const midIdx = Math.floor(ph.length / 2);
    const cut = ph.slice(midIdx, midIdx + 3); // 拿掉 3 個音 ≈ 1.5 拍空白
    out = out.filter((n) => !cut.includes(n));
    changes.push({ beat: cut[0].sb, kind: 'breath', text: L(`${where(cut[0].sb)}：原本連續 ${ph.length} 個音沒換氣，在中間留了一拍半的空白，讓句子分成兩句。`, `${where(cut[0].sb)}: ${ph.length} notes without a breath – left a beat and a half of space to split it into two phrases.`, `${where(cut[0].sb)}：${ph.length} 音が切れ目なく続いていたので、途中に 1 拍半の間を入れて 2 つのフレーズに分けました。`) });
  }

  // 3. 音的選擇
  const nearest = (pcs, ref, maxD = 6) => { let best = null; for (let m = ref - maxD; m <= ref + maxD; m++) if (pcs.includes(mod(m)) && m >= lo && m <= hi && (best === null || Math.abs(m - ref) < Math.abs(best - ref) || (Math.abs(m - ref) === Math.abs(best - ref) && m < best))) best = m; return best; };
  const phrases = phrasesOf(out);
  const lastOfPhrase = new Set(phrases.filter((p) => p.length >= 2).map((p) => p[p.length - 1]));
  const firstOfPhrase = new Set(phrases.map((p) => p[0]));
  const fix = (n, to, kind, text) => { if (to == null || to === n.midi) return; changes.push({ beat: n.sb, kind, text: text(n.midi, to) }); n.midi = to; };
  for (let i = 0; i < out.length; i++) {
    const n = out[i], s = segAt(n.sb), prev = out[i - 1], next = out[i + 1];
    const rel = mod(n.midi - s.root), Q = QUAL[s.q], gt = guideTones(s.q).map((g) => mod(s.root + g));
    const chordPcs = Q.iv.map((x) => mod(s.root + x)), scalePcs = scaleOf(s.q).map((x) => mod(s.root + x));
    const ref = prev && n.sb - prev.sb <= 1.5 ? prev.midi : n.midi;
    const isChange = !firstOfPhrase.has(n) && prev && segAt(prev.sb) !== s && n.sb - s.gStart < 1.2;
    const strong = n.sb % 2 === 0;
    if (isChange && !gt.includes(mod(n.midi))) {
      const to = nearest(gt, ref, 4);
      fix(n, to, 'change', (a, b) => L(`${where(n.sb)}換到 ${s.sym}：${nm(a, s)} → ${nm(b, s)}。新和弦的第一個音用導音，從前一個音只差 ${Math.abs(b - ref)} 個半音，換和弦會聽得很清楚。`, `${where(n.sb)}, into ${s.sym}: ${nm(a, s)} → ${nm(b, s)}. Start the new chord on a guide tone, just ${Math.abs(b - ref)} semitone(s) from your last note.`, `${where(n.sb)}、${s.sym} へ：${nm(a, s)} → ${nm(b, s)}。新しいコードの最初の音をガイドトーンに。前の音から ${Math.abs(b - ref)} 半音だけ。`));
    } else if (lastOfPhrase.has(n) && !(gt.includes(mod(n.midi)) || rel === 0)) {
      const to = nearest([...gt, s.root], ref, 4);
      fix(n, to, 'ending', (a, b) => L(`${where(n.sb)}：句尾 ${nm(a, s)} → ${nm(b, s)}。句子停在導音或根音，聽起來才像說完一句話。`, `${where(n.sb)}: phrase ending ${nm(a, s)} → ${nm(b, s)}, so the phrase sounds finished.`, `${where(n.sb)}：フレーズの終わり ${nm(a, s)} → ${nm(b, s)}。ガイドトーンかルートで終えると言い切った感じになります。`));
    } else if (strong && !chordPcs.includes(mod(n.midi))) {
      const to = nearest(gt, ref, 3) ?? nearest(chordPcs, ref, 3);
      fix(n, to, 'strong', (a, b) => L(`${where(n.sb)}的強拍：${nm(a, s)} → ${nm(b, s)}。強拍放和弦音（最好是 3、7 度），和弦的味道才出得來。`, `${where(n.sb)}, strong beat: ${nm(a, s)} → ${nm(b, s)}. Chord tones (ideally 3rd/7th) on strong beats bring out the harmony.`, `${where(n.sb)} の強拍：${nm(a, s)} → ${nm(b, s)}。強拍にコードトーン（できれば 3・7 度）を置くとコード感が出ます。`));
    } else if (!scalePcs.includes(mod(n.midi))) {
      const resolves = next && next.sb - n.sb <= 1 && Math.abs(next.midi - n.midi) <= 2 && scalePcs.includes(mod(next.midi));
      if (!resolves) {
        const to = nearest(scalePcs, n.midi, 2);
        fix(n, to, 'outside', (a, b) => L(`${where(n.sb)}：${nm(a, s)} → ${nm(b, s)}。這個外音後面沒有解決，換成音階內的音；或者讓它下一步走半音到和弦音。`, `${where(n.sb)}: ${nm(a, s)} → ${nm(b, s)}. That outside note didn’t resolve – use a scale tone, or step by a half tone into a chord tone next.`, `${where(n.sb)}：${nm(a, s)} → ${nm(b, s)}。このアウトの音は解決していないので、スケール音に。あるいは次に半音でコードトーンへ。`));
      }
    }
    // 太大的跳進：移八度靠近前一個音
    if (prev && n.sb - prev.sb <= 1 && Math.abs(n.midi - prev.midi) > 9) {
      const alt = n.midi + (n.midi > prev.midi ? -12 : 12);
      if (alt >= lo && alt <= hi && Math.abs(alt - prev.midi) < Math.abs(n.midi - prev.midi)) {
        const a = n.midi;
        n.midi = alt;
        const up = alt > a;
        changes.push({ beat: n.sb, kind: 'leap', text: L(`${where(n.sb)}：${nm(a, s)} 移${up ? '高' : '低'}一個八度，不用大跳，線條比較連貫。`, `${where(n.sb)}: moved ${nm(a, s)} an octave ${up ? 'up' : 'down'} to avoid a big leap.`, `${where(n.sb)}：${nm(a, s)} を 1 オクターブ${up ? '上' : '下'}へ。大きな跳躍をなくしてなめらかに。`) });
      }
    }
  }
  // 4. 爵士味：換和弦前一個音改成半音趨近（每隔一次）
  let k = 0;
  for (let i = 1; i < out.length; i++) {
    const n = out[i], p = out[i - 1], s = segAt(n.sb);
    if (segAt(p.sb) === s || n.sb - p.sb > 0.5 || p.sb % 1 === 0) continue;
    if (Math.abs(n.midi - p.midi) === 1 || (k++ % 2)) continue;
    const to = n.midi + (p.midi > n.midi ? 1 : -1);
    if (to < lo || to > hi || (out[i - 2] && out[i - 2].midi === to)) continue;
    const ps = segAt(p.sb), a = p.midi;
    p.midi = to;
    changes.push({ beat: p.sb, kind: 'approach', text: L(`${where(p.sb)}：換和弦前的反拍 ${nm(a, ps)} → ${nm(to, ps)}，用半音滑進 ${s.sym} 的 ${degLabel(mod(n.midi - s.root), s.q)}，這就是爵士味的來源。`, `${where(p.sb)}: the off-beat before the change ${nm(a, ps)} → ${nm(to, ps)}, sliding by a half step into ${s.sym}’s ${degLabel(mod(n.midi - s.root), s.q)}.`, `${where(p.sb)}：コードチェンジ前の裏拍 ${nm(a, ps)} → ${nm(to, ps)}。半音で ${s.sym} の ${degLabel(mod(n.midi - s.root), s.q)} へ滑り込むのがジャズらしさ。`) });
  }
  changes.sort((a, b) => a.beat - b.beat);
  return { notes: out.map((n) => ({ beat: swingIt(n.sb), midi: n.midi, changed: n.midi !== n.orig, pos: n.midi === n.orig ? n.pos : undefined })), changes };
}
