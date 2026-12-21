import { h, L, setLang, getLang, btn, toast, toggle, select, field, chips } from './ui.js';
import { InstrumentView } from './instrument.js';
import * as audio from './audio.js';
import { setNaming, keyName } from './theory.js';
import { settings, updateSettings, onSettings, modeStats, streak, todayModeCount, activeDays, exportAll, importAll, resetStats } from './store.js';
import phrase from './modes/phrase.js';
import chord from './modes/chord.js';
import interval from './modes/interval.js';
import degree from './modes/degree.js';
import fretnotes from './modes/fretnotes.js';
import reading from './modes/reading.js';
import chordlive from './modes/chordlive.js';
import chordtrans from './modes/chordtrans.js';
import { assist, free } from './modes/improv.js';
import callresp from './modes/callresp.js';

const MODES = [phrase, interval, degree, chord, chordlive, chordtrans, fretnotes, reading, assist, free, callresp];
const byId = Object.fromEntries(MODES.map((m) => [m.id, m]));
const CATS = [
  { id: 'ear', zh: '🎧 音感・採譜', en: '🎧 Ear & transcription' },
  { id: 'chord', zh: '🎹 和弦', en: '🎹 Chords' },
  { id: 'board', zh: '🗺️ 指板・讀譜', en: '🗺️ Fretboard & reading' },
  { id: 'improv', zh: '🎷 即興', en: '🎷 Improvisation' },
];

const $ = (id) => document.getElementById(id);
const view = $('view'), dock = $('dock');
let cleanup = null;

function applySettings() {
  const s = settings();
  setLang(s.lang);
  setNaming(s.naming);
  audio.setVolume(s.volume);
  $('btn-inst').textContent = s.instrument === 'guitar' ? L('🎸 吉他', '🎸 Guitar') : L('🎹 鋼琴', '🎹 Piano');
}
applySettings();
const inst = new InstrumentView($('inst'), settings);
const app = { inst, go: (id) => { location.hash = id ? '#/' + id : '#/'; } };

onSettings((s, patch) => {
  applySettings();
  const visual = ['instrument', 'fretFrom', 'fretTo', 'leftHanded', 'pianoLo', 'pianoHi', 'allNames', 'naming'];
  if (Object.keys(patch).some((k) => visual.includes(k))) inst.render();
  if ('lang' in patch || 'instrument' in patch || 'naming' in patch) route();
});

