import { h, L, shell, chips, toggle, btn, field } from '../ui.js';
import * as audio from '../audio.js';
import { buildTimeline, genProgression, keyName } from '../theory.js';
import { buildBacking } from '../backing.js';
import { InstrumentView } from '../instrument.js';
import { modeOpts, recordSession, recordHit } from '../store.js';
import { levelChips, pickKey, chordButtons, chordLabel, labelChips, big } from './common.js';

export default {
  id: 'chordtrans', icon: '📝', cat: 'chord',
  title: () => L('聽後採和弦', 'Chord transcription'),
  desc: () => L('聽完一段進行，再把每個和弦填回去', 'Listen to a progression, then fill in the chords'),
  mount(root, { inst }) {
    const o = modeOpts('chordtrans', { level: 1, bars: 4, tempo: 90, drums: true, split: false, label: 'both' });
    const ui = shell(root, {
      intro: L('先聽完整段（可以重聽，但會稍微扣分），再點選每一格填入和弦。第一格是 I 級。', 'Listen first (replays cost a little), then fill each slot. Slot 1 is the I chord.'),
      options: [
        field(L('難度', 'Level'), levelChips(o.level, (v) => { o.level = v; next(); }, 3)),
        field(L('長度', 'Length'), chips([{ v: 4, label: '4' }, { v: 8, label: '8' }], o.bars, (v) => { o.bars = v; next(); })),
        field(L('速度', 'Tempo'), chips([70, 90, 110, 130].map((v) => ({ v, label: String(v) })), o.tempo, (v) => { o.tempo = v; })),
        toggle(L('鼓組', 'Drums'), o.drums, (v) => { o.drums = v; }),
        toggle(L('一小節兩個和弦（Lv3）', 'Two chords per bar (Lv3)'), o.split, (v) => { o.split = v; next(); }),
        field(L('按鈕標示', 'Labels'), labelChips(o.label, (v) => { o.label = v; draw(); })),
      ],
    });
    let tl, key, fills, sel, plays, tr, checked, playingIdx = -1, revealPlay = false;
    const stop = () => { if (tr) tr.stop(); tr = null; playingIdx = -1; inst.clear('hint'); };
    function next() {
      stop();
      key = pickKey();
      tl = buildTimeline(genProgression(o.level, o.bars, { split: o.level >= 3 && o.split }), key);
      fills = tl.chords.map((c, i) => (i === 0 ? { rel: 0, q: 'maj7', given: true } : null));
      sel = 1; plays = 0; checked = false;
      ui.result.replaceChildren();
      draw();
      setTimeout(() => play(false), 300);
    }
    function draw() {
      ui.info.replaceChildren(h('div', { class: 'ctx' }, h('b', null, `${L('調', 'Key')} ${keyName(key)}`), ` · ${L('已播放', 'Plays')} ${plays}`));
      const chart = h('div', { class: 'chart' });
      for (let b = 0; b < tl.bars; b++) {
        const bar = h('div', { class: 'bar' });
        tl.chords.forEach((c, i) => {
          if (c.bar !== b) return;
          const f = fills[i];
          let cls = 'cell slot';
          if (i === sel && !checked) cls += ' sel';
          if (i === playingIdx) cls += ' now';
          if (f?.given) cls += ' given';
          if (checked && !f?.given) cls += f && f.rel === c.rel && f.q === c.q ? ' ok' : ' bad';
          bar.append(h('div', { class: cls, onclick: () => { if (!checked && i > 0) { sel = i; draw(); } } },
            f ? chordLabel(f.rel, f.q, key, o.label) : h('span', { class: 'muted' }, '—'),
            checked && !f?.given && !(f && f.rel === c.rel && f.q === c.q) ? h('small', { class: 'your' }, '→ ', chordLabel(c.rel, c.q, key, o.label)) : null));
        });
        chart.append(bar);
      }
      ui.stage.replaceChildren(chart, checked ? '' : chordButtons(o.level, key, o.label, (rel, q) => {
        if (checked || sel < 1) return;
        fills[sel] = { rel, q };
        const nx = fills.findIndex((f, i) => i > sel && !f);
        sel = nx >= 0 ? nx : fills.findIndex((f) => !f);
        if (sel < 0) sel = tl.chords.length - 1;
        draw();
      }));
    }
    function play(reveal) {
      stop();
      audio.unlock();
      if (!reveal) plays++;
      revealPlay = reveal;
      const bk = buildBacking(tl, { tempo: o.tempo, style: 'swing', countIn: 1, drums: o.drums });
      const ev = bk.events.slice();
      bk.segments.forEach((s, i) => ev.push({ t: s.t0, ui: () => {
        playingIdx = i; draw();
        if (revealPlay) inst.mark('hint', InstrumentView.chordMarks(s.root, s.q, { mode: 'chord' }));
      } }));
      tr = new audio.Transport();
      tr.onEnd = () => { playingIdx = -1; inst.clear('hint'); draw(); };
      tr.start(ev);
      draw();
    }
    function check() {
      if (checked) return;
      if (fills.some((f) => !f)) { ui.result.replaceChildren(h('p', { class: 'bad' }, L('還有空格沒填', 'Some slots are still empty'))); return; }
      checked = true;
      stop();
      let ok = 0;
      tl.chords.forEach((c, i) => { if (i === 0) return; const good = fills[i].rel === c.rel && fills[i].q === c.q; if (good) ok++; recordHit('chordtrans', good); });
      const n = tl.chords.length - 1;
      const sc = Math.max(0, Math.round((ok / n) * 100 - Math.max(0, plays - 2) * 5));
      recordSession('chordtrans', sc, { level: o.level });
      draw();
      ui.result.replaceChildren(big(String(sc), 'score-big'), h('p', null, L(`答對 ${ok}/${n}・播放 ${plays} 次`, `${ok}/${n} correct · ${plays} plays`)),
        h('p', { class: 'muted' }, L('按「聽答案」會一邊播放一邊在指板上顯示和弦音。', '“Hear answer” plays it back with chord tones on the instrument.')));
    }
    ui.actions.append(
      btn('▶ ' + L('播放', 'Play'), () => play(false)),
      btn('■ ' + L('停止', 'Stop'), stop),
      btn('✔ ' + L('對答案', 'Check'), check, 'primary'),
      btn('🔁 ' + L('聽答案', 'Hear answer'), () => { if (checked) play(true); }),
      btn('⏭ ' + L('下一題', 'Next'), next),
    );
    next();
    return () => { stop(); inst.clear(); };
  },
};
