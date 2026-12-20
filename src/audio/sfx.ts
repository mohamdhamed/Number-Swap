import type { MoveTier } from '../core/types';

/** C-major pentatonic scale frequencies (Hz) for ascending selection feedback. */
const PENTATONIC_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51] as const;

/** Trigger subtle mobile haptic feedback when supported by the browser. */
export function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported or blocked vibration calls.
  }
}

/**
 * Procedural Web Audio API sound effects engine.
 * Lazily creates its AudioContext on the first user gesture and requires zero audio files.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private volume = 0.8;

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
  }

  getVolume(): number {
    return this.volume;
  }

  private ensureContext(): AudioContext | null {
    if (this.volume <= 0.001) {
      return null;
    }
    if (typeof window === 'undefined') {
      return null;
    }
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore resume failure until next gesture.
      });
    }
    return this.ctx;
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    startOffset = 0,
    frequencyEnd?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (frequencyEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, frequencyEnd), now + duration);
    }

    const scaledPeak = Math.max(0.0001, gainPeak * this.volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(scaledPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSelectStep(index: number): void {
    const freq = PENTATONIC_SCALE[Math.min(index, PENTATONIC_SCALE.length - 1)] ?? 523.25;
    this.tone(freq, 0.11, 'sine', 0.16);
  }

  playBacktrack(): void {
    this.tone(330, 0.07, 'triangle', 0.09, 0, 260);
  }

  playSumReady(isLoop: boolean): void {
    if (isLoop) {
      this.tone(659.25, 0.14, 'triangle', 0.14, 0);
      this.tone(987.77, 0.18, 'sine', 0.15, 0.045);
      triggerHaptic([14, 24, 18]);
    } else {
      this.tone(880, 0.09, 'sine', 0.1, 0, 1046.5);
      triggerHaptic(12);
    }
  }

  playClear(tier: MoveTier): void {
    switch (tier) {
      case 'pair':
        this.tone(523.25, 0.12, 'sine', 0.15, 0);
        this.tone(659.25, 0.16, 'sine', 0.14, 0.05);
        break;
      case 'precision':
        this.tone(523.25, 0.12, 'triangle', 0.15, 0);
        this.tone(659.25, 0.12, 'triangle', 0.15, 0.045);
        this.tone(783.99, 0.2, 'sine', 0.16, 0.09);
        break;
      case 'double_ten':
        this.tone(523.25, 0.12, 'triangle', 0.16, 0);
        this.tone(659.25, 0.14, 'triangle', 0.16, 0.045);
        this.tone(783.99, 0.16, 'sine', 0.16, 0.09);
        this.tone(1046.5, 0.24, 'sine', 0.18, 0.135);
        triggerHaptic([15, 25, 22]);
        break;
      case 'overdrive':
      case 'loop_burst':
        this.tone(523.25, 0.12, 'sawtooth', 0.08, 0);
        this.tone(659.25, 0.14, 'triangle', 0.15, 0.04);
        this.tone(783.99, 0.16, 'triangle', 0.16, 0.08);
        this.tone(1046.5, 0.2, 'sine', 0.18, 0.12);
        this.tone(1318.51, 0.34, 'sine', 0.18, 0.17);
        triggerHaptic([22, 24, 30]);
        break;
    }
  }

  playSpecialDetonate(wave: number, delaySec = 0): void {
    const base = 240 + Math.min(wave, 4) * 55;
    this.tone(base, 0.22, 'sawtooth', 0.11, delaySec, 72);
    this.tone(base * 2, 0.16, 'triangle', 0.09, delaySec + 0.02, 160);
  }

  playSwap(): void {
    this.tone(440, 0.08, 'sine', 0.12, 0, 587.33);
    this.tone(587.33, 0.09, 'sine', 0.12, 0.055, 659.25);
    triggerHaptic(10);
  }

  playInvalid(): void {
    this.tone(210, 0.12, 'triangle', 0.11, 0, 150);
  }

  playShuffle(): void {
    this.tone(392, 0.08, 'sine', 0.1, 0);
    this.tone(523.25, 0.08, 'sine', 0.1, 0.06);
    this.tone(659.25, 0.1, 'sine', 0.11, 0.12);
  }

  playWin(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      this.tone(freq, 0.38, 'triangle', 0.14, i * 0.075);
    });
    triggerHaptic([20, 40, 20, 40, 35]);
  }

  playLose(): void {
    this.tone(392, 0.18, 'triangle', 0.12, 0, 329.63);
    this.tone(311.13, 0.28, 'sine', 0.12, 0.16, 220);
  }

  playPing(): void {
    this.tone(659.25, 0.12, 'sine', 0.14);
  }

  playGoldenClear(): void {
    this.tone(987.77, 0.12, 'triangle', 0.13, 0);
    this.tone(1318.51, 0.22, 'sine', 0.14, 0.055);
  }

  playKeyCollect(): void {
    const notes = [659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.tone(freq, 0.22, 'triangle', 0.16, i * 0.055);
    });
    triggerHaptic([18, 22, 26]);
  }

  playDefuse(): void {
    this.tone(880, 0.1, 'sine', 0.13, 0);
    this.tone(1174.66, 0.18, 'triangle', 0.14, 0.05);
  }

  playCountdownAlarm(): void {
    this.tone(190, 0.16, 'sawtooth', 0.12, 0, 120);
    this.tone(160, 0.22, 'sawtooth', 0.12, 0.14, 95);
    triggerHaptic([35, 30, 35]);
  }
}

export const sfx = new SoundEngine();
