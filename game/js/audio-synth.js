// Procedural audio: every sound is synthesized with WebAudio (oscillators, noise and
// envelopes). Zero external audio files, zero network. The synth is created lazily on the
// first user gesture (browsers block audio before interaction) and every call is a no-op
// until then.

/** One synth for the whole game. Call the named methods for each event. */
class SoundSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  /** Create the AudioContext on first input. Safe to call repeatedly. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return false;
      this.ctx = new AudioCtor();
      return true;
    } catch {
      return false;
    }
  }
  flipMute() {
    this.muted = !this.muted;
    return this.muted;
  }
  /** Run a callback after a delay (the arpeggio helper). */
  after(ms, fn) {
    setTimeout(fn, ms);
  }
  /** A short tone: frequency, duration, waveform, volume, optional slide target. */
  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const voice = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    voice.type = type || 'sine';
    voice.frequency.setValueAtTime(freq, now);
    if (slideTo) voice.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    amp.gain.setValueAtTime(vol || 0.12, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    voice.connect(amp);
    amp.connect(this.ctx.destination);
    voice.start(now);
    voice.stop(now + dur + 0.02);
  }
  /** Filtered noise burst (drill, explosion, static). */
  burst(dur, vol, filterFreq) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const samples = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buf;
    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = filterFreq || 1200;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(vol || 0.15, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    source.connect(lowpass);
    lowpass.connect(amp);
    amp.connect(this.ctx.destination);
    source.start(now);
  }
  /** A data shard pops. */
  shardPop() {
    this.tone(880, 0.12, 'sine', 0.1, 1320);
  }
  /** A fuel cell hums. */
  fuelHum() {
    this.tone(330, 0.2, 'triangle', 0.12, 520);
  }
  /** A drill tick (called repeatedly while drilling). */
  drillClick() {
    this.burst(0.06, 0.08, 2400);
  }
  /** A node finishes drilling: a warm chime. */
  nodeChime() {
    this.tone(523, 0.16, 'sine', 0.12);
    this.after(90, () => this.tone(784, 0.22, 'sine', 0.12));
  }
  /** The relic is charted: a rising shimmer. */
  relicShimmer() {
    this.tone(660, 0.3, 'sine', 0.12, 1320);
    this.after(120, () => this.tone(990, 0.4, 'sine', 0.1, 1760));
  }
  /** The shortcut jump: a sweep. */
  jumpSweep() {
    this.tone(220, 0.35, 'sawtooth', 0.07, 880);
  }
  /** Hull damage: a dull thud. */
  thud() {
    this.burst(0.18, 0.2, 500);
    this.tone(140, 0.2, 'square', 0.08, 70);
  }
  /** Landing: a soft touchdown. */
  touchdown() {
    this.tone(180, 0.25, 'triangle', 0.12, 90);
  }
  /** Mission complete: the CORE CHARTED fanfare. */
  fanfare() {
    const notes = [523, 659, 784, 1047];
    for (let i = 0; i < notes.length; i += 1) {
      this.after(i * 130, () => this.tone(notes[i], 0.35, 'sine', 0.12));
    }
  }
  /** Game over: a low fall. */
  gameOverSound() {
    this.tone(220, 0.6, 'sawtooth', 0.1, 55);
  }
}
