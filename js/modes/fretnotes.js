import { h, L, shell, chips, btn, field } from '../ui.js';
import { mod, rand, pcName, pcBoth } from '../theory.js';
import { TUNING } from '../instrument.js';
import { modeOpts, recordSession, recordHit } from '../store.js';
import { big } from './common.js';

const ROUND = 12;

export default {
  id: 'fretnotes', icon: '🗺️', cat: 'board',
  title: () => L('指板認音', 'Fretboard notes', '指板の音名'),
  desc: () => L('限時找出音的位置、或說出位置上的音名', 'Timed: find notes, or name the marked spot', '時間内に音の位置を探す、または位置の音名を答える'),
  mount(root, { inst }) {
    const o = modeOpts('fretnotes', { sub: 'name', string: 'all' });
    const ui = shell(root, {
      intro: L('每回合 12 題，計時計分。目標：不用想就知道每個位置的音名。', '12 questions per round, timed. Goal: know every spot without thinking.', '1 ラウンド 12 問、タイムを計測。目標：考えずにすべての位置の音名がわかること。'),
      options: [
        field(L('題型', 'Type', '出題形式'), chips([{ v: 'name', label: L('這是什麼音？', 'Name the spot', 'この音は？') }, { v: 'find', label: L('找出位置', 'Find the note', '位置を探す') }], o.sub, (v) => { o.sub = v; start(); })),
        inst.type === 'guitar' ? field(L('弦', 'String', '弦'), chips([{ v: 'all', label: L('全部', 'All', 'すべて') }, ...[6, 5, 4, 3, 2, 1].map((n) => ({ v: String(n), label: String(n) }))], o.string, (v) => { o.string = v; start(); })) : null,
      ].filter(Boolean),
    });
    let qn, ok, t0, times, cur, found, qStart, active;
    const strings = () => (inst.type !== 'guitar' || o.string === 'all' ? [0, 1, 2, 3, 4, 5] : [6 - +o.string]);
    function start() {
      qn = 0; ok = 0; times = []; active = true;
      ui.result.replaceChildren();
      t0 = performance.now();
      ask();
    }
    function ask() {
      if (qn >= ROUND) return end();
      qn++;
      qStart = performance.now();
      const s = inst.get();
      if (inst.type === 'guitar') {
        const st = strings()[rand(strings().length)];
        const f = s.fretFrom + rand(s.fretTo - s.fretFrom + 1);
        cur = { pos: { s: st, f }, midi: TUNING[st] + f };
      } else {
        const r = inst.range();
        const m = r.lo + rand(r.hi - r.lo + 1);
        cur = { midi: m, pos: { midi: m } };
      }
      found = new Map();
      draw();
    }
    function draw() {
      ui.info.replaceChildren(h('div', { class: 'scorebar' }, h('span', null, `${qn}/${ROUND}`), h('span', null, `✔ ${ok}`), h('span', null, `⏱ ${((performance.now() - t0) / 1000).toFixed(0)}s`)));
      inst.clear('q');
      if (o.sub === 'name') {
        ui.stage.replaceChildren(big('?', 'chord-name'), h('div', { class: 'answer-grid notes' }, Array.from({ length: 12 }, (_, pc) => h('button', { class: 'ans', onclick: () => answerName(pc) }, pcBoth(pc)))));
        inst.mark('q', [{ pos: cur.pos, cls: 'target', label: '?' }]);
        inst.scrollTo(cur.midi);
      } else {
        const need = inst.type === 'guitar' ? strings().length : 1;
        ui.stage.replaceChildren(big(pcBoth(cur.midi), 'chord-name'), h('div', { class: 'hint-text' }, inst.type === 'guitar' ? L(`在每一條${strings().length > 1 ? '' : '指定的'}弦上各找一個（${found.size}/${need}）`, `Find it on ${strings().length > 1 ? 'every' : 'the chosen'} string (${found.size}/${need})`, `${strings().length > 1 ? 'すべての' : '指定の'}弦で 1 つずつ見つける（${found.size}/${need}）`) : L('在鍵盤上找到它', 'Find it on the keyboard', '鍵盤で見つけよう')));
        inst.mark('q', [...found.values()].map((pos) => ({ pos, cls: 'ct' })));
      }
    }
    function score(isOk) {
      times.push((performance.now() - qStart) / 1000);
      if (isOk) ok++;
      recordHit('fretnotes', isOk);
    }
    function answerName(pc) {
      if (!active || o.sub !== 'name') return;
      const isOk = pc === mod(cur.midi);
      score(isOk);
      inst.mark('q', [{ pos: cur.pos, cls: isOk ? 'ct' : 'bad-mk', label: pcName(cur.midi) }]);
      setTimeout(ask, isOk ? 350 : 1100);
    }
    const off = inst.onPress((midi, { pos }) => {
      if (pos && pos.guess && cur && mod(midi) === mod(cur.midi)) { // 麥克風輸入不知道是哪條弦：挑一條還沒找到的
        const alt = (pos.alts || []).find((p) => strings().includes(p.s) && !found.has(p.s));
        if (alt) pos = alt;
      }
      if (!active || o.sub !== 'find') return;
      if (mod(midi) !== mod(cur.midi) || (inst.type === 'guitar' && !strings().includes(pos.s))) { inst.flash(midi, 'bad', pos); cur.miss = true; return; }
      inst.flash(midi, 'ok', pos);
      if (inst.type === 'guitar') {
        found.set(pos.s, pos);
        draw();
        if (found.size >= strings().length) { score(!cur.miss); setTimeout(ask, 300); }
      } else { score(!cur.miss); setTimeout(ask, 250); }
    });
    function end() {
      active = false;
      const total = (performance.now() - t0) / 1000;
      const avg = times.reduce((a, b) => a + b, 0) / Math.max(1, times.length);
      const perNote = o.sub === 'find' && inst.type === 'guitar' ? avg / strings().length : avg;
      const speed = Math.max(0, Math.min(1, (6 - perNote) / 4.5));
      const sc = Math.round((ok / ROUND) * 70 + speed * 30 * (ok / ROUND));
      recordSession('fretnotes', sc, { sub: o.sub });
      inst.clear('q');
      ui.stage.replaceChildren(big(`${sc}`, 'score-big'));
      ui.result.replaceChildren(h('p', null, L(`答對 ${ok}/${ROUND}・總時間 ${total.toFixed(1)} 秒・平均 ${avg.toFixed(1)} 秒/題`, `${ok}/${ROUND} correct · ${total.toFixed(1)}s total · ${avg.toFixed(1)}s each`, `${ROUND} 問中 ${ok} 問正解・合計 ${total.toFixed(1)} 秒・平均 ${avg.toFixed(1)} 秒/問`)),
        h('p', { class: 'muted' }, perNote > 3 ? L('目標：每個音 2 秒內。先從單一弦練起，再擴大到全部。', 'Goal: under 2s per note. Start with one string, then expand.', '目標：1 音 2 秒以内。まず 1 本の弦から始めて、全弦へ広げましょう。') : L('反應很快！試試縮小指板範圍以外的把位，或換成「找出位置」。', 'Fast! Try other positions or switch the question type.', '反応が速い！他のポジションで試すか、出題形式を「位置を探す」に変えましょう。')));
    }
    ui.actions.append(btn('🔄 ' + L('重新開始', 'Restart', 'もう一度'), start, 'primary'));
    const tick = setInterval(() => { if (active) ui.info.querySelector('.scorebar span:last-child') && (ui.info.querySelector('.scorebar span:last-child').textContent = `⏱ ${((performance.now() - t0) / 1000).toFixed(0)}s`); }, 1000);
    start();
    return () => { off(); clearInterval(tick); inst.clear(); };
  },
};
