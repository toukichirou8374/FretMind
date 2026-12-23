import { h, L, setLang, getLang, btn, toast, toggle, select, field, chips } from './ui.js';
import { InstrumentView } from './instrument.js';
import * as audio from './audio.js';
import { setNaming, keyName, midiName } from './theory.js';
import { mic } from './micinput.js';
import { Amp } from './amp.js';
import { settings, updateSettings, onSettings, modeStats, streak, todayModeCount, activeDays, exportAll, importAll, resetStats, resetModes, resetDays, resetModeOpts, statModeIds } from './store.js';
import phrase, { phraseGuide } from './modes/phrase.js';
import chord from './modes/chord.js';
import interval from './modes/interval.js';
import degree from './modes/degree.js';
import fretnotes from './modes/fretnotes.js';
import reading from './modes/reading.js';
import chordlive from './modes/chordlive.js';
import chordtrans from './modes/chordtrans.js';
import { assist, free, record } from './modes/improv.js';
import callresp from './modes/callresp.js';
import aijam from './modes/aijam.js';
import songs from './modes/songs.js';
import licks from './modes/licks.js';
import voicelead from './modes/voicelead.js';
import transcribe from './modes/transcribe.js';

const MODES = [phrase, phraseGuide, interval, degree, chord, chordlive, chordtrans, fretnotes, reading, assist, free, record, callresp, aijam, songs, licks, voicelead, transcribe];
const byId = Object.fromEntries(MODES.map((m) => [m.id, m]));
const CATS = [
  { id: 'ear', ja: '🎧 音感・耳コピ', zh: '🎧 音感・採譜', en: '🎧 Ear & transcription' },
  { id: 'chord', ja: '🎹 コード', zh: '🎹 和弦', en: '🎹 Chords' },
  { id: 'board', ja: '🗺️ 指板・読譜', zh: '🗺️ 指板・讀譜', en: '🗺️ Fretboard & reading' },
  { id: 'improv', ja: '🎷 アドリブ', zh: '🎷 即興', en: '🎷 Improvisation' },
];

const $ = (id) => document.getElementById(id);
const view = $('view'), dock = $('dock');
let cleanup = null;

function applySettings() {
  const s = settings();
  setLang(s.lang);
  setNaming(s.naming);
  audio.setVolume(s.volume);
  audio.setTone(s.tone);
  if (s.tone !== 'synth') { // 先載目前樂器，伴奏用的鋼琴與貝斯稍後再載
    audio.preload(s.instrument === 'guitar' ? 'guitar' : 'piano');
    setTimeout(() => { audio.preload('piano'); audio.preload('bass'); }, 1500);
  }
  $('btn-inst').textContent = s.instrument === 'guitar' ? L('🎸 吉他', '🎸 Guitar', '🎸 ギター') : L('🎹 鋼琴', '🎹 Piano', '🎹 ピアノ');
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
    h('div', { class: 'daily-head' }, h('h2', null, L('今日練習', 'Today’s practice', '今日の練習')), h('span', { class: 'streak' }, `🔥 ${st} ${L('天', st === 1 ? 'day' : 'days', '日')}`)),
    h('p', { class: 'muted' }, L('約 10–15 分鐘。通勤時完成這四項，下次拿起樂器會感覺不一樣。', 'About 10–15 minutes. Do these four on your commute.', '約 10〜15 分。通勤中にこの 4 つを終えれば、次に楽器を持ったとき違いを感じるはず。')),
    h('div', { class: 'plan' }, plan.map(([id, n]) => {
      const m = byId[id], c = Math.min(n, todayModeCount(id));
      return h('a', { class: 'plan-item' + (c >= n ? ' done' : ''), href: '#/' + id },
        h('span', { class: 'pi-icon' }, c >= n ? '✅' : m.icon), h('span', { class: 'pi-name' }, m.title()),
        h('span', { class: 'pi-count' }, `${c}/${n}`), h('i', { class: 'pi-bar', style: { width: (c / n) * 100 + '%' } }));
    })),
    done === plan.length ? h('p', { class: 'good' }, L('今天的練習完成了！👏', 'Today’s practice is complete! 👏', '今日の練習は完了！👏')) : null);
  const sections = CATS.map((c) => h('section', { class: 'cat' }, h('h3', null, L(c.zh, c.en, c.ja)),
    h('div', { class: 'grid' }, MODES.filter((m) => m.cat === c.id).map((m) => {
      const s = modeStats(m.id);
      const info = s.sessions.length ? `${L('最佳', 'Best', 'ベスト')} ${s.best}` : s.n ? `${Math.round((s.ok / s.n) * 100)}%` : L('新', 'New', 'NEW');
      return h('a', { class: 'mode-card', href: '#/' + m.id }, h('div', { class: 'mc-icon' }, m.icon), h('div', { class: 'mc-body' }, h('b', null, m.title()), h('small', null, m.desc())), h('span', { class: 'mc-stat' }, info));
    }))));
  view.replaceChildren(planBox, ...sections,
    h('div', { class: 'home-links' }, h('a', { href: '#/stats' }, '📈 ' + L('練習紀錄', 'Progress', '練習記録')), h('a', { href: '#/help' }, '❓ ' + L('使用說明', 'How to use', '使い方'))));
}

