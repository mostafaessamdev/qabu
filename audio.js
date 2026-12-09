// كل الأصوات متولّدة بـ WebAudio — مفيش ملفات صوت.
export class Sound {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.beatTimer = 0;
    this.droneLevel = -1;
  }

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    const master = (this.master = ctx.createGain());
    master.gain.value = 0.85;
    master.connect(ctx.destination);

    // ضجيج أبيض جاهز لكل الأصوات
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;

    // طنين واطي مستمر
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 47;
    const o2 = ctx.createOscillator();
    o2.type = 'sawtooth';
    o2.frequency.value = 47.8;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    lp.Q.value = 3;
    const dg = ctx.createGain();
    dg.gain.value = 0.0;
    o1.connect(lp);
    o2.connect(lp);
    lp.connect(dg);
    dg.connect(master);
    o1.start();
    o2.start();

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 55;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();

    this.droneGain = dg;
    this.droneFilter = lp;
    this.ready = true;
    this.setDrone(0.15);
  }

  setDrone(v) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    if (Math.abs(v - this.droneLevel) < 0.02) return;
    this.droneLevel = v;
    this.droneGain.gain.setTargetAtTime(0.05 + v * 0.15, t, 0.5);
    this.droneFilter.frequency.setTargetAtTime(150 + v * 320, t, 0.7);
  }

  _noiseBurst({ dur = 0.15, freq = 500, q = 1, vol = 0.2, pan = 0, type = 'bandpass', delay = 0 }) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(f);
    f.connect(g);
    g.connect(p);
    p.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  _tone({ f0 = 220, f1 = 60, dur = 0.25, vol = 0.2, type = 'sine', delay = 0, pan = 0 }) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    o.connect(g);
    g.connect(p);
    p.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  step(pan, vol, heavy) {
    this._noiseBurst({ dur: heavy ? 0.19 : 0.13, freq: heavy ? 210 : 340, q: 1.2, vol: vol, pan: pan });
    if (heavy) this._tone({ f0: 90, f1: 40, dur: 0.16, vol: vol * 0.7, pan: pan });
  }

  playerStep() {
    this._noiseBurst({ dur: 0.09, freq: 700, q: 1.4, vol: 0.055, pan: 0 });
  }

  heartbeat(strength) {
    const v = 0.12 + strength * 0.3;
    this._tone({ f0: 62, f1: 34, dur: 0.2, vol: v, delay: 0 });
    this._tone({ f0: 58, f1: 30, dur: 0.17, vol: v * 0.72, delay: 0.17 });
  }

  pickup() {
    this._tone({ f0: 660, f1: 880, dur: 0.12, vol: 0.16 });
    this._tone({ f0: 990, f1: 1320, dur: 0.18, vol: 0.13, delay: 0.1 });
  }

  deny() {
    this._tone({ f0: 180, f1: 120, dur: 0.16, vol: 0.13, type: 'square' });
  }

  stinger() {
    this._noiseBurst({ dur: 0.9, freq: 1800, q: 0.7, vol: 0.34, type: 'highpass' });
    this._tone({ f0: 420, f1: 48, dur: 0.85, vol: 0.3, type: 'sawtooth' });
    this._tone({ f0: 70, f1: 30, dur: 1.1, vol: 0.3 });
  }

  scare() {
    this._noiseBurst({ dur: 1.2, freq: 900, q: 0.5, vol: 0.55, type: 'highpass' });
    this._tone({ f0: 300, f1: 40, dur: 1.3, vol: 0.45, type: 'sawtooth' });
    this._tone({ f0: 55, f1: 26, dur: 1.6, vol: 0.5 });
  }

  door() {
    this._noiseBurst({ dur: 2.2, freq: 130, q: 0.8, vol: 0.3, type: 'lowpass' });
    this._tone({ f0: 62, f1: 38, dur: 2.4, vol: 0.22 });
  }

  power() {
    this._tone({ f0: 120, f1: 240, dur: 0.5, vol: 0.2, type: 'square' });
    this._noiseBurst({ dur: 0.35, freq: 2400, q: 0.6, vol: 0.16, type: 'highpass', delay: 0.05 });
  }
}
