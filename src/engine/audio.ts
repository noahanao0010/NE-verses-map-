/**
 * Procedural Web Audio soundscape synthesizer for Northeast Verse.
 * Zero external audio files — generates wind, monsoon rain, river/waterfall rush,
 * dawn birdsong, footsteps, discovery chimes, and shutter clicks purely in code.
 */
export class ProceduralSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private muted = true;
  private started = false;
  private birdCooldown = 1.5;

  public isMuted(): boolean {
    return this.muted;
  }

  public unlockAndEnable(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0;
      this.masterGain.connect(this.ctx.destination);
      this.setupLoops();
      this.started = true;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.setMuted(false);
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0.0 : 0.42, this.ctx.currentTime, 0.12);
    }
  }

  public toggleMute(): boolean {
    if (!this.started) {
      this.unlockAndEnable();
      return false;
    }
    this.setMuted(!this.muted);
    return this.muted;
  }

  private setupLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // Create 2-second reusable white-noise buffer
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // 1. Monsoon Rain Channel (bandpass filtered noise)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = buffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.7;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;
    rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.masterGain);
    rainSrc.start();

    // 2. Bamboo Wind Channel (lowpass filtered noise)
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 340;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.05;
    windSrc.connect(windFilter).connect(this.windGain).connect(this.masterGain);
    windSrc.start();

    // 3. Tributary & Waterfall Rush (low-mid rumble)
    const riverSrc = this.ctx.createBufferSource();
    riverSrc.buffer = buffer;
    riverSrc.loop = true;
    const riverFilter = this.ctx.createBiquadFilter();
    riverFilter.type = 'lowpass';
    riverFilter.frequency.value = 620;
    this.riverGain = this.ctx.createGain();
    this.riverGain.gain.value = 0.06;
    riverSrc.connect(riverFilter).connect(this.riverGain).connect(this.masterGain);
    riverSrc.start();
  }

  public updateAmbience(opts: {
    dt: number;
    rainIntensity: number;
    windSpeed: number;
    riverProximityFactor: number; // 0..1
    isDaytime: boolean;
  }): void {
    if (!this.ctx || !this.started || this.muted) return;

    const t = this.ctx.currentTime;
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(opts.rainIntensity * 0.24, t, 0.25);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(Math.min(0.22, 0.03 + opts.windSpeed * 0.018), t, 0.3);
    }
    if (this.riverGain) {
      this.riverGain.gain.setTargetAtTime(0.03 + opts.riverProximityFactor * 0.16, t, 0.25);
    }

    // Occasional procedural bird call during dry morning/afternoon
    if (opts.isDaytime && opts.rainIntensity < 0.35) {
      this.birdCooldown -= opts.dt;
      if (this.birdCooldown <= 0) {
        this.birdCooldown = 4.5 + Math.random() * 6.0;
        this.playBirdChirp();
      }
    }
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const baseFreq = 1900 + Math.random() * 900;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, now + 0.16);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.035, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playDiscoveryChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + idx * 0.08;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.09, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(g).connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playShutterClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.045);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
