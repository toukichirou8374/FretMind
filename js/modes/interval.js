import { h, L, shell, chips, toggle, btn, scoreBar, toast, field, getLang } from '../ui.js';
import * as audio from '../audio.js';
import { mod, pick, rand, INTERVALS } from '../theory.js';
import { modeOpts, recordHit } from '../store.js';
import { levelChips, big } from './common.js';

const SETS = { 1: [2, 4, 5, 7, 12], 2: [2, 3, 4, 5, 7, 9, 12], 3: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 4: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };

export default {
  id: 'interval', icon: '↕️', cat: 'ear',
  title: () => L('音程聽辨', 'Intervals', '音程の聴き取り'),
  desc: () => L('聽兩個音，在指板上找到第二個音', 'Hear two notes and find the second one', '2 つの音を聴き、2 つ目の音を指板で見つける'),
  mount(root, { inst }) {
    const o = modeOpts('interval', { level: 1, dir: 'up', harmonic: false, auto: true, names: true });
    const sb = scoreBar();
    const ui = shell(root, {
      intro: L('第一個音（R）已標在指板上。聽第二個音，直接在指板上彈出來，或按下音程名稱。', 'The first note (R) is marked. Play the second note on the instrument, or tap the interval name.', '1 つ目の音（R）は指板に表示されています。2 つ目の音を聴いて指板で弾くか、音程名のボタンを押しましょう。'),
      options: [
        field(L('難度', 'Level', 'レベル'), levelChips(o.level, (v) => { o.level = v; next(); }, 4)),
        field(L('方向', 'Direction', '方向'), chips([{ v: 'up', label: L('上行', 'Up', '上行') }, { v: 'down', label: L('下行', 'Down', '下行') }, { v: 'mix', label: L('混合', 'Mixed', 'ミックス') }], o.dir, (v) => { o.dir = v; next(); })),
        toggle(L('和聲音程（同時發聲）', 'Harmonic (together)', '和声的音程（同時に鳴らす）'), o.harmonic, (v) => { o.harmonic = v; }),
        toggle(L('答對自動下一題', 'Auto-advance', '正解で自動的に次へ'), o.auto, (v) => { o.auto = v; }),
        toggle(L('顯示音程名稱按鈕', 'Show name buttons', '音程名ボタンを表示'), o.names, (v) => { o.names = v; draw(); }),
      ],
    });
    let ref, target, iv, first, done, timer;
    const name = (s) => { const x = INTERVALS[s]; return getLang() === 'en' ? `${x.short}` : getLang() === 'ja' ? x.ja : `${x.zh}`; };
    const play = () => {
      audio.unlock();
      const t = audio.now() + 0.05;
      if (o.harmonic) { audio.playNote(ref, { time: t, dur: 1.6, voice: inst.voice }); audio.playNote(target, { time: t, dur: 1.6, voice: inst.voice }); }
      else { audio.playNote(ref, { time: t, dur: 0.9, voice: inst.voice }); audio.playNote(target, { time: t + 0.75, dur: 1.2, voice: inst.voice }); }
    };
    function draw() {
      ui.info.replaceChildren(sb.el);
      ui.stage.replaceChildren(big(done ? name(iv) + (target < ref ? ' ↓' : ' ↑') : '?', 'chord-name'));
      if (o.names) {
        ui.stage.append(h('div', { class: 'answer-grid' }, SETS[o.level].map((s) => h('button', { class: 'ans', onclick: () => answer(s) }, name(s)))));
      }
      inst.clear('q');
      const m = [{ midi: ref, cls: 'root', label: 'R' }];
      if (done) m.push({ midi: target, cls: 'target', label: INTERVALS[iv].short });
      inst.mark('q', m);
    }
    function next() {
      clearTimeout(timer);
      const r = inst.range();
      iv = pick(SETS[o.level]);
      const down = o.dir === 'down' || (o.dir === 'mix' && Math.random() < 0.5);
      const lo = Math.max(r.lo + (down ? iv : 0), 48), hi = Math.min(r.hi - (down ? 0 : iv), 74);
      ref = lo <= hi ? lo + rand(hi - lo + 1) : Math.round((r.lo + r.hi) / 2);
      target = ref + (down ? -iv : iv);
      first = true; done = false;
      ui.result.replaceChildren();
      draw();
      inst.scrollTo(ref);
      setTimeout(play, 200);
    }
    function correct() {
      if (done) return;
      done = true;
      sb.hit(first);
      recordHit('interval', first);
      draw();
      ui.result.replaceChildren(h('p', { class: first ? 'good' : '' }, first ? L('答對！', 'Correct!', '正解！') : L('答對了（非第一次）', 'Got it (not first try)', '正解（1 回目ではない）')));
      play();
      if (o.auto) timer = setTimeout(next, 1700);
    }
    function wrong(msg) { first = false; if (msg) toast(msg); }
    function answer(s) { if (done) return; if (s === iv) correct(); else { wrong(L('不是這個音程', 'Not that one', 'その音程ではありません')); } }
    const off = inst.onPress((midi, { pos }) => {
      if (done || midi === ref) return;
      if (midi === target) { inst.flash(midi, 'ok', pos); correct(); }
      else {
        inst.flash(midi, 'bad', pos);
        wrong(mod(midi) === mod(target) ? L('音名對了，八度不同', 'Right note, wrong octave', '音名は正しいが、オクターブが違います') : null);
      }
    });
    ui.actions.append(
      btn('▶ ' + L('重播', 'Replay', 'もう一度'), play),
      btn('R ' + L('只聽根音', 'Root only', 'ルートだけ'), () => audio.playNote(ref, { voice: inst.voice, dur: 1 })),
      btn('👁 ' + L('答案', 'Answer', '答え'), () => { if (!done) { first = false; correct(); } }),
      btn('⏭ ' + L('下一題', 'Next', '次の問題'), next, 'primary'),
    );
    next();
    return () => { clearTimeout(timer); off(); inst.clear(); };
  },
};
