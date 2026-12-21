import { h, L, shell, chips, toggle, btn, field } from '../ui.js';
import * as audio from '../audio.js';
import { mod, keyName, FLAT_KEYS } from '../theory.js';
import { genPhrase } from '../phrases.js';
import { buildBacking, swingPos } from '../backing.js';
import { renderStaff } from '../notation.js';
import { modeOpts, recordSession, recordHit } from '../store.js';
import { pickKey, phraseRange, levelChips, big } from './common.js';
import { tempoField } from './improv.js';

function lcs(a, b, eq) {
  const n = a.length, m = b.length, dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) dp[i][j] = eq(a[i - 1], b[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  const pairs = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (eq(a[i - 1], b[j - 1]) && dp[i][j] === dp[i - 1][j - 1] + 1) { pairs.unshift([i - 1, j - 1]); i--; j--; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--;
  }
  return pairs;
}

export default {
  id: 'callresp', icon: '💬', cat: 'improv',
  title: () => L('Call & Response 對答', 'Call & Response', 'コール＆レスポンス'),
  desc: () => L('樂團不停：電腦彈 2 小節，你在接下來 2 小節模仿', 'Band keeps going: computer plays 2 bars, you answer in the next 2', 'バンドは止まらない：コンピューターが 2 小節弾き、次の 2 小節であなたが真似する'),
  mount(root, { inst }) {
    const o = modeOpts('callresp', { level: 2, tempo: 90, rounds: 6, exact: false, staff: true });
    const ui = shell(root, {
      intro: L('像在 jam session 跟樂手對話：聽 2 小節，下一個 2 小節「在拍子上」彈回來。音高和節奏都會評分。', 'Like trading in a jam: listen for 2 bars, then play it back in time during the next 2. Pitch and rhythm are scored.', 'ジャムセッションの掛け合いのように：2 小節聴いて、次の 2 小節で「拍に合わせて」弾き返します。音程とリズムの両方を採点します。'),
      options: [
        field(L('難度', 'Level', 'レベル'), levelChips(o.level, (v) => { o.level = v; })),
        tempoField(o, 50, 180),
        field(L('回合數', 'Rounds', 'ラウンド数'), chips([4, 6, 8, 12].map((v) => ({ v, label: String(v) })), o.rounds, (v) => { o.rounds = v; })),
        toggle(L('要求正確八度', 'Exact octave', 'オクターブも正確に'), o.exact, (v) => { o.exact = v; }),
        toggle(L('每回合後顯示譜', 'Show notation after each round', '各ラウンド後に譜面を表示'), o.staff, (v) => { o.staff = v; }),
      ],
    });
    let tr, bk, rounds = [], resp = [], playing = false, key;
    const stop = () => { if (tr) tr.stop(); tr = null; playing = false; };
    const status = (txt, cls = '') => { ui.stage.querySelector('.cr-status')?.replaceWith(h('div', { class: 'cr-status ' + cls }, txt)); };
    function idle() {
      ui.info.replaceChildren(h('div', { class: 'ctx' }, L('按「開始」，樂團會一直演奏直到所有回合結束。', 'Press Start – the band plays until all rounds are done.', '「スタート」を押すと、全ラウンドが終わるまでバンドが演奏し続けます。')));
      ui.stage.replaceChildren(h('div', { class: 'cr-status' }, '💬'), h('div', { class: 'cr-rounds' }), h('div', { class: 'staff-box' }));
    }
    function drawRounds() {
      const box = ui.stage.querySelector('.cr-rounds');
      box.replaceChildren(...rounds.map((r, i) => h('span', { class: 'cr-chip' + (r.score == null ? '' : r.score >= 80 ? ' ok' : r.score >= 50 ? ' mid' : ' bad') }, r.score == null ? i + 1 : r.score)));
    }
    function start() {
      stop();
      audio.unlock();
      key = pickKey();
      const [lo, hi] = phraseRange(inst);
      rounds = [];
      const chords = [];
      for (let r = 0; r < o.rounds; r++) {
        const p = genPhrase(o.level, { key, lo, hi, bars: 2 });
        rounds.push({ p, score: null });
        for (const half of [0, 8]) p.chords.forEach((c) => chords.push({ ...c, start: r * 16 + half + c.start, bar: Math.floor((r * 16 + half + c.start) / 4) }));
      }
      const tl = { chords, beats: o.rounds * 16, bars: o.rounds * 4 };
      bk = buildBacking(tl, { tempo: o.tempo, style: 'swing', countIn: 1, comp: true });
      const ev = bk.events.slice();
      const spb = bk.spb, sw = bk.sw;
      rounds.forEach((r, i) => {
        const base = bk.startT + i * 16 * spb;
        r.p.notes.forEach((n) => { if (n.midi != null) ev.push({ t: base + swingPos(n.beat, sw) * spb, fn: (at, bus) => audio.playNote(n.midi, { time: at, dur: Math.max(0.2, n.dur * spb * 0.95), vel: 1, voice: inst.voice, dest: bus }) }); });
        ev.push({ t: base, ui: () => { status(L(`🎧 第 ${i + 1} 回合：聽`, `🎧 Round ${i + 1}: listen`, `🎧 ラウンド ${i + 1}：聴く`), 'listen'); } });
        ev.push({ t: base + 8 * spb, ui: () => status(L('🎸 換你！', '🎸 Your turn!', '🎸 あなたの番！'), 'you') });
        ev.push({ t: base + 16 * spb + 0.25 * spb, ui: () => judge(i) });
      });
      resp = [];
      tr = new audio.Transport();
      tr.onEnd = end;
      playing = true;
      ui.info.replaceChildren(h('div', { class: 'ctx' }, h('b', null, `${L('調', 'Key', 'キー')} ${keyName(key)}`), ` · ${rounds[0].p.chords.map((c) => c.sym).join(' → ')}`));
      ui.stage.replaceChildren(h('div', { class: 'cr-status' }, L('預備…', 'Count-in…', 'カウント…')), h('div', { class: 'cr-rounds' }), h('div', { class: 'staff-box' }));
      ui.result.replaceChildren();
      drawRounds();
      tr.start(ev);
    }
    const off = inst.onPress((midi, { time }) => {
      if (!playing || !tr) return;
      resp.push({ beat: (tr.elapsed(time) - bk.startT) / bk.spb, midi });
    });
    function judge(i) {
      const r = rounds[i];
      const from = i * 16 + 8 - 0.4, to = i * 16 + 16 + 0.25;
      const mine = resp.filter((n) => n.beat >= from && n.beat < to);
      const call = r.p.notes.filter((n) => n.midi != null);
      const eq = (a, b) => (o.exact ? a.midi === b.midi : mod(a.midi) === mod(b.midi));
      const pairs = lcs(call, mine, eq);
      const pitch = pairs.length / Math.max(call.length, mine.length, 1);
      const diffs = pairs.map(([a, b]) => Math.abs((mine[b].beat - (i * 16 + 8)) - swingPos(call[a].beat, bk.sw)));
      const rhythm = diffs.length ? Math.max(0, 1 - diffs.reduce((x, y) => x + y, 0) / diffs.length / 0.75) : 0;
      r.score = Math.round(100 * (0.7 * pitch + 0.3 * rhythm));
      r.pitch = pitch; r.rhythm = rhythm;
      recordHit('callresp', r.score >= 80);
      drawRounds();
      if (o.staff) {
        const box = ui.stage.querySelector('.staff-box');
        const st = renderStaff(box, r.p.notes, { flat: FLAT_KEYS.has(key), guitar: inst.type === 'guitar' });
        let k = 0;
        const hit = new Set(pairs.map(([a]) => a));
        r.p.notes.forEach((n, si) => { if (n.midi != null) { st.set(si, hit.has(k) ? 'ok' : 'bad'); k++; } });
      }
    }
    function end() {
      playing = false;
      status('🏁');
      const done = rounds.filter((r) => r.score != null);
      const avg = done.length ? Math.round(done.reduce((s, r) => s + r.score, 0) / done.length) : 0;
      const p = done.reduce((s, r) => s + r.pitch, 0) / Math.max(1, done.length), rh = done.reduce((s, r) => s + r.rhythm, 0) / Math.max(1, done.length);
      recordSession('callresp', avg, { level: o.level, tempo: o.tempo });
      ui.result.replaceChildren(big(String(avg), 'score-big'),
        h('p', null, L(`音高 ${Math.round(p * 100)}%・節奏 ${Math.round(rh * 100)}%`, `Pitch ${Math.round(p * 100)}% · Rhythm ${Math.round(rh * 100)}%`, `音程 ${Math.round(p * 100)}%・リズム ${Math.round(rh * 100)}%`)),
        h('p', { class: 'muted' }, avg >= 85 ? L('太強了！升級難度或加快速度。', 'Excellent! Raise the level or tempo.', 'すばらしい！レベルかテンポを上げましょう。') : p < 0.6 ? L('音高還不穩：先用「樂句模仿」慢慢練同等級的句子。', 'Pitch is shaky: practise the same level in Phrase imitation first.', '音程がまだ不安定：まず「フレーズ模倣」で同じレベルをゆっくり練習しましょう。') : L('音對了，節奏再貼近一點：試著跟著 ride 鈸的「叮、叮-嗒」唱出來再彈。', 'Notes are right – tighten the rhythm. Sing along with the ride cymbal first.', '音は合っています。リズムをもう少しタイトに：ライドシンバルの「チン、チキ」に合わせて歌ってから弾いてみましょう。')));
    }
    ui.actions.append(btn('▶ ' + L('開始', 'Start', 'スタート'), start, 'primary'), btn('■ ' + L('停止', 'Stop', 'ストップ'), () => { stop(); end(); }));
    idle();
    return () => { stop(); off(); inst.clear(); };
  },
};