// ---------- 紀錄 ----------
function stats() {
  setTitle(L('練習紀錄', 'Progress', '練習記録'));
  dock.hidden = true;
  const days = activeDays(28);
  const max = Math.max(1, ...days.map((d) => d.v));
  const cal = h('div', { class: 'cal' }, days.map((d) => h('i', { title: `${d.k}: ${d.v}`, style: { opacity: d.v ? 0.25 + 0.75 * (d.v / max) : 0.08 } })));
  const rows = MODES.map((m) => {
    const s = modeStats(m.id);
    const last = s.sessions.slice(-12);
    const spark = h('div', { class: 'spark' }, last.map((x) => h('i', { style: { height: Math.max(4, x.score) + '%' }, title: x.score })));
    const del = s.n || s.sessions.length ? h('button', { class: 'icon-btn', title: L('清除這個模式的紀錄', 'Clear this mode', 'このモードの記録を消去'), onclick: () => { if (confirm(L(`清除「${m.title()}」的分數與正確率？（無法復原）`, `Clear scores for “${m.title()}”? (can’t be undone)`, `「${m.title()}」の記録を消去しますか？（元に戻せません）`))) { resetModes([m.id]); stats(); } } }, '🗑') : '';
    return h('tr', null, h('td', null, `${m.icon} ${m.title()}`), h('td', null, s.n ? `${Math.round((s.ok / s.n) * 100)}% (${s.n})` : '—'), h('td', null, s.best || '—'), h('td', null, spark), h('td', null, del));
  });
  view.replaceChildren(
    h('section', { class: 'card' }, h('h2', null, `🔥 ${streak()} ${L('天連續練習', '-day streak', '日連続で練習中')}`), h('p', { class: 'muted' }, L('最近 28 天', 'Last 28 days', '直近 28 日')), cal),
    h('section', { class: 'card' }, h('table', { class: 'stats' }, h('thead', null, h('tr', null, h('th', null, L('模式', 'Mode', 'モード')), h('th', null, L('正確率(題數)', 'Accuracy (n)', '正答率(問題数)')), h('th', null, L('最佳', 'Best', 'ベスト')), h('th', null, L('最近分數', 'Recent', '最近のスコア')))), h('tbody', null, rows))),
    h('section', { class: 'card' }, h('h3', null, L('資料', 'Data', 'データ')), h('p', { class: 'muted' }, L('紀錄只存在這台裝置的瀏覽器裡。可以匯出備份或搬到另一台裝置。', 'Data lives only in this browser. Export to back up or move devices.', '記録はこの端末のブラウザにだけ保存されます。エクスポートしてバックアップや機種変更に使えます。')),
      h('div', { class: 'actions' },
        btn(L('匯出', 'Export', 'エクスポート'), () => { const blob = new Blob([exportAll()], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(blob), download: 'fretmind-backup.json' }); a.click(); }),
        btn(L('匯入', 'Import', 'インポート'), () => { const i = h('input', { type: 'file', accept: '.json' }); i.onchange = async () => { try { importAll(await i.files[0].text()); toast(L('已匯入', 'Imported', 'インポートしました')); stats(); } catch { toast(L('檔案格式錯誤', 'Invalid file', 'ファイル形式が正しくありません')); } }; i.click(); }),
        btn('🗑 ' + L('清除紀錄…', 'Clear records…', '記録を消去…'), () => document.getElementById('clear-card')?.scrollIntoView({ behavior: 'smooth' }), 'danger'))),
    clearCard());
}

