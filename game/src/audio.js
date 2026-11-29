// TUMBLEWORKS sound: every effect is synthesised live with WebAudio —
// no sound files, no network. The audio context is only created after the
// player's first gesture, so screenshot mode stays silent.
export class SoundFX {
  constructor() {
    this.audioCtx = null;
    this.enabled = true;
  }

  // Lazily build the context (first gesture only) and resume it when the
  // browser has it suspended. Returns the context, or null when audio is
  // unavailable — every effect treats null as "stay silent".
  ensure() {
    if (this.audioCtx === null) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new Ctor();
      } catch {
        this.audioCtx = null;
      }
    }
    const ctx = this.audioCtx;
    if (ctx !== null && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // One short oscillator blip. `glide` bends the pitch down to that value
  // over the note; pass 0 for a flat note.
  tone(pitch, span, wave = 'sine', level = 0.12, glide = 0) {
    const ctx = this.ensure();
    if (ctx === null) return;
    if (!this.enabled) return;
    const voice = ctx.createOscillator();
    const amp = ctx.createGain();
    voice.type = wave;
    voice.frequency.setValueAtTime(pitch, ctx.currentTime);
    if (glide !== 0) {
      voice.frequency.exponentialRampToValueAtTime(Math.max(glide, 1), ctx.currentTime + span);
    }
    amp.gain.setValueAtTime(level, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + span);
    voice.connect(amp);
    amp.connect(ctx.destination);
    voice.start();
    voice.stop(ctx.currentTime + span);
  }

  // A burst of filtered noise — thuds, booms and rubble.
  noise(span, level = 0.2, cutoff = 1200) {
    const ctx = this.ensure();
    if (ctx === null) return;
    if (!this.enabled) return;
    const count = Math.floor(ctx.sampleRate * span);
    const buffer = ctx.createBuffer(1, count, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    let i = 0;
    while (i < count) {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / count);
      i++;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = ctx.createGain();
    amp.gain.value = level;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start();
  }

  // A wooden knock, louder and lower with harder impacts (strength 0..1).
  thud(strength) {
    if (strength >= 0.15) {
      this.tone(90 + strength * 40, 0.12, 'sine', 0.05 + strength * 0.16, 45);
      this.noise(0.08, strength * 0.1, 500);
    }
  }

  // The short blips below are [pitch, span, wave, level, glide] tables —
  // one line each, so the ear can tell every tool apart at a glance.
  place() {
    this.tone(...[320, 0.07, 'triangle', 0.1, 240]);
  }

  pin() {
    this.tone(...[520, 0.06, 'square', 0.07, 380]);
  }

  rope() {
    this.tone(...[240, 0.09, 'triangle', 0.09, 180]);
  }

  erase() {
    this.tone(...[200, 0.1, 'sawtooth', 0.06, 90]);
  }

  deny() {
    this.tone(...[140, 0.12, 'square', 0.07, 110]);
  }

  boom() {
    this.noise(0.7, 0.5, 900);
    this.tone(70, 0.5, 'sine', 0.35, 28);
  }

  // Four rising notes, staggered a tenth of a second apart.
  win() {
    const fanfare = [523, 659, 784, 1047];
    for (const [index, pitch] of fanfare.entries()) {
      setTimeout(() => this.tone(pitch, 0.22, 'triangle', 0.12), index * 110);
    }
  }

  click() {
    this.tone(...[600, 0.04, 'triangle', 0.06]);
  }
}
