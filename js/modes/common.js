import * as audio from '../audio.js';
import { swingPos } from '../backing.js';
import { mod, rand, voiceChord, keyName, PROGRESSIONS, POOLS, roman, chordSym } from '../theory.js';
import { h, L, chips } from '../ui.js';
import { settings } from '../store.js';

export const pickKey = () => (settings().key === 'random' ? rand(12) : +settings().key);

/** 樂句的合適音域 */
export function phraseRange(inst) {
  const r = inst.range();
  let lo, hi;
  if (inst.type === 'guitar') { lo = Math.max(r.lo + 2, 47); hi = Math.min(r.hi - 1, 76); }
  else { lo = Math.max(r.lo, 55); hi = Math.min(r.hi, 81); }
  if (hi - lo < 12) { lo = r.lo; hi = r.hi; }
  return [lo, hi];
}

/** 播放一段樂句（可附和弦伴奏）。回傳 Transport */
export function playPhrase(q, { tempo = 90, voice = 'piano', comp = true, swing = true, onNote } = {}) {
  const tr = new audio.Transport();
  const spb = 60 / tempo, sw = swing ? 0.62 : 0.5;
  const ev = [];
  if (comp) {
    let prev = null;
    for (const c of q.chords) {
      const v = voiceChord(c.root, c.q, prev, 48, 68);
      prev = v;
      const b = 36 + mod(c.root - 36);
      ev.push({ t: c.start * spb, fn: (at, bus) => {
        audio.playChord(v, { time: at, dur: c.beats * spb, vel: 0.38, voice: 'ep', dest: bus });
        audio.playNote(b, { time: at, dur: c.beats * spb * 0.9, vel: 0.7, voice: 'bass', dest: bus });
      } });
    }
  }
  let k = 0;
  q.notes.forEach((n) => {
    if (n.midi == null) return;
    const idx = k++;
    ev.push({ t: swingPos(n.beat, sw) * spb, fn: (at, bus) => audio.playNote(n.midi, { time: at, dur: Math.max(0.25, n.dur * spb * 0.95), vel: 0.95, voice, dest: bus }), ui: onNote ? () => onNote(idx) : null });
  });
  ev.push({ t: q.beats * spb });
  tr.start(ev);
  return tr;
}

export const levelChips = (value, onChange, max = 5) =>
  chips(Array.from({ length: max }, (_, i) => ({ v: i + 1, label: `Lv${i + 1}` })), value, onChange);

export const keyOptions = () => [{ v: 'random', label: L('隨機', 'Random', 'ランダム') }, ...Array.from({ length: 12 }, (_, k) => ({ v: String(k), label: keyName(k) }))];
export const progOptions = () => PROGRESSIONS.map((p) => ({ v: p.id, label: L(p.zh, p.en, p.ja) }));

/** 和弦答案按鈕（羅馬數字 + 和弦名） */
export function chordLabel(rel, q, key, mode = 'both') {
  const r = roman(rel, q), s = chordSym(mod(key + rel), q, key);
  if (mode === 'roman') return h('span', null, h('b', null, r));
  if (mode === 'name') return h('span', null, h('b', null, s));
  return h('span', null, h('b', null, r), h('small', null, s));
}
export function chordButtons(level, key, mode, onPick) {
  return h('div', { class: 'answer-grid chords' }, POOLS[level].map(([rel, q]) =>
    h('button', { class: 'ans', 'data-k': rel + q, onclick: (e) => onPick(rel, q, e.currentTarget) }, chordLabel(rel, q, key, mode))));
}
export const labelChips = (value, onChange) => chips([{ v: 'both', label: L('級數+和弦名', 'Both', '度数＋コード名') }, { v: 'roman', label: L('只有級數', 'Roman only', '度数のみ') }, { v: 'name', label: L('只有和弦名', 'Names only', 'コード名のみ') }], value, onChange);

/** 進度點 */
export function dots(n, done) {
  return h('div', { class: 'dots' }, Array.from({ length: n }, (_, i) => h('span', { class: 'dot' + (i < done ? ' on' : '') })));
}
export const big = (text, cls = '') => h('div', { class: 'big ' + cls }, text);
