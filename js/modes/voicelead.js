// 🔗 和弦接法：從現在的按法，找出手移動最少（各聲部動得最少）的下一個按法
import { h, L, shell, chips, toggle, btn, field, select, toast } from '../ui.js';
import * as audio from '../audio.js';
import { mod, QUAL, PROGRESSIONS, buildTimeline, keyName, degLabel, chordToneName } from '../theory.js';
import { modeOpts, recordHit, recordSession } from '../store.js';
import { pickKey, keyOptions, progOptions, big } from './common.js';
import { TUNING } from '../instrument.js';

const TYPES = {
  guide: { n: 2, label: () => L('導音（3、7 度兩個音）', 'Guide tones (3 & 7)', 'ガイドトーン（3・7 度）') },
  shell: { n: 3, label: () => L('Shell（根音＋3＋7）', 'Shell (R + 3 + 7)', 'シェル（R＋3＋7）') },
  four: { n: 4, label: () => L('四音（drop 2 等，相鄰 4 弦）', 'Four-note (drop 2 etc.)', '4 音（ドロップ 2 など）') },
};

function tonesOf(q, type) {
  const iv = QUAL[q].iv, alt = q === '7alt', third = iv[1], sev = alt ? 10 : iv[3] ?? (q === '6' ? 9 : 10), fifth = alt ? 8 : iv[2];
  if (type === 'guide') return [third, sev];
  if (type === 'shell') return [0, third, sev];
  return [0, third, fifth ?? 7, sev];
}

/** 列出所有按得出來的按法：[{ notes:[{s,f,midi}] (由低到高) }] */
function voicings(inst, root, q, type) {
  const req = tonesOf(q, type).map((x) => mod(root + x));
  const out = [];
  if (inst.type === 'guitar') {
    const st = inst.get(), lo = Math.max(0, st.fretFrom), hi = st.fretTo;
    const at = (s, pc) => { const r = []; for (let f = lo; f <= hi; f++) if (mod(TUNING[s] + f) === pc) r.push(f); return r; };
    const span = (ns) => { const fs = ns.filter((n) => n.f > 0).map((n) => n.f); return fs.length ? Math.max(...fs) - Math.min(...fs) : 0; };
    const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
    const sets = type === 'guide' ? [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 2], [1, 3], [2, 4], [3, 5]]
      : type === 'shell' ? [[5, 4, 3], [5, 3, 2], [4, 3, 2], [4, 2, 1], [5, 4, 2]]
      : [[0, 1, 2, 3], [1, 2, 3, 4], [2, 3, 4, 5]];
    for (const ss of sets) {
      const orders = type === 'shell' ? perms(req.slice(1)).map((p) => [req[0], ...p]) : perms(req);
      for (const ord of orders) {
        // ss 是由低音弦（數字大）排起：shell 的第一根弦放根音
        const strs = type === 'shell' ? ss : ss.slice().sort((a, b) => b - a);
        const opts = strs.map((s, i) => at(s, ord[i]).map((f) => ({ s, f, midi: TUNING[s] + f })));
        const walk = (i, acc) => {
          if (i === opts.length) { if (span(acc) <= 4) out.push({ notes: acc.slice().sort((a, b) => a.midi - b.midi) }); return; }
          for (const n of opts[i]) { acc.push(n); walk(i + 1, acc); acc.pop(); }
        };
        walk(0, []);
      }
    }
  } else {
    const lo = 43, hi = 79, maxSpan = type === 'guide' ? 12 : 16;
    const cand = req.map((pc) => { const r = []; for (let m = lo; m <= hi; m++) if (mod(m) === pc) r.push(m); return r; });
    const walk = (i, acc) => {
      if (i === cand.length) {
        const ms = acc.slice().sort((a, b) => a - b);
        if (ms[ms.length - 1] - ms[0] > maxSpan) return;
        if (type !== 'guide' && ms[0] !== acc[0]) return; // 根音在最下面
        out.push({ notes: ms.map((m) => ({ midi: m })) });
        return;
      }
      for (const m of cand[i]) { acc.push(m); walk(i + 1, acc); acc.pop(); }
    };
    walk(0, []);
  }
  const seen = new Set();
  return out.filter((v) => { const k = v.notes.map((n) => `${n.s ?? ''}:${n.midi}`).join(','); if (seen.has(k)) return false; seen.add(k); return true; });
}
const moveOf = (a, b) => a.notes.reduce((s, n, i) => s + Math.abs(n.midi - (b.notes[i]?.midi ?? n.midi)), 0);

