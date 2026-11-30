/**
 * Procedural audio with the Web Audio API: every sound is synthesised at runtime
 * (no audio files, no licensing concerns). Fails silently when audio is unavailable
 * and respects browser autoplay rules (context created/resumed on first user gesture).
 */

export type Sfx =
  | 'click'
  | 'back'
  | 'summonCharge'
  | 'revealCommon'
  | 'revealRare'
  | 'revealEpic'
  | 'revealLegendary'
  | 'revealMythic'
  | 'hit'
  | 'crit'
  | 'heal'
  | 'shield'
  | 'death'
  | 'victory'
  | 'defeat'
  | 'achievement'
  | 'reward'
  | 'order'
  | 'error';

interface Volumes {
  music: number;
  sfx: number;
  muted: boolean;
}

type Ctor = typeof AudioContext;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private volumes: Volumes = { music: 0.5, sfx: 0.8, muted: false };
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
  private lastPlay = new Map<Sfx, number>();
  private wantMusic = false;

  /** Call from a user gesture. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const AC: Ctor | undefined = (globalThis as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor }).AudioContext ??
          (globalThis as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain.connect(this.master);
        this.musicGain.connect(this.master);
        this.master.connect(this.ctx.destination);
        this.applyVolumes();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (this.wantMusic && !this.musicTimer) this.startMusic();
    } catch {
      this.ctx = null;
    }
  }

  setVolumes(v: Volumes): void {
    this.volumes = v;
    this.applyVolumes();
    if (v.muted || v.music <= 0) this.stopMusic();
    else if (this.wantMusic) this.startMusic();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.sfxGain || !this.musicGain) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.muted ? 0 : 1, t, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx * 0.6, t, 0.02);
    this.musicGain.gain.setTargetAtTime(this.volumes.music * 0.18, t, 0.3);
  }

  private tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; delay?: number; slide?: number; dest?: AudioNode } = {}): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opts.slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.3, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(opts.dest ?? this.sfxGain!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, gain = 0.2, filterFreq = 1200, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    const t0 = ctx.currentTime + delay;
    const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t0);
  }

  play(name: Sfx): void {
    if (!this.ctx || this.volumes.muted || this.volumes.sfx <= 0) return;
    // Throttle very frequent sounds (combat hits).
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? 0;
    if ((name === 'hit' || name === 'heal' || name === 'shield') && now - last < 60) return;
    this.lastPlay.set(name, now);
    try {
      switch (name) {
        case 'click':
          this.tone(880, 0.06, { type: 'triangle', gain: 0.15 });
          break;
        case 'back':
          this.tone(520, 0.07, { type: 'triangle', gain: 0.12, slide: 0.7 });
          break;
        case 'summonCharge':
          this.tone(110, 1.1, { type: 'sawtooth', gain: 0.08, slide: 4 });
          this.tone(220, 1.1, { type: 'sine', gain: 0.12, slide: 4 });
          break;
        case 'revealCommon':
          this.tone(523, 0.25, { type: 'triangle', gain: 0.2 });
          break;
        case 'revealRare':
          [523, 659].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', gain: 0.2, delay: i * 0.08 }));
          break;
        case 'revealEpic':
          [523, 659, 784].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', gain: 0.2, delay: i * 0.08 }));
          break;
        case 'revealLegendary':
          [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.8, { type: 'sine', gain: 0.22, delay: i * 0.1 }));
          this.noise(0.6, 0.05, 6000, 0.3);
          break;
        case 'revealMythic':
          [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 1.2, { type: 'sine', gain: 0.2, delay: i * 0.09 }));
          this.tone(98, 1.5, { type: 'sawtooth', gain: 0.06 });
          this.noise(1, 0.06, 8000, 0.4);
          break;
        case 'hit':
          this.noise(0.08, 0.18, 900);
          this.tone(140, 0.08, { type: 'square', gain: 0.06, slide: 0.5 });
          break;
        case 'crit':
          this.noise(0.12, 0.25, 2500);
          this.tone(300, 0.15, { type: 'sawtooth', gain: 0.1, slide: 0.4 });
          break;
        case 'heal':
          this.tone(988, 0.2, { type: 'sine', gain: 0.1 });
          this.tone(1319, 0.25, { type: 'sine', gain: 0.07, delay: 0.05 });
          break;
        case 'shield':
          this.tone(660, 0.18, { type: 'triangle', gain: 0.1, slide: 1.3 });
          break;
        case 'death':
          this.tone(220, 0.4, { type: 'triangle', gain: 0.15, slide: 0.4 });
          break;
        case 'victory':
          [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', gain: 0.2, delay: i * 0.12 }));
          this.tone(1047, 0.9, { type: 'sine', gain: 0.15, delay: 0.5 });
          break;
        case 'defeat':
          [392, 330, 262].forEach((f, i) => this.tone(f, 0.45, { type: 'triangle', gain: 0.18, delay: i * 0.18 }));
          break;
        case 'achievement':
          [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.3, { type: 'sine', gain: 0.15, delay: i * 0.07 }));
          break;
        case 'reward':
          this.tone(1319, 0.12, { type: 'triangle', gain: 0.14 });
          this.tone(1760, 0.18, { type: 'triangle', gain: 0.12, delay: 0.07 });
          break;
        case 'order':
          this.tone(440, 0.3, { type: 'sawtooth', gain: 0.08, slide: 2 });
          this.tone(880, 0.25, { type: 'sine', gain: 0.12, delay: 0.1 });
          break;
        case 'error':
          this.tone(180, 0.15, { type: 'square', gain: 0.08 });
          break;
      }
    } catch {
      /* audio is optional */
    }
  }

  /** Slow generative ambient pad (A minor progression). */
  startMusic(): void {
    this.wantMusic = true;
    if (!this.ctx || this.musicTimer || this.volumes.muted || this.volumes.music <= 0) return;
    const chords = [
      [220, 261.6, 329.6],
      [174.6, 220, 261.6],
      [261.6, 329.6, 392],
      [196, 246.9, 293.7],
    ];
    const playChord = () => {
      const ctx = this.ctx;
      if (!ctx || !this.musicGain) return;
      const chord = chords[this.musicStep % chords.length]!;
      this.musicStep++;
      const t0 = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      filter.connect(this.musicGain);
      for (const f of chord) {
        for (const detune of [-6, 6]) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = f / 2;
          osc.detune.value = detune;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.12, t0 + 2.5);
          g.gain.linearRampToValueAtTime(0.0001, t0 + 8.5);
          osc.connect(g);
          g.connect(filter);
          osc.start(t0);
          osc.stop(t0 + 9);
        }
      }
      // A soft bell
      const bell = chord[Math.floor(Math.random() * chord.length)]! * 2;
      this.tone(bell, 2.5, { type: 'sine', gain: 0.05, delay: 1.5, dest: this.musicGain });
    };
    playChord();
    this.musicTimer = setInterval(playChord, 8000);
  }

  stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  pauseMusicIntent(): void {
    this.wantMusic = false;
    this.stopMusic();
  }
}

export const audio = new AudioEngine();

let vibrationEnabled = true;
export function setVibration(enabled: boolean): void {
  vibrationEnabled = enabled;
}

export function haptic(pattern: number | number[] = 10): void {
  try {
    if (vibrationEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    /* optional */
  }
}