/** 清除紀錄：勾選要刪的項目 */
function clearCard() {
  const IMPROV = ['assist', 'free', 'record', 'aijam', 'songs', 'callresp'];
  const items = [
    { id: 'improv', label: L('即興評分紀錄（輔助、自由、錄音即興、AI 對答、曲目練習、Call & Response）', 'Improv scores (assisted, free, recorded, AI trading, tune practice, call & response)', 'アドリブの採点記録（アシスト・フリー・録音・AI・曲・コール＆レスポンス）'), on: true, run: () => resetModes(IMPROV) },
    { id: 'other', label: L('其他模式的分數與正確率（音感、和弦、指板、讀譜…）', 'Scores and accuracy of all other modes (ear, chords, fretboard, reading…)', 'その他のモードの得点と正答率（音感・コード・指板・読譜…）'), on: false, run: () => resetModes(statModeIds().filter((x) => !IMPROV.includes(x))) },
    { id: 'days', label: L('連續天數與練習日曆', 'Streak and practice calendar', '連続日数と練習カレンダー'), on: false, run: resetDays },
    { id: 'licks', label: L('樂句內化的進度（每一句的關卡與複習時間）', 'Lick lab progress (stages and review dates)', 'フレーズ習得の進捗（段階と復習日）'), on: false, run: () => localStorage.removeItem('fretmind.licks') },
    { id: 'opts', label: L('各模式的選項（速度、難度等恢復預設）', 'Mode options (tempo, level… back to defaults)', '各モードの設定（テンポ・レベルなどを初期値に）'), on: false, run: resetModeOpts },
  ];
  const boxes = items.map((it) => { const c = h('input', { type: 'checkbox' }); c.checked = it.on; return { it, c }; });
  return h('section', { class: 'card', id: 'clear-card' }, h('h3', null, '🗑 ' + L('清除紀錄', 'Clear records', '記録を消去')),
    h('p', { class: 'muted' }, L('勾選要刪除的項目。刪除後無法復原，想保留可以先按上面的「匯出」備份。表格每一列右邊的 🗑 可以只清除單一模式。', 'Tick what to delete. This can’t be undone – export a backup above first if you want. The 🗑 on each table row clears just that mode.', '消去する項目を選んでください。元に戻せないので、必要なら先に「エクスポート」で保存を。表の各行の 🗑 でそのモードだけ消去できます。')),
    h('div', { class: 'clear-list' }, boxes.map(({ it, c }) => h('label', { class: 'switch' }, c, h('span', null, it.label)))),
    h('div', { class: 'actions' }, btn('🗑 ' + L('刪除勾選的項目', 'Delete selected', '選んだ項目を消去'), () => {
      const sel = boxes.filter((b) => b.c.checked);
      if (!sel.length) { toast(L('沒有勾選任何項目', 'Nothing selected', '何も選ばれていません')); return; }
      if (!confirm(L('確定要刪除以下項目？（無法復原）\n\n', 'Delete these? (can’t be undone)\n\n', '以下を消去しますか？（元に戻せません）\n\n') + sel.map((b) => '・' + b.it.label).join('\n'))) return;
      sel.forEach((b) => b.it.run());
      toast(L('已刪除', 'Deleted', '消去しました'));
      stats();
    }, 'danger')));
}

