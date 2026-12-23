// 🧠 樂句內化：經典樂句 → 跟著彈 → 憑記憶 → 換調 → 跟樂團在拍子上彈，並用間隔複習記牢
import { h, L, shell, chips, btn, toast } from '../ui.js';
import * as audio from '../audio.js';
import { mod, keyName, chordSym, FLAT_KEYS } from '../theory.js';
import { buildBacking, swingPos } from '../backing.js';
import { renderStaff } from '../notation.js';
import { modeOpts, recordHit } from '../store.js';
import { phraseRange, playPhrase, big } from './common.js';
import { shapeFor } from './phrase.js';
import { InstrumentView } from '../instrument.js';
import { LICKS, LICK_CATS, lickIn, staffSeq, lickState, lickResult, isDue } from '../licks.js';

const STEPS = [
  { icon: '👀', name: () => L('跟著導航彈', 'Follow the guide', 'ガイドに沿って'), how: () => L('聽一次，然後跟著指板上亮起的位置彈。注意手指的形狀和每個音在和弦裡的角色。', 'Listen once, then follow the lit positions. Notice the hand shape and what each note does in the chord.', '一度聴いて、光る位置をたどる。手の形と、各音がコードの中で何をしているかに注目。') },
  { icon: '🧠', name: () => L('憑記憶彈', 'From memory', '記憶だけで'), how: () => L('不再顯示位置（只給第一個音）。想不起來時，先唱出來再找。', 'No positions this time (only the first note). If you get stuck, sing it first, then find it.', '位置は表示しません（最初の音だけ）。思い出せなければ、まず歌ってから探そう。') },
  { icon: '🔀', name: () => L('換一個調', 'In a new key', '別のキーで'), how: () => L('同一句，換到新的調。不要死背位置——想「從 3 度開始、往下半音……」，形狀會自己跟著移動。', 'Same lick, new key. Don’t memorise frets – think “start on the 3rd, half step down…” and the shape moves with you.', '同じフレーズを新しいキーで。フレットを暗記せず「3 度から、半音下へ…」と考えれば形がついてくる。') },
  { icon: '🥁', name: () => L('跟樂團在拍子上彈', 'In time with the band', 'バンドと一緒に拍の上で'), how: () => L('樂團不停：先聽老師彈一次，下一段換你在拍子上彈出來，共兩輪。這一步過了才算真的「會了」。', 'The band keeps going: hear it, then play it in time in the next bars – twice. Passing this means you really own it.', 'バンドは止まらない：一度聴き、次の小節で拍に合わせて弾く。2 回。これに合格したら本当に身についた証拠。') },
];
const stepOf = (stage) => Math.min(3, stage);

