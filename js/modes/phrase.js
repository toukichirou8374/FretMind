import { h, L, shell, chips, toggle, btn, scoreBar, toast, field } from '../ui.js';
import { genPhrase } from '../phrases.js';
import { renderStaff } from '../notation.js';
import * as audio from '../audio.js';
import { mod, keyName, FLAT_KEYS } from '../theory.js';
import { modeOpts, recordHit } from '../store.js';
import { pickKey, phraseRange, playPhrase, levelChips, dots } from './common.js';

export default {
  id: 'phrase', icon: '🎼', cat: 'ear',
  title: () => L('樂句模仿', 'Phrase imitation', 'フレーズ模倣'),
  desc: () => L('聽一段爵士樂句，用指板/鍵盤彈出來', 'Hear a jazz phrase and play it back', 'ジャズのフレーズを聴いて、指板／鍵盤で弾き返す'),
  mount(root, { inst }) {
    const o = modeOpts('phrase', { level: 2, staff: 'after', comp: true, first: true, exact: true, tempo: 90 });
    const sb = scoreBar();
    const ui = shell(root, {
      intro: L('聽完樂句後，依序在下方點出每一個音。答完會顯示譜面與指板位置。', 'Listen, then tap each note in order below. The score and positions are shown afterwards.', 'フレーズを聴いたら、下で 1 音ずつ順番にタップ。答えると譜面と指板の位置が表示されます。'),
      options: [
        field(L('難度', 'Level', 'レベル'), levelChips(o.level, (v) => { o.level = v; next(); })),
        field(L('譜面', 'Notation', '譜面'), chips([{ v: 'none', label: L('不顯示', 'Off', '表示しない') }, { v: 'after', label: L('答完顯示', 'After', '答えた後に表示') }, { v: 'before', label: L('先看譜（視奏）', 'Before (sight-read)', '先に譜面を見る（初見）') }], o.staff, (v) => { o.staff = v; draw(); })),
        field(L('速度', 'Tempo', 'テンポ'), chips([60, 80, 90, 110, 130].map((v) => ({ v, label: String(v) })), o.tempo, (v) => { o.tempo = v; })),
        toggle(L('和弦伴奏', 'Chord backing', 'コード伴奏'), o.comp, (v) => { o.comp = v; }),
        toggle(L('提示第一個音', 'Show first note', '最初の音をヒント表示'), o.first, (v) => { o.first = v; draw(); }),
        toggle(L('要求正確八度', 'Exact octave', 'オクターブも正確に'), o.exact, (v) => { o.exact = v; }),
      ],
    });
    let q, seq, idx, mistakes, done, tr, staff, history = [];
    const stop = () => { if (tr) { tr.stop(); tr = null; } };
    const play = (rate = 1) => { stop(); audio.unlock(); tr = playPhrase(q, { tempo: o.tempo * rate, voice: inst.voice, comp: o.comp, swing: o.level >= 3 }); };
    function draw() {
      if (!q) return;
      const flat = FLAT_KEYS.has(q.key);
      ui.info.replaceChildren(sb.el,
        h('div', { class: 'ctx' }, h('b', null, `${L('調', 'Key', 'キー')} ${keyName(q.key)}`), ' · ', q.chords.map((c) => c.sym).join(' → ')),
        dots(seq.length, idx));
      const showStaff = o.staff === 'before' || (o.staff === 'after' && done);
      ui.stage.replaceChildren();
      if (showStaff) {
        const box = h('div', { class: 'staff-box' });
        ui.stage.append(box);
        staff = renderStaff(box, q.notes, { flat, guitar: inst.type === 'guitar' });
        seq.forEach((n, i) => staff.set(n.si, i < idx ? 'ok' : i === idx && !done ? 'cur' : ''));
      } else {
        staff = null;
        ui.stage.append(h('div', { class: 'listen' }, done ? '✔' : '🎧', h('span', null, done ? L('完成！', 'Done!', '完了！') : L('仔細聽，然後在下方彈出來', 'Listen, then play it below', 'よく聴いて、下で弾いてみよう'))));
      }
      inst.clear('q');
      if (done) inst.mark('q', seq.map((n, i) => ({ midi: n.midi, cls: 'seq', label: String(i + 1) })));
      else if (o.first) inst.mark('q', [{ midi: seq[0].midi, cls: 'target', label: '1' }]);
    }
    function next() {
      stop();
      const [lo, hi] = phraseRange(inst);
      q = genPhrase(o.level, { key: pickKey(), lo, hi });
      seq = [];
      q.notes.forEach((n, si) => { if (n.midi != null) seq.push({ ...n, si }); });
      idx = 0; mistakes = 0; done = false;
      ui.result.replaceChildren();
      inst.clear('hint');
      draw();
      inst.scrollTo(seq[0].midi);
      setTimeout(play, 250);
    }
    function finish(revealed) {
      done = true;
      const ok = !revealed && mistakes === 0;
      sb.hit(ok);
      recordHit('phrase', ok);
      history.push(ok);
      inst.clear('hint');
      draw();
      ui.result.replaceChildren(h('p', { class: ok ? 'good' : '' }, revealed ? L('已顯示答案', 'Answer shown', '答えを表示しました') : mistakes === 0 ? L('完美！一次就答對 🎉', 'Perfect on the first try 🎉', 'パーフェクト！一発正解 🎉') : L(`完成，錯了 ${mistakes} 次`, `Done with ${mistakes} mistake(s)`, `完了、ミス ${mistakes} 回`)));
      const last = history.slice(-6);
      if (last.length === 6 && last.every(Boolean) && o.level < 5) toast(L('連續 6 題全對，試試更高難度吧！', '6 perfect in a row – try the next level!', '6 問連続で全問正解！上のレベルに挑戦しよう！'), 2600);
    }
    const off = inst.onPress((midi, { pos }) => {
      if (!q || done) return;
      const t = seq[idx];
      const ok = o.exact ? midi === t.midi : mod(midi) === mod(t.midi);
      if (ok) {
        inst.flash(midi, 'ok', pos);
        idx++;
        if (staff) { staff.set(t.si, 'ok'); if (seq[idx]) staff.set(seq[idx].si, 'cur'); }
        ui.info.querySelector('.dots')?.replaceWith(dots(seq.length, idx));
        inst.clear('hint');
        if (idx >= seq.length) finish(false);
      } else {
        mistakes++;
        inst.flash(midi, 'bad', pos);
        if (staff) staff.set(t.si, 'bad');
        if (o.exact && mod(midi) === mod(t.midi)) toast(L('音名對了，但八度不同', 'Right note, wrong octave', '音名は正しいが、オクターブが違います'));
      }
    });
    ui.actions.append(
      btn('▶ ' + L('重播', 'Replay', 'もう一度'), () => play()),
      btn('🐢 ' + L('慢速', 'Slow', 'ゆっくり'), () => play(0.65)),
      btn('💡 ' + L('提示', 'Hint', 'ヒント'), () => {
        if (done) return;
        mistakes++;
        const t = seq[idx];
        inst.mark('hint', [{ midi: t.midi, cls: 'target', label: String(idx + 1) }]);
        inst.scrollTo(t.midi);
        audio.playNote(t.midi, { voice: inst.voice, dur: 1 });
      }),
      btn('👁 ' + L('答案', 'Answer', '答え'), () => { if (!done) { idx = seq.length; finish(true); play(); } }),
      btn('⏭ ' + L('下一題', 'Next', '次の問題'), next, 'primary'),
    );
    next();
    return () => { stop(); off(); inst.clear(); };
  },
};
