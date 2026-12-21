import { h, L, shell, chips, toggle, btn, field, select, toast } from '../ui.js';
import * as audio from '../audio.js';
import { buildTimeline, PROGRESSIONS, keyName, SCALE_NAMES, QUAL, FLAT_KEYS } from '../theory.js';
import { buildBacking } from '../backing.js';
import { InstrumentView } from '../instrument.js';
import { analyzeImprov } from '../scoring.js';
import { modeOpts, recordSession, settings } from '../store.js';
import { pickKey, keyOptions, progOptions, big } from './common.js';
import { mic } from '../micinput.js';
import { genSolo } from '../phrases.js';
import { improveSolo } from '../improve.js';
import { shapeFor } from './phrase.js';
import { findLicks } from '../licks.js';
import { toggleMic } from '../app.js';

export function tempoField(o, min = 50, max = 240) {
  const lab = h('b', null, String(o.tempo));
  const input = h('input', { type: 'range', min, max, step: 5, value: o.tempo, oninput: (e) => { o.tempo = +e.target.value; lab.textContent = String(o.tempo); } });
  return field(h('span', null, L('速度 ', 'Tempo ', 'テンポ '), lab, ' BPM'), input);
}

function makeMode(kind) {
  const assisted = kind === 'assist', recMode = kind === 'record';
  const id = kind;
  return {
    id, icon: assisted ? '🧭' : recMode ? '🎙️' : '🎷', cat: 'improv',
    title: () => (assisted ? L('輔助即興', 'Assisted improv', 'アシスト・アドリブ') : recMode ? L('錄音即興（真樂器）', 'Record a solo (real instrument)', '録音アドリブ（本物の楽器）') : L('自由即興', 'Free improv', 'フリー・アドリブ')),
    desc: () => (recMode ? L('拿真的吉他或鋼琴跟著伴奏彈，錄下來回放、存檔並評分', 'Play your real guitar or piano with the band – record, listen back, save and get scored', '本物のギターやピアノで伴奏に合わせて弾き、録音・再生・保存して採点') : assisted ? L('伴奏播放時，指板即時顯示可彈的音，結束後評分', 'Backing track + live note map, scored at the end', '伴奏に合わせて弾ける音を指板にリアルタイム表示、最後に採点') : L('沒有提示，只有伴奏和你的耳朵，結束後評分', 'No hints – just the band and your ears. Scored.', 'ヒントなし。伴奏と自分の耳だけで弾き、最後に採点')),
    mount(root, { inst, go }) {
      const o = modeOpts(id, { prog: assisted ? 'maj7' : '251', key: 'random', tempo: assisted ? 90 : 110, style: 'swing', choruses: 2, hint: 'scale', label: settings().hintLabel || 'degree', preview: true, chart: true });
      const ui = shell(root, {
        intro: recMode
          ? L('用手機麥克風收音（原聲吉他、鋼琴），或用導線／音訊介面接電吉他。按「開始」會打開麥克風、和樂團一起錄音。請戴耳機，不然伴奏會被收進去。單音旋律偵測最準，和弦不會被評分。', 'Use the phone mic (acoustic guitar, piano) or a cable / audio interface (electric guitar). Start opens the mic and records you with the band. Wear headphones so the backing isn’t picked up. Single-note lines are detected best; chords aren’t scored.', 'スマホのマイク（アコギ・ピアノ）か、ケーブル／オーディオインターフェース（エレキ）で入力。「スタート」でマイクがオンになり、バンドと一緒に録音します。伴奏が入らないようイヤホンを使ってください。単音のメロディが最もよく検出されます（和音は採点しません）。')
          : assisted
          ? L('按「開始」後有一小節預備拍。指板上：紅＝根音、橘＝3/7 導音、黃＝其他和弦音、灰＝音階音。跟著和弦變化即興吧！', 'Press Start (one bar count-in). Red = root, orange = 3rd/7th, yellow = other chord tones, grey = scale tones. Improvise over the changes!', '「スタート」で 1 小節のカウントが入ります。指板：赤＝ルート、オレンジ＝3/7 度のガイドトーン、黄＝その他のコードトーン、灰＝スケール音。コードの流れに乗ってアドリブしよう！')
          : L('沒有任何位置提示。靠耳朵與記憶即興，結束後會分析你的和聲、節奏與樂句。', 'No position hints. Improvise by ear; afterwards you get an analysis of harmony, rhythm and phrasing.', '位置のヒントはありません。耳と記憶でアドリブし、終了後にハーモニー・リズム・フレーズを分析します。'),
        options: [
          field(L('和弦進行', 'Progression', 'コード進行'), select(progOptions(), o.prog, (v) => { o.prog = v; build(); })),
          field(L('調', 'Key', 'キー'), select(keyOptions(), o.key, (v) => { o.key = v; build(); })),
          tempoField(o),
          field(L('風格', 'Style', 'スタイル'), chips([{ v: 'swing', label: 'Swing' }, { v: 'bossa', label: 'Bossa' }], o.style, (v) => { o.style = v; })),
          field(L('次數 (chorus)', 'Choruses', '回数（コーラス）'), chips([1, 2, 3, 4].map((v) => ({ v, label: String(v) })), o.choruses, (v) => { o.choruses = v; })),
          assisted ? field(L('提示內容', 'Hints', 'ヒント内容'), chips([{ v: 'scale', label: L('和弦音+音階', 'Chord + scale', 'コードトーン＋スケール') }, { v: 'chord', label: L('只有和弦音', 'Chord tones', 'コードトーンのみ') }, { v: 'guide', label: L('只有 3/7 導音', 'Guide tones 3/7', '3/7 度ガイドトーンのみ') }], o.hint, (v) => { o.hint = v; })) : null,
          assisted ? field(L('標記文字', 'Labels', '表示ラベル'), chips([{ v: 'degree', label: L('級數', 'Degrees', '度数') }, { v: 'name', label: L('音名', 'Names', '音名') }, { v: 'none', label: L('無', 'None', 'なし') }], o.label, (v) => { o.label = v; })) : null,
          assisted ? toggle(L('預告下一個和弦（最後一拍）', 'Preview next chord (last beat)', '次のコードを予告（最後の拍）'), o.preview, (v) => { o.preview = v; }) : toggle(L('顯示和弦譜', 'Show chord chart', 'コード譜を表示'), o.chart, (v) => { o.chart = v; drawChart(); }),
        ].filter(Boolean),
      });
      let tl, key, tr, bk, notes = [], playing = false, curSeg = -1, lastRun = null, rec = null, recUrl = null;
      const stop = () => { if (tr) tr.stop(); tr = null; playing = false; curSeg = -1; inst.clear('hint'); inst.clear('next'); if (rec) stopRec(); };
      // ---- 錄音：把伴奏和麥克風混在一起錄 ----
      function startRec() {
        const ctx = audio.ready(), dest = ctx.createMediaStreamDestination();
        const dl = ctx.createDelay(1);
        dl.delayTime.value = Math.min(0.6, audio.latency() + 0.03); // 你聽到伴奏有延遲，彈進來的聲音也有延遲：把伴奏往後對齊
        audio.outputNode().connect(dl); dl.connect(dest);
        const g = ctx.createGain(); g.gain.value = 1.2;
        mic.source.connect(g); g.connect(dest);
        const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t));
        const mr = new MediaRecorder(dest.stream, type ? { mimeType: type } : undefined);
        const chunks = [];
        mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        const done = new Promise((ok) => { mr.onstop = () => ok(new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' })); });
        mr.start(1000);
        rec = { mr, done, cleanup: () => { try { audio.outputNode().disconnect(dl); } catch { /* ignore */ } try { mic.source.disconnect(g); } catch { /* ignore */ } } };
      }
      function stopRec() {
        const r = rec; rec = null;
        if (!r) return null;
        if (r.mr.state !== 'inactive') r.mr.stop();
        return r.done.then((blob) => { r.cleanup(); if (recUrl) URL.revokeObjectURL(recUrl); recUrl = URL.createObjectURL(blob); return { url: recUrl, ext: /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm' }; });
      }
      function recBox(r) {
        const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
        return h('div', { class: 'rec-box' }, h('h4', null, '🎙️ ' + L('你的錄音（含伴奏）', 'Your recording (with band)', 'あなたの録音（伴奏入り）')),
          h('audio', { controls: true, src: r.url, preload: 'auto' }),
          h('a', { class: 'btn small', href: r.url, download: `fretmind-${stamp}.${r.ext}` }, '⬇ ' + L('存到手機', 'Save', '保存')));
      }
      function build() {
        stop();
        key = o.key === 'random' ? pickKey() : +o.key;
        const prog = PROGRESSIONS.find((p) => p.id === o.prog) || PROGRESSIONS[0];
        tl = buildTimeline(prog, key);
        ui.result.replaceChildren();
        drawChart();
      }
      function drawChart() {
        ui.info.replaceChildren(h('div', { class: 'ctx' }, h('b', null, `${L('調', 'Key', 'キー')} ${keyName(key, tl.minor)}`), ` · ${L(tl.prog.zh, tl.prog.en, tl.prog.ja)}`));
        const showChart = assisted || o.chart;
        const segNow = curSeg >= 0 ? bk.segments[curSeg] : null;
        const chart = h('div', { class: 'chart' + (showChart ? '' : ' hidden-chart') });
        for (let b = 0; b < tl.bars; b++) {
          const bar = h('div', { class: 'bar' });
          tl.chords.forEach((c, i) => {
            if (c.bar !== b) return;
            bar.append(h('div', { class: 'cell' + (segNow && segNow.idx === i ? ' now' : '') }, showChart ? h('b', null, c.sym) : '•'));
          });
          chart.append(bar);
        }
        const nowBox = h('div', { class: 'now-box' });
        if (segNow && (assisted || o.chart)) {
          const nx = bk.segments[curSeg + 1];
          nowBox.append(h('div', { class: 'now-sym' }, segNow.sym), assisted ? h('div', { class: 'now-scale' }, `${keyName(segNow.root)} ${SCALE_NAMES[QUAL[segNow.q].scale]}`) : '', nx && nx.sym !== segNow.sym ? h('div', { class: 'now-next' }, L('下一個：', 'Next: ', '次：') + nx.sym) : '');
        } else if (segNow) nowBox.append(h('div', { class: 'now-sym' }, `${L('第', 'Bar ', '')}${segNow.bar + 1}${L(' 小節', '', ' 小節目')}`));
        else if (playing) nowBox.append(h('div', { class: 'now-sym' }, L('預備…', 'Count-in…', 'カウント…')));
        ui.stage.replaceChildren(nowBox, chart);
      }
      function hintsFor(seg, layer, cls) {
        const marks = InstrumentView.chordMarks(seg.root, seg.q, { mode: o.hint, label: o.label, ctxFlat: FLAT_KEYS.has(tl.ctxKey) });
        if (cls) marks.forEach((m) => { m.cls = cls; });
        inst.mark(layer, marks);
      }
      async function start() {
        stop();
        audio.unlock();
        if (recMode) {
          if (!window.MediaRecorder) { toast(L('這個瀏覽器不支援錄音', 'Recording isn’t supported in this browser', 'このブラウザは録音に対応していません')); return; }
          if (!(await toggleMic(true))) return;
        }
        if (o.key === 'random') build();
        notes = [];
        bk = buildBacking(tl, { tempo: o.tempo, style: o.style, countIn: 1, choruses: o.choruses });
        const ev = bk.events.slice();
        bk.segments.forEach((s, i) => {
          ev.push({ t: s.t0, ui: () => {
            curSeg = i; drawChart();
            inst.clear('next');
            if (assisted) hintsFor(s, 'hint');
          } });
          if (assisted && o.preview && s.beats >= 2) {
            const nx = bk.segments[i + 1];
            if (nx && !(nx.root === s.root && nx.q === s.q)) ev.push({ t: s.t1 - bk.spb, ui: () => hintsFor(nx, 'next', 'next') });
          }
        });
        tr = new audio.Transport();
        tr.onEnd = () => finish();
        playing = true;
        drawChart();
        tr.start(ev);
        if (recMode) startRec();
        ui.result.replaceChildren(h('p', { class: 'muted' }, recMode ? '🔴 ' + L('錄音中…拿起樂器彈吧！', 'Recording… play your instrument!', '録音中…楽器を弾こう！') : L('演奏中…按下方的指板/鍵盤即興。', 'Playing… improvise on the instrument below.', '演奏中…下の指板／鍵盤でアドリブしよう。')));
      }
      const off = inst.onPress((midi, { time, pos }) => {
        if (!playing || !tr) return;
        const t = tr.elapsed(time) - bk.startT;
        const beat = t / bk.spb;
        if (beat < -0.6) return;
        notes.push({ beat, midi, pos: pos && pos.s != null ? { s: pos.s, f: pos.f } : undefined }); // 記下實際按的位置
      });
      function finish(playedBeats) {
        const totalBeats = Math.max(4, Math.min(bk.totalBeats, playedBeats ?? bk.totalBeats));
        const segs = bk.segments.filter((s) => s.gStart < totalBeats);
        playing = false; curSeg = -1;
        inst.clear('hint'); inst.clear('next');
        drawChart();
        const recP = recMode ? stopRec() : null;
        const res = analyzeImprov(notes, segs, { totalBeats, blues: tl.blues, keyPc: key, sw: bk.sw, spb: bk.spb, assisted });
        res.totalBeats = totalBeats;
        lastRun = { notes: notes.slice(), tl, o: { ...o }, key, segs, totalBeats, sw: bk.sw, spb: bk.spb };
        if (!res.tooFew) recordSession(id, res.total, { prog: o.prog, tempo: o.tempo });
        report(res, segs);
        if (recP) recP.then((r) => { const box = ui.result.querySelector('.report'); if (r && box) box.prepend(recBox(r)); });
      }
      function report(res, segs) {
        const box = h('div', { class: 'report' });
        if (res.tooFew) { box.append(h('p', null, res.tips[0])); ui.result.replaceChildren(box); return; }
        box.append(h('div', { class: 'grade-row' }, h('div', { class: 'grade g-' + res.grade }, res.grade), h('div', null, h('div', { class: 'score-big' }, String(res.total)), h('div', { class: 'muted' }, L(`${res.count} 個音・${res.phrases} 個樂句`, `${res.count} notes · ${res.phrases} phrases`, `${res.count} 音・${res.phrases} フレーズ`)))));
        box.append(h('div', { class: 'metrics' }, res.metrics.map((m) => h('div', { class: 'metric' },
          h('div', { class: 'm-top' }, h('span', null, m.name), h('b', null, m.score)),
          h('div', { class: 'meter' }, h('i', { style: { width: m.score + '%' } })),
          h('div', { class: 'm-detail' }, m.detail)))));
        if (assisted) box.append(h('p', { class: 'muted' }, 'ℹ️ ' + L('輔助模式下，「彈對的音」是提示幫你的，所以和聲只佔很少分數。分數主要看：強拍落在哪個音、換和弦怎麼走、時間感、樂句和動機。', 'In assisted mode the hints give you the right notes, so harmony counts very little. The score is mostly about which notes land on strong beats, how you move through changes, time feel, phrasing and motifs.', 'アシストモードでは「正しい音」はヒントのおかげなので、ハーモニーの配点はごくわずか。採点の中心は、強拍の音選び・コードチェンジのつなぎ・タイム感・フレーズ・モチーフです。')));
        const used = lastRun ? findLicks(lastRun.notes) : [];
        if (used.length) box.append(h('p', { class: 'good' }, '🧠 ' + L('你用了學過的樂句：', 'You used learned licks: ', '覚えたフレーズを使いました：') + used.map((u) => `${u.lick.name()}（${L(`第 ${Math.floor(u.beat / 4) + 1} 小節`, `bar ${Math.floor(u.beat / 4) + 1}`, `${Math.floor(u.beat / 4) + 1} 小節目`)}）`).join('、') + L(' 👍 這就是把語彙用進即興！', ' 👍 That’s vocabulary in action!', ' 👍 語彙をアドリブに活かせています！')));
        if (res.moments.length) box.append(...[h('h4', null, '🔍 ' + L('差在哪裡（具體位置）', 'Where it fell short', 'どこが足りなかったか（具体的な位置）')),
          h('ol', { class: 'moments' }, res.moments.map((m) => h('li', null, m.text))),
          res.momentCount > res.moments.length ? h('p', { class: 'muted' }, L(`另外還有 ${res.momentCount - res.moments.length} 處類似的地方。`, `${res.momentCount - res.moments.length} more similar spots.`, `ほかにも似た箇所が ${res.momentCount - res.moments.length} か所あります。`)) : null].filter(Boolean));
        const impBox = h('div', { class: 'improve-box' });
        box.append(h('div', { class: 'actions' }, btn('✨ ' + L('幫我改好（聽聽看差在哪）', 'Improve my solo (hear the difference)', '改良してもらう（違いを聴く）'), () => improveMine(impBox), 'primary'), btn('🎷 ' + L('聽示範', 'Hear a demo', 'デモを聴く'), demo)), impBox);
        box.append(timeline(res, segs));
        if (res.praise) box.append(h('p', { class: 'good' }, '👍 ' + res.praise));
        if (res.tips.length) box.append(h('h4', null, L('下次可以試試', 'Try next time', '次はこれを試そう')), h('ul', null, res.tips.map((t) => h('li', null, t))));
        if (res.next) box.append(h('p', { class: 'next-rec' }, '➡ ' + L(res.next.zh, res.next.en, res.next.ja), ' ', btn(L('前往', 'Go', '行く'), () => go(res.next.mode), 'small')));
        ui.result.replaceChildren(box);
        box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      function timeline(res, segs) {
        const total = res.totalBeats;
        const wrap = h('div', { class: 'tl' });
        const W = 100 / total;
        segs.forEach((s) => wrap.append(h('div', { class: 'tl-seg', style: { left: s.gStart * W + '%', width: s.beats * W + '%' } }, s.sym)));
        const lo = Math.min(...res.perNote.map((p) => p.midi)), hi = Math.max(...res.perNote.map((p) => p.midi));
        res.perNote.forEach((p) => wrap.append(h('i', { class: 'tl-n ' + p.cls + (p.resolved ? ' res' : ''), title: p.deg, style: { left: Math.max(0, p.beat) * W + '%', bottom: (hi === lo ? 50 : ((p.midi - lo) / (hi - lo)) * 80 + 10) + '%' } })));
        return h('div', null, h('h4', null, L('演奏時間軸', 'Your solo', '演奏タイムライン')), wrap,
          h('div', { class: 'legend' }, ['chord', 'tension', 'blue', 'outside'].map((c) => h('span', null, h('i', { class: 'tl-n ' + c }), { chord: L('和弦音', 'Chord', 'コードトーン'), tension: L('延伸音', 'Tension', 'テンション'), blue: L('藍調音', 'Blue', 'ブルーノート'), outside: L('外音', 'Outside', 'アウト') }[c]))));
      }
      /** 在伴奏上播放一串音（回放、示範、改良版），指板同步亮出位置 */
      /** 位置：有記錄就用你實際按的；改過的音挑離前後位置最近的一格；示範（沒有記錄）才整句推算 */
      function placeNotes(list) {
        if (inst.type !== 'guitar' || !list.some((n) => n.pos)) return shapeFor(inst, list.map((n) => n.midi));
        return list.map((n, i) => {
          if (n.pos) return n.pos;
          let ref = null;
          for (let d = 1; d < list.length && !ref; d++) ref = list[i - d]?.pos || list[i + d]?.pos || null;
          const c = inst.positions(n.midi);
          if (!c.length) return undefined;
          return ref ? c.reduce((a, b) => (Math.abs(b.f - ref.f) + Math.abs(b.s - ref.s) * 0.7 < Math.abs(a.f - ref.f) + Math.abs(a.s - ref.s) * 0.7 ? b : a)) : c[0];
        });
      }
      function playOver(r, list, onDone) {
        stop();
        audio.unlock();
        const b2 = buildBacking(r.tl, { tempo: r.o.tempo, style: r.o.style, countIn: 1, choruses: r.o.choruses });
        const ev = b2.events.slice();
        const sorted = list.slice().sort((x, y) => x.beat - y.beat);
        const shape = placeNotes(sorted);
        sorted.forEach((n, i) => ev.push({ t: b2.startT + n.beat * b2.spb, fn: (at, bus) => audio.playNote(n.midi, { time: at, dur: Math.max(0.2, (n.dur ?? 0.5) * b2.spb * 0.95), voice: inst.voice, vel: 0.95, dest: bus }), ui: () => inst.flash(n.midi, n.changed ? 'chg' : 'ok', shape[i]?.s != null ? shape[i] : undefined) }));
        bk = b2;
        b2.segments.forEach((sg, i) => ev.push({ t: sg.t0, ui: () => { curSeg = i; drawChart(); } }));
        tr = new audio.Transport();
        tr.onEnd = () => { curSeg = -1; tr = null; drawChart(); onDone && onDone(); };
        tr.start(ev);
      }
      function replay() {
        if (!lastRun || playing) { if (!lastRun) toast(L('先演奏一次', 'Play once first', 'まず一度演奏してください')); return; }
        playOver(lastRun, lastRun.notes);
      }
      // ---- 🎷 示範：產生幾個版本、挑分數最好的來彈 ----
      function demo() {
        if (playing) return;
        if (o.key === 'random' && !lastRun) build();
        const r = { tl, o: { ...o }, key };
        const b2 = buildBacking(tl, { tempo: o.tempo, style: o.style, countIn: 1, choruses: o.choruses });
        const [lo, hi] = inst.type === 'guitar' ? [52, 79] : [55, 81];
        let best = null;
        for (let i = 0; i < 8; i++) {
          const solo = genSolo(b2.segments, { lo, hi, totalBeats: b2.totalBeats, sw: b2.sw });
          const res = analyzeImprov(solo, b2.segments, { totalBeats: b2.totalBeats, blues: tl.blues, keyPc: key, sw: b2.sw, spb: b2.spb });
          if (!best || res.total > best.res.total) best = { solo, res };
        }
        ui.result.replaceChildren(h('p', { class: 'muted' }, '🎷 ' + L('示範演奏中…注意聽：句子之間的留白、換和弦時落在 3／7 度、下一句沿用上一句的形狀。指板會亮出每個音的位置。', 'Demo playing… listen for the space between phrases, landing on 3rds/7ths at chord changes, and phrases that reuse the previous shape. The fretboard shows each note.', 'デモ演奏中…フレーズ間の間、コードチェンジで 3・7 度に着地するところ、前のフレーズの形を使い回すところに注目。指板に各音の位置が光ります。')));
        playOver(r, best.solo, () => {
          const box = h('div', { class: 'report' }, h('h4', null, '🎷 ' + L('剛才的示範', 'The demo you just heard', 'いまのデモ')),
            h('p', null, L(`示範得分 ${best.res.total}（${best.res.grade}）。這是同一套評分標準下的參考答案。`, `Demo score ${best.res.total} (${best.res.grade}) – a reference under the same scoring.`, `デモの得点 ${best.res.total}（${best.res.grade}）。同じ採点基準での参考例です。`)),
            timeline({ ...best.res, totalBeats: b2.totalBeats }, b2.segments),
            h('div', { class: 'actions' }, btn('🔁 ' + L('再聽一次示範', 'Hear the demo again', 'もう一度デモを聴く'), () => playOver(r, best.solo))));
          ui.result.replaceChildren(box);
        });
      }
      // ---- ✨ 幫我改好 ----
      function improveMine(holder) {
        const r = lastRun;
        if (!r) return;
        const [lo, hi] = inst.type === 'guitar' ? [40, 88] : [36, 96];
        const imp = improveSolo(r.notes, r.segs, { sw: r.sw, totalBeats: r.totalBeats, lo, hi });
        const before = analyzeImprov(r.notes, r.segs, { totalBeats: r.totalBeats, blues: r.tl.blues, keyPc: r.key, sw: r.sw, spb: r.spb, assisted });
        const after = analyzeImprov(imp.notes, r.segs, { totalBeats: r.totalBeats, blues: r.tl.blues, keyPc: r.key, sw: r.sw, spb: r.spb, assisted });
        const shown = imp.changes.slice(0, 10);
        holder.replaceChildren(
          h('h4', null, '✨ ' + L('改良版', 'Improved version', '改良版')),
          h('p', null, L(`保留你的節奏和旋律走向，改了 ${imp.changes.length} 個地方：${before.total} 分（${before.grade}）→ ${after.total} 分（${after.grade}）`, `Kept your rhythm and contour, changed ${imp.changes.length} things: ${before.total} (${before.grade}) → ${after.total} (${after.grade})`, `あなたのリズムと流れはそのまま、${imp.changes.length} か所を修正：${before.total} 点（${before.grade}）→ ${after.total} 点（${after.grade}）`)),
          h('div', { class: 'actions' },
            btn('▶ ' + L('聽我的原版', 'Hear my original', '自分の元の演奏'), () => playOver(r, r.notes)),
            btn('✨ ' + L('聽改良版', 'Hear improved', '改良版を聴く'), () => playOver(r, imp.notes), 'primary')),
          h('p', { class: 'muted' }, L('指板：綠色＝你原本彈的音（就是你按的位置），橘色＝改過的音（放在離你前後最近的位置）。', 'Board: green = your own notes at the positions you played; orange = changed notes, placed nearest to your hand.', '指板：緑＝あなたが弾いた音（押さえた位置そのまま）、オレンジ＝修正した音（前後に一番近い位置）。')),
          imp.changes.length ? h('ol', { class: 'moments' }, shown.map((c) => h('li', null, c.text))) : h('p', { class: 'good' }, L('幾乎不用改，很棒！', 'Hardly anything to change – nice!', 'ほとんど直すところなし！')),
          imp.changes.length > shown.length ? h('p', { class: 'muted' }, L(`另外還有 ${imp.changes.length - shown.length} 處小修改。`, `${imp.changes.length - shown.length} more small edits.`, `ほかに ${imp.changes.length - shown.length} か所の小さな修正。`)) : '',
          timeline({ ...after, totalBeats: r.totalBeats }, r.segs));
        holder.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      ui.actions.append(
        btn('▶ ' + L('開始', 'Start', 'スタート'), start, 'primary'),
        btn('■ ' + L('停止並評分', 'Stop & score', 'ストップして採点'), () => {
          if (playing) { const keep = tr; tr = null; const beats = (keep.elapsed() - bk.startT) / bk.spb; keep.stop(); finish(beats); } else stop();
        }),
        btn('🔁 ' + L('回放我的演奏', 'Replay my solo', '自分の演奏を再生'), replay),
        btn('🎷 ' + L('聽示範', 'Hear a demo', 'デモを聴く'), demo),
        btn('🎲 ' + L('換調', 'New key', 'キーを変える'), () => { if (o.key !== 'random') o.key = 'random'; build(); }),
      );
      build();
      return () => { stop(); off(); inst.clear(); };
    },
  };
}
export const assist = makeMode('assist');
export const free = makeMode('free');
export const record = makeMode('record');
