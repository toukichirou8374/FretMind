// 🎧 扒譜：匯入自己的音檔，放慢、反覆播放一小段，在手機裡猜音高，自己在指板上把音找出來
// 音檔只在這台裝置上處理，不會上傳
import { h, L, shell, chips, btn, toast } from '../ui.js';
import * as audio from '../audio.js';
import { midiName } from '../theory.js';
import { yin } from '../micinput.js';
import { modeOpts, recordHit } from '../store.js';

export default {
  id: 'transcribe', icon: '🎧', cat: 'ear',
  title: () => L('扒譜（匯入音檔）', 'Transcribe (your audio)', '耳コピ（音声ファイル）'),
  desc: () => L('匯入喜歡的錄音，放慢、反覆聽一小段，自己把音找出來', 'Load a recording you love, slow it down, loop a phrase and find the notes yourself', '好きな録音を読み込み、ゆっくり・ループで聴いて音を探す'),
  mount(root, { inst }) {
    const o = modeOpts('transcribe', { rate: 0.75 });
    const ui = shell(root, {
      intro: L('爵士樂手最深的練習就是扒譜：從喜歡的錄音裡，把一句一句找出來、彈出來、唱出來。選一個手機裡的音檔（只在這台裝置處理，不會上傳）。在波形上點一下跳到那裡，設定 A、B 反覆播放，速度放慢也不會變調。找到的音在指板上點出來就會記下來。卡住時可以按「🔍 猜這一段的音」。',
        'The deepest jazz practice is transcribing: finding phrases from recordings you love, playing and singing them. Choose an audio file on your phone (processed on this device only, never uploaded). Tap the waveform to jump, set A and B to loop, slow it down without changing pitch. Tap notes on the board to write them down. Stuck? Use “🔍 Guess the notes”.',
        'ジャズで最も深い練習は耳コピ。好きな録音からフレーズを探し、弾き、歌う。スマホ内の音声ファイルを選んでください（この端末内だけで処理し、アップロードしません）。波形をタップして移動、A・B でループ、音程を変えずにスロー再生。見つけた音を指板でタップすると記録されます。困ったら「🔍 この区間の音を推測」。'),
      options: [],
    });
    const el = new Audio();
    el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true;
    let buf = null, peaks = null, A = null, B = null, loop = true, raf = 0, guess = [], mine = [], name = '';
    const canvas = h('canvas', { class: 'wave', height: 90 });
    const timeLab = h('span', { class: 'muted' }, '0:00');
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}${t < 60 ? '.' + Math.floor((t % 1) * 10) : ''}`;

    const file = h('input', { type: 'file', accept: 'audio/*,video/mp4', style: { display: 'none' } });
    file.onchange = async () => {
      const f = file.files[0];
      if (!f) return;
      name = f.name;
      el.src = URL.createObjectURL(f);
      el.playbackRate = o.rate;
      try {
        buf = await audio.ready().decodeAudioData(await f.arrayBuffer());
      } catch { buf = null; toast(L('這個檔案無法解析波形，但還是可以播放', 'Couldn’t read the waveform, but it can still play', '波形を読めませんが再生はできます')); }
      peaks = null; A = B = null; guess = []; mine = [];
      draw();
    };

    function makePeaks(w) {
      if (!buf) return null;
      const ch = buf.getChannelData(0), step = Math.max(1, Math.floor(ch.length / w)), out = new Float32Array(w);
      for (let i = 0; i < w; i++) { let m = 0; for (let j = i * step, e = Math.min(ch.length, j + step); j < e; j += 8) m = Math.max(m, Math.abs(ch[j])); out[i] = m; }
      return out;
    }
    function paint() {
      const w = canvas.clientWidth || 340, hgt = canvas.height;
      if (canvas.width !== w) { canvas.width = w; peaks = null; }
      if (!peaks) peaks = makePeaks(w);
      const g = canvas.getContext('2d'), dur = el.duration || buf?.duration || 1;
      g.clearRect(0, 0, w, hgt);
      if (A != null && B != null) { g.fillStyle = 'rgba(80,160,255,.22)'; g.fillRect((A / dur) * w, 0, ((B - A) / dur) * w, hgt); }
      g.fillStyle = '#8a93a8';
      if (peaks) for (let i = 0; i < w; i++) { const v = peaks[i] * hgt * 0.48; g.fillRect(i, hgt / 2 - v, 1, Math.max(1, v * 2)); }
      // 猜出來的音（小點）
      g.fillStyle = '#f2b544';
      for (const n of guess) g.fillRect((n.t / dur) * w, hgt - 6, Math.max(2, (n.d / dur) * w), 4);
      g.fillStyle = '#3ccf8e';
      for (const n of mine) g.fillRect((n.t / dur) * w - 1, 0, 2, 8);
      for (const [t, c] of [[A, '#50a0ff'], [B, '#50a0ff'], [el.currentTime, '#ff5d6c']]) if (t != null) { g.fillStyle = c; g.fillRect((t / dur) * w - 1, 0, 2, hgt); }
      timeLab.textContent = `${fmt(el.currentTime || 0)} / ${fmt(dur)}${A != null ? `  A ${fmt(A)}` : ''}${B != null ? `  B ${fmt(B)}` : ''}`;
    }
    function tick() {
      if (loop && A != null && B != null && el.currentTime >= B) el.currentTime = A;
      // 播放中：已分析的區段，把現在的音亮在指板上
      const now = el.currentTime, n = guess.find((x) => now >= x.t && now < x.t + x.d);
      if (n && n !== tick.last && !el.paused) { inst.flash(n.midi, 'ok'); tick.last = n; }
      paint();
      raf = requestAnimationFrame(tick);
    }
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect(), dur = el.duration || buf?.duration;
      if (!dur) return;
      el.currentTime = Math.max(0, Math.min(dur, ((e.clientX - r.left) / r.width) * dur));
    });

    // ---- 猜音高：只分析 A–B（或現在位置前後 4 秒），用 YIN ----
    function analyse() {
      if (!buf) { toast(L('先選一個音檔', 'Choose a file first', 'まずファイルを選んで')); return; }
      const t0 = A ?? Math.max(0, el.currentTime - 2), t1 = B ?? Math.min(buf.duration, t0 + 4);
      const sr = buf.sampleRate, dec = Math.max(1, Math.round(sr / 24000)), sr2 = sr / dec;
      const chs = [...Array(buf.numberOfChannels)].map((_, i) => buf.getChannelData(i));
      const s0 = Math.floor(t0 * sr), s1 = Math.floor(t1 * sr), N = 1024, hop = 256;
      const x = new Float32Array(Math.floor((s1 - s0) / dec));
      for (let i = 0; i < x.length; i++) { let v = 0; for (const c of chs) v += c[s0 + i * dec] || 0; x[i] = v / chs.length; }
      const frames = [];
      for (let p = 0; p + N <= x.length; p += hop) {
        const seg = x.subarray(p, p + N);
        let rms = 0; for (let i = 0; i < N; i++) rms += seg[i] * seg[i];
        rms = Math.sqrt(rms / N);
        const r = rms > 0.01 ? yin(seg, sr2) : { f0: 0, clarity: 0 };
        frames.push({ t: t0 + (p * dec) / sr, midi: r.f0 && r.clarity > 0.8 ? Math.round(69 + 12 * Math.log2(r.f0 / 440)) : null });
      }
      // 連續同音合併成一個音（至少約 70ms）
      guess = [];
      const fd = (hop * dec) / sr;
      let cur = null;
      for (const f of frames) {
        if (cur && f.midi === cur.midi) { cur.d += fd; continue; }
        if (cur && cur.midi != null && cur.d >= 0.07) guess.push(cur);
        cur = { t: f.t, d: fd, midi: f.midi };
      }
      if (cur && cur.midi != null && cur.d >= 0.07) guess.push(cur);
      const r = inst.range();
      guess = guess.filter((n) => n.midi >= r.lo - 12 && n.midi <= r.hi + 12);
      draw();
      if (!guess.length) toast(L('這一段聽不出清楚的單音（和聲太多或太小聲）', 'No clear single notes found here', 'はっきりした単音が見つかりません'));
    }

    const off = inst.onPress((midi) => {
      if (!el.src) return;
      mine.push({ t: el.currentTime, midi });
      recordHit('transcribe', true);
      drawMine();
    });
    function drawMine() {
      const box = ui.result.querySelector('.mine');
      if (!box) return;
      box.replaceChildren(...(mine.length ? mine.map((n, i) => h('span', { class: 'note-chip mine-chip', onclick: () => { el.currentTime = Math.max(0, n.t - 0.3); } }, `${i + 1}. ${midiName(n.midi)}`)) : [h('span', { class: 'muted' }, L('在指板上點出你聽到的音，就會記在這裡。點一下可以跳回那個時間。', 'Tap the notes you hear on the board; they’ll be listed here. Tap one to jump back to it.', '聴こえた音を指板でタップすると、ここに記録されます。タップでその時間へ戻ります。'))]));
    }
    function draw() {
      ui.info.replaceChildren(h('div', { class: 'ctx' }, name ? '🎵 ' + name : L('還沒選音檔', 'No file yet', 'ファイル未選択')));
      ui.stage.replaceChildren(
        h('div', { class: 'actions' }, btn('📂 ' + L('選擇音檔', 'Choose audio', '音声を選ぶ'), () => file.click(), name ? '' : 'primary'), file),
        canvas, timeLab,
        h('div', { class: 'actions' },
          btn(el.paused ? '▶' : '⏸', () => { if (!el.src) return; if (el.paused) { if (A != null && B != null && (el.currentTime < A || el.currentTime >= B)) el.currentTime = A; el.play(); } else el.pause(); draw(); }, 'primary'),
          btn('⏪ 2s', () => { el.currentTime = Math.max(0, el.currentTime - 2); }),
          btn('A', () => { A = el.currentTime; if (B != null && B <= A) B = null; paint(); }),
          btn('B', () => { if (A == null) A = Math.max(0, el.currentTime - 3); B = el.currentTime > A ? el.currentTime : A + 2; el.currentTime = A; paint(); }),
          btn(L('清除 A–B', 'Clear A–B', 'A–B 解除'), () => { A = B = null; paint(); })),
        h('div', { class: 'field' }, h('span', null, L('速度（不會變調）', 'Speed (pitch stays)', '速度（音程はそのまま）')),
          chips([0.5, 0.6, 0.75, 0.85, 1].map((v) => ({ v, label: Math.round(v * 100) + '%' })), o.rate, (v) => { o.rate = v; el.playbackRate = v; })),
        h('div', { class: 'actions' }, btn('🔍 ' + L('猜這一段的音', 'Guess the notes', 'この区間の音を推測'), analyse)),
        guess.length ? h('div', null, h('p', { class: 'muted' }, L('猜測（只準確於單音的旋律；有和弦或很多樂器時僅供參考）。點音名可以聽、看位置：', 'Guess (reliable only for single-note lines; with chords or a full band treat it as a hint). Tap a note to hear and see it:', '推測（単音のメロディのみ正確。和音や大編成では参考程度）。音名をタップで再生・位置表示：')),
          h('div', { class: 'note-chips' }, guess.map((n) => h('span', { class: 'note-chip', onclick: () => { audio.playNote(n.midi, { voice: inst.voice, dur: 0.8 }); inst.flash(n.midi, 'ok'); el.currentTime = n.t; } }, midiName(n.midi))))) : '');
      ui.result.replaceChildren(h('div', { class: 'report' }, h('h4', null, '✍️ ' + L('我的扒譜', 'My transcription', '自分の耳コピ')), h('div', { class: 'note-chips mine' }),
        h('div', { class: 'actions' },
          btn('🔊 ' + L('彈我找到的音', 'Play my notes', '見つけた音を再生'), () => { const t = audio.now() + 0.1; const base = mine[0]?.t ?? 0; mine.forEach((n) => audio.playNote(n.midi, { time: t + Math.max(0, (n.t - base) / o.rate) * 0.6, dur: 0.5, voice: inst.voice })); }),
          btn('⌫ ' + L('刪掉最後一個', 'Undo last', '最後を削除'), () => { mine.pop(); drawMine(); }),
          btn('📋 ' + L('複製文字', 'Copy as text', 'テキストでコピー'), () => { const txt = mine.map((n) => midiName(n.midi)).join(' '); navigator.clipboard?.writeText(txt).then(() => toast(L('已複製', 'Copied', 'コピーしました')), () => toast(txt, 4000)); }),
          btn('🗑 ' + L('清空', 'Clear', '全消去'), () => { if (!mine.length || confirm(L('清空我的扒譜？', 'Clear my transcription?', '耳コピを全部消しますか？'))) { mine = []; drawMine(); } }))));
      drawMine();
      paint();
    }
    el.onplay = el.onpause = () => draw();
    draw();
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.pause(); if (el.src) URL.revokeObjectURL(el.src); off(); inst.clear(); };
  },
};
