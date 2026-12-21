// DOM 小工具與多語系
let lang = 'zh';
export const setLang = (l) => { lang = l; document.documentElement.lang = l === 'zh' ? 'zh-Hant' : l; };
export const getLang = () => lang;
/** L('中文', 'English', '日本語') */
export const L = (zh, en, ja) => (lang === 'en' ? en : lang === 'ja' ? (ja ?? en) : zh);

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value') el.value = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  append(el, kids);
  return el;
}
export function append(el, kids) {
  for (const k of [kids].flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : String(k));
  }
  return el;
}
export const clear = (el) => { el.replaceChildren(); return el; };

let toastTimer;
export function toast(msg, ms = 1800) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/** 單選籤：options [{v, label}] */
export function chips(options, value, onChange, cls = '') {
  const wrap = h('div', { class: 'chips ' + cls });
  const render = () => {
    clear(wrap);
    for (const o of options) {
      wrap.append(h('button', {
        class: 'chip' + (o.v === value ? ' on' : ''), type: 'button',
        onclick: () => { value = o.v; render(); onChange(o.v); },
      }, o.label));
    }
  };
  render();
  wrap.set = (v) => { value = v; render(); };
  return wrap;
}
export function toggle(label, value, onChange) {
  const input = h('input', { type: 'checkbox' });
  input.checked = !!value;
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'switch' }, input, h('span', { class: 'track' }), h('span', null, label));
}
export function select(options, value, onChange) {
  const s = h('select', { onchange: () => onChange(s.value) }, options.map((o) => h('option', { value: o.v }, o.label)));
  s.value = String(value);
  return s;
}
export const field = (label, control) => h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), control);
export const btn = (label, onclick, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick }, label);

/** 模式畫面骨架：可收合的設定、題目區、按鈕列 */
export function shell(root, { intro, options = [] } = {}) {
  const opts = h('details', { class: 'opts' }, h('summary', null, L('⚙ 練習設定', '⚙ Practice options', '⚙ 練習オプション')), h('div', { class: 'opts-body' }, options));
  const info = h('div', { class: 'info' });
  const stage = h('div', { class: 'stage' });
  const actions = h('div', { class: 'actions' });
  const result = h('div', { class: 'result' });
  root.append(h('div', { class: 'mode' }, intro ? h('p', { class: 'intro' }, intro) : null, options.length ? opts : null, info, stage, actions, result));
  return { opts, info, stage, actions, result };
}

/** 答對率計分列 */
export function scoreBar() {
  const el = h('div', { class: 'scorebar' });
  const st = { ok: 0, n: 0, streak: 0, best: 0 };
  const render = () => {
    el.innerHTML = '';
    el.append(
      h('span', null, `✔ ${st.ok}/${st.n}`),
      h('span', null, `${L('正確率', 'Acc', '正答率')} ${st.n ? Math.round((st.ok / st.n) * 100) : 0}%`),
      h('span', null, `🔥 ${st.streak}`),
    );
  };
  render();
  return {
    el, st,
    hit(ok) { st.n++; if (ok) { st.ok++; st.streak++; st.best = Math.max(st.best, st.streak); } else st.streak = 0; render(); },
    reset() { st.ok = st.n = st.streak = 0; render(); },
    get acc() { return st.n ? st.ok / st.n : 0; },
  };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
