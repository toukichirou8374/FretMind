import { h, L, shell, toggle, btn, scoreBar, field } from '../ui.js';
import * as audio from '../audio.js';
import { mod, pick, rand, DEGREES, keyName, closeVoicing, pcName, useFlat } from '../theory.js';
import { modeOpts, recordHit } from '../store.js';
import { levelChips, big, pickKey } from './common.js';

const SETS = { 1: [0, 4, 7], 2: [0, 2, 4, 5, 7, 9, 11], 3: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };

export default {
  id: 'degree', icon: '🎯', cat: 'ear',
  title: () => L('調性級數聽辨', 'Scale degrees'),
  desc: () => L('先聽終止式建立調性，再判斷音是第幾級', 'Hear a cadence, then name the scale degree'),
  mount(root, { inst }) {
    const o = modeOpts('degree', { level: 1, cadenceEach: true, newKey: false });
    const sb = scoreBar();
    const ui = shell(root, {
      intro: L('這是「採譜」最核心的能力：在調性中聽出每個音的功能。可以按級數，或直接在指板上彈出那個音（任何八度）。', 'The core transcription skill: hear each note’s function in the key. Tap the degree, or play the note anywhere.'),
      options: [
        field(L('難度', 'Level'), levelChips(o.level, (v) => { o.level = v; next(true); }, 3)),
        toggle(L('每題都播終止式', 'Cadence every question'), o.cadenceEach, (v) => { o.cadenceEach = v; }),
        toggle(L('每題換調', 'New key each question'), o.newKey, (v) => { o.newKey = v; }),
      ],
    });
    let key = null, rel, note, first, done, timer;
    const cadence = (t) => {
      const chords = [[0, 'maj'], [5, 'maj'], [7, '7'], [0, 'maj']];
      chords.forEach(([r, q], i) => audio.playChord(closeVoicing(key + r, q, 52), { time: t + i * 0.6, dur: 0.6, voice: 'piano', vel: 0.55 }));
      audio.playNote(36 + mod(key - 36), { time: t + 1.8, dur: 0.6, voice: 'bass', vel: 0.6 });
      return t + 2.6;
    };
    const play = (withCad) => {
      audio.unlock();
      let t = audio.now() + 0.05;
      if (withCad) t = cadence(t);
      audio.playNote(note, { time: t, dur: 1.4, voice: inst.voice, vel: 0.9 });
    };
    function draw() {
      const deg = DEGREES[rel];
      ui.info.replaceChildren(sb.el, h('div', { class: 'ctx' }, h('b', null, `${L('調', 'Key')} ${keyName(key)}`), L('（大調）', ' major')));
      ui.stage.replaceChildren(big(done ? `${deg.lab}  ·  ${deg.sol}` : '?', 'chord-name'),
        h('div', { class: 'answer-grid deg' }, SETS[o.level].map((r) => h('button', { class: 'ans', onclick: () => answer(r) }, h('b', null, DEGREES[r].lab), h('small', null, DEGREES[r].sol)))));
      inst.clear('q');
      inst.mark('q', done ? [{ pc: key, cls: 'root', label: '1' }, { pc: key + rel, cls: 'target', label: deg.lab }] : []);
    }
    function next(forceKey = false) {
      clearTimeout(timer);
      const newKey = key === null || forceKey || o.newKey;
      if (newKey) key = pickKey();
      const r = inst.range();
      let prevRel = rel;
      do { rel = pick(SETS[o.level]); } while (rel === prevRel && SETS[o.level].length > 2);
      const lo = Math.max(r.lo, 52), hi = Math.min(r.hi, 76);
      const cands = [];
      for (let m = lo; m <= hi; m++) if (mod(m - key) === rel) cands.push(m);
      note = pick(cands.length ? cands : [60 + mod(key + rel)]);
      first = true; done = false;
      ui.result.replaceChildren();
      draw();
      setTimeout(() => play(newKey || o.cadenceEach), 200);
    }
    function answer(r) {
      if (done) return;
      if (r === rel) {
        done = true;
        sb.hit(first); recordHit('degree', first);
        draw();
        ui.result.replaceChildren(h('p', { class: first ? 'good' : '' }, L(`正確：${DEGREES[rel].lab} 級（${pcName(key + rel, useFlat(key + rel, key))}）`, `Correct: degree ${DEGREES[rel].lab} (${pcName(key + rel, useFlat(key + rel, key))})`)));
        timer = setTimeout(next, 1600);
      } else {
        first = false;
        ui.result.replaceChildren(h('p', { class: 'bad' }, L('再聽一次，想想它想往哪裡解決', 'Listen again – where does it want to resolve?')));
      }
    }
    const off = inst.onPress((midi, { pos }) => {
      if (done) return;
      const r = mod(midi - key);
      inst.flash(midi, r === rel ? 'ok' : 'bad', pos);
      if (SETS[3].includes(r)) answer(r);
    });
    ui.actions.append(
      btn('▶ ' + L('重播音', 'Replay note'), () => play(false)),
      btn('🎹 ' + L('終止式', 'Cadence'), () => play(true)),
      btn('1 ' + L('主音', 'Tonic'), () => audio.playNote(note - mod(note - key), { voice: inst.voice, dur: 1.2 })),
      btn('⏭ ' + L('下一題', 'Next'), () => next(), 'primary'),
    );
    next(true);
    return () => { clearTimeout(timer); off(); inst.clear(); };
  },
};
