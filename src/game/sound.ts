export class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  private lastShotTime = 0;

  public init(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public toggle(): boolean {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  public playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sawtooth',
    volume = 0.08,
  ): void {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playShot(isTurret = false): void {
    const t = performance.now();
    if (t - this.lastShotTime < 55) return;
    this.lastShotTime = t;
    this.playTone(isTurret ? 520 : 680, 140, 0.07, 'square', isTurret ? 0.04 : 0.055);
  }

  public playLaser(): void {
    this.playTone(1150, 260, 0.14, 'sawtooth', 0.065);
  }

  public playSpice(): void {
    this.playTone(620, 1240, 0.18, 'sine', 0.09);
  }

  public playSonicWave(): void {
    this.playTone(220, 720, 0.45, 'sine', 0.09);
  }

  public playThumper(): void {
    this.playTone(130, 48, 0.28, 'triangle', 0.12);
  }

  public playWormRoar(): void {
    if (!this.enabled || !this.ctx) return;
    this.playTone(95, 32, 0.9, 'sawtooth', 0.16);
    this.playTone(142, 46, 0.75, 'triangle', 0.12);
  }

  public playBuild(): void {
    this.playTone(280, 560, 0.22, 'triangle', 0.09);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
