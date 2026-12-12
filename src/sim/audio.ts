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

  public dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