// ---------- 說明 ----------
function help() {
  setTitle(L('使用說明', 'How to use', '使い方'));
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
  const ja = `
<h3>このアプリで何を鍛える？</h3>
<p>目標は「楽器に触らなくても上達する」こと：<b>耳 → 音名 → 指板の位置</b>という流れを自動化します。次にギターを持ったとき、聴こえた音がすぐに見つかるようになります。</p>
<ul>
<li><b>音感・耳コピ</b>：音程、度数、フレーズ模倣 —— 聴いた瞬間に何の音で、どこにあるかがわかる。</li>
<li><b>コード</b>：コード構成、リアルタイム判定、コード耳コピ —— ジャズの定番進行の響きに慣れる。</li>
<li><b>指板・読譜</b>：音名の反応速度と五線譜の初見。</li>
<li><b>アドリブ</b>：アシスト（弾ける位置を表示）、フリー（ヒントなし）、コール＆レスポンス。どれも終了後に採点とアドバイスがあります。</li>
</ul>
<h3>おすすめの練習法</h3>
<ol><li>毎日ホームの「今日の練習」（10〜15 分）をこなす。</li><li>アドリブはまず「アシスト＋3/7 度ガイドトーンのみ」から。慣れたら「フリー・アドリブ」へ。</li><li>「⚙ 設定」で指板の範囲を狭め（例：5〜9 フレット）、1 つのポジションに集中する。</li></ol>
<h3>ヒント</h3>
<ul><li>iPhone ではマナーモード（側面のスイッチ）をオフにしないと音が出ません。イヤホン推奨。</li><li>スマホを横向きにすると指板が広くなります。</li><li>「ホーム画面に追加」するとアプリのように使え、オフラインでも練習できます。</li><li>パソコンでピアノに切り替えると、キーボードの A W S E D F T G Y H U J K で弾けます（Z/X でオクターブ切替）。</li></ul>`;
  const credits = `<h3>${L('音源', 'Sound credits', '音源')}</h3><p class="muted">${L('吉他、貝斯', 'Guitar & bass', 'ギター・ベース')}：Karoryfer Samples（via tonejs-instruments, Nicholaus Brosowsky）・${L('鋼琴', 'Piano', 'ピアノ')}：Salamander Grand Piano, Alexander Holm — CC BY 3.0<br>${L('AI 對答', 'AI trading', 'AI 掛け合い')}：Google Magenta Improv RNN・Magenta.js・TensorFlow.js — Apache License 2.0</p>`;
  const instHelp = L(`<h3>🎤 用真的樂器練</h3>
<p>按右上角 🎤，就能用真的吉他或鋼琴回答所有模式（樂句模仿、音程、和弦構成、即興評分……），「錄音即興」還會把你和樂團一起錄下來。</p>
<ul><li><b>原聲吉他、鋼琴</b>：直接用手機麥克風，放在樂器前 30–50 公分。</li>
<li><b>電吉他</b>：需要一個手機用的音訊介面或吉他導線轉接器（俗稱 iRig 類，有 3.5mm 四極、Lightning、USB-C 版本），插上後瀏覽器會把它當成麥克風。</li>
<li><b>一定要戴耳機</b>，不然伴奏會被麥克風收進去，當成你彈的音。</li>
<li>一次彈一個音（單音旋律）辨識最準；和弦請一個一個音分開彈。</li></ul>`,
`<h3>🎤 Practise with a real instrument</h3>
<p>Tap 🎤 (top right) to answer every mode with your real guitar or piano. “Record a solo” also records you together with the band.</p>
<ul><li><b>Acoustic guitar / piano</b>: just use the phone mic, 30–50 cm from the instrument.</li>
<li><b>Electric guitar</b>: use a phone audio interface or guitar cable adapter (iRig-style; 3.5mm TRRS, Lightning or USB-C). The browser treats it as a microphone.</li>
<li><b>Wear headphones</b>, or the backing track will be picked up as your notes.</li>
<li>Single notes are detected best; play chords one note at a time.</li></ul>`,
`<h3>🎤 本物の楽器で練習</h3>
<p>右上の 🎤 を押すと、本物のギターやピアノで全モードに答えられます。「録音アドリブ」ではバンドと一緒に録音もできます。</p>
<ul><li><b>アコギ・ピアノ</b>：スマホのマイクを楽器から 30〜50cm に置くだけ。</li>
<li><b>エレキギター</b>：スマホ用オーディオインターフェースやギターケーブル変換（iRig タイプ、3.5mm 4 極・Lightning・USB-C）を使うと、ブラウザがマイクとして認識します。</li>
<li><b>必ずイヤホンを</b>：伴奏がマイクに入ると、あなたの音として拾われます。</li>
<li>単音が最も正確に検出されます。和音は 1 音ずつ弾いてください。</li></ul>`);
  view.replaceChildren(h('section', { class: 'card prose', html: L(zh, en, ja) + instHelp + credits }));
}

