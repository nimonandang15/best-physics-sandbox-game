// Synthesised sound effects with WebAudio — no audio files, no network.
// The context is created on the first user gesture; silent in screenshot mode.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = 0) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  noise(dur, gain = 0.2, lowpass = 1200) {
    const ctx = this.ensure();
    if (!ctx || !this.enabled) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start();
  }

  /** A wooden thud, scaled by impact strength 0..1. */
  thud(strength) {
    if (strength < 0.15) return;
    this.tone(90 + strength * 40, 0.12, 'sine', 0.05 + strength * 0.16, 45);
    this.noise(0.08, strength * 0.1, 500);
  }

  place() {
    this.tone(320, 0.07, 'triangle', 0.1, 240);
  }

  pin() {
    this.tone(520, 0.06, 'square', 0.07, 380);
  }

  rope() {
    this.tone(240, 0.09, 'triangle', 0.09, 180);
  }

  erase() {
    this.tone(200, 0.1, 'sawtooth', 0.06, 90);
  }

  deny() {
    this.tone(140, 0.12, 'square', 0.07, 110);
  }

  boom() {
    this.noise(0.7, 0.5, 900);
    this.tone(70, 0.5, 'sine', 0.35, 28);
  }

  win() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.22, 'triangle', 0.12), i * 110);
    });
  }

  click() {
    this.tone(600, 0.04, 'triangle', 0.06);
  }
}