// ---------- 首頁 ----------
function dailyPlan() {
  const d = new Date();
  const day = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  const rot = [
    [['interval', 10], ['chord', 6], ['phrase', 6], ['assist', 1]],
    [['degree', 10], ['fretnotes', 12], ['chordlive', 7], ['free', 1]],
    [['phrase', 8], ['chordtrans', 6], ['reading', 10], ['callresp', 1]],
  ][day % 3];
  // 把正確率最低的模式換進來
  const weak = MODES.map((m) => ({ m, s: modeStats(m.id) })).filter((x) => x.s.n >= 10).sort((a, b) => a.s.ok / a.s.n - b.s.ok / b.s.n)[0];
  if (weak && weak.s.ok / weak.s.n < 0.7 && !rot.some(([id]) => id === weak.m.id)) rot[1] = [weak.m.id, 8];
  return rot;
}
function home() {
  setTitle('FretMind');
  dock.hidden = true;
  const plan = dailyPlan();
  const st = streak();
  const done = plan.filter(([id, n]) => todayModeCount(id) >= n).length;
  const planBox = h('section', { class: 'card daily' },
    h('div', { class: 'daily-head' }, h('h2', null, L('今日練習', 'Today’s practice')), h('span', { class: 'streak' }, `🔥 ${st} ${L('天', st === 1 ? 'day' : 'days')}`)),
    h('p', { class: 'muted' }, L('約 10–15 分鐘。通勤時完成這四項，下次拿起樂器會感覺不一樣。', 'About 10–15 minutes. Do these four on your commute.')),
    h('div', { class: 'plan' }, plan.map(([id, n]) => {
      const m = byId[id], c = Math.min(n, todayModeCount(id));
      return h('a', { class: 'plan-item' + (c >= n ? ' done' : ''), href: '#/' + id },
        h('span', { class: 'pi-icon' }, c >= n ? '✅' : m.icon), h('span', { class: 'pi-name' }, m.title()),
        h('span', { class: 'pi-count' }, `${c}/${n}`), h('i', { class: 'pi-bar', style: { width: (c / n) * 100 + '%' } }));
    })),
    done === plan.length ? h('p', { class: 'good' }, L('今天的練習完成了！👏', 'Today’s practice is complete! 👏')) : null);
  const sections = CATS.map((c) => h('section', { class: 'cat' }, h('h3', null, L(c.zh, c.en)),
    h('div', { class: 'grid' }, MODES.filter((m) => m.cat === c.id).map((m) => {
      const s = modeStats(m.id);
      const info = s.sessions.length ? `${L('最佳', 'Best')} ${s.best}` : s.n ? `${Math.round((s.ok / s.n) * 100)}%` : L('新', 'New');
      return h('a', { class: 'mode-card', href: '#/' + m.id }, h('div', { class: 'mc-icon' }, m.icon), h('div', { class: 'mc-body' }, h('b', null, m.title()), h('small', null, m.desc())), h('span', { class: 'mc-stat' }, info));
    }))));
  view.replaceChildren(planBox, ...sections,
    h('div', { class: 'home-links' }, h('a', { href: '#/stats' }, '📈 ' + L('練習紀錄', 'Progress')), h('a', { href: '#/help' }, '❓ ' + L('使用說明', 'How to use'))));
}

// ---------- 紀錄 ----------
function stats() {
  setTitle(L('練習紀錄', 'Progress'));
  dock.hidden = true;
  const days = activeDays(28);
  const max = Math.max(1, ...days.map((d) => d.v));
  const cal = h('div', { class: 'cal' }, days.map((d) => h('i', { title: `${d.k}: ${d.v}`, style: { opacity: d.v ? 0.25 + 0.75 * (d.v / max) : 0.08 } })));
  const rows = MODES.map((m) => {
    const s = modeStats(m.id);
    const last = s.sessions.slice(-12);
    const spark = h('div', { class: 'spark' }, last.map((x) => h('i', { style: { height: Math.max(4, x.score) + '%' }, title: x.score })));
    return h('tr', null, h('td', null, `${m.icon} ${m.title()}`), h('td', null, s.n ? `${Math.round((s.ok / s.n) * 100)}% (${s.n})` : '—'), h('td', null, s.best || '—'), h('td', null, spark));
  });
  view.replaceChildren(
    h('section', { class: 'card' }, h('h2', null, `🔥 ${streak()} ${L('天連續練習', '-day streak')}`), h('p', { class: 'muted' }, L('最近 28 天', 'Last 28 days')), cal),
    h('section', { class: 'card' }, h('table', { class: 'stats' }, h('thead', null, h('tr', null, h('th', null, L('模式', 'Mode')), h('th', null, L('正確率(題數)', 'Accuracy (n)')), h('th', null, L('最佳', 'Best')), h('th', null, L('最近分數', 'Recent')))), h('tbody', null, rows))),
    h('section', { class: 'card' }, h('h3', null, L('資料', 'Data')), h('p', { class: 'muted' }, L('紀錄只存在這台裝置的瀏覽器裡。可以匯出備份或搬到另一台裝置。', 'Data lives only in this browser. Export to back up or move devices.')),
      h('div', { class: 'actions' },
        btn(L('匯出', 'Export'), () => { const blob = new Blob([exportAll()], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(blob), download: 'fretmind-backup.json' }); a.click(); }),
        btn(L('匯入', 'Import'), () => { const i = h('input', { type: 'file', accept: '.json' }); i.onchange = async () => { try { importAll(await i.files[0].text()); toast(L('已匯入', 'Imported')); stats(); } catch { toast(L('檔案格式錯誤', 'Invalid file')); } }; i.click(); }),
        btn(L('清除紀錄', 'Reset'), () => { if (confirm(L('確定要清除所有練習紀錄？', 'Delete all progress?'))) { resetStats(); stats(); } }, 'danger'))));
}

