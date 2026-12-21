import { h, L, shell, btn, field } from '../ui.js';
import { renderStaff } from '../notation.js';
import { mod, pick, midiName } from '../theory.js';
import { modeOpts, recordSession, recordHit } from '../store.js';
import { levelChips, big } from './common.js';

const ROUND = 10;
const NATURAL = new Set([0, 2, 4, 5, 7, 9, 11]);
// 記譜音高範圍（高音譜號）
const LV = {
  1: { lo: 60, hi: 77, acc: false, seq: 1 },
  2: { lo: 55, hi: 81, acc: false, seq: 1 },
  3: { lo: 52, hi: 84, acc: true, seq: 1 },
  4: { lo: 52, hi: 84, acc: true, seq: 4 },
};

export default {
  id: 'reading', icon: '📖', cat: 'board',
  title: () => L('讀譜練習', 'Sight reading', '読譜練習'),
  desc: () => L('看五線譜上的音，在指板上彈出正確音高', 'Read the staff and play the exact pitch', '五線譜の音を読んで、正しい高さで指板で弾く'),
  mount(root, { inst }) {
    const o = modeOpts('reading', { level: 1 });
    const guitar = inst.type === 'guitar';
    const ui = shell(root, {
      intro: guitar ? L('吉他譜的實際音高比記譜低一個八度（譜號下方的 8）。請彈出正確的八度。', 'Guitar music sounds an octave lower than written (the 8 under the clef). Play the exact octave.', 'ギター譜は実音が記譜より 1 オクターブ低くなります（ト音記号の下の 8）。正しいオクターブで弾きましょう。') : L('看譜，彈出正確的音高與八度。', 'Read the note and play the exact pitch.', '譜面を読んで、正しい音とオクターブで弾きましょう。'),
      options: [field(L('難度', 'Level', 'レベル'), levelChips(o.level, (v) => { o.level = v; start(); }, 4))],
    });
    let qn, ok, notes, idx, staff, flat, t0, miss, active;
    const shift = guitar ? 12 : 0;
    function genNote() {
      const lv = LV[o.level], r = inst.range();
      const cands = [];
      for (let w = lv.lo; w <= lv.hi; w++) {
        const m = w - shift;
        if (m < r.lo || m > r.hi) continue;
        if (!lv.acc && !NATURAL.has(mod(w))) continue;
        cands.push(m);
      }
      return pick(cands.length ? cands : [60 - shift]);
    }
    function start() { qn = 0; ok = 0; active = true; t0 = performance.now(); ui.result.replaceChildren(); ask(); }
    function ask() {
      if (qn >= ROUND) return end();
      qn++;
      const lv = LV[o.level];
      flat = Math.random() < 0.5;
      notes = [];
      let prev = null;
      for (let i = 0; i < lv.seq; i++) {
        let m, guard = 20;
        do { m = genNote(); } while (prev !== null && (Math.abs(m - prev) > 9 || m === prev) && guard-- > 0);
        notes.push(m); prev = m;
      }
      idx = 0; miss = false;
      draw();
    }
    function draw() {
      ui.info.replaceChildren(h('div', { class: 'scorebar' }, h('span', null, `${qn}/${ROUND}`), h('span', null, `✔ ${ok}`)));
      const box = h('div', { class: 'staff-box reading' });
      ui.stage.replaceChildren(box);
      staff = renderStaff(box, notes.map((m) => ({ midi: m, dur: notes.length === 1 ? 4 : 1 })), { flat, guitar });
      notes.forEach((_, i) => staff.set(i, i < idx ? 'ok' : i === idx ? 'cur' : ''));
      inst.clear('q');
    }
    const off = inst.onPress((midi, { pos }) => {
      if (!active) return;
      const t = notes[idx];
      if (midi === t) {
        inst.flash(midi, 'ok', pos);
        idx++;
        if (idx >= notes.length) {
          if (!miss) ok++;
          recordHit('reading', !miss);
          inst.mark('q', notes.map((m) => ({ midi: m, cls: 'ct', label: midiName(m, flat) })));
          staff.set(idx - 1, 'ok');
          setTimeout(ask, miss ? 1200 : 500);
        } else draw();
      } else {
        miss = true;
        inst.flash(midi, 'bad', pos);
        staff.set(idx, 'bad');
        if (mod(midi) === mod(t)) ui.result.replaceChildren(h('p', { class: 'muted' }, L('音名對了，八度不同', 'Right note, wrong octave', '音名は正しいが、オクターブが違います')));
      }
    });
    function end() {
      active = false;
      const sec = (performance.now() - t0) / 1000;
      const per = sec / (ROUND * LV[o.level].seq);
      const sc = Math.round((ok / ROUND) * 75 + Math.max(0, Math.min(1, (5 - per) / 4)) * 25 * (ok / ROUND));
      recordSession('reading', sc, { level: o.level });
      inst.clear('q');
      ui.stage.replaceChildren(big(String(sc), 'score-big'));
      ui.result.replaceChildren(h('p', null, L(`答對 ${ok}/${ROUND}・平均每音 ${per.toFixed(1)} 秒`, `${ok}/${ROUND} correct · ${per.toFixed(1)}s per note`, `${ROUND} 問中 ${ok} 問正解・1 音あたり平均 ${per.toFixed(1)} 秒`)));
    }
    ui.actions.append(
      btn('👁 ' + L('看位置', 'Show spot', '位置を見る'), () => { if (active) { miss = true; inst.mark('q', [{ midi: notes[idx], cls: 'target', label: midiName(notes[idx], flat) }]); } }),
      btn('🔄 ' + L('重新開始', 'Restart', 'もう一度'), start, 'primary'),
    );
    start();
    return () => { off(); inst.clear(); };
  },
};
