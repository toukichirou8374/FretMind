// 🎵 曲目練習：像上課一樣，和老師（程式）邊跑曲子邊輪流：伴奏／主旋律／即興
import { h, L, shell, chips, toggle, btn, field, select } from '../ui.js';
import * as audio from '../audio.js';
import { mod, QUAL, keyName, chordSym, roman, voiceChord, guideTones, scaleOf, FLAT_KEYS } from '../theory.js';
import { buildBacking, swingPos } from '../backing.js';
import { renderStaff } from '../notation.js';
import { analyzeImprov } from '../scoring.js';
import { genSolo } from '../phrases.js';
import { modeOpts, recordSession, recordHit } from '../store.js';
import { big } from './common.js';
import { tempoField } from './improv.js';
import { shapeFor } from './phrase.js';
import { SONGS, parseAbc, parseChord } from '../songs.js';
import { TUNING } from '../instrument.js';

const ROLE = {
  c: { icon: '🎹', name: () => L('伴奏', 'Comp', '伴奏') },
  m: { icon: '🎵', name: () => L('主旋律', 'Melody', 'メロディ') },
  s: { icon: '🔥', name: () => L('即興', 'Solo', 'アドリブ') },
};
// 每一段（8 小節）換一次：第一個字母＝你，第二個＝老師
const CYCLES = {
  full: ['cm', 'mc', 'sc', 'cs'],
  head: ['cm', 'mc'],
  solo: ['sc', 'cs'],
};

/** 把曲子轉成伴奏用的時間軸（移調到 key） */
function songTimeline(song, key) {
  const p = song.data ? { notes: song.data.notes.map(([midi, beat, dur]) => ({ midi, beat, dur })), chords: song.data.chords.map(([beat, sym]) => ({ beat, sym })), beats: song.data.beats, keyPc: song.key } : parseAbc(song.abc);
  const shift = ((mod(key - p.keyPc) + 6) % 12) - 6;
  const bars = song.bars ? song.bars.length : Math.round(p.beats / 4);
  // 每一拍的和弦（記號延續到下一個記號）
  const perBeat = [];
  if (song.bars) song.bars.forEach((s) => { for (let b = 0; b < 4; b++) perBeat.push(s); });
  else {
    let cur = p.chords[0]?.sym || 'C';
    for (let b = 0; b < bars * 4; b++) { const c = p.chords.filter((x) => x.beat >= b && x.beat < b + 1).pop(); if (c) cur = c.sym; perBeat.push(cur); }
  }
  if (song.fix) for (const [bar, s] of Object.entries(song.fix)) for (let b = 0; b < 4; b++) perBeat[(bar - 1) * 4 + b] = s;
  const chords = [];
  perBeat.forEach((s, b) => {
    const pc = parseChord(s, p.keyPc), root = mod(pc.root + shift), last = chords[chords.length - 1];
    if (last && last.sym0 === s && last.bar === Math.floor(b / 4)) { last.beats++; return; } // 同小節同和弦合併（每小節至少一格）
    chords.push({ sym0: s, root, q: pc.q, rel: mod(root - key), start: b, beats: 1, bar: Math.floor(b / 4), sym: chordSym(root, pc.q, key), roman: roman(mod(root - key), pc.q) });
  });
  const melody = p.notes.filter((n) => n.beat < bars * 4).map((n) => ({ ...n, midi: n.midi + shift }));
  // 指彈曲：老師彈主旋律時彈整首原曲（全部的音）
  const full = song.data?.full ? song.data.full.map(([midi, beat, dur]) => ({ midi: midi + shift, beat, dur })) : null;
  return { full, tl: { chords, beats: bars * 4, bars, key, ctxKey: key, minor: false, blues: false, prog: { zh: song.title, en: song.title, ja: song.title } }, melody };
}

