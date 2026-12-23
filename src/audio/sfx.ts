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
 * Procedural Web Audio API sound engine for Number Swap V4 (Calcudoku × Number Theory).
 * Zero external audio files — initializes lazily on first user gesture.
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
    if (this.volume <= 0.001 || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore until next user gesture.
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
    gain.gain.linearRampToValueAtTime(scaledPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPing(): void {
    this.tone(660, 0.09, 'sine', 0.11);
  }

  playSelect(): void {
    this.tone(480, 0.045, 'sine', 0.06);
  }

  playPlace(digit: number): void {
    const scale = [392, 440, 493.88, 523.25, 587.33, 659.25];
    const freq = scale[Math.max(0, Math.min(scale.length - 1, digit - 1))] ?? 523.25;
    this.tone(freq, 0.1, 'sine', 0.13);
    triggerHaptic(8);
  }

  playNoteToggle(): void {
    this.tone(720, 0.045, 'triangle', 0.06);
  }

  playErase(): void {
    this.tone(310, 0.07, 'triangle', 0.08, 0, 220);
  }

  playCageComplete(isTheory: boolean): void {
    if (isTheory) {
      this.tone(587.33, 0.12, 'triangle', 0.14, 0);
      this.tone(880, 0.16, 'sine', 0.15, 0.055);
      this.tone(1174.66, 0.22, 'sine', 0.13, 0.11);
      triggerHaptic([12, 18, 12]);
    } else {
      this.tone(523.25, 0.1, 'triangle', 0.12, 0);
      this.tone(783.99, 0.16, 'sine', 0.13, 0.05);
      triggerHaptic(12);
    }
  }

  playLineComplete(): void {
    this.tone(523.25, 0.12, 'sine', 0.12, 0);
    this.tone(659.25, 0.12, 'sine', 0.12, 0.05);
    this.tone(1046.5, 0.24, 'triangle', 0.14, 0.1);
  }

  playHint(): void {
    this.tone(880, 0.12, 'sine', 0.12, 0);
    this.tone(1108.73, 0.18, 'triangle', 0.13, 0.06);
  }

  playMistake(): void {
    this.tone(210, 0.14, 'triangle', 0.13, 0, 145);
    triggerHaptic([28, 22, 28]);
  }

  playWin(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((freq, i) => {
      this.tone(freq, 0.42, 'triangle', 0.14, i * 0.075);
    });
    triggerHaptic([20, 35, 20, 35, 40]);
  }

  playLose(): void {
    this.tone(392, 0.18, 'triangle', 0.12, 0, 311.13);
    this.tone(293.66, 0.3, 'sine', 0.12, 0.16, 210);
  }
}

export const sfx = new SoundEngine();
