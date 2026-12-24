// 🤖 AI 對答（trading fours）：你彈幾小節，AI 接著回幾小節。
// AI 用 Google Magenta 的 Improv RNN，在使用者自己的瀏覽器裡執行（不連任何 API）。
import { h, L, shell, chips, btn, field, select } from '../ui.js';
import * as audio from '../audio.js';
import { buildTimeline, PROGRESSIONS, keyName, FLAT_KEYS } from '../theory.js';
import { buildBacking, swingPos } from '../backing.js';
import { renderStaff } from '../notation.js';
import { modeOpts } from '../store.js';
import { pickKey, keyOptions, progOptions, phraseRange } from './common.js';
import { tempoField } from './improv.js';
import { shapeFor } from './phrase.js';

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const QS = { maj: 'M', min: 'm', maj7: 'maj7', 6: '6', m7: 'm7', m6: 'm6', mMaj7: 'mMaj7', 7: '7', '7sus4': '7sus4', '7b9': '7b9', '7alt': '7#9', m7b5: 'm7b5', dim7: 'dim7' };
const chordSym = (s) => NAMES[s.root] + (QS[s.q] ?? '7');

let model = null, loading = null;
const loadScript = (src) => new Promise((ok, fail) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => fail(new Error(src)); document.head.append(e); });
function loadAI() {
  if (model) return Promise.resolve(model);
  if (!loading) {
    loading = (async () => {
      if (!self.tf) await loadScript('vendor/magenta/tf.min.js');
      if (!self.music_rnn) await loadScript('vendor/magenta/music_rnn.js');
      const m = new self.music_rnn.MusicRNN('models/improv_rnn');
      await m.initialize();
      // 暖機：第一次運算比較慢，先跑一次
      await m.continueSequence({ notes: [{ pitch: 60, quantizedStartStep: 0, quantizedEndStep: 2 }], quantizationInfo: { stepsPerQuarter: 4 }, totalQuantizedSteps: 4 }, 16, 1, ['C7']);
      model = m;
      return m;
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

export default {
  id: 'aijam', icon: '🤖', cat: 'improv',
  title: () => L('AI 對答（交換四小節）', 'AI trading fours', 'AI と掛け合い（4 バース）'),
  desc: () => L('你彈幾小節，AI 聽完接著回幾小節，像跟樂手輪流 solo', 'You play a few bars, the AI answers – like trading solos with a bandmate', '数小節弾くと AI が答える。メンバーとソロを回すように'),
  mount(root, { inst }) {
    const o = modeOpts('aijam', { prog: '251', key: 'random', tempo: 100, trade: 4, temp: 1, choruses: 2 });
    const ui = shell(root, {
      intro: L('爵士樂手常「交換四小節」：你 solo 4 小節，下一個人接 4 小節。這裡由 AI 接你的句子——它會聽你剛彈的東西，順著和弦回一句。AI 在你的手機上運算，不會上傳任何東西；第一次使用要下載約 6.6 MB。',
        'Jazz players “trade fours”: you solo 4 bars, the next player takes 4. Here the AI answers you – it listens to what you just played and replies over the changes. The AI runs on your phone and uploads nothing; the first use downloads about 6.6 MB.',
        'ジャズでは「4 バース」でソロを回します。あなたが 4 小節、次の人が 4 小節。ここでは AI があなたのフレーズを聴いて、コードに沿って答えます。AI はスマホ内で動き、何も送信しません。初回のみ約 6.6 MB をダウンロードします。'),
      options: [
        field(L('和弦進行', 'Progression', 'コード進行'), select(progOptions(), o.prog, (v) => { o.prog = v; })),
        field(L('調', 'Key', 'キー'), select(keyOptions(), o.key, (v) => { o.key = v; })),
        tempoField(o, 60, 180),
        field(L('每人幾小節', 'Bars each', '1 人何小節'), chips([{ v: 2, label: L('2 小節', '2 bars', '2 小節') }, { v: 4, label: L('4 小節', '4 bars', '4 小節') }], o.trade, (v) => { o.trade = v; })),
        field(L('AI 的個性', 'AI style', 'AI の性格'), chips([{ v: 0.8, label: L('穩健', 'Safe', '堅実') }, { v: 1, label: L('平衡', 'Balanced', 'バランス') }, { v: 1.25, label: L('大膽', 'Adventurous', '大胆') }], o.temp, (v) => { o.temp = v; })),
        field(L('次數 (chorus)', 'Choruses', '回数（コーラス）'), chips([1, 2, 3, 4].map((v) => ({ v, label: String(v) })), o.choruses, (v) => { o.choruses = v; })),
      ],
    });
    let tr = null, bk, tl, key, notes = [], ai = [], playing = false, secB = 16;
    const stop = () => { if (tr) tr.stop(); tr = null; playing = false; };
    const status = (txt, cls = '') => ui.stage.querySelector('.cr-status')?.replaceWith(h('div', { class: 'cr-status ' + cls }, txt));
    const segAt = (b) => bk.segments.find((s) => b >= s.gStart && b < s.gStart + s.beats) || bk.segments[bk.segments.length - 1];
    const straight = (b) => { const f = b - Math.floor(b), s = bk.sw; if (s < 0.51) return b; return Math.floor(b) + (f < s ? (f * 0.5) / s : 0.5 + ((f - s) * 0.5) / (1 - s)); };

    function idle() {
      ui.info.replaceChildren(h('div', { class: 'ctx' }, L('按「開始」：預備一小節後由你先彈，接著輪到 AI。', 'Press Start: after a bar of count-in you go first, then the AI.', '「スタート」：1 小節のカウントの後、あなたが先に弾き、次に AI。')));
      ui.stage.replaceChildren(h('div', { class: 'cr-status' }, '🤖'), h('div', { class: 'staff-box' }));
    }

    async function start() {
      stop();
      audio.unlock();
      ui.result.replaceChildren();
      ui.stage.replaceChildren(h('div', { class: 'cr-status' }, model ? '…' : L('⏳ 載入 AI 中（第一次約 6.6 MB）…', '⏳ Loading the AI (first time ≈ 6.6 MB)…', '⏳ AI を読み込み中（初回 約 6.6 MB）…')), h('div', { class: 'staff-box' }));
      try { await loadAI(); } catch {
        status(L('AI 載入失敗：第一次使用需要連上網路。', 'Couldn’t load the AI – the first use needs an internet connection.', 'AI を読み込めませんでした。初回はネット接続が必要です。'), 'bad');
        return;
      }
      key = o.key === 'random' ? pickKey() : +o.key;
      const prog = PROGRESSIONS.find((p) => p.id === o.prog) || PROGRESSIONS[0];
      tl = buildTimeline(prog, key);
      bk = buildBacking(tl, { tempo: o.tempo, style: 'swing', countIn: 1, choruses: o.choruses });
      secB = o.trade * 4;
      const nSec = Math.ceil(bk.totalBeats / secB);
      const ev = bk.events.slice();
      for (let s = 0; s < nSec; s++) {
        const you = s % 2 === 0;
        ev.push({ t: bk.startT + s * secB * bk.spb, ui: () => status(you ? L('🎸 換你！', '🎸 Your turn!', '🎸 あなたの番！') : L('🤖 AI 回答中…注意聽、看指板', '🤖 AI answering – listen and watch the board', '🤖 AI の番…聴いて指板を見よう'), you ? 'you' : 'listen') });
        // 你的段落結束前一拍半開始想（手機上運算要一點時間）
        if (you && s + 1 < nSec) ev.push({ t: bk.startT + ((s + 1) * secB - 1.5) * bk.spb, fn: () => answer(s + 1) });
        if (!you) ev.push({ t: bk.startT + (s + 1) * secB * bk.spb, ui: () => showAI(s) });
      }
      bk.segments.forEach((sg) => ev.push({ t: sg.t0, ui: () => drawCtx(sg) }));
      notes = []; ai = [];
      tr = new audio.Transport();
      tr.onEnd = end;
      playing = true;
      drawCtx(bk.segments[0]);
      tr.start(ev);
    }
    function drawCtx(sg) {
      ui.info.replaceChildren(h('div', { class: 'ctx' }, h('b', null, `${L('調', 'Key', 'キー')} ${keyName(key, tl.minor)}`), ' · ', h('b', { class: 'now-chord' }, sg.sym)));
    }

    async function answer(sec) {
      const t = tr;
      const from = (sec - 1) * secB, to = sec * secB;
      const mine = notes.filter((n) => n.beat >= from - 0.3 && n.beat < to).sort((a, b) => a.beat - b.beat);
      const inSteps = secB * 4, outSteps = secB * 4;
      const fit = (p, lo, hi) => { while (p < lo) p += 12; while (p > hi) p -= 12; return p; };
      const seqNotes = [];
      mine.forEach((n) => {
        const st = Math.max(0, Math.min(inSteps - 1, Math.round(straight(n.beat - from) * 4)));
        if (seqNotes.length && seqNotes[seqNotes.length - 1].quantizedStartStep === st) return;
        seqNotes.push({ pitch: fit(n.midi, 48, 83), quantizedStartStep: st, quantizedEndStep: st + 2 });
      });
      seqNotes.forEach((n, i) => { const nx = seqNotes[i + 1]; n.quantizedEndStep = Math.max(n.quantizedStartStep + 1, Math.min(nx ? nx.quantizedStartStep : inSteps, n.quantizedStartStep + 4)); });
      if (!seqNotes.length) { const c = segAt(from); seqNotes.push({ pitch: fit(60 + c.root, 55, 70), quantizedStartStep: 0, quantizedEndStep: 4 }); }
      const chords = [];
      for (let b = from; b < to + secB; b++) chords.push(chordSym(segAt(Math.min(b, bk.totalBeats - 1))));
      let out;
      try { out = await model.continueSequence({ notes: seqNotes, quantizationInfo: { stepsPerQuarter: 4 }, totalQuantizedSteps: inSteps }, outSteps, o.temp, chords); } catch { return; }
      if (tr !== t || !playing) return;
      const [lo, hi] = phraseRange(inst);
      const list = out.notes.filter((n) => n.quantizedStartStep < outSteps).map((n) => ({ beat: to + n.quantizedStartStep / 4, midi: fit(n.pitch, lo, hi), dur: Math.max(0.25, (n.quantizedEndStep - n.quantizedStartStep) / 4) }))
        .filter((n) => n.beat < bk.totalBeats);
      ai.push({ sec, notes: list });
      const shape = shapeFor(inst, list.map((n) => n.midi));
      const now = tr.elapsed();
      tr.add(list.map((n, i) => ({ t: bk.startT + swingPos(n.beat, bk.sw) * bk.spb, fn: (at, bus) => audio.playNote(n.midi, { time: at, dur: Math.max(0.2, n.dur * bk.spb * 0.95), voice: inst.voice, vel: 0.95, dest: bus }), ui: () => { const p = shape[i]?.s != null ? shape[i] : undefined; inst.flash(n.midi, 'ok', p); inst.scrollTo(n.midi, p); } }))
        .filter((e) => e.t > now + 0.25));
    }

    /** AI 的段落結束：顯示它剛才彈的譜（八分音符） */
    function showAI(sec) {
      const a = ai.find((x) => x.sec === sec);
      const box = ui.stage.querySelector('.staff-box');
      if (!a || !box) return;
      const from = sec * secB, slots = new Array(secB * 2).fill(null);
      a.notes.forEach((n) => { const k = Math.round((n.beat - from) * 2); if (k >= 0 && k < slots.length && slots[k] == null) slots[k] = n.midi; });
      const seq = [];
      for (let bar = 0; bar < secB / 4; bar++) {
        let i = bar * 8;
        while (i < bar * 8 + 8) {
          let j = i + 1;
          while (j < bar * 8 + 8 && slots[j] == null) j++;
          if (slots[i] == null) seq.push({ midi: null, dur: (j - i) / 2 });
          else seq.push({ midi: slots[i], dur: Math.min(j - i, 4) / 2 }, ...(j - i > 4 ? [{ midi: null, dur: (j - i - 4) / 2 }] : []));
          i = j;
        }
      }
      box.replaceChildren(h('p', { class: 'muted' }, L('🤖 AI 剛才彈的（下一輪試著借用它的節奏或動機）', '🤖 What the AI just played (try borrowing its rhythm or motif next turn)', '🤖 AI がいま弾いたもの（次はそのリズムや動機を借りてみよう）')));
      box.style.display = 'block';
      const host = h('div');
      box.append(host);
      renderStaff(host, seq, { flat: FLAT_KEYS.has(key), guitar: inst.type === 'guitar' });
    }

    const off = inst.onPress((midi, { time, pos }) => {
      if (!playing || !tr) return;
      notes.push({ beat: (tr.elapsed(time) - bk.startT) / bk.spb, midi, pos });
    });

    function replay() {
      stop();
      audio.unlock();
      const b2 = buildBacking(tl, { tempo: o.tempo, style: 'swing', countIn: 1, choruses: o.choruses });
      const ev = b2.events.slice();
      const all = [...notes.map((n) => ({ ...n, dur: 0.5 })), ...ai.flatMap((x) => x.notes.map((n) => ({ ...n, beat: swingPos(n.beat, b2.sw) })))];
      all.sort((a, b) => a.beat - b.beat);
      const sh = shapeFor(inst, all.map((n) => n.midi));
      all.forEach((n, i) => { const p = n.pos ?? (sh[i]?.s != null ? sh[i] : undefined); ev.push({ t: b2.startT + n.beat * b2.spb, fn: (at, bus) => audio.playNote(n.midi, { time: at, dur: Math.max(0.2, n.dur * b2.spb * 0.95), voice: inst.voice, vel: 0.95, dest: bus }), ui: () => { inst.flash(n.midi, 'ok', p); inst.scrollTo(n.midi, p); } }); });
      tr = new audio.Transport();
      tr.start(ev);
    }

    function end() {
      playing = false;
      tr = null;
      status('🏁');
      const yours = notes.length, theirs = ai.reduce((s, x) => s + x.notes.length, 0);
      ui.result.replaceChildren(h('div', { class: 'report' },
        h('h4', null, L('對答結束', 'Session over', 'セッション終了')),
        h('p', null, L(`你彈了 ${yours} 個音，AI 彈了 ${theirs} 個音。`, `You played ${yours} notes, the AI ${theirs}.`, `あなたは ${yours} 音、AI は ${theirs} 音を弾きました。`)),
        h('ul', null,
          h('li', null, L('真正的對答不是各彈各的：試著接住對方最後一個音，或模仿它的節奏再變化。', 'Real trading isn’t taking turns at random: pick up the other player’s last note, or echo their rhythm and vary it.', '本当の掛け合いは交互に弾くだけではありません。相手の最後の音を受け取ったり、リズムを真似して変化させましょう。'),
          h('li', null, L('AI 是用大量旋律訓練的模型，不一定每句都很爵士，把它當成一起 jam 的夥伴，不是標準答案。', 'The AI was trained on many melodies – not every line is perfect jazz. Treat it as a jam partner, not the answer key.', 'AI はたくさんのメロディで学習したモデルで、毎回ジャズらしいとは限りません。正解ではなくジャム仲間として。')))),
        h('div', { class: 'actions' }, btn('🔁 ' + L('回放整段對答', 'Replay the whole session', 'セッション全体を再生'), replay))));
    }

    ui.actions.append(btn('▶ ' + L('開始', 'Start', 'スタート'), start, 'primary'), btn('■ ' + L('停止', 'Stop', 'ストップ'), () => { const was = playing; stop(); if (was) end(); }));
    idle();
    loadAI().catch(() => {}); // 進入模式就先在背景載入
    return () => { stop(); off(); inst.clear(); };
  },
};