/** 吉他 shell voicing（根音＋3 度＋7 度）的位置；鋼琴回傳音高 */
function shellMarks(inst, root, q, prevFret) {
  const iv = QUAL[q].iv, third = iv[1], seventh = iv[3] ?? (q === '6' ? 9 : 10);
  if (inst.type !== 'guitar') {
    const r = 48 + mod(root - 48);
    return [{ midi: r, cls: 'root', label: 'R' }, { midi: r + 12 + third, cls: 'gt', label: '3' }, { midi: r + seventh + (seventh < 6 ? 12 : 0), cls: 'gt', label: '7' }];
  }
  const s = inst.get(), opts = [];
  // 根音在第 6 弦：R(6弦) 7(4弦) 3(3弦)；根音在第 5 弦：R(5弦) 3(4弦) 7(3弦)
  for (const [rs, a, b] of [[5, [3, seventh], [2, third + 12]], [4, [3, third], [2, seventh]]]) {
    for (let f = 0; f <= 15; f++) {
      const rm = TUNING[rs] + f;
      if (mod(rm) !== mod(root)) continue;
      const p = [{ s: rs, f, cls: 'root', label: 'R' }];
      for (const [st, i] of [a, b]) p.push({ s: st, f: rm + i - TUNING[st], cls: 'gt', label: i % 12 === third ? '3' : i === 9 && q !== 'dim7' ? '6' : '7' });
      if (p.every((x) => x.f >= Math.max(0, s.fretFrom) && x.f <= s.fretTo)) opts.push(p);
    }
  }
  if (!opts.length) return [{ midi: 48 + mod(root - 48), cls: 'root', label: 'R' }];
  opts.sort((x, y) => Math.abs(x[0].f - (prevFret ?? 5)) - Math.abs(y[0].f - (prevFret ?? 5)));
  return opts[0].map((x) => ({ pos: { s: x.s, f: x.f }, cls: x.cls, label: x.label }));
}

function lcs(a, b, eq) {
  const n = a.length, m = b.length, dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) dp[i][j] = eq(a[i - 1], b[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  const pairs = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (eq(a[i - 1], b[j - 1]) && dp[i][j] === dp[i - 1][j - 1] + 1) { pairs.unshift([i - 1, j - 1]); i--; j--; } else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--;
  }
  return pairs;
}
const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

