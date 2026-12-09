import { isWebAudioSupported } from './ambientAudioEngine';

export interface SanctuarySfxPreference {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
}

const SFX_STORAGE_KEY = 'ankita_sanctuary_sfx_v1';

const DEFAULT_SFX_PREFERENCE: SanctuarySfxPreference = {
  sfxEnabled: true,
  sfxVolume: 0.7,
};

type SfxListener = (pref: SanctuarySfxPreference) => void;
const listeners = new Set<SfxListener>();

let cachedPref: SanctuarySfxPreference | null = null;

export const loadSfxPreference = (): SanctuarySfxPreference => {
  if (cachedPref) return cachedPref;
  if (typeof window === 'undefined') return DEFAULT_SFX_PREFERENCE;
  try {
    const raw = window.localStorage.getItem(SFX_STORAGE_KEY);
    if (!raw) {
      cachedPref = DEFAULT_SFX_PREFERENCE;
      return cachedPref;
    }
    const parsed = JSON.parse(raw) as Partial<SanctuarySfxPreference>;
    cachedPref = {
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : DEFAULT_SFX_PREFERENCE.sfxEnabled,
      sfxVolume:
        typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)
          ? Math.min(1, Math.max(0, parsed.sfxVolume))
          : DEFAULT_SFX_PREFERENCE.sfxVolume,
    };
    return cachedPref;
  } catch {
    cachedPref = DEFAULT_SFX_PREFERENCE;
    return cachedPref;
  }
};

export const saveSfxPreference = (nextPref: SanctuarySfxPreference): void => {
  const normalized: SanctuarySfxPreference = {
    sfxEnabled: Boolean(nextPref.sfxEnabled),
    sfxVolume: Math.min(1, Math.max(0, nextPref.sfxVolume)),
  };
  cachedPref = normalized;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SFX_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }
  listeners.forEach((listener) => listener(normalized));
};

export const updateSfxPreference = (
  patch: Partial<SanctuarySfxPreference>
): SanctuarySfxPreference => {
  const current = loadSfxPreference();
  const updated: SanctuarySfxPreference = {
    sfxEnabled: patch.sfxEnabled !== undefined ? patch.sfxEnabled : current.sfxEnabled,
    sfxVolume: patch.sfxVolume !== undefined ? patch.sfxVolume : current.sfxVolume,
  };
  saveSfxPreference(updated);
  return updated;
};