// ---------- 說明 ----------
function help() {
  setTitle(L('使用說明', 'How to use'));
  dock.hidden = true;
  const zh = `
<h3>這個 App 在練什麼？</h3>
<p>目標是「沒碰樂器也能進步」：把<b>耳朵 → 音名 → 指板位置</b>這條路練到自動化。下次拿起吉他時，你會發現聽到的東西更快找得到。</p>
<ul>
<li><b>音感・採譜</b>：音程、調性級數、樂句模仿 —— 聽到就知道是什麼、在哪裡。</li>
<li><b>和弦</b>：和弦構成、即時判斷、聽後採和弦 —— 熟悉爵士常見進行的聲音。</li>
<li><b>指板・讀譜</b>：音名反應速度與五線譜視奏。</li>
<li><b>即興</b>：輔助即興（顯示可彈位置）、自由即興（無提示）、Call &amp; Response，結束後都有評分與建議。</li>
</ul>
<h3>建議練法</h3>
<ol>
<li>每天做首頁的「今日練習」（10–15 分鐘）。</li>
<li>即興先用「輔助即興 + 只有 3/7 導音」，熟了再換「自由即興」。</li>
<li>在「⚙ 設定」縮小指板範圍（例如 5–9 格），一次專心一個把位。</li>
</ol>
<h3>小提醒</h3>
<ul>
<li>iPhone 請關閉靜音模式（側邊開關）才聽得到聲音。建議戴耳機。</li>
<li>手機橫放，指板會比較寬。</li>
<li>可以「加入主畫面」當 App 用，離線也能練。</li>
<li>電腦上切換為鋼琴後，可以用鍵盤 A W S E D F T G Y H U J K 彈奏（Z/X 換八度）。</li>
</ul>`;
  const en = `
<h3>What does this train?</h3>
<p>The goal is to improve <i>away</i> from your instrument: make the path <b>ear → note name → fretboard position</b> automatic.</p>
<ul>
<li><b>Ear & transcription</b>: intervals, scale degrees, phrase imitation.</li>
<li><b>Chords</b>: chord builder, live chord ID, chord transcription.</li>
<li><b>Fretboard & reading</b>: note-name speed and sight reading.</li>
<li><b>Improvisation</b>: assisted (shows playable notes), free (no hints) and Call &amp; Response – all scored with feedback.</li>
</ul>
<h3>Suggested routine</h3>
<ol><li>Do “Today’s practice” on the home page (10–15 min).</li><li>Start improvising with “guide tones only”, then move to Free improv.</li><li>Narrow the fret range in Settings (e.g. frets 5–9) to focus on one position.</li></ol>
<h3>Tips</h3>
<ul><li>On iPhone, turn off silent mode to hear sound. Headphones recommended.</li><li>Landscape gives a wider fretboard.</li><li>“Add to Home Screen” to use it like an app, offline.</li><li>On a computer in piano mode, play with A W S E D F T G Y H U J K (Z/X = octave).</li></ul>`;
  view.replaceChildren(h('section', { class: 'card prose', html: getLang() === 'en' ? en : zh }));
}