export default {
  id: 'songs', icon: '🎵', cat: 'improv',
  title: () => L('曲目練習（跟老師輪流）', 'Tune practice (take turns)', '曲の練習（先生と交代）'),
  desc: () => L('真正的曲子：曲子一直跑，每 8 小節和老師交換伴奏、主旋律、即興', 'Real tunes: the band keeps going and every 8 bars you swap comping, melody and solo with the teacher', '本物の曲：曲は止まらず、8 小節ごとに伴奏・メロディ・アドリブを先生と交代'),
  mount(root, { inst }) {
    const o = modeOpts('songs', { song: 'saints', key: 'song', tempo: 0, cycle: 'full', choruses: 3, headOut: true, comp: 'rhythm', guide: true, sheet: true, hints: true, exact: false });
    if (!o.tempo || o.tempo < 60) o.tempo = (SONGS.find((x) => x.id === o.song) || SONGS[0]).tempo;
    let song, tl, melody, full, bk, tr = null, playing = false, notes = [], secs = [], curSec = -1, curSeg = null, prevFret = 5, mShape = [];
    const tVoice = () => (inst.type === 'guitar' ? 'piano' : 'guitar');
    const ui = shell(root, {
      intro: L('就像上課：曲子從頭到尾一直跑，每 8 小節你和老師交換角色——老師彈主旋律時你伴奏，下一段換你彈主旋律、老師伴奏，再輪到即興……一圈輪不完就在第二遍接著輪。最後一遍由你彈主旋律收尾。',
        'Just like a lesson: the tune runs non-stop and every 8 bars you and the teacher swap roles – the teacher plays the melody while you comp, then you take the melody while the teacher comps, then solos… If the rotation doesn’t finish in one chorus it carries on into the next. You play the melody on the last chorus to finish.',
        'レッスンのように：曲は止まらず、8 小節ごとに先生と役割を交代。先生がメロディのときあなたは伴奏、次はあなたがメロディで先生が伴奏、そしてアドリブ……1 コーラスで回りきらなければ次のコーラスへ。最後のコーラスはあなたのメロディで締めます。'),
      options: [
        field(L('曲目', 'Tune', '曲'), select(SONGS.map((s) => ({ v: s.id, label: s.title })), o.song, (v) => { o.song = v; load(); })),
        field(L('調', 'Key', 'キー'), select([{ v: 'song', label: L('原調', 'Original key', '原調') }, ...Array.from({ length: 12 }, (_, k) => ({ v: String(k), label: keyName(k) }))], o.key, (v) => { o.key = v; load(); })),
        tempoField(o, 60, 220),
        field(L('輪流內容', 'Rotation', '交代の内容'), chips([
          { v: 'full', label: L('伴奏→主旋律→即興', 'Comp → melody → solo', '伴奏→メロディ→アドリブ') },
          { v: 'head', label: L('只輪伴奏和主旋律', 'Comp ↔ melody only', '伴奏とメロディだけ') },
          { v: 'solo', label: L('只輪即興（交換 8 小節）', 'Solos only (trade 8s)', 'アドリブだけ（8 小節交代）') }], o.cycle, (v) => { o.cycle = v; drawChart(); })),
        field(L('遍數 (chorus)', 'Choruses', 'コーラス数'), chips([2, 3, 4, 5].map((v) => ({ v, label: String(v) })), o.choruses, (v) => { o.choruses = v; drawChart(); })),
        toggle(L('最後一遍由你彈主旋律收尾', 'You play the melody on the last chorus', '最後のコーラスはあなたがメロディ'), o.headOut, (v) => { o.headOut = v; drawChart(); }),
        field(L('你伴奏時', 'When you comp', 'あなたが伴奏するとき'), chips([
          { v: 'rhythm', label: L('只練節奏（點任何地方＝刷和弦）', 'Rhythm only (tap anywhere = chord)', 'リズムだけ（どこを押してもコード）') },
          { v: 'shell', label: L('彈和弦按法（根音、3、7 度）', 'Play shell voicings (R, 3, 7)', 'シェル・ボイシング（R・3・7）') }], o.comp, (v) => { o.comp = v; })),
        toggle(L('主旋律：亮出下一個音的位置', 'Melody: show the next note', 'メロディ：次の音を表示'), o.guide, (v) => { o.guide = v; }),
        toggle(L('顯示整首樂譜（旋律＋和弦，像 jam 時拿到的譜）', 'Show the lead sheet (melody + chords, like at a jam)', 'リードシートを表示（メロディ＋コード、ジャムで渡される譜面）'), o.sheet, (v) => { o.sheet = v; sheetFor = null; drawChart(); }),
        toggle(L('即興：亮出 3、7 度與和弦音', 'Solo: show 3rds/7ths and chord tones', 'アドリブ：3・7 度とコードトーンを表示'), o.hints, (v) => { o.hints = v; }),
      ],
    });

    const secBeats = 32;
    const nSec = () => o.choruses * (tl.beats / secBeats);
    function roleOf(k) {
      const per = tl.beats / secBeats;
      if (o.headOut && k >= nSec() - per) return 'mc';
      const cyc = CYCLES[o.cycle] || CYCLES.full;
      return cyc[k % cyc.length];
    }
    const secName = (k) => { const per = tl.beats / secBeats; return song.form[k % per] || String.fromCharCode(65 + (k % per)); };

    function load() {
      stop();
      song = SONGS.find((s) => s.id === o.song) || SONGS[0];
      const key = o.key === 'song' ? song.key : +o.key;
      ({ tl, melody, full } = songTimeline(song, key));
      // 吉他：旋律移到指板好彈的音域
      const r = inst.range(), hiM = Math.max(...melody.map((n) => n.midi)), loM = Math.min(...melody.map((n) => n.midi));
      // 選超出音域最少的八度（同樣少就保留原本的高度），只有少數超出的音個別移八度，不讓整首掉到低把位
      const outN = (oct) => melody.filter((n) => n.midi + oct < r.lo || n.midi + oct > r.hi).length;
      const oct = outN(0) <= melody.length * 0.1 ? 0 : [-12, 12, -24].reduce((b, x) => (outN(x) < outN(b) ? x : b), 0); // 超出不到一成就不移八度
      const fold = (x) => { while (x > r.hi && x - 12 >= r.lo) x -= 12; while (x < r.lo && x + 12 <= r.hi) x += 12; return x; };
      melody = melody.map((n) => ({ ...n, midi: fold(n.midi + oct) }));
      void hiM; void loM;
      if (!o.tempo || o.tempo < 60) o.tempo = song.tempo;
      ui.result.replaceChildren();
      drawChart();
    }

    // ---- 整首的 lead sheet：旋律＋和弦記號＋段落記號，目前小節會亮起來 ----
    let sheetEl = null, sheetApi = null, sheetFor = null;
    function leadSheetNotes() {
      const STD = [4, 3, 2, 1.5, 1, 0.5, 0.25], out = [];
      const push = (midi, start, dur) => {
        let t = start, left = dur, first = true;
        while (left > 1e-6) {
          const barEnd = (Math.floor(t / 4 + 1e-9) + 1) * 4, room = Math.min(left, barEnd - t);
          const d = STD.find((x) => x <= room + 1e-6) || room;
          out.push({ midi, dur: d, tie: midi != null && !first });
          first = false; t += d; left -= d;
        }
      };
      let t = 0;
      melody.slice().sort((a, b) => a.beat - b.beat).forEach((n) => {
        if (n.beat < t - 1e-6) return;
        if (n.beat > t + 1e-6) push(null, t, n.beat - t);
        const d = Math.min(n.dur, tl.beats - n.beat);
        push(n.midi, n.beat, d);
        t = n.beat + d;
      });
      if (t < tl.beats - 1e-6) push(null, t, tl.beats - t);
      return out;
    }
    function renderSheet() {
      const key = song.id + tl.key + inst.type;
      if (sheetFor === key && sheetEl) return;
      sheetEl = sheetEl || h('div', { class: 'staff-box lead-sheet' });
      const labels = {};
      song.form.forEach((lab, i) => { labels[i * 8] = lab; });
      const chords = tl.chords.map((c) => ({ bar: c.bar, beat: c.start % 4, sym: c.sym }));
      const w = ui.stage.clientWidth || 340;
      sheetApi = renderStaff(sheetEl, leadSheetNotes(), { flat: FLAT_KEYS.has(tl.key), guitar: inst.type === 'guitar', width: w - 28, chords, labels, perLine: w > 640 ? 4 : w > 420 ? 3 : 2 });
      sheetFor = key;
    }
    function sheetBar(bar) {
      if (!sheetApi || !o.sheet) return;
      sheetApi.hl(bar);
      const r = sheetEl.querySelector('.bar-hl.on');
      if (r) { const y = +r.getAttribute('y'); if (y < sheetEl.scrollTop || y + 80 > sheetEl.scrollTop + sheetEl.clientHeight) sheetEl.scrollTop = Math.max(0, y - 10); }
    }
    function drawChart() {
      if (!tl) return;
      const k = curSec >= 0 ? curSec : 0, chorus = Math.floor(k / (tl.beats / secBeats));
      const role = curSec >= 0 ? roleOf(curSec) : null;
      ui.info.replaceChildren(h('div', { class: 'ctx' }, h('b', null, song.title), ` · ${song.by} · ${L('調', 'Key', 'キー')} ${keyName(tl.key)}`, h('br'), h('span', { class: 'muted' }, L(song.zh, song.en, song.ja))));
      const plan = h('div', { class: 'song-plan' });
      for (let i = 0; i < nSec(); i++) {
        const r = roleOf(i), sc = secs[i]?.score;
        plan.append(h('span', { class: 'cr-chip' + (i === curSec ? ' now' : '') + (sc == null ? '' : sc >= 80 ? ' ok' : sc >= 55 ? ' mid' : ' bad'), title: '' },
          h('small', null, `${Math.floor(i / (tl.beats / secBeats)) + 1}-${secName(i)}`), ' ', ROLE[r[0]].icon, sc != null ? ` ${sc}` : ''));
      }
      const status = role
        ? h('div', { class: 'cr-status ' + (role[0] === 'c' ? 'listen' : 'you') }, `${L(`第 ${chorus + 1} 遍`, `Chorus ${chorus + 1}`, `${chorus + 1} コーラス目`)} ${secName(curSec)}：${L('你', 'You', 'あなた')} ${ROLE[role[0]].icon}${ROLE[role[0]].name()} ・ ${L('老師', 'Teacher', '先生')} ${ROLE[role[1]].icon}${ROLE[role[1]].name()}`)
        : h('div', { class: 'cr-status' }, playing ? L('預備…', 'Count-in…', 'カウント…') : L('按「開始」，曲子會一直跑到最後', 'Press Start – the tune plays through to the end', '「スタート」で最後まで演奏が続きます'));
      const chart = h('div', { class: 'chart' });
      for (let b = 0; b < tl.bars; b++) {
        const bar = h('div', { class: 'bar' });
        tl.chords.forEach((c) => { if (c.bar === b) bar.append(h('div', { class: 'cell' + (curSeg && curSeg.idx === tl.chords.indexOf(c) ? ' now' : '') }, h('b', null, c.sym))); });
        chart.append(bar);
      }
      const hold = ui.stage.querySelector('.staff-box:not(.lead-sheet)') || h('div', { class: 'staff-box' });
      if (o.sheet) {
        ui.stage.replaceChildren(status, plan, hold, sheetEl || h('div'));
        renderSheet();
        if (!sheetEl.isConnected) ui.stage.append(sheetEl);
        if (curSeg) sheetBar(curSeg.bar);
      } else ui.stage.replaceChildren(status, plan, hold, chart);
    }

    const stop = () => { if (tr) tr.stop(); tr = null; playing = false; inst.muted = false; inst.clear('q'); };

    function marksFor() {
      if (curSec < 0 || !curSeg) { inst.clear('q'); return; }
      const you = roleOf(curSec)[0];
      if (you === 'c' && o.comp === 'shell') {
        const m = shellMarks(inst, curSeg.root, curSeg.q, prevFret);
        if (m[0].pos) prevFret = m[0].pos.f;
        inst.mark('q', m);
      } else if (you === 's' && o.hints) {
        const gt = guideTones(curSeg.q).map((g) => mod(curSeg.root + g)), ct = QUAL[curSeg.q].iv.map((x) => mod(curSeg.root + x));
        const r = inst.range(), out = [];
        for (let m = r.lo; m <= r.hi; m++) {
          const pc = mod(m);
          if (pc === curSeg.root) out.push({ midi: m, cls: 'root', label: 'R' });
          else if (gt.includes(pc)) out.push({ midi: m, cls: 'gt', label: pc === mod(curSeg.root + guideTones(curSeg.q)[0]) ? '3' : '7' });
          else if (ct.includes(pc)) out.push({ midi: m, cls: 'ct' });
        }
        inst.mark('q', out);
      } else if (you !== 'm') inst.clear('q');
    }

    function start() {
      stop();
      audio.unlock();
      if (!tl) load();
      notes = []; secs = []; curSec = -1; curSeg = null;
      const per = tl.beats / secBeats;
      bk = buildBacking(tl, { tempo: o.tempo, style: 'swing', countIn: 1, choruses: o.choruses, compIf: (g) => roleOf(Math.floor(g / secBeats))[1] === 'c' });
      const ev = bk.events.slice(), spb = bk.spb, T = (b) => bk.startT + swingPos(b, bk.sw) * spb;
      const [lo, hi] = inst.type === 'guitar' ? [52, 79] : [55, 81];
      for (let k = 0; k < nSec(); k++) {
        const r = roleOf(k), s0 = k * secBeats, within = (k % per) * secBeats;
        const secMel = melody.filter((n) => n.beat >= within && n.beat < within + secBeats).map((n) => ({ ...n, beat: n.beat - within + s0 }));
        secs.push({ k, role: r, melody: secMel, score: null });
        const shape = shapeFor(inst, secMel.map((n) => n.midi));
        ev.push({ t: bk.startT + s0 * spb, ui: () => enterSec(k, shape) });
        if (r[1] === 'm' && full) full.filter((n) => n.beat >= within && n.beat < within + secBeats).forEach((n) => ev.push({ t: T(n.beat - within + s0), fn: (at, bus) => audio.playNote(n.midi, { time: at, dur: Math.max(0.2, n.dur * spb * 0.95), vel: 0.7, voice: 'guitar', dest: bus }) }));
        else if (r[1] === 'm') secMel.forEach((n) => ev.push({ t: T(n.beat), fn: (at, bus) => audio.playNote(n.midi, { time: at, dur: Math.max(0.2, n.dur * spb * 0.95), vel: 0.9, voice: tVoice(), dest: bus }) }));
        if (r[1] === 's') {
          const segs = bk.segments.filter((g) => g.gStart >= s0 && g.gStart < s0 + secBeats).map((g) => ({ ...g, gStart: g.gStart - s0 }));
          // 老師的即興也用一條固定的指法（不然同一個音的所有位置會一起亮）
          const sol = genSolo(segs, { lo, hi, totalBeats: secBeats, sw: bk.sw }), sh = shapeFor(inst, sol.map((n) => n.midi));
          sol.forEach((n, i) => { const p = sh[i]?.s != null ? sh[i] : undefined; ev.push({ t: bk.startT + (n.beat + s0) * spb, fn: (at, bus) => audio.playNote(n.midi, { time: at, dur: Math.max(0.2, n.dur * spb * 0.95), vel: 0.9, voice: tVoice(), dest: bus }), ui: () => { inst.flash(n.midi, 'ok', p); inst.scrollTo(n.midi, p); } }); });
        }
        if (r[0] === 'm' && o.guide) secMel.forEach((n, i) => ev.push({ t: T(n.beat) - Math.min(0.5, (n.beat - (secMel[i - 1]?.beat ?? n.beat - 1)) * 0.5) * spb, ui: () => guideNote(k, i, shape) }));
        ev.push({ t: bk.startT + (s0 + secBeats + 0.3) * spb, ui: () => judge(k) });
      }
      bk.segments.forEach((g) => ev.push({ t: g.t0, ui: () => { curSeg = g; marksFor(); highlight(); } }));
      tr = new audio.Transport();
      tr.onEnd = end;
      playing = true;
      ui.result.replaceChildren();
      drawChart();
      tr.start(ev);
    }
    function highlight() {
      if (curSeg) sheetBar(curSeg.bar);
      const cells = ui.stage.querySelectorAll('.chart .cell');
      cells.forEach((c, i) => c.classList.toggle('now', !!curSeg && curSeg.idx === i));
    }
    function enterSec(k, shape) {
      curSec = k; mShape = shape;
      const r = roleOf(k)[0];
      inst.muted = r === 'c' && o.comp === 'rhythm';
      drawChart();
      highlight();
      const box = ui.stage.querySelector('.staff-box:not(.lead-sheet)');
      box.replaceChildren();
      if (r === 'm' && !o.sheet) {
        // 這一段的旋律譜（以小節切開、休止符補滿）
        const sm = secs[k].melody, s0 = k * secBeats, seq = [];
        for (let bar = 0; bar < secBeats / 4; bar++) {
          const b0 = s0 + bar * 4, inBar = sm.filter((n) => n.beat >= b0 && n.beat < b0 + 4);
          let t = b0;
          inBar.forEach((n) => { if (n.beat > t) seq.push({ midi: null, dur: n.beat - t }); const d = Math.min(n.dur, b0 + 4 - n.beat); seq.push({ midi: n.midi, dur: d }); t = n.beat + d; });
          if (t < b0 + 4) seq.push({ midi: null, dur: b0 + 4 - t });
        }
        const host = h('div');
        box.append(host);
        renderStaff(host, seq, { flat: FLAT_KEYS.has(tl.key), guitar: inst.type === 'guitar' });
      } else if (r === 'c' && o.comp === 'rhythm') box.append(h('p', { class: 'muted' }, L('🥁 點指板任何地方就會刷出現在的和弦。試試 Charleston 節奏：第 1 拍，和第 2 拍的反拍（「1、 2 &」）。', '🥁 Tap anywhere to play the current chord. Try the Charleston rhythm: beat 1 and the “and” of 2.', '🥁 指板のどこを押しても今のコードが鳴ります。チャールストン・リズム（1 拍目と 2 拍目の裏）を試そう。')));
      else if (r === 'c') box.append(h('p', { class: 'muted' }, L('🎹 照著指板上的 R、3、7 彈這個和弦（可以一個一個點）。換和弦時手不用大移動。', '🎹 Play the R, 3, 7 shown on the board (one by one is fine). Notice how little your hand moves between chords.', '🎹 指板の R・3・7 を弾こう（1 音ずつで OK）。コードチェンジで手がほとんど動かないことに注目。')));
      else if (r === 's') box.append(h('p', { class: 'muted' }, L('🔥 換你即興！換和弦時落在 3 或 7 度（橘色）。', '🔥 Your solo! Land on the 3rd or 7th (orange) when the chord changes.', '🔥 あなたのアドリブ！コードチェンジで 3 度か 7 度（オレンジ）に着地。')));
      marksFor();
    }
    function guideNote(k, i, shape) {
      if (curSec !== k) return;
      const m = secs[k].melody, at = (j) => (inst.type === 'guitar' && shape[j]?.s != null ? { pos: shape[j] } : { midi: m[j].midi });
      const marks = [{ ...at(i), cls: 'next', label: String(i + 1) }];
      inst.mark('q', marks);
    }

    const off = inst.onPress((midi, { time }) => {
      if (!playing || !tr) return;
      const beat = (tr.elapsed(time) - bk.startT) / bk.spb;
      notes.push({ beat, midi });
      if (curSec >= 0 && roleOf(curSec)[0] === 'c' && o.comp === 'rhythm' && curSeg) {
        const v = voiceChord(curSeg.root, curSeg.q, null);
        audio.playChord(v, { voice: 'ep', dur: bk.spb * 1.2, vel: 0.7, strum: 0.006 });
      }
    });

    function judge(k) {
      const s = secs[k], s0 = k * secBeats, r = s.role[0];
      const mine = notes.filter((n) => n.beat >= s0 - 0.4 && n.beat < s0 + secBeats - 0.25);
      let score = 0, tip = '';
      const grid = (b) => { const f = b - Math.floor(b), g = [0, bk.sw, 1].reduce((x, y) => (Math.abs(y - f) < Math.abs(x - f) ? y : x), 0); return f - g; };
      const timing = () => { if (!mine.length) return 0; const d = mine.map((n) => grid(n.beat)), b = median(d); const frac = d.reduce((x, y) => x + Math.abs(y - b), 0) / d.length / 0.5; return Math.max(0, Math.min(1, 1 - (frac - 0.08) / 0.17)); }; // 誤差佔八分音符的比例：亂點約 25%
      if (r === 'm') {
        const eq = (a, b) => (o.exact ? a.midi === b.midi : mod(a.midi) === mod(b.midi));
        const pairs = lcs(s.melody, mine, eq);
        const pitch = pairs.length / Math.max(s.melody.length, mine.length, 1);
        const diffs = pairs.map(([a, b]) => Math.abs(mine[b].beat - swingPos(s.melody[a].beat, bk.sw)));
        const bias = median(pairs.map(([a, b]) => mine[b].beat - swingPos(s.melody[a].beat, bk.sw)));
        const rh = diffs.length ? Math.max(0, 1 - (diffs.reduce((x, y) => x + Math.abs(y - Math.abs(bias)), 0) / diffs.length) / 0.6) : 0;
        score = Math.round(100 * (0.7 * pitch + 0.3 * rh));
        tip = pitch < 0.6 ? L('旋律還不熟：先用「導航」慢速跑幾次。', 'Melody not yet learned: run it slowly with the guide on.', 'メロディがまだ：ガイドを付けてゆっくり。') : rh < 0.6 ? L('音對了，拍子要更貼近。', 'Right notes – tighten the timing.', '音は合っています。タイミングをもっと正確に。') : '';
      } else if (r === 'c') {
        const per = (mine.length / (secBeats / 4));
        const dens = per < 0.6 ? per / 0.6 : per > 6 ? Math.max(0, 1 - (per - 6) / 4) : 1;
        if (o.comp === 'rhythm') {
          score = Math.round(100 * (0.65 * timing() + 0.35 * dens));
          tip = dens < 1 ? (per < 0.6 ? L('伴奏太少了：每小節至少刷 1–2 下。', 'Too sparse: hit at least 1–2 times per bar.', '少なすぎ：1 小節に 1〜2 回は。') : L('刷太多了：伴奏要留空間給主奏。', 'Too busy: leave space for the soloist.', '多すぎ：ソロのためにスペースを。')) : '';
        } else {
          const segAt = (b) => bk.segments.find((g) => b + 0.3 >= g.gStart && b + 0.3 < g.gStart + g.beats);
          const ct = mine.filter((n) => { const g = segAt(n.beat); return g && QUAL[g.q].iv.includes(mod(n.midi - g.root)); }).length / Math.max(1, mine.length);
          score = Math.round(100 * (0.5 * ct + 0.3 * timing() + 0.2 * dens));
          tip = ct < 0.7 ? L('有些音不在和弦裡：照指板上的 R、3、7 彈。', 'Some notes weren’t in the chord – use the R, 3, 7 shown.', 'コード外の音あり：表示の R・3・7 を。') : '';
        }
      } else {
        const segs = bk.segments.filter((g) => g.gStart >= s0 && g.gStart < s0 + secBeats).map((g) => ({ ...g, gStart: g.gStart - s0 }));
        const res = analyzeImprov(mine.map((n) => ({ ...n, beat: n.beat - s0 })), segs, { totalBeats: secBeats, keyPc: tl.key, sw: bk.sw, spb: bk.spb, assisted: o.hints });
        score = res.total;
        tip = res.tips?.[0] || '';
      }
      s.score = score; s.tip = tip;
      recordHit('songs', score >= 70);
      drawChart();
      highlight();
    }

    function end() {
      playing = false; tr = null; inst.muted = false; curSec = -1; curSeg = null;
      inst.clear('q');
      const done = secs.filter((s) => s.score != null);
      const avg = done.length ? Math.round(done.reduce((a, s) => a + s.score, 0) / done.length) : 0;
      recordSession('songs', avg, { song: song.id, tempo: o.tempo });
      drawChart();
      const byRole = ['c', 'm', 's'].map((r) => { const l = done.filter((s) => s.role[0] === r); return { r, n: l.length, avg: l.length ? Math.round(l.reduce((a, s) => a + s.score, 0) / l.length) : null }; }).filter((x) => x.n);
      const weakest = byRole.slice().sort((a, b) => a.avg - b.avg)[0];
      const advice = !weakest ? '' : weakest.r === 'm' ? L('主旋律最弱：先在「導航」開著、速度調慢，把旋律背起來。爵士樂手都是先把旋律唱熟才開始即興。', 'Melody is weakest: learn it slowly with the guide on. Jazz players learn the melody before soloing.', 'メロディが一番弱い：ガイドを付けてゆっくり覚えよう。ジャズではまずメロディを覚えてからアドリブします。')
        : weakest.r === 'c' ? L('伴奏最弱：伴奏的重點是穩定的拍子和留白，不是彈很多。試試只彈 Charleston 節奏。', 'Comping is weakest: steady time and space matter more than many notes. Try only the Charleston rhythm.', '伴奏が一番弱い：たくさん弾くより安定したリズムと間が大事。チャールストンだけで弾いてみよう。')
        : L('即興最弱：先在每個和弦的第一拍彈 3 或 7 度，其他地方少彈一點。', 'Solo is weakest: play the 3rd or 7th on beat 1 of each chord and play less elsewhere.', 'アドリブが一番弱い：各コードの 1 拍目に 3 か 7 度を置き、他は少なめに。');
      const tips = done.filter((s) => s.tip).slice(0, 4).map((s) => h('li', null, `${Math.floor(s.k / (tl.beats / secBeats)) + 1}-${secName(s.k)} ${ROLE[s.role[0]].icon}：${s.tip}`));
      ui.result.replaceChildren(big(String(avg), 'score-big'), h('div', { class: 'report' },
        h('p', null, byRole.map((x) => `${ROLE[x.r].icon}${ROLE[x.r].name()} ${x.avg}`).join('　')),
        advice ? h('p', null, advice) : '',
        tips.length ? h('ul', { class: 'moments' }, tips) : ''));
    }

    ui.actions.append(btn('▶ ' + L('開始', 'Start', 'スタート'), start, 'primary'), btn('■ ' + L('停止', 'Stop', 'ストップ'), () => { const was = playing; stop(); if (was) end(); }));
    load();
    return () => { stop(); off(); inst.clear(); };
  },
};