// ---------- 設定 ----------
function openSettings() {
  const dlg = $('dlg-settings');
  const s = settings();
  const nums = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => ({ v: String(a + i), label: String(a + i) }));
  const pianoRanges = [{ v: '48-72', label: 'C3–C5' }, { v: '48-84', label: 'C3–C6' }, { v: '36-84', label: 'C2–C6' }, { v: '55-79', label: 'G3–G5' }];
  const body = h('div', { class: 'settings' },
    h('h2', null, L('設定', 'Settings', '設定')),
    field(L('語言 Language', 'Language 語言', '言語 Language'), chips([{ v: 'zh', label: '中文' }, { v: 'en', label: 'English' }, { v: 'ja', label: '日本語' }], s.lang, (v) => updateSettings({ lang: v }))),
    field(L('樂器', 'Instrument', '楽器'), chips([{ v: 'guitar', label: L('🎸 吉他', '🎸 Guitar', '🎸 ギター') }, { v: 'piano', label: L('🎹 鋼琴', '🎹 Piano', '🎹 ピアノ') }], s.instrument, (v) => updateSettings({ instrument: v }))),
    field(L('音名', 'Note names', '音名'), chips([{ v: 'letter', label: 'C D E' }, { v: 'solfege', label: 'Do Re Mi' }], s.naming, (v) => updateSettings({ naming: v }))),
    field(L('吉他指板範圍（格）', 'Guitar fret range', 'ギター指板の範囲（フレット）'), h('div', { class: 'row' },
      select(nums(0, 12), s.fretFrom, (v) => { const f = +v; updateSettings({ fretFrom: f, fretTo: Math.max(settings().fretTo, f + 4) }); }), ' – ',
      select(nums(4, 17), s.fretTo, (v) => { const t = +v; updateSettings({ fretTo: t, fretFrom: Math.min(settings().fretFrom, t - 4) }); }))),
    field(L('鋼琴音域', 'Piano range', 'ピアノの音域'), select(pianoRanges, `${s.pianoLo}-${s.pianoHi}`, (v) => { const [a, b] = v.split('-').map(Number); updateSettings({ pianoLo: a, pianoHi: b }); })),
    field(L('練習用的調', 'Practice key', '練習するキー'), select([{ v: 'random', label: L('隨機', 'Random', 'ランダム') }, ...Array.from({ length: 12 }, (_, k) => ({ v: String(k), label: keyName(k) }))], s.key, (v) => updateSettings({ key: v }))),
    field(L('音色', 'Sound', '音色'), chips([{ v: 'sample', label: L('真實錄音', 'Real recordings', '生音（サンプル）') }, { v: 'synth', label: L('合成', 'Synth', 'シンセ') }], s.tone, (v) => updateSettings({ tone: v }))),
    field(L('音量', 'Volume', '音量'), h('input', { type: 'range', min: 0, max: 1.2, step: 0.05, value: s.volume, oninput: (e) => updateSettings({ volume: +e.target.value }) })),
    field(L('手機當音箱（只限導線／介面輸入）', 'Phone as amp (cable/interface only)', 'スマホをアンプに（ケーブル入力のみ）'), h('div', null,
      chips([{ v: 'off', label: L('關', 'Off', 'オフ') }, { v: 'jazz', label: L('爵士', 'Jazz', 'ジャズ') }, { v: 'clean', label: L('乾淨', 'Clean', 'クリーン') }, { v: 'crunch', label: L('輕破音', 'Crunch', 'クランチ') }, { v: 'drive', label: L('破音', 'Drive', 'ドライブ') }], s.amp, (v) => updateSettings({ amp: v })),
      h('input', { type: 'range', min: 0, max: 1.5, step: 0.05, value: s.ampVol, oninput: (e) => updateSettings({ ampVol: +e.target.value }) }),
      h('small', { class: 'muted' }, L('開啟 🎤 後，吉他聲會從手機或耳機放出來。用手機內建麥克風時請保持「關」，不然喇叭和麥克風會互相回授發出尖叫聲。藍牙耳機延遲大，建議用有線耳機或手機喇叭。', 'With 🎤 on, your guitar plays through the phone or headphones. Keep this Off when using the built-in mic, or it will feed back. Bluetooth headphones lag – use wired ones or the speaker.', '🎤 をオンにすると、ギターの音がスマホやイヤホンから出ます。内蔵マイクのときは「オフ」に（ハウリングします）。Bluetooth イヤホンは遅延が大きいので、有線かスピーカーで。')))),
    toggle(L('左手指板', 'Left-handed fretboard', '左利き用指板'), s.leftHanded, (v) => updateSettings({ leftHanded: v })),
    toggle(L('按下時發出聲音', 'Sound on tap', 'タップ時に音を鳴らす'), s.tapSound, (v) => updateSettings({ tapSound: v })),
    toggle(L('在指板上顯示所有音名（初學輔助）', 'Show all note names (beginner aid)', '指板に全音名を表示（初心者向け）'), s.allNames, (v) => updateSettings({ allNames: v })),
    h('div', { class: 'actions' }, btn(L('關閉', 'Close', '閉じる'), () => dlg.close(), 'primary')),
  );
  dlg.replaceChildren(body);
  if (!dlg.open) dlg.showModal();
}
onSettings((s, patch) => {
  if ($('dlg-settings').open && ['lang', 'fretFrom', 'fretTo', 'instrument'].some((k) => k in patch)) openSettings();
});

