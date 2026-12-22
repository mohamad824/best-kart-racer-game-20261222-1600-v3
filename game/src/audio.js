// Synthesised sound: engine growl, drift hiss, item chimes, rocket whoosh,
// countdown beeps and a little victory fanfare. No audio files.
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.driftGain = null;
  }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    // engine: two detuned saws through a lowpass, pitch follows speed
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900; filter.Q.value = 2;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const subGain = ctx.createGain(); subGain.gain.value = 0.5;
    this.engineOsc.connect(filter);
    sub.connect(subGain); subGain.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(ctx.destination);
    this.engineOsc.start(); sub.start();
    this.subOsc = sub; this.engineFilter = filter;
    // drift: looped filtered noise
    const len = ctx.sampleRate * 1.2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.8;
    this.driftGain = ctx.createGain(); this.driftGain.gain.value = 0;
    noise.connect(bp); bp.connect(this.driftGain); this.driftGain.connect(ctx.destination);
    noise.start();
  }
  engine(speedRatio, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 55 + speedRatio * 210;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.subOsc.frequency.setTargetAtTime(f * 0.5 + 2, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 : 0.018, t, 0.1);
    this.driftGain.gain.setTargetAtTime(drifting ? 0.10 : 0, t, 0.06);
  }
  tone(freq, dur, type = 'sine', vol = 0.16, delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  noiseBurst(dur, freq, vol = 0.2, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.7;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + delay;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(bp); bp.connect(g); g.connect(ctx.destination);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }
  beep(final) { this.tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.14); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.16, i * 0.07)); }
  boost() { this.noiseBurst(0.7, 900, 0.22); this.tone(220, 0.6, 'sawtooth', 0.07, 0, 660); }
  rocket() { this.noiseBurst(0.9, 1800, 0.2); this.tone(1400, 0.8, 'sine', 0.08, 0, 500); }
  hit() { this.noiseBurst(0.35, 300, 0.3); this.tone(120, 0.35, 'square', 0.18, 0, 55); }
  shield() { this.tone(520, 0.4, 'sine', 0.14, 0, 1040); }
  star() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.15, i * 0.09)); }
  oil() { this.tone(300, 0.35, 'sine', 0.13, 0, 90); }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.tone(f, i === 5 ? 0.9 : 0.24, 'triangle', 0.18, i * 0.16));
  }
}
