import { h, L, shell, chips, btn, field } from '../ui.js';
import * as audio from '../audio.js';
import { buildTimeline, genProgression, keyName } from '../theory.js';
import { buildBacking } from '../backing.js';
import { InstrumentView } from '../instrument.js';
import { modeOpts, recordSession, recordHit } from '../store.js';
import { levelChips, pickKey, chordButtons, chordLabel, labelChips, big } from './common.js';

export default {
  id: 'chordlive', icon: '⏱️', cat: 'chord',
  title: () => L('即時和弦判斷', 'Live chord ID', 'リアルタイム・コード判定'),
  desc: () => L('伴奏播放中，在每個小節內選出正在響的和弦', 'Pick each chord while the band plays', '伴奏の演奏中、各小節で鳴っているコードを選ぶ'),
  mount(root, { inst }) {
    const o = modeOpts('chordlive', { level: 1, tempo: 80, bars: 8, label: 'both', style: 'swing' });
    const ui = shell(root, {
      intro: L('第一小節是 I 級（提示）。之後每個小節，在它還在響的時候按下你聽到的和弦。', 'Bar 1 is the I chord (given). For each following bar, choose the chord while it is sounding.', '1 小節目は I（ヒント）。以降は各小節、鳴っている間に聴こえたコードを押しましょう。'),
      options: [
        field(L('難度', 'Level', 'レベル'), levelChips(o.level, (v) => { o.level = v; reset(); }, 3)),
        field(L('速度', 'Tempo', 'テンポ'), chips([60, 72, 80, 96, 112].map((v) => ({ v, label: String(v) })), o.tempo, (v) => { o.tempo = v; })),
        field(L('長度', 'Length', '長さ'), chips([{ v: 4, label: '4' }, { v: 8, label: '8' }, { v: 12, label: '12' }, { v: 16, label: '16' }], o.bars, (v) => { o.bars = v; reset(); })),
        field(L('風格', 'Style', 'スタイル'), chips([{ v: 'swing', label: 'Swing' }, { v: 'bossa', label: 'Bossa' }], o.style, (v) => { o.style = v; })),
        field(L('按鈕標示', 'Labels', 'ボタン表記'), labelChips(o.label, (v) => { o.label = v; reset(); })),
      ],
    });
    let tl, tr, cur, answers, playing, key, review = false;
    const stop = () => { if (tr) tr.stop(); tr = null; playing = false; inst.clear('hint'); };
    function reset() {
      stop();
      key = pickKey();
      tl = buildTimeline(genProgression(o.level, o.bars), key);
      answers = tl.chords.map((_, i) => (i === 0 ? { given: true } : null));
      cur = -1; review = false;
      ui.result.replaceChildren();
      draw();
    }
    function cellLabel(i) {
      const c = tl.chords[i], a = answers[i];
      if (a?.given || review || (a && i < cur) || (a && !playing) || (i < cur)) return chordLabel(c.rel, c.q, key, o.label);
      return '?';
    }
    function draw() {
      ui.info.replaceChildren(h('div', { class: 'ctx' }, h('b', null, `${L('調', 'Key', 'キー')} ${keyName(key)}`), ` · ${o.tempo} BPM`));
      const chart = h('div', { class: 'chart' });
      for (let b = 0; b < tl.bars; b++) {
        const bar = h('div', { class: 'bar' });
        tl.chords.forEach((c, i) => {
          if (c.bar !== b) return;
          const a = answers[i];
          const cls = ['cell', i === cur ? 'now' : '', a?.given ? 'given' : a ? (a.ok ? 'ok' : 'bad') : (i < cur ? 'miss' : '')].join(' ');
          bar.append(h('div', { class: cls }, cellLabel(i), a && !a.given && !a.ok ? h('small', { class: 'your' }, '✗ ' + a.label) : null));
        });
        chart.append(bar);
      }
      ui.stage.replaceChildren(chart, chordButtons(o.level, key, o.label, pickAnswer));
    }
    function pickAnswer(rel, q, el) {
      if (!playing || review || cur < 1 || answers[cur]) return;
      const c = tl.chords[cur];
      const ok = c.rel === rel && c.q === q;
      answers[cur] = { ok, label: [...el.querySelectorAll('b, small')].map((x) => x.textContent).join(' ') };
      recordHit('chordlive', ok);
      el.classList.add(ok ? 'flash-ok' : 'flash-bad');
      setTimeout(() => el.classList.remove('flash-ok', 'flash-bad'), 400);
      draw();
    }
    function play(asReview = false) {
      stop();
      audio.unlock();
      review = asReview;
      if (!asReview) answers = tl.chords.map((_, i) => (i === 0 ? { given: true } : null));
      ui.result.replaceChildren();
      const bk = buildBacking(tl, { tempo: o.tempo, style: o.style, countIn: 1 });
      const ev = bk.events.slice();
      bk.segments.forEach((s, i) => {
        ev.push({ t: s.t0, ui: () => {
          cur = i; draw();
          if (asReview) inst.mark('hint', InstrumentView.chordMarks(s.root, s.q, { mode: 'chord' }));
        } });
      });
      tr = new audio.Transport();
      tr.onEnd = () => finish(asReview);
      playing = true;
      cur = -1;
      draw();
      tr.start(ev);
    }
    function finish(asReview) {
      playing = false;
      inst.clear('hint');
      cur = tl.chords.length;
      if (asReview) { review = true; draw(); return; }
      const n = tl.chords.length - 1;
      const ok = answers.filter((a) => a && !a.given && a.ok).length;
      const sc = Math.round((ok / n) * 100);
      recordSession('chordlive', sc, { level: o.level });
      draw();
      ui.result.replaceChildren(big(`${sc}`, 'score-big'), h('p', null, L(`答對 ${ok}/${n} 個小節`, `${ok}/${n} bars correct`, `${n} 小節中 ${ok} 小節正解`)),
        h('p', { class: 'muted' }, sc >= 85 ? L('很棒！可以提高速度或難度。', 'Great! Raise the tempo or level.', 'すばらしい！テンポかレベルを上げてみましょう。') : L('提示：先聽貝斯的根音移動，再聽和弦的明暗（大/小/屬七）。', 'Tip: follow the bass root first, then hear the colour (major / minor / dominant).', 'ヒント：まずベースのルートの動きを追い、次にコードの明暗（メジャー／マイナー／ドミナント）を聴きましょう。')));
    }
    ui.actions.append(
      btn('▶ ' + L('開始', 'Start', 'スタート'), () => play(false), 'primary'),
      btn('■ ' + L('停止', 'Stop', 'ストップ'), () => { stop(); draw(); }),
      btn('🔁 ' + L('看答案再聽', 'Review with answers', '答えを見ながら聴く'), () => play(true)),
      btn('🎲 ' + L('新進行', 'New progression', '新しい進行'), reset),
    );
    reset();
    return () => { stop(); inst.clear(); };
  },
};
