// Procedural audio: every sound is synthesized with WebAudio (oscillators + noise +
// envelopes). Zero external audio files, zero network. The synth is created lazily on the
// first user gesture (browsers block audio before interaction) and every call is a no-op
// until then.

/** One synth for the whole game. Call the named methods for each event. */
class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  /** Create the AudioContext on first input. Safe to call repeatedly. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      return true;
    } catch {
      return false;
    }
  }
  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
  /** A short blip: pitch, span, waveform, level, optional glide target. */
  blip(pitch, span, wave, level, glide) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const voice = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    voice.type = wave || 'sine';
    voice.frequency.setValueAtTime(pitch, now);
    if (glide) voice.frequency.exponentialRampToValueAtTime(glide, now + span);
    amp.gain.setValueAtTime(level || 0.12, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + span);
    voice.connect(amp);
    amp.connect(this.ctx.destination);
    voice.start(now);
    voice.stop(now + span + 0.02);
  }
  /** Filtered noise burst (drill, explosion, static). */
  noise(span, level, cutoff) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * span);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const samples = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) samples[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = this.ctx.createBufferSource();
    source.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff || 1200;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(level || 0.15, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + span);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(this.ctx.destination);
    source.start(now);
  }
  /** A data shard pops. */
  shard() { this.blip(880, 0.12, 'sine', 0.1, 1320); }
  /** A fuel cell hums. */
  fuel() { this.blip(330, 0.2, 'triangle', 0.12, 520); }
  /** A drill tick (called repeatedly while drilling). */
  drillTick() { this.noise(0.06, 0.08, 2400); }
  /** A node finishes drilling: a warm chime. */
  nodeDone() {
    this.blip(523, 0.16, 'sine', 0.12);
    setTimeout(() => this.blip(784, 0.22, 'sine', 0.12), 90);
  }
  /** The relic is charted: a rising shimmer. */
  relic() {
    this.blip(660, 0.3, 'sine', 0.12, 1320);
    setTimeout(() => this.blip(990, 0.4, 'sine', 0.1, 1760), 120);
  }
  /** The shortcut jump: a sweep. */
  shortcut() { this.blip(220, 0.35, 'sawtooth', 0.07, 880); }
  /** Hull damage: a dull thud. */
  hit() {
    this.noise(0.18, 0.2, 500);
    this.blip(140, 0.2, 'square', 0.08, 70);
  }
  /** Landing: a soft touchdown. */
  land() { this.blip(180, 0.25, 'triangle', 0.12, 90); }
  /** Mission complete: the CORE CHARTED fanfare. */
  complete() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((pitch, step) => setTimeout(() => this.blip(pitch, 0.35, 'sine', 0.12), step * 130));
  }
  /** Game over: a low fall. */
  over() { this.blip(220, 0.6, 'sawtooth', 0.1, 55); }
}
