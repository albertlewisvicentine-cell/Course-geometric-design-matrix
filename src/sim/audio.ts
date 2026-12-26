import { SurfaceType } from './courseData';

export class SkateAudioEngine {
  private ctx: AudioContext | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private grindGain: GainNode | null = null;
  private enabled = false;

  public setEnabled(next: boolean) {
    this.enabled = next;
    if (next) {
      this.ensureContext();
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
    } else if (this.rollGain && this.grindGain && this.ctx) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.grindGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  public isEnabled() {
    return this.enabled;
  }

  private ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Noise buffer for urethane wheel rolling & metallic rail grind
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const rollSrc = ctx.createBufferSource();
    rollSrc.buffer = buffer;
    rollSrc.loop = true;

    const rollFilter = ctx.createBiquadFilter();
    rollFilter.type = 'bandpass';
    rollFilter.frequency.value = 180;
    rollFilter.Q.value = 1.4;

    const rollGain = ctx.createGain();
    rollGain.gain.value = 0;

    rollSrc.connect(rollFilter);
    rollFilter.connect(rollGain);
    rollGain.connect(ctx.destination);
    rollSrc.start();

    const grindSrc = ctx.createBufferSource();
    grindSrc.buffer = buffer;
    grindSrc.loop = true;

    const grindFilter = ctx.createBiquadFilter();
    grindFilter.type = 'bandpass';
    grindFilter.frequency.value = 1450;
    grindFilter.Q.value = 6.0;

    const grindGain = ctx.createGain();
    grindGain.gain.value = 0;

    grindSrc.connect(grindFilter);
    grindFilter.connect(grindGain);
    grindGain.connect(ctx.destination);
    grindSrc.start();

    this.rollFilter = rollFilter;
    this.rollGain = rollGain;
    this.grindGain = grindGain;
  }

  public updateContinuous(speedMs: number, grounded: boolean, grinding: boolean, surface: SurfaceType) {
    if (!this.enabled || !this.ctx || !this.rollGain || !this.rollFilter || !this.grindGain) return;
    const now = this.ctx.currentTime;

    if (grinding) {
      this.rollGain.gain.setTargetAtTime(0, now, 0.04);
      const gain = Math.min(0.14, speedMs * 0.014);
      this.grindGain.gain.setTargetAtTime(gain, now, 0.04);
      return;
    }

    this.grindGain.gain.setTargetAtTime(0, now, 0.04);

    if (!grounded || speedMs < 0.3) {
      this.rollGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const roughBoost = surface === 'deck' ? 1.2 : surface === 'halfpipe' ? 1.1 : 1.0;
    const targetFreq = (surface === 'halfpipe' ? 170 : 145) + Math.min(480, speedMs * 24);
    const targetGain = Math.min(0.16, speedMs * 0.009 * roughBoost);

    this.rollFilter.frequency.setTargetAtTime(targetFreq, now, 0.06);
    this.rollGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  public playOllie() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playLand(impactSpeed: number) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    const vol = Math.min(0.24, 0.06 + impactSpeed * 0.02);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playDogBark() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Two deep raspy tiger snarl/roar bursts (low sawtooth + resonant throat sweep)
    [0, 0.19].forEach((offset, idx) => {
      if (!this.ctx) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const base = idx === 0 ? 128 : 108;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.56, t + 0.22);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(480, t);
      filter.frequency.exponentialRampToValueAtTime(190, t + 0.22);
      filter.Q.value = 2.8;

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });

    // Metallic chain-yank rattle burst
    const bufLen = Math.floor(this.ctx.sampleRate * 0.18);
    const nBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = nBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2800, now + 0.04);
    hp.Q.value = 4.5;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.18, now + 0.04);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.ctx.destination);
    noise.start(now + 0.04);
  }

  public playCanPickup() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp dual-note metallic spray-can pickup pop
    [587.33, 880].forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + 0.09);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playCashRegister() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Brassy two-note shop chime
    [659.25, 1046.5].forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playLetterPickup(isUpper: boolean) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isUpper ? [523.25, 659.25, 783.99, 1046.5] : [440, 587.33, 739.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isUpper ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(isUpper ? 0.19 : 0.15, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playRaceBeep(isGo: boolean) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isGo ? 0.24 : 0.16, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.34 : 0.16));
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (isGo ? 0.36 : 0.18));
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