// ---------- 設定 ----------
function openSettings() {
  const dlg = $('dlg-settings');
  const s = settings();
  const nums = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => ({ v: String(a + i), label: String(a + i) }));
  const pianoRanges = [{ v: '48-72', label: 'C3–C5' }, { v: '48-84', label: 'C3–C6' }, { v: '36-84', label: 'C2–C6' }, { v: '55-79', label: 'G3–G5' }];
  const body = h('div', { class: 'settings' },
    h('h2', null, L('設定', 'Settings')),
    field(L('語言 Language', 'Language 語言'), chips([{ v: 'zh', label: '中文' }, { v: 'en', label: 'English' }], s.lang, (v) => updateSettings({ lang: v }))),
    field(L('樂器', 'Instrument'), chips([{ v: 'guitar', label: L('🎸 吉他', '🎸 Guitar') }, { v: 'piano', label: L('🎹 鋼琴', '🎹 Piano') }], s.instrument, (v) => updateSettings({ instrument: v }))),
    field(L('音名', 'Note names'), chips([{ v: 'letter', label: 'C D E' }, { v: 'solfege', label: 'Do Re Mi' }], s.naming, (v) => updateSettings({ naming: v }))),
    field(L('吉他指板範圍（格）', 'Guitar fret range'), h('div', { class: 'row' },
      select(nums(0, 12), s.fretFrom, (v) => { const f = +v; updateSettings({ fretFrom: f, fretTo: Math.max(settings().fretTo, f + 4) }); }), ' – ',
      select(nums(4, 17), s.fretTo, (v) => { const t = +v; updateSettings({ fretTo: t, fretFrom: Math.min(settings().fretFrom, t - 4) }); }))),
    field(L('鋼琴音域', 'Piano range'), select(pianoRanges, `${s.pianoLo}-${s.pianoHi}`, (v) => { const [a, b] = v.split('-').map(Number); updateSettings({ pianoLo: a, pianoHi: b }); })),
    field(L('練習用的調', 'Practice key'), select([{ v: 'random', label: L('隨機', 'Random') }, ...Array.from({ length: 12 }, (_, k) => ({ v: String(k), label: keyName(k) }))], s.key, (v) => updateSettings({ key: v }))),
    field(L('音量', 'Volume'), h('input', { type: 'range', min: 0, max: 1.2, step: 0.05, value: s.volume, oninput: (e) => updateSettings({ volume: +e.target.value }) })),
    toggle(L('左手指板', 'Left-handed fretboard'), s.leftHanded, (v) => updateSettings({ leftHanded: v })),
    toggle(L('按下時發出聲音', 'Sound on tap'), s.tapSound, (v) => updateSettings({ tapSound: v })),
    toggle(L('在指板上顯示所有音名（初學輔助）', 'Show all note names (beginner aid)'), s.allNames, (v) => updateSettings({ allNames: v })),
    h('div', { class: 'actions' }, btn(L('關閉', 'Close'), () => dlg.close(), 'primary')),
  );
  dlg.replaceChildren(body);
  if (!dlg.open) dlg.showModal();
}
onSettings((s, patch) => {
  if ($('dlg-settings').open && ['lang', 'fretFrom', 'fretTo', 'instrument'].some((k) => k in patch)) openSettings();
});

// ---------- 路由 ----------
function setTitle(t) { $('title').textContent = t; document.title = t === 'FretMind' ? 'FretMind — ' + L('爵士音感 × 指板訓練', 'Jazz ear & fretboard trainer') : `${t} · FretMind`; }
function route() {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  inst.clear();
  const id = location.hash.replace(/^#\/?/, '');
  $('btn-back').style.visibility = id ? 'visible' : 'hidden';
  view.scrollTop = 0;
  window.scrollTo(0, 0);
  if (!id) return home();
  if (id === 'stats') return stats();
  if (id === 'help') return help();
  const m = byId[id];
  if (!m) return home();
  setTitle(m.title());
  dock.hidden = false;
  inst.render();
  view.replaceChildren();
  cleanup = m.mount(view, app);
}

$('btn-back').addEventListener('click', () => app.go(''));
$('btn-settings').addEventListener('click', openSettings);
$('btn-inst').addEventListener('click', () => updateSettings({ instrument: settings().instrument === 'guitar' ? 'piano' : 'guitar' }));
$('dlg-settings').addEventListener('click', (e) => { if (e.target.id === 'dlg-settings') e.target.close(); });
window.addEventListener('hashchange', route);
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