export const subscribeSfxPreference = (listener: SfxListener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

class TarotSfxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pendingTimers = new Set<number>();

  private ensureContext(): AudioContext | null {
    if (!isWebAudioSupported()) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = loadSfxPreference().sfxVolume;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createLinenNoiseBuffer(this.ctx);
    }

    if (this.masterGain) {
      const pref = loadSfxPreference();
      this.masterGain.gain.setTargetAtTime(
        pref.sfxEnabled ? pref.sfxVolume : 0.0001,
        this.ctx.currentTime,
        0.015
      );
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  /**
   * Pre-computes a bright yet velvet white/pink textured noise buffer for card linen friction.
   */
  private createLinenNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const durationSec = 0.45;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.38 * white) / 1.38;
      data[i] = Math.max(-0.98, Math.min(0.98, (white * 0.58 + last * 0.42)));
    }
    return buffer;
  }

  private scheduleTimer(fn: () => void, delayMs: number): void {
    if (typeof window === 'undefined') return;
    const id = window.setTimeout(() => {
      this.pendingTimers.delete(id);
      fn();
    }, delayMs);
    this.pendingTimers.add(id);
  }

  public clearScheduledCues(): void {
    if (typeof window === 'undefined') return;
    this.pendingTimers.forEach((id) => window.clearTimeout(id));
    this.pendingTimers.clear();
  }

  /**
   * Triggers a single tactile linen card flutter / snap burst at a given AudioContext timestamp.
   */
  private triggerCardFlutter(
    ctx: AudioContext,
    startTime: number,
    options: {
      durationSec?: number;
      freqStart?: number;
      freqEnd?: number;
      q?: number;
      gainPeak?: number;
      pan?: number;
      includeBodyThump?: boolean;
    } = {}
  ): void {
    if (!this.compressor || !this.noiseBuffer) return;

    const {
      durationSec = 0.055,
      freqStart = 1750,
      freqEnd = 2400,
      q = 1.4,
      gainPeak = 0.24,
      pan = 0,
      includeBodyThump = false,
    } = options;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(freqStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, freqEnd), startTime + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.008, durationSec * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

    src.connect(filter);
    filter.connect(env);
    if (panner) {
      panner.pan.setValueAtTime(Math.max(-0.8, Math.min(0.8, pan)), startTime);
      env.connect(panner);
      panner.connect(this.compressor);
    } else {
      env.connect(this.compressor);
    }

    const offset = Math.random() * 0.22;
    src.start(startTime, offset, durationSec + 0.02);
    src.stop(startTime + durationSec + 0.03);

    if (includeBodyThump) {
      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = 'sine';
      thumpOsc.frequency.setValueAtTime(125, startTime);
      thumpOsc.frequency.exponentialRampToValueAtTime(58, startTime + 0.048);

      thumpGain.gain.setValueAtTime(0.0001, startTime);
      thumpGain.gain.linearRampToValueAtTime(gainPeak * 0.42, startTime + 0.004);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);

      thumpOsc.connect(thumpGain);
      thumpGain.connect(this.compressor);
      thumpOsc.start(startTime);
      thumpOsc.stop(startTime + 0.06);
    }
  }

  /**
   * Cascading 350 GSM air-cushion riffle + deck cut + spread deal cues.
   */
  public playShuffleAndDealCue(
    cardCount = 3,
    shuffleDurationMs = 950,
    forcePlay = false
  ): void {
    const pref = loadSfxPreference();
    if (!forcePlay && (!pref.sfxEnabled || pref.sfxVolume <= 0)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.clearScheduledCues();

    const now = ctx.currentTime + 0.015;
    const riffleCount = 12;
    const riffleWindowSec = Math.max(0.42, Math.min(0.75, (shuffleDurationMs - 220) / 1000));

    // Organic riffle cascade across the shuffle window
    for (let i = 0; i < riffleCount; i++) {
      const progress = i / (riffleCount - 1);
      const jitter = (Math.random() - 0.5) * 0.012;
      const t = now + progress * riffleWindowSec + jitter;
      const arc = Math.sin(progress * Math.PI);
      this.triggerCardFlutter(ctx, Math.max(now, t), {
        durationSec: 0.042 + arc * 0.015,
        freqStart: 1350 + i * 75 + Math.random() * 140,
        freqEnd: 2150 + arc * 550,
        q: 1.55,
        gainPeak: 0.14 + arc * 0.12,
        pan: (i % 2 === 0 ? -0.22 : 0.22) * (1 - progress * 0.6),
        includeBodyThump: i === 0 || i === riffleCount - 1,
      });
    }

    // Soft deck square-up tap before dealing cards onto the altar
    const squareTime = now + riffleWindowSec + 0.08;
    this.triggerCardFlutter(ctx, squareTime, {
      durationSec: 0.065,
      freqStart: 980,
      freqEnd: 740,
      q: 1.1,
      gainPeak: 0.22,
      includeBodyThump: true,
    });

    // Staggered face-down card deal slides timed right as cards settle onto the table
    const dealStartDelayMs = Math.max(400, shuffleDurationMs - 30);
    const dealSlots = Math.max(1, Math.min(cardCount, 5));
    for (let i = 0; i < dealSlots; i++) {
      this.scheduleTimer(() => {
        const livePref = loadSfxPreference();
        if (!forcePlay && (!livePref.sfxEnabled || livePref.sfxVolume <= 0)) return;
        const c = this.ensureContext();
        if (!c) return;
        const spreadPan = dealSlots === 1 ? 0 : -0.45 + (i / (dealSlots - 1)) * 0.9;
        this.triggerCardFlutter(c, c.currentTime + 0.005, {
          durationSec: 0.095,
          freqStart: 1150,
          freqEnd: 1850,
          q: 1.2,
          gainPeak: 0.2,
          pan: spreadPan,
          includeBodyThump: true,
        });
      }, dealStartDelayMs + i * 72);
    }
  }

  /**
   * Tactile linen card-turn cue for revealing or flipping a tarot card.
   */
  public playCardFlipCue(direction: 'reveal' | 'hide' = 'reveal', forcePlay = false): void {
    const pref = loadSfxPreference();
    if (!forcePlay && (!pref.sfxEnabled || pref.sfxVolume <= 0)) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    const now = ctx.currentTime + 0.005;
    const isReveal = direction === 'reveal';

    this.triggerCardFlutter(ctx, now, {
      durationSec: 0.085,
      freqStart: isReveal ? 1100 : 1950,
      freqEnd: isReveal ? 2550 : 950,
      q: 1.25,
      gainPeak: 0.24,
      includeBodyThump: true,
    });

    // Subtle harmonic shimmer on face-up reveal
    if (isReveal) {
      const shimmerOsc = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmerOsc.type = 'sine';
      shimmerOsc.frequency.setValueAtTime(528, now + 0.025);
      shimmerOsc.frequency.exponentialRampToValueAtTime(792, now + 0.19);

      shimmerGain.gain.setValueAtTime(0.0001, now + 0.02);
      shimmerGain.gain.linearRampToValueAtTime(0.032, now + 0.055);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      shimmerOsc.connect(shimmerGain);
      shimmerGain.connect(this.compressor);
      shimmerOsc.start(now + 0.02);
      shimmerOsc.stop(now + 0.28);
    }
  }

  /**
   * Graceful multi-card flip cascade for "Reveal All Cards".
   */
  public playRevealAllCascadeCue(unrevealedCount: number): void {
    const pref = loadSfxPreference();
    if (!pref.sfxEnabled || pref.sfxVolume <= 0 || unrevealedCount <= 0) return;

    const count = Math.min(unrevealedCount, 6);
    for (let i = 0; i < count; i++) {
      this.scheduleTimer(() => {
        this.playCardFlipCue('reveal');
      }, i * 80);
    }
  }

  /**
   * Warm Tibetan chime chord played gently when Ankita Swami's reading synthesis appears.
   */
  public playReadingCompleteChime(forcePlay = false): void {
    const pref = loadSfxPreference();
    if (!forcePlay && (!pref.sfxEnabled || pref.sfxVolume <= 0)) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    const now = ctx.currentTime + 0.02;
    const notes = [
      { hz: 432, amp: 0.085, decay: 2.1, delay: 0 },
      { hz: 648, amp: 0.055, decay: 1.9, delay: 0.08 },
      { hz: 864, amp: 0.035, decay: 1.6, delay: 0.16 },
    ];

    notes.forEach((n) => {
      const t0 = now + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.hz, t0);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(n.amp, t0 + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.decay);

      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t0);
      osc.stop(t0 + n.decay + 0.05);
    });
  }

  /**
   * Realistic simulator cue contrasting air-cushion 350 GSM linen vs glossy stock.
   */
  public playSimulatorShuffleCue(
    stock: 'ankita' | 'standard',
    action: 'riffle' | 'overhand' | 'fan' | 'cut'
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.clearScheduledCues();

    const now = ctx.currentTime + 0.01;
    const isLinen = stock === 'ankita';

    if (action === 'cut') {
      this.triggerCardFlutter(ctx, now, {
        durationSec: isLinen ? 0.085 : 0.06,
        freqStart: isLinen ? 1150 : 920,
        freqEnd: isLinen ? 2200 : 1450,
        q: isLinen ? 1.2 : 2.1,
        gainPeak: 0.25,
        includeBodyThump: true,
      });
      return;
    }

    const burstCount = action === 'fan' ? 9 : action === 'overhand' ? 7 : 11;
    const stepSec = action === 'fan' ? 0.042 : action === 'overhand' ? 0.075 : 0.048;

    for (let i = 0; i < burstCount; i++) {
      const progress = i / Math.max(1, burstCount - 1);
      this.triggerCardFlutter(ctx, now + i * stepSec, {
        durationSec: isLinen ? 0.048 : 0.032,
        freqStart: (isLinen ? 1400 : 950) + progress * 650,
        freqEnd: (isLinen ? 2550 : 1600) + Math.random() * 250,
        q: isLinen ? 1.3 : 2.4,
        gainPeak: isLinen ? 0.2 : 0.24,
        pan: action === 'fan' ? -0.5 + progress : (i % 2 === 0 ? -0.18 : 0.18),
        includeBodyThump: !isLinen || i === 0 || i === burstCount - 1,
      });
    }
  }

  /**
   * Short crisp preview sound when user clicks "Preview Cue" or re-enables SFX.
   */
  public playPreviewCue(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.masterGain) {
      const pref = loadSfxPreference();
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.25, pref.sfxVolume),
        ctx.currentTime,
        0.01
      );
    }
    this.playCardFlipCue('reveal', true);
  }

  public dispose(): void {
    this.clearScheduledCues();
    if (this.ctx && this.ctx.state !== 'closed') {
      const target = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.noiseBuffer = null;
      target.close().catch(() => {});
    }
  }
}

export const tarotSfxEngine = new TarotSfxEngine();