export default {
  id: 'voicelead', icon: '🔗', cat: 'chord',
  title: () => L('和弦接法（聲部進行）', 'Voice leading', 'ボイスリーディング'),
  desc: () => L('從現在的和弦按法，找出手動最少、聲音最順的下一個按法', 'From the current voicing, find the next one that moves the least', '今のボイシングから、最も動きの少ない次のボイシングを探す'),
  mount(root, { inst }) {
    const o = modeOpts('voicelead', { prog: '251', key: 'random', type: 'shell', hint: true });
    const ui = shell(root, {
      intro: L('好的伴奏不是每個和弦都換一個大按法，而是「能不動就不動、要動就動一點點」。像 Dm7 的 7 度（C）往下半音就是 G7 的 3 度（B）。指板會給你第一個和弦，接下來每個和弦由你按出來：點要按的音（同一條弦再點一次可換位置），按滿就會評分。',
        'Good comping doesn’t jump to a new shape for every chord – keep common tones, move the rest a little. Dm7’s 7th (C) slides down a half step to G7’s 3rd (B). You get the first voicing; build each next one by tapping its notes (tap the same string again to move). It’s scored when complete.',
        '良い伴奏は毎回大きくフォームを変えず、「共通音は残し、他は少しだけ動かす」。Dm7 の 7 度（C）が半音下がって G7 の 3 度（B）になる。最初のボイシングは表示されます。次からは音をタップして作り（同じ弦をもう一度押すと移動）、揃うと採点されます。'),
      options: [
        field(L('和弦進行', 'Progression', 'コード進行'), select(progOptions(), o.prog, (v) => { o.prog = v; start(); })),
        field(L('調', 'Key', 'キー'), select(keyOptions(), o.key, (v) => { o.key = v; start(); })),
        field(L('按法', 'Voicing', 'ボイシング'), chips(Object.entries(TYPES).map(([v, t]) => ({ v, label: t.label() })), o.type, (v) => { o.type = v; start(); })),
        toggle(L('提示：亮出下一個和弦的和弦音', 'Hint: show the next chord’s tones', 'ヒント：次のコードの構成音を表示'), o.hint, (v) => { o.hint = v; draw(); }),
      ],
    });
    let tl, key, i, path, sel, res, results;
    const T = () => TYPES[o.type];
    const play = (v, t = audio.now()) => audio.playChord(v.notes.map((n) => n.midi), { time: t, dur: 1.6, vel: 0.7, voice: inst.type === 'guitar' ? 'guitar' : 'piano', strum: inst.type === 'guitar' ? 0.02 : 0.004 });
    const lab = (c, midi) => degLabel(mod(midi - c.root), c.q);

    function start() {
      key = o.key === 'random' ? pickKey() : +o.key;
      const prog = PROGRESSIONS.find((p) => p.id === o.prog) || PROGRESSIONS[0];
      tl = buildTimeline(prog, key);
      // 第一個和弦：挑中間把位的按法
      const c0 = tl.chords[0], vs = voicings(inst, c0.root, c0.q, o.type);
      if (!vs.length) { toast(L('這個音域找不到按法，請在設定把格數範圍調大', 'No voicing fits this range – widen the fret range in Settings', 'この範囲ではボイシングが作れません。設定でフレット範囲を広げてください')); return; }
      const mid = inst.type === 'guitar' ? (inst.get().fretFrom + inst.get().fretTo) / 2 : 60;
      vs.sort((a, b) => Math.abs((a.notes[0].f ?? a.notes[0].midi) - mid) - Math.abs((b.notes[0].f ?? b.notes[0].midi) - mid));
      path = [vs[Math.floor(Math.random() * Math.min(4, vs.length))]];
      results = []; i = 1; sel = []; res = null;
      ui.result.replaceChildren();
      play(path[0]);
      draw();
    }
    function draw() {
      const prevC = tl.chords[i - 1], c = tl.chords[i], prev = path[i - 1];
      ui.info.replaceChildren(h('div', { class: 'ctx' }, h('b', null, `${L('調', 'Key', 'キー')} ${keyName(key, tl.minor)}`), ` · ${T().label()}`));
      const chart = h('div', { class: 'vl-chart' }, tl.chords.map((x, k) => h('span', { class: 'vl-c' + (k === i ? ' now' : k < i ? ' done' : '') + (results[k - 1] ? (results[k - 1].best ? ' ok' : ' mid') : '') }, x.sym)));
      const parts = [chart];
      if (c) {
        parts.push(h('p', null, L(`現在：${prevC.sym}（白色）→ 下一個：`, `Now: ${prevC.sym} (white) → next: `, `今：${prevC.sym}（白）→ 次：`), h('b', null, c.sym),
          L(`。按出 ${T().n} 個音：`, `. Play ${T().n} notes: `, `。${T().n} 音を押す：`) + tonesOf(c.q, o.type).map((x) => degLabel(x, c.q)).join('・')));
        parts.push(h('div', { class: 'actions' }, btn('↺ ' + L('清除重按', 'Clear', 'やり直し'), () => { sel = []; res = null; draw(); }), btn('🔊 ' + L('聽現在的和弦', 'Hear current chord', '今のコードを聴く'), () => play(prev)), btn('💡 ' + L('看答案', 'Show answer', '答えを見る'), () => reveal(true))));
      } else parts.push(h('p', null, L('整個進行完成！', 'Progression complete!', '進行完了！')));
      if (res) parts.push(res);
      ui.stage.replaceChildren(...parts);
      // 指板
      const mk = (v, cls, cc) => v.notes.map((n) => ({ ...(n.s != null ? { pos: { s: n.s, f: n.f } } : { midi: n.midi }), cls, label: lab(cc, n.midi) }));
      inst.mark('prev', mk(prev, 'seq', prevC));
      inst.mark('sel', c ? sel.map((n) => ({ ...(n.s != null ? { pos: { s: n.s, f: n.f } } : { midi: n.midi }), cls: 'target', label: lab(c, n.midi) })) : []);
      if (c && o.hint && !res) {
        const pcs = tonesOf(c.q, o.type).map((x) => mod(c.root + x)), r = inst.range(), hm = [];
        for (let m = r.lo; m <= r.hi; m++) if (pcs.includes(mod(m))) hm.push({ midi: m, cls: 'sc', label: lab(c, m) });
        inst.mark('hint', hm);
      } else inst.clear('hint');
    }
    function bestFor(k) {
      const c = tl.chords[k], vs = voicings(inst, c.root, c.q, o.type), prev = path[k - 1];
      vs.sort((a, b) => moveOf(prev, a) - moveOf(prev, b));
      return vs;
    }
    function explain(prevC, c, prev, v) {
      // 每個聲部怎麼走
      return prev.notes.map((n, k) => {
        const m = v.notes[k]?.midi ?? n.midi, d = m - n.midi;
        const how = d === 0 ? L('不動（共同音）', 'stays (common tone)', 'そのまま（共通音）') : Math.abs(d) <= 2 ? L(`${d > 0 ? '上' : '下'} ${Math.abs(d)} 個半音`, `${d > 0 ? 'up' : 'down'} ${Math.abs(d)}`, `${d > 0 ? '上へ' : '下へ'} ${Math.abs(d)} 半音`) : L(`跳 ${Math.abs(d)} 個半音`, `leaps ${Math.abs(d)}`, `${Math.abs(d)} 半音跳躍`);
        return `${chordToneName(prevC.root, mod(n.midi - prevC.root), prevC.q)}（${lab(prevC, n.midi)}）→ ${chordToneName(c.root, mod(m - c.root), c.q)}（${lab(c, m)}）：${how}`;
      });
    }
    function reveal(gaveUp) {
      const c = tl.chords[i];
      if (!c) return;
      const vs = bestFor(i), best = vs[0];
      if (!best) return;
      if (gaveUp) results.push({ best: false, move: null });
      res = h('div', { class: 'report' }, h('h4', null, '💡 ' + L('最順的接法', 'Smoothest move', '最もなめらかな動き')),
        h('ul', null, explain(tl.chords[i - 1], c, path[i - 1], best).map((t) => h('li', null, t))));
      inst.mark('ans', best.notes.map((n) => ({ ...(n.s != null ? { pos: { s: n.s, f: n.f } } : { midi: n.midi }), cls: 'next', label: lab(c, n.midi) })));
      if (gaveUp) advance(best);
      else draw();
    }
    function advance(v) {
      path[i] = v;
      play(v, audio.now() + 0.05);
      i++;
      sel = [];
      const nextBtn = btn(i < tl.chords.length ? '➡ ' + L('下一個和弦', 'Next chord', '次のコード') : '🏁 ' + L('看結果', 'Results', '結果'), () => { inst.clear('ans'); res = null; if (i < tl.chords.length) draw(); else end(); }, 'primary');
      if (res) res.append(h('div', { class: 'actions' }, nextBtn));
      draw();
    }
    function judge() {
      const c = tl.chords[i], prev = path[i - 1];
      const key2 = (v) => v.notes.map((n) => n.midi).sort((a, b) => a - b).join(',');
      const v = { notes: sel.slice().sort((a, b) => a.midi - b.midi) };
      const vs = bestFor(i), match = vs.find((x) => key2(x) === key2(v));
      if (!match) {
        const need = tonesOf(c.q, o.type).map((x) => mod(c.root + x)), have = sel.map((n) => mod(n.midi));
        const miss = need.filter((pc) => !have.includes(pc)).map((pc) => degLabel(mod(pc - c.root), c.q));
        const extra = sel.filter((n) => !need.includes(mod(n.midi))).map((n) => chordToneName(c.root, mod(n.midi - c.root), c.q));
        const msg = extra.length ? L(`${extra.join('、')} 不是 ${c.sym} 要的音。`, `${extra.join(', ')} isn’t part of this voicing of ${c.sym}.`, `${extra.join('、')} は ${c.sym} のこのボイシングに含まれません。`)
          : miss.length ? L(`少了 ${miss.join('、')}（同一個音按了兩次）。`, `Missing ${miss.join(', ')}.`, `${miss.join('、')} が足りません。`)
          : o.type === 'shell' ? L('根音要在最低音，而且手指要按得到（4 格以內）。', 'The root must be the lowest note, within a 4-fret stretch.', 'ルートを一番下に、4 フレット以内で。')
          : L('按不出來：要在相鄰的弦上、4 格以內。', 'Not playable: use adjacent strings within 4 frets.', '押さえられません：隣り合う弦、4 フレット以内で。');
        toast('✗ ' + msg, 2600);
        recordHit('voicelead', false);
        sel = [];
        draw();
        return;
      }
      const mv = moveOf(prev, match), bestMv = moveOf(prev, vs[0]);
      const best = mv <= bestMv;
      results.push({ best, move: mv, bestMv });
      recordHit('voicelead', best);
      res = h('div', { class: 'report' },
        h('h4', null, best ? '🎯 ' + L('最順的接法！', 'Smoothest possible!', '最もなめらか！') : '👍 ' + L(`正確，但還能更順（你動了 ${mv} 個半音，最少只要 ${bestMv}）`, `Correct, but smoother exists (you moved ${mv} semitones, best is ${bestMv})`, `正解。ただしもっとなめらかにできます（${mv} 半音、最少 ${bestMv}）`)),
        h('ul', null, explain(tl.chords[i - 1], c, prev, match).map((t) => h('li', null, t))));
      if (!best) inst.mark('ans', vs[0].notes.map((n) => ({ ...(n.s != null ? { pos: { s: n.s, f: n.f } } : { midi: n.midi }), cls: 'next', label: lab(c, n.midi) })));
      advance(match);
    }
    function end() {
      inst.clear();
      const n = results.length, b = results.filter((r) => r.best).length;
      const score = n ? Math.round((b / n) * 100) : 0;
      recordSession('voicelead', score, { type: o.type, prog: o.prog });
      ui.result.replaceChildren(big(String(score), 'score-big'), h('div', { class: 'report' },
        h('p', null, L(`${n} 次換和弦，其中 ${b} 次是最順的接法。`, `${n} changes, ${b} of them the smoothest.`, `${n} 回のチェンジのうち ${b} 回が最もなめらか。`)),
        h('p', { class: 'muted' }, L('接下來：用「聽整段」聽聽看你的接法，然後試著不看提示、換一個調再做一次。', 'Next: hear the whole thing, then try again in another key without hints.', '次は「全体を聴く」で確認し、ヒントなし・別のキーでもう一度。')),
        h('div', { class: 'actions' }, btn('🔊 ' + L('聽整段', 'Hear it all', '全体を聴く'), () => { const t = audio.now() + 0.1; path.forEach((v, k) => play(v, t + k * 1.2)); }), btn('🔄 ' + L('再來一次', 'Again', 'もう一度'), start, 'primary'))));
      draw();
    }

    const off = inst.onPress((midi, { pos }) => {
      if (!tl || i >= tl.chords.length || res) return;
      const n = inst.type === 'guitar' && pos?.s != null ? { s: pos.s, f: pos.f, midi } : { midi };
      if (n.s != null) sel = sel.filter((x) => x.s !== n.s);
      else if (sel.some((x) => x.midi === midi)) { sel = sel.filter((x) => x.midi !== midi); draw(); return; }
      sel.push(n);
      if (sel.length >= T().n) judge();
      else draw();
    });
    ui.actions.append(btn('🔄 ' + L('重新開始', 'Restart', '最初から'), start, 'primary'));
    start();
    return () => { off(); inst.clear(); };
  },
};
