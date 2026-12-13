class SoundFX {
  private ctx: AudioContext | null = null;
  private lastCorrectAt = 0;
  private lastWrongAt = 0;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    return this.ctx;
  }

  private withReadyContext(fn: (ctx: AudioContext) => void) {
    const ctx = this.getContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (!this.muted) fn(ctx);
        })
        .catch(() => {});
      return;
    }
    fn(ctx);
  }

  public playTick(urgent = false) {
    this.withReadyContext((ctx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(urgent ? 980 : 660, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    });
  }

  public playLockIn() {
    this.withReadyContext((ctx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.07);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.11);
    });
  }

  // Two-tone quiz-show "Ding-Dong" (叮咚) bell chime
  public playCorrect() {
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastCorrectAt < 120) return;
    this.lastCorrectAt = perfNow;

    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;
      const notes = [
        { freq: 1046.5, delay: 0, duration: 0.34, peakGain: 0.22 }, // 叮 (C6)
        { freq: 783.99, delay: 0.15, duration: 0.62, peakGain: 0.24 }, // 咚 (G5)
      ];

      for (const note of notes) {
        const startAt = now + note.delay;

        const fundamental = ctx.createOscillator();
        const fundGain = ctx.createGain();
        fundamental.type = 'sine';
        fundamental.frequency.setValueAtTime(note.freq, startAt);
        fundGain.gain.setValueAtTime(0.001, startAt);
        fundGain.gain.linearRampToValueAtTime(note.peakGain, startAt + 0.01);
        fundGain.gain.exponentialRampToValueAtTime(0.001, startAt + note.duration);
        fundamental.connect(fundGain);
        fundGain.connect(ctx.destination);
        fundamental.start(startAt);
        fundamental.stop(startAt + note.duration + 0.02);

        // Soft 2x bell shimmer harmonic
        const overtone = ctx.createOscillator();
        const overGain = ctx.createGain();
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(note.freq * 2, startAt);
        overGain.gain.setValueAtTime(0.001, startAt);
        overGain.gain.linearRampToValueAtTime(note.peakGain * 0.25, startAt + 0.008);
        overGain.gain.exponentialRampToValueAtTime(0.001, startAt + note.duration * 0.45);
        overtone.connect(overGain);
        overGain.connect(ctx.destination);
        overtone.start(startAt);
        overtone.stop(startAt + note.duration * 0.48);
      }
    });
  }

  public playWrong() {
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastWrongAt < 120) return;
    this.lastWrongAt = perfNow;

    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.linearRampToValueAtTime(135, now + 0.28);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
    });
  }

  public playBankruptAlarm() {
    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(440, now + i * 0.18);
        osc.frequency.linearRampToValueAtTime(220, now + i * 0.18 + 0.14);
        gain.gain.setValueAtTime(0.09, now + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + 0.17);
      }
    });
  }

  public playSlap() {
    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;

      // White noise burst for crisp comic slap
      const bufferSize = ctx.sampleRate * 0.16;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.032));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, now);
      filter.Q.setValueAtTime(1.1, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);

      // Comic low thud
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(180, now);
      thud.frequency.exponentialRampToValueAtTime(55, now + 0.12);
      thudGain.gain.setValueAtTime(0.28, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      thud.connect(thudGain);
      thudGain.connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.14);
    });
  }
}

export const soundFX = new SoundFX();
