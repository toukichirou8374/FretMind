// 手機當音箱：把導線輸入的吉他訊號加上音箱音色，從手機喇叭／耳機放出來
import * as audio from './audio.js';

export const AMP_TONES = ['off', 'jazz', 'clean', 'crunch', 'drive'];

const PRESETS = {
  jazz:   { pre: 1.6, k: 1.2, hp: 70, bass: 4, mid: -3, midF: 700, lp: 2600, post: 0.9 },
  clean:  { pre: 1.4, k: 1.5, hp: 80, bass: 2, mid: 0, midF: 900, lp: 5200, post: 0.85 },
  crunch: { pre: 6, k: 4, hp: 100, bass: 1, mid: 4, midF: 850, lp: 4200, post: 0.5 },
  drive:  { pre: 18, k: 8, hp: 110, bass: 0, mid: 6, midF: 800, lp: 3800, post: 0.35 },
};

function curve(k) {
  const n = 2048, c = new Float32Array(n), norm = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / norm; }
  return c;
}

export class Amp {
  constructor(source) {
    const ctx = audio.ready();
    this.ctx = ctx;
    this.pre = ctx.createGain();
    this.hp = ctx.createBiquadFilter(); this.hp.type = 'highpass';
    this.shaper = ctx.createWaveShaper(); this.shaper.oversample = '4x';
    this.bass = ctx.createBiquadFilter(); this.bass.type = 'lowshelf'; this.bass.frequency.value = 180;
    this.mid = ctx.createBiquadFilter(); this.mid.type = 'peaking'; this.mid.Q.value = 0.8;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.7; // 音箱喇叭的高頻衰減
    this.out = ctx.createGain(); this.out.gain.value = 0;
    source.connect(this.pre);
    this.pre.connect(this.hp); this.hp.connect(this.shaper); this.shaper.connect(this.bass);
    this.bass.connect(this.mid); this.mid.connect(this.lp); this.lp.connect(this.out);
    this.out.connect(audio.outputNode());
    this.tone = 'off'; this.vol = 0.8;
  }
  set(tone, vol) {
    this.tone = tone; this.vol = vol;
    const p = PRESETS[tone], t = this.ctx.currentTime;
    if (!p) { this.out.gain.setTargetAtTime(0, t, 0.02); return; }
    this.pre.gain.value = p.pre;
    this.hp.frequency.value = p.hp;
    this.shaper.curve = curve(p.k);
    this.bass.gain.value = p.bass;
    this.mid.gain.value = p.mid; this.mid.frequency.value = p.midF;
    this.lp.frequency.value = p.lp;
    this.out.gain.setTargetAtTime(p.post * vol, t, 0.02);
  }
  disconnect() { try { this.out.disconnect(); this.pre.disconnect(); } catch { /* ignore */ } }
}
