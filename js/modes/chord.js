import { h, L, shell, chips, toggle, btn, scoreBar, field } from '../ui.js';
import * as audio from '../audio.js';
import { mod, rand, pick, QUAL, chordPcs, chordSym, degLabel, chordToneName, closeVoicing } from '../theory.js';
import { guitarVoicing, TUNING } from '../instrument.js';
import { modeOpts, recordHit } from '../store.js';
import { levelChips, big } from './common.js';

const POOL = {
  1: ['maj', 'min'],
  2: ['maj7', 'm7', '7'],
  3: ['maj7', 'm7', '7', 'm7b5', 'dim7', 'm6', '7sus4'],
  4: ['maj7', 'm7', '7', 'm7b5', 'dim7', 'm6', '6', '7sus4', 'mMaj7', '7b9'],
};

export default {
  id: 'chord', icon: '🎹', cat: 'chord',
  title: () => L('和弦構成', 'Chord builder', 'コード構成'),
  desc: () => L('看和弦名或聽聲音，在指板上找出所有和弦音', 'Find every chord tone from a name or by ear', 'コード名か音を聴いて、指板上でコードトーンをすべて見つける'),
  mount(root, { inst }) {
    const o = modeOpts('chord', { level: 2, sub: 'name', autoplay: true });
    const sb = scoreBar();
    const ui = shell(root, {
      intro: L('在指板/鍵盤上點出這個和弦的每一個組成音（任何八度、任何位置都可以）。', 'Tap every tone of the chord (any octave, any position).', '指板／鍵盤でこのコードの構成音をすべてタップ（どのオクターブ・どの位置でも OK）。'),
      options: [
        field(L('難度', 'Level', 'レベル'), levelChips(o.level, (v) => { o.level = v; next(); }, 4)),
        field(L('題型', 'Type', '出題形式'), chips([{ v: 'name', label: L('看和弦名', 'From name', 'コード名を見る') }, { v: 'ear', label: L('只聽聲音（給根音）', 'By ear (root given)', '音だけ（ルート表示あり）') }], o.sub, (v) => { o.sub = v; next(); })),
        toggle(L('出題時播放和弦', 'Play chord on new question', '出題時にコードを鳴らす'), o.autoplay, (v) => { o.autoplay = v; }),
      ],
    });
    let rootPc, q, pcs, found, mistakes, done, last, foundMarks;
    const voicingMidis = () => {
      if (inst.type === 'guitar') {
        const s = inst.get();
        const v = guitarVoicing(rootPc, q, s.fretFrom, s.fretTo);
        if (v.length) return { midis: v.map((p) => TUNING[p.s] + p.f), marks: v.map((p) => ({ pos: p, cls: 'voi', label: degLabel(TUNING[p.s] + p.f - rootPc, q) })) };
      }
      const m = closeVoicing(rootPc, q, 48);
      return { midis: m, marks: m.map((x) => ({ midi: x, cls: 'voi', label: degLabel(x - rootPc, q) })) };
    };
    const play = (arp = false) => {
      audio.unlock();
      const { midis } = voicingMidis();
      if (arp) midis.forEach((m, i) => audio.playNote(m, { time: audio.now() + i * 0.32, dur: 1.2, voice: inst.voice }));
      else audio.playChord(midis, { voice: inst.voice, strum: inst.type === 'guitar' ? 0.035 : 0, dur: 2.2, vel: 0.7 });
    };
    function draw() {
      const sym = chordSym(rootPc, q);
      const hidden = o.sub === 'ear' && !done;
      ui.info.replaceChildren(sb.el, h('div', { class: 'progress-text' }, `${found.size} / ${pcs.length}`));
      ui.stage.replaceChildren(big(hidden ? '?' : sym, 'chord-name'),
        done ? h('div', { class: 'formula' }, QUAL[q].iv.map((i) => h('span', null, h('b', null, degLabel(i, q)), ' ', chordToneName(rootPc, i, q)))) : h('div', { class: 'hint-text' }, hidden ? L('根音已標示（R）。聽和弦，找出其他音。', 'Root is marked (R). Listen and find the rest.', 'ルートは表示済み（R）。コードを聴いて残りの音を見つけましょう。') : L('點出所有和弦音', 'Tap all the chord tones', 'コードトーンをすべてタップ')));
      inst.clear('q');
      const marks = [...foundMarks];
      if (o.sub === 'ear' && !done) marks.unshift({ pc: rootPc, cls: 'root', label: 'R' });
      inst.mark('q', marks);
    }
    function next() {
      const pool = POOL[o.level];
      do { rootPc = rand(12); q = pick(pool); } while (last && last === rootPc + q);
      last = rootPc + q;
      pcs = chordPcs(rootPc, q);
      found = new Set(); mistakes = 0; done = false; foundMarks = [];
      if (o.sub === 'ear') found.add(mod(rootPc));
      inst.clear();
      ui.result.replaceChildren();
      draw();
      if (o.autoplay || o.sub === 'ear') setTimeout(() => play(), 200);
    }
    function finish(revealed) {
      done = true;
      const ok = !revealed && mistakes === 0;
      sb.hit(ok);
      recordHit('chord', ok);
      draw();
      const v = voicingMidis();
      inst.mark('voicing', v.marks);
      ui.result.replaceChildren(h('p', { class: ok ? 'good' : '' }, revealed ? L('答案如上，金色是一個常用按法', 'Answer above – gold dots show a common voicing', '答えは上の通り。金色はよく使うボイシングの一例') : ok ? L('全對！金色是一個常用按法 🎉', 'All correct! Gold dots show a common voicing 🎉', '全問正解！金色はよく使うボイシングの一例 🎉') : L(`完成，錯 ${mistakes} 次。金色是一個常用按法`, `Done with ${mistakes} mistake(s). Gold = a common voicing`, `完了、ミス ${mistakes} 回。金色はよく使うボイシング`)));
      play();
    }
    const off = inst.onPress((midi, { pos }) => {
      if (done) return;
      const pc = mod(midi);
      if (pcs.includes(pc)) {
        inst.flash(midi, 'ok', pos);
        if (!found.has(pc)) found.add(pc);
        foundMarks.push(inst.type === 'guitar' ? { pos, cls: 'ct', label: degLabel(midi - rootPc, q) } : { midi, cls: 'ct', label: degLabel(midi - rootPc, q) });
        if (found.size >= pcs.length) finish(false); else draw();
      } else {
        mistakes++;
        inst.flash(midi, 'bad', pos);
      }
    });
    ui.actions.append(
      btn('▶ ' + L('和弦', 'Chord', 'コード'), () => play()),
      btn('🎶 ' + L('分解', 'Arpeggio', 'アルペジオ'), () => play(true)),
      btn('👁 ' + L('答案', 'Answer', '答え'), () => { if (!done) { pcs.forEach((pc) => found.add(pc)); foundMarks = pcs.map((pc) => ({ pc, cls: 'ct', label: degLabel(pc - rootPc, q) })); finish(true); } }),
      btn('⏭ ' + L('下一題', 'Next', '次の問題'), next, 'primary'),
    );
    next();
    return () => { off(); inst.clear(); };
  },
};
