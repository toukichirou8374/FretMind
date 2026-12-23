// 設定與練習紀錄（localStorage）
const SKEY = 'fretmind.settings.v1';
const DKEY = 'fretmind.stats.v1';

const defaults = () => ({
  lang: ((l) => (l.startsWith('zh') ? 'zh' : l.startsWith('ja') ? 'ja' : 'en'))((navigator.language || 'zh').toLowerCase()),
  instrument: 'guitar',
  naming: 'letter',
  fretFrom: 0,
  fretTo: 12,
  leftHanded: false,
  pianoLo: 48,
  pianoHi: 84,
  tapSound: true,
  allNames: false,
  volume: 0.8,
  tone: 'sample',
  key: 'random',
  hintLabel: 'degree',
  amp: 'off',
  ampVol: 0.8,
});

function load(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ? { ...def, ...v } : def; } catch { return def; }
}
let s = load(SKEY, defaults());
const subs = new Set();
export const settings = () => s;
export function updateSettings(patch) {
  s = { ...s, ...patch };
  localStorage.setItem(SKEY, JSON.stringify(s));
  subs.forEach((f) => f(s, patch));
}
export const onSettings = (f) => { subs.add(f); return () => subs.delete(f); };
/** 模式自己的選項（記住上次的選擇） */
export function modeOpts(id, def) {
  const all = s.modeOpts || {};
  const cur = { ...def, ...(all[id] || {}) };
  return new Proxy(cur, {
    set(t, k, v) {
      t[k] = v;
      const mo = { ...(s.modeOpts || {}), [id]: { ...t } };
      s = { ...s, modeOpts: mo };
      localStorage.setItem(SKEY, JSON.stringify(s));
      return true;
    },
  });
}

// ---------- 紀錄 ----------
let d = load(DKEY, { modes: {}, days: {}, dayModes: {} });
const save = () => localStorage.setItem(DKEY, JSON.stringify(d));
export const todayKey = (date = new Date()) => {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, '0'), dd = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};
function touch(mode, amount = 1) {
  const k = todayKey();
  d.days[k] = (d.days[k] || 0) + amount;
  d.dayModes[k] = d.dayModes[k] || {};
  d.dayModes[k][mode] = (d.dayModes[k][mode] || 0) + amount;
  const keys = Object.keys(d.dayModes).sort();
  while (keys.length > 60) delete d.dayModes[keys.shift()];
}
const M = (id) => (d.modes[id] = d.modes[id] || { n: 0, ok: 0, best: 0, sessions: [] });
/** 記錄一次作答 */
export function recordHit(mode, ok) {
  const m = M(mode);
  m.n++; if (ok) m.ok++;
  touch(mode);
  save();
}
/** 記錄一次完整練習（分數 0–100） */
export function recordSession(mode, score, meta = {}) {
  const m = M(mode);
  m.sessions.push({ d: Date.now(), score: Math.round(score), ...meta });
  if (m.sessions.length > 60) m.sessions.shift();
  m.best = Math.max(m.best || 0, Math.round(score));
  touch(mode);
  save();
}
export const modeStats = (id) => d.modes[id] || { n: 0, ok: 0, best: 0, sessions: [] };
export const allStats = () => d;
export const todayModeCount = (mode) => (d.dayModes[todayKey()] || {})[mode] || 0;
export function streak() {
  let n = 0;
  const date = new Date();
  if (!d.days[todayKey(date)]) date.setDate(date.getDate() - 1);
  while (d.days[todayKey(date)]) { n++; date.setDate(date.getDate() - 1); }
  return n;
}
export function activeDays(last = 28) {
  const out = [];
  const date = new Date();
  for (let i = 0; i < last; i++) { out.unshift({ k: todayKey(date), v: d.days[todayKey(date)] || 0 }); date.setDate(date.getDate() - 1); }
  return out;
}
export function exportAll() { return JSON.stringify({ settings: s, stats: d }, null, 1); }
export function importAll(text) {
  const o = JSON.parse(text);
  if (o.stats) { d = o.stats; save(); }
  if (o.settings) updateSettings(o.settings);
}
export function resetStats() { d = { modes: {}, days: {}, dayModes: {} }; save(); }
/** 清除指定模式的分數與正確率 */
export function resetModes(ids) { ids.forEach((id) => { delete d.modes[id]; Object.values(d.dayModes).forEach((m) => { delete m[id]; }); }); save(); }
/** 清除連續天數與日曆 */
export function resetDays() { d.days = {}; d.dayModes = {}; save(); }
/** 各模式的選項恢復預設 */
export function resetModeOpts() { const { modeOpts: _, ...rest } = s; s = rest; localStorage.setItem(SKEY, JSON.stringify(s)); }
export const statModeIds = () => Object.keys(d.modes);