function lcs(a, b, eq) {
  const n = a.length, m = b.length, dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) dp[i][j] = eq(a[i - 1], b[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  const pairs = [];
  let i = n, j = m;
  while (i > 0 && j > 0) { if (eq(a[i - 1], b[j - 1]) && dp[i][j] === dp[i - 1][j - 1] + 1) { pairs.unshift([i - 1, j - 1]); i--; j--; } else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--; }
  return pairs;
}

export default {
  id: 'licks', icon: '🧠', cat: 'improv',
  title: () => L('樂句內化（經典語彙）', 'Lick lab (classic vocabulary)', 'フレーズ習得（定番ボキャブラリー）'),
  desc: () => L('經典收尾與即興樂句：跟著彈→憑記憶→換調→跟樂團，間隔複習讓它長在手上', 'Classic endings and lines: follow → memory → new key → with the band, with spaced review so they stick', '定番のエンディングとフレーズ：ガイド→記憶→移調→バンドと。間隔反復で手に定着'),
  mount(root, { inst }) {
    const o = modeOpts('licks', { cat: 'all', tempo: 100, octave: true });
    const ui = shell(root, {
      intro: L('爵士樂手的語彙是一句一句「借來、練熟、改成自己的」。每一句都要過四關：①跟著導航 ②憑記憶 ③換調 ④跟樂團在拍子上。過關後會隔 1 天、3 天、7 天、21 天再叫你複習——這就是把知識變成肌肉記憶的方法。學會的樂句，在即興模式裡用出來時會被認出來。',
        'Jazz vocabulary is borrowed, drilled and made your own one lick at a time. Each lick has four stages: ① follow the guide ② from memory ③ new key ④ in time with the band. After that it comes back for review after 1, 3, 7 and 21 days – that’s how knowledge becomes muscle memory. When you use a learned lick in the improv modes, it gets recognised.',
        'ジャズの語彙は、1 フレーズずつ「借りて、練習して、自分のものにする」。各フレーズに 4 段階：①ガイド ②記憶 ③移調 ④バンドと拍の上で。合格後は 1・3・7・21 日後に復習が来る――知識を筋肉の記憶に変える方法です。覚えたフレーズをアドリブで使うと認識されます。'),
      options: [],
    });
    let lastOk = false, lk, step, key, q, seq, idx, mistakes, tr, bk, phase = 'list', shape = [], staff, inNotes = [], queue = [];
    const [lo, hi] = phraseRange(inst);
    const stop = () => { if (tr) tr.stop(); tr = null; };
    const dueList = () => LICKS.filter((x) => isDue(x.id));
    const newList = () => LICKS.filter((x) => lickState(x.id).stage === 0);
    const dots = (stage) => h('span', { class: 'lick-dots' }, ...Array.from({ length: 8 }, (_, i) => h('i', { class: i < stage ? 'on' : '' })));

    // ---------- 清單 ----------
    function list() {
      stop(); phase = 'list'; inst.clear('q');
      const due = dueList(), fresh = newList();
      queue = [...due, ...fresh.slice(0, 3)];
      ui.info.replaceChildren(h('div', { class: 'ctx' }, L(`今天要複習 ${due.length} 句・新樂句 ${fresh.length} 句可學`, `${due.length} due for review · ${fresh.length} new`, `復習 ${due.length}・新規 ${fresh.length}`)));
      const rows = LICKS.filter((x) => o.cat === 'all' || x.cat === o.cat).map((x) => {
        const s = lickState(x.id), st = stepOf(s.stage);
        const badge = isDue(x.id) ? h('span', { class: 'lick-badge due' }, L('該複習', 'Due', '復習')) : s.stage === 0 ? h('span', { class: 'lick-badge' }, L('新', 'New', '新')) : s.stage >= 4 ? h('span', { class: 'lick-badge ok' }, '✓ ' + L(`${s.keys.length} 個調`, `${s.keys.length} keys`, `${s.keys.length} キー`)) : h('span', { class: 'lick-badge' }, STEPS[st].icon);
        return h('button', { class: 'lick-row', onclick: () => practise(x) }, h('b', null, x.name()), h('small', null, LICK_CATS.find((c) => c.v === x.cat).label()), dots(s.stage), badge);
      });
      ui.stage.replaceChildren(
        chips(LICK_CATS.map((c) => ({ v: c.v, label: c.label() })), o.cat, (v) => { o.cat = v; list(); }),
        h('div', { class: 'lick-list' }, rows));
      ui.result.replaceChildren();
      ui.actions.replaceChildren(btn('▶ ' + L(`今日練習（${queue.length} 句）`, `Today’s practice (${queue.length})`, `今日の練習（${queue.length}）`), () => { if (queue.length) practise(queue.shift()); else toast(L('今天都練完了！', 'All done for today!', '今日は全部終わりました！')); }, 'primary'));
    }

    // ---------- 練一句 ----------
    function practise(x) {
      stop();
      lk = x;
      const s = lickState(x.id);
      step = stepOf(s.stage);
      const base = mod(+(localStorage.getItem('fretmind.lickKey') ?? 0));
      if (step <= 1) key = s.keys[0] ?? base;
      else { const pool = Array.from({ length: 12 }, (_, k) => k).filter((k) => !s.keys.includes(k)); key = pool.length ? pool[Math.floor(Math.random() * pool.length)] : Math.floor(Math.random() * 12); }
      q = lickIn(x, key, lo, hi);
      q.chords.forEach((c) => { c.sym = chordSym(c.root, c.q, key); });
      seq = q.notes;
      shape = shapeFor(inst, seq.map((n) => n.midi));
      idx = 0; mistakes = 0;
      phase = step === 3 ? 'ready' : 'listen';
      draw();
      if (step < 3) listen();
    }
    const at = (i) => (inst.type === 'guitar' && shape[i]?.s != null ? { pos: shape[i] } : { midi: seq[i].midi });
    function marks() {
      if (phase === 'done') { const last = q.chords[q.chords.length - 1], minor = last.rel === 0 && /^m/.test(last.q) && !/^maj/.test(last.q); inst.mark('q', [...InstrumentView.keyScaleMarks(key, minor), ...seq.map((n, i) => ({ ...at(i), cls: 'seq', label: String(i + 1) }))]); return; }
      if (phase === 'watch') { inst.mark('q', seq.map((n, i) => ({ ...at(i), cls: i === 0 ? 'target' : 'next', label: String(i + 1) }))); return; }
      if (phase !== 'play') { inst.clear('q'); return; }
      if (step === 0) inst.mark('q', [...seq.slice(0, idx).map((n, i) => ({ ...at(i), cls: 'seq', label: String(i + 1) })), { ...at(idx), cls: 'next', label: String(idx + 1) }]);
      else if (idx === 0) inst.mark('q', [{ ...at(0), cls: 'target', label: '1' }]);
      else inst.mark('q', seq.slice(0, idx).map((n, i) => ({ ...at(i), cls: 'seq', label: String(i + 1) })));
    }
    function draw() {
      const st = STEPS[step];
      ui.info.replaceChildren(h('div', { class: 'ctx' },
        h('b', null, lk.name()), ` · ${L('調', 'Key', 'キー')} ${keyName(key)} · ${q.chords.map((c) => c.sym).join(' → ')}`, h('br'),
        h('span', { class: 'step-badge' }, `${st.icon} ${L('第', 'Step ', '')}${step + 1}/4${L(' 關', '', ' 段階')}：${st.name()}`)));
      const box = h('div', { class: 'staff-box' });
      const showStaff = step === 0 || phase === 'done';
      ui.stage.replaceChildren(h('p', { class: 'muted' }, st.how()), h('p', { class: 'lick-why' }, '💡 ', lk.why()), showStaff ? box : h('div'));
      if (showStaff) {
        staff = renderStaff(box, staffSeq(seq, q.beats), { flat: FLAT_KEYS.has(key), guitar: inst.type === 'guitar', chords: q.chords.map((c) => ({ bar: c.bar, beat: c.start % 4, sym: c.sym })) });
      } else staff = null;
      marks();
      inst.scrollTo(seq[0].midi, shape[0]);
      const acts = [btn('← ' + L('清單', 'List', '一覧'), list)];
      if (step < 3) acts.push(btn('🔁 ' + L('再聽', 'Listen again', 'もう一度'), () => listen()), btn('🐢 ' + L('慢速', 'Slow', 'ゆっくり'), () => listen(0.65)));
      else if (phase !== 'band') acts.push(btn('▶ ' + L('開始（跟樂團）', 'Start with the band', 'バンドとスタート'), band, 'primary'));
      if (phase === 'done' && lastOk && lickState(lk.id).stage <= 3) acts.push(btn('⏭ ' + L(`下一關：${STEPS[stepOf(lickState(lk.id).stage)].name()}`, `Next step: ${STEPS[stepOf(lickState(lk.id).stage)].name()}`, `次の段階：${STEPS[stepOf(lickState(lk.id).stage)].name()}`), () => practise(lk), 'primary'));
      if (phase === 'done') acts.push(btn('➡ ' + L('下一句', 'Next', '次へ'), () => (queue.length ? practise(queue.shift()) : list()), 'primary'));
      ui.actions.replaceChildren(...acts);
    }
    function listen(rate = 1) {
      stop();
      audio.unlock();
      if (phase !== 'done') phase = step === 0 ? 'watch' : 'listen';
      marks();
      const t = playPhrase({ notes: seq, chords: q.chords, beats: q.beats }, { tempo: o.tempo * rate, voice: inst.voice, comp: true, swing: true, onNote: step === 0 ? (i) => inst.flash(seq[i].midi, 'ok', shape[i]?.s != null ? shape[i] : undefined) : null });
      tr = t;
      t.onEnd = () => { if (tr !== t) return; tr = null; if (phase === 'watch' || phase === 'listen') { phase = 'play'; idx = 0; marks(); } };
    }

    // ---------- 第 4 關：跟樂團 ----------
    function band() {
      stop();
      audio.unlock();
      phase = 'band';
      const B = q.beats, chords = [];
      for (let r = 0; r < 4; r++) q.chords.forEach((c) => chords.push({ ...c, start: r * B + c.start, bar: Math.floor((r * B + c.start) / 4) }));
      const tl = { chords, beats: B * 4, bars: (B * 4) / 4, key, ctxKey: key };
      bk = buildBacking(tl, { tempo: o.tempo, style: 'swing', countIn: 1 });
      const ev = bk.events.slice(), spb = bk.spb;
      inNotes = [];
      const say = (txt, cls) => ui.stage.querySelector('.cr-status')?.replaceWith(h('div', { class: 'cr-status ' + cls }, txt));
      for (let r = 0; r < 4; r++) {
        const s0 = r * B;
        if (r % 2 === 0) seq.forEach((n) => ev.push({ t: bk.startT + swingPos(s0 + n.beat, bk.sw) * spb, fn: (at2, bus) => audio.playNote(n.midi, { time: at2, dur: Math.max(0.2, n.dur * spb * 0.95), voice: inst.voice, vel: 0.95, dest: bus }) }));
        ev.push({ t: bk.startT + s0 * spb, ui: () => say(r % 2 === 0 ? L('🎧 聽', '🎧 Listen', '🎧 聴く') : L('🎸 換你！', '🎸 Your turn!', '🎸 あなたの番！'), r % 2 === 0 ? 'listen' : 'you') });
      }
      tr = new audio.Transport();
      tr.onEnd = judgeBand;
      ui.stage.replaceChildren(h('div', { class: 'cr-status' }, L('預備…', 'Count-in…', 'カウント…')), h('p', { class: 'muted' }, STEPS[3].how()));
      draw2();
      tr.start(ev);
    }
    function draw2() { ui.actions.replaceChildren(btn('■ ' + L('停止', 'Stop', 'ストップ'), () => { stop(); phase = 'ready'; draw(); })); }
    function judgeBand() {
      tr = null;
      const B = q.beats, eq = (a, b) => (o.octave ? a.midi === b.midi : mod(a.midi) === mod(b.midi));
      const scores = [1, 3].map((r) => {
        const s0 = r * B, mine = inNotes.filter((n) => n.beat >= s0 - 0.4 && n.beat < s0 + B - 0.2);
        const pairs = lcs(seq, mine, eq);
        const pitch = pairs.length / Math.max(seq.length, mine.length, 1);
        const d = pairs.map(([a, b]) => mine[b].beat - s0 - swingPos(seq[a].beat, bk.sw));
        const bias = d.length ? d.slice().sort((x, y) => x - y)[Math.floor(d.length / 2)] : 0;
        const rh = d.length ? Math.max(0, 1 - d.reduce((x, y) => x + Math.abs(y - Math.max(-0.15, Math.min(0.15, bias))), 0) / d.length / 0.5) : 0;
        return Math.round(100 * (0.7 * pitch + 0.3 * rh));
      });
      const avg = Math.round((scores[0] + scores[1]) / 2);
      finish(avg >= 70, h('div', null, big(String(avg), 'score-big'), h('p', null, L(`第一輪 ${scores[0]}・第二輪 ${scores[1]}（70 分過關）`, `Round 1: ${scores[0]} · Round 2: ${scores[1]} (pass: 70)`, `1 回目 ${scores[0]}・2 回目 ${scores[1]}（70 点で合格）`))));
    }

    function finish(ok, extra) {
      const s = lickResult(lk.id, ok, key);
      lastOk = ok;
      recordHit('licks', ok);
      phase = 'done';
      draw();
      const next = s.stage >= 4 ? L(`下次複習：${s.stage >= 8 ? '60' : [0, 0, 0, 0, 1, 3, 7, 21][s.stage]} 天後，會換一個新的調。`, `Next review in ${[0, 0, 0, 0, 1, 3, 7, 21, 60][s.stage]} day(s), in a new key.`, `次の復習：${[0, 0, 0, 0, 1, 3, 7, 21, 60][s.stage]} 日後、別のキーで。`) : s.stage === 3 ? L('下一關要跟樂團，10 分鐘後再來（中間隔一下記得更牢）。', 'Next: with the band – come back in 10 minutes (a short gap helps it stick).', '次はバンドと。10 分後に（少し間を空けると定着します）。') : L('直接進下一關！', 'On to the next step!', '次の段階へ！');
      ui.result.replaceChildren(h('div', { class: 'report' }, extra || '',
        h('h4', null, ok ? '✅ ' + L('過關', 'Passed', '合格') : '🔁 ' + L('再練一次', 'Try again', 'もう一度'), ' ', dots(s.stage)),
        h('p', null, ok ? next : L('沒關係，退回上一關多練幾次。先慢速聽，再一個音一個音找。', 'No problem – back one step. Listen slowly, then find it note by note.', '大丈夫、1 段階戻ります。ゆっくり聴いて 1 音ずつ探そう。')),
        ok && step === 2 ? h('p', { class: 'muted' }, L('小技巧：開「輔助即興」或「曲目練習」，在 ii–V 的地方故意用這句——用出來會被認出來。', 'Tip: open Assisted improv or Tune practice and use this lick on a ii–V on purpose – it gets recognised.', 'コツ：「アシスト・アドリブ」や「曲の練習」の ii–V でわざと使ってみよう。使うと認識されます。')) : ''));
    }

    const off = inst.onPress((midi, { pos, time }) => {
      if (phase === 'band' && tr && bk) { inNotes.push({ beat: (tr.elapsed(time) - bk.startT) / bk.spb, midi }); return; }
      if (phase !== 'play') return;
      const t = seq[idx];
      const ok = o.octave ? midi === t.midi : mod(midi) === mod(t.midi);
      if (ok) {
        inst.flash(midi, 'ok', pos);
        idx++;
        if (idx >= seq.length) { const pass = mistakes <= (step === 0 ? 4 : 2); finish(pass, h('p', null, mistakes ? L(`錯了 ${mistakes} 次`, `${mistakes} mistake(s)`, `ミス ${mistakes} 回`) : L('一次全對！', 'Perfect!', 'ノーミス！'))); }
        else { marks(); if (step === 0) inst.scrollTo(seq[idx].midi, shape[idx]); }
      } else {
        mistakes++;
        inst.flash(midi, 'bad', pos);
        if (o.octave && mod(midi) === mod(t.midi)) toast(L('音名對了，但八度不同', 'Right note, wrong octave', '音名は正しいが、オクターブが違います'));
        if (mistakes === 3 && step > 0) { inst.mark('q', [...seq.slice(0, idx).map((n, i) => ({ ...at(i), cls: 'seq', label: String(i + 1) })), { ...at(idx), cls: 'next', label: String(idx + 1) }]); toast(L('提示：下一個音在這裡', 'Hint: the next note is here', 'ヒント：次の音はここ')); }
      }
    });

    list();
    return () => { stop(); off(); inst.clear(); };
  },
};