// ---------- 路由 ----------
function setTitle(t) { $('title').textContent = t; document.title = t === 'FretMind' ? 'FretMind — ' + L('爵士音感 × 指板訓練', 'Jazz ear & fretboard trainer', 'ジャズ音感 × 指板トレーニング') : `${t} · FretMind`; }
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
// ---------- 真實樂器輸入（麥克風／導線） ----------
const micBtn = $('btn-mic');
micBtn.title = L('用真的樂器輸入（麥克風或導線）', 'Play a real instrument (mic or cable)', '本物の楽器で入力（マイク／ケーブル）');
if (!mic.supported) micBtn.hidden = true;
mic.onNote((midi, time) => { if (!dock.hidden) inst.micNote(midi, time); });
mic.onLevel((rms, midi) => {
  micBtn.style.setProperty('--lv', Math.min(1, rms * 12).toFixed(2));
  micBtn.textContent = mic.on ? (midi != null ? '🎤 ' + midiName(midi) : '🎤 …') : '🎤';
});
let amp = null;
onSettings((s, patch) => { if (amp && ('amp' in patch || 'ampVol' in patch)) amp.set(s.amp, s.ampVol); });
export async function toggleMic(force) {
  const want = force ?? !mic.on;
  if (!want) { if (amp) { amp.disconnect(); amp = null; } mic.stop(); micBtn.classList.remove('on'); micBtn.textContent = '🎤'; return false; }
  try {
    await mic.start();
    if (amp) amp.disconnect();
    amp = new Amp(mic.source);
    amp.set(settings().amp, settings().ampVol);
    micBtn.classList.add('on');
    if (!localStorage.getItem('fretmind.micTip')) {
      localStorage.setItem('fretmind.micTip', '1');
      toast(L('🎧 請戴耳機：不然伴奏會被麥克風收進去，當成你彈的音。', '🎧 Use headphones, or the backing track will be picked up as your notes.', '🎧 イヤホンを使ってください。伴奏がマイクに入ると、あなたの音として拾われます。'), 5000);
    } else toast(L('🎤 已開啟：彈一個音試試', '🎤 On – play a note', '🎤 オン：1 音弾いてみて'));
    return true;
  } catch (e) {
    toast(L('無法使用麥克風。請在瀏覽器允許麥克風權限。', 'Microphone unavailable – please allow microphone access.', 'マイクを使えません。ブラウザでマイクの許可をしてください。'), 4000);
    return false;
  }
}
micBtn.addEventListener('click', () => toggleMic());
$('btn-inst').addEventListener('click', () => updateSettings({ instrument: settings().instrument === 'guitar' ? 'piano' : 'guitar' }));
$('dlg-settings').addEventListener('click', (e) => { if (e.target.id === 'dlg-settings') e.target.close(); });
window.addEventListener('hashchange', route);
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // 有新版時自動重新整理一次，不用使用者手動重開
  const hadCtrl = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadCtrl || reloaded) return;
    reloaded = true;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
}
