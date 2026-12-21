// Realistic Web Audio API piezoelectric buzzer synthesizer
// Zero external dependencies; unlocks automatically on first user gesture.

const SOUND_PREF_KEY = 'electro_lab_sound_enabled_v1';

export interface BuzzerDriveState {
  active: boolean;
  /** Resonant buzzer tone frequency in Hz (default ~2400 Hz) */
  frequencyHz: number;
  /** Normalized intensity 0..1 based on current relative to threshold */
  intensity: number;
}

export function loadSoundEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

class BuzzerAudioEngine {
  private ctx: AudioContext | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private oscBuzzLfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private initialized = false;
  private isAudible = false;

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (!this.initialized) {
      const ctx = this.ctx;

      // Primary piezo tone (square wave gives authentic harsh piezo harmonics)
      const oscPrimary = ctx.createOscillator();
      oscPrimary.type = 'square';
      oscPrimary.frequency.value = 2400;

      // Slight detuned secondary overtone for real electromagnetic/piezo metallic sheen
      const oscHarmonic = ctx.createOscillator();
      oscHarmonic.type = 'sawtooth';
      oscHarmonic.frequency.value = 2409;

      const harmonicMix = ctx.createGain();
      harmonicMix.gain.value = 0.22;

      // Subtle 110 Hz amplitude ripple simulates real piezo/coil buzz texture
      const oscBuzzLfo = ctx.createOscillator();
      oscBuzzLfo.type = 'sine';
      oscBuzzLfo.frequency.value = 110;

      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.018;

      // Resonant bandpass emulates the plastic buzzer cavity & brass disc
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2450;
      filter.Q.value = 2.6;

      // Safety output gain (starts completely silent)
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0;

      oscPrimary.connect(filter);
      oscHarmonic.connect(harmonicMix);
      harmonicMix.connect(filter);

      filter.connect(masterGain);
      oscBuzzLfo.connect(lfoGain);
      lfoGain.connect(masterGain.gain);
      masterGain.connect(ctx.destination);

      oscPrimary.start();
      oscHarmonic.start();
      oscBuzzLfo.start();

      this.oscPrimary = oscPrimary;
      this.oscHarmonic = oscHarmonic;
      this.oscBuzzLfo = oscBuzzLfo;
      this.lfoGain = lfoGain;
      this.filter = filter;
      this.masterGain = masterGain;
      this.initialized = true;
    }

    return this.ctx;
  }

  /** Must be called from a user gesture (pointerdown/keydown/click) to unlock audio on browsers. */
  unlock(): void {
    const ctx = this.ensureGraph();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  /** Smoothly updates the live buzzer tone without clicks or pops. */
  update(state: BuzzerDriveState): void {
    const shouldPlay = state.active && state.intensity > 0.01;
    if (!shouldPlay) {
      this.silence();
      return;
    }

    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.oscPrimary || !this.oscHarmonic || !this.filter || !this.lfoGain) {
      return;
    }

    if (ctx.state === 'suspended') {
      // Wait for user gesture unlock; avoid throwing
      return;
    }

    const now = ctx.currentTime;
    const freq = Math.max(300, Math.min(6000, Number.isFinite(state.frequencyHz) ? state.frequencyHz : 2400));
    const safeLevel = Math.max(0.03, Math.min(1, state.intensity));
    // Comfortable realistic max volume (0.14) so it sounds crisp without hurting ears
    const targetGain = 0.035 + safeLevel * 0.105;

    this.oscPrimary.frequency.setTargetAtTime(freq, now, 0.012);
    this.oscHarmonic.frequency.setTargetAtTime(freq * 1.004, now, 0.012);
    this.filter.frequency.setTargetAtTime(freq * 1.02, now, 0.015);
    this.lfoGain.gain.setTargetAtTime(targetGain * 0.14, now, 0.02);
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.012);
    this.isAudible = true;
  }

  silence(): void {
    if (!this.ctx || !this.masterGain || !this.lfoGain) return;
    const now = this.ctx.currentTime;
    this.lfoGain.gain.setTargetAtTime(0, now, 0.012);
    this.masterGain.gain.setTargetAtTime(0, now, 0.015);
    this.isAudible = false;
  }

  getIsAudible(): boolean {
    return this.isAudible;
  }

  dispose(): void {
    this.silence();
    try {
      this.oscPrimary?.stop();
      this.oscHarmonic?.stop();
      this.oscBuzzLfo?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.oscBuzzLfo = null;
    this.lfoGain = null;
    this.filter = null;
    this.masterGain = null;
    this.ctx = null;
    this.initialized = false;
    this.isAudible = false;
  }
}

export const buzzerAudio = new BuzzerAudioEngine();
