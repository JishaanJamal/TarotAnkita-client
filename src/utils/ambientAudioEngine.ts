export type AmbientPresetId = 'forest' | 'rain' | 'bowl' | 'sanctuary';

export interface AmbientPresetMeta {
  id: AmbientPresetId;
  name: string;
  subtitle: string;
  description: string;
}

export const AMBIENT_PRESETS: AmbientPresetMeta[] = [
  {
    id: 'forest',
    name: 'Forest',
    subtitle: 'Canopy Wind & Leaves',
    description: 'Breezes through pine boughs, quiet woodland air, and distant soft birdsong.',
  },
  {
    id: 'rain',
    name: 'Rain',
    subtitle: 'Steady Sanctuary Rain',
    description: 'Warm patter on temple eaves paired with soft, sporadic raindrop echoes.',
  },
  {
    id: 'bowl',
    name: 'Meditation Bowl',
    subtitle: 'Singing Bronze Harmonics',
    description: 'Slow resonant Tibetan singing bowl overtones anchored by a calm harmonic drone.',
  },
  {
    id: 'sanctuary',
    name: 'Night Sanctuary',
    subtitle: 'Velvet Air & Chimes',
    description: 'Deep nocturnal stillness layered with warm modal pads and sparse wind chimes.',
  },
];

export interface AmbientAudioPreference {
  presetId: AmbientPresetId;
  volume: number; // 0..1
  duckDuringNarration: boolean;
  ambientEffectsEnabled: boolean;
}

const STORAGE_KEY = 'ankita_reading_room_ambient_v1';

const DEFAULT_PREFERENCE: AmbientAudioPreference = {
  presetId: 'forest',
  volume: 0.45,
  duckDuringNarration: true,
  ambientEffectsEnabled: true,
};

export const isAmbientPresetId = (value: unknown): value is AmbientPresetId =>
  value === 'forest' || value === 'rain' || value === 'bowl' || value === 'sanctuary';

export const loadAmbientPreference = (): AmbientAudioPreference => {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCE;
    const parsed = JSON.parse(raw) as Partial<AmbientAudioPreference>;
    return {
      presetId: isAmbientPresetId(parsed.presetId) ? parsed.presetId : DEFAULT_PREFERENCE.presetId,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.min(1, Math.max(0, parsed.volume))
          : DEFAULT_PREFERENCE.volume,
      duckDuringNarration:
        typeof parsed.duckDuringNarration === 'boolean'
          ? parsed.duckDuringNarration
          : DEFAULT_PREFERENCE.duckDuringNarration,
      ambientEffectsEnabled:
        typeof parsed.ambientEffectsEnabled === 'boolean'
          ? parsed.ambientEffectsEnabled
          : DEFAULT_PREFERENCE.ambientEffectsEnabled,
    };
  } catch {
    return DEFAULT_PREFERENCE;
  }
};

export const saveAmbientPreference = (pref: AmbientAudioPreference): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pref));
  } catch {
    // Ignore storage quota / private mode failures
  }
};

export const isWebAudioSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  );
};

interface ActiveLayerHandle {
  stop: () => void;
}

/**
 * Generates a seamless looping buffer of warm pink/brown noise.
 * Cross-fades the final 0.25s with the start so loop boundaries never click.
 */
function createNoiseBuffer(
  ctx: AudioContext,
  durationSeconds: number,
  color: 'pink' | 'brown'
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(sampleRate * 2, Math.floor(sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.25), Math.floor(length * 0.1));
  const totalSamples = length + fadeSamples;

  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    const raw = new Float32Array(totalSamples);

    if (color === 'pink') {
      // Paul Kellet's refined pink noise filter
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < totalSamples; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
        b6 = white * 0.115926;
        raw[i] = Math.max(-0.95, Math.min(0.95, sample));
      }
    } else {
      let lastOut = 0;
      for (let i = 0; i < totalSamples; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        raw[i] = Math.max(-0.95, Math.min(0.95, lastOut * 2.8));
      }
    }

    // Main loop body starts at raw[fadeSamples] so raw[0..fadeSamples-1] leads seamlessly into data[0]
    data.set(raw.subarray(fadeSamples, fadeSamples + length));

    // Equal-power crossfade on the tail toward raw[0..fadeSamples-1]
    for (let i = 0; i < fadeSamples; i++) {
      const progress = (i + 1) / fadeSamples;
      const tailGain = Math.cos(progress * Math.PI * 0.5);
      const headGain = Math.sin(progress * Math.PI * 0.5);
      const tailIndex = length - fadeSamples + i;
      data[tailIndex] = data[tailIndex] * tailGain + raw[i] * headGain;
    }
  }

  return buffer;
}

/**
 * Creates a soft stereo feedback delay bus for organic room warmth.
 */
function createWarmSpaceBus(
  ctx: AudioContext,
  destination: AudioNode,
  delayTimeSec = 0.32,
  feedbackAmount = 0.28
): { input: GainNode; dispose: () => void } {
  const input = ctx.createGain();
  const delayL = ctx.createDelay(2.0);
  const delayR = ctx.createDelay(2.0);
  delayL.delayTime.value = delayTimeSec;
  delayR.delayTime.value = delayTimeSec * 1.23;

  const feedback = ctx.createGain();
  feedback.gain.value = feedbackAmount;

  const damping = ctx.createBiquadFilter();
  damping.type = 'lowpass';
  damping.frequency.value = 1850;

  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.42;

  input.connect(delayL);
  delayL.connect(damping);
  damping.connect(delayR);
  delayR.connect(feedback);
  feedback.connect(delayL);
  delayR.connect(wetGain);
  wetGain.connect(destination);

  return {
    input,
    dispose: () => {
      try {
        input.disconnect();
        delayL.disconnect();
        delayR.disconnect();
        damping.disconnect();
        feedback.disconnect();
        wetGain.disconnect();
      } catch {
        // Already disconnected
      }
    },
  };
}

export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private activeLayer: ActiveLayerHandle | null = null;
  private activePreset: AmbientPresetId | null = null;
  private targetVolume = 0.45;
  private isPlaying = false;
  private isDucked = false;
  private effectsEnabled = true;
  private stopTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (!isWebAudioSupported()) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.duckGain = this.ctx.createGain();
      this.duckGain.gain.value = this.isDucked ? 0.25 : 1.0;

      this.effectsGain = this.ctx.createGain();
      this.effectsGain.gain.value = this.effectsEnabled ? 1.0 : 0.0001;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      this.duckGain.connect(this.masterGain);
      this.effectsGain.connect(this.duckGain);
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public async start(presetId: AmbientPresetId, volume: number): Promise<boolean> {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.duckGain || !this.effectsGain) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    this.targetVolume = Math.min(1, Math.max(0, volume));

    if (this.isPlaying && this.activePreset === presetId && this.activeLayer) {
      this.setVolume(this.targetVolume);
      return true;
    }

    // Cleanly tear down previous soundscape before starting new one
    if (this.activeLayer) {
      const prevLayer = this.activeLayer;
      this.activeLayer = null;
      prevLayer.stop();
    }

    const layerGain = ctx.createGain();
    layerGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    layerGain.connect(this.duckGain);

    const layerEffectsGain = ctx.createGain();
    layerEffectsGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    layerEffectsGain.connect(this.effectsGain);

    let builderCleanup: () => void;
    switch (presetId) {
      case 'forest':
        builderCleanup = this.buildForestLayer(ctx, layerGain, layerEffectsGain);
        break;
      case 'rain':
        builderCleanup = this.buildRainLayer(ctx, layerGain, layerEffectsGain);
        break;
      case 'bowl':
        builderCleanup = this.buildBowlLayer(ctx, layerGain, layerEffectsGain);
        break;
      case 'sanctuary':
        builderCleanup = this.buildSanctuaryLayer(ctx, layerGain, layerEffectsGain);
        break;
    }

    const now = ctx.currentTime;
    layerGain.gain.cancelScheduledValues(now);
    layerGain.gain.setValueAtTime(0.0001, now);
    layerGain.gain.linearRampToValueAtTime(1.0, now + 1.1);

    layerEffectsGain.gain.cancelScheduledValues(now);
    layerEffectsGain.gain.setValueAtTime(0.0001, now);
    layerEffectsGain.gain.linearRampToValueAtTime(1.0, now + 1.1);

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(
      Math.max(0.0001, this.masterGain.gain.value),
      now
    );
    this.masterGain.gain.linearRampToValueAtTime(
      Math.max(0.0001, this.targetVolume),
      now + 0.65
    );

    this.activePreset = presetId;
    this.isPlaying = true;
    this.activeLayer = {
      stop: () => {
        try {
          const stopNow = ctx.currentTime;
          layerGain.gain.cancelScheduledValues(stopNow);
          layerGain.gain.setValueAtTime(Math.max(0.0001, layerGain.gain.value), stopNow);
          layerGain.gain.linearRampToValueAtTime(0.0001, stopNow + 0.35);

          layerEffectsGain.gain.cancelScheduledValues(stopNow);
          layerEffectsGain.gain.setValueAtTime(
            Math.max(0.0001, layerEffectsGain.gain.value),
            stopNow
          );
          layerEffectsGain.gain.linearRampToValueAtTime(0.0001, stopNow + 0.35);

          window.setTimeout(() => {
            builderCleanup();
            try {
              layerGain.disconnect();
              layerEffectsGain.disconnect();
            } catch {
              // Ignore
            }
          }, 380);
        } catch {
          builderCleanup();
        }
      },
    };

    return true;
  }

  public stop(): void {
    if (!this.ctx || !this.masterGain) {
      this.isPlaying = false;
      this.activePreset = null;
      return;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.45);

    const layerToStop = this.activeLayer;
    this.activeLayer = null;
    this.isPlaying = false;
    this.activePreset = null;

    if (layerToStop) {
      this.stopTimer = window.setTimeout(() => {
        layerToStop.stop();
        this.stopTimer = null;
      }, 480);
    }
  }

  public setVolume(volume: number): void {
    this.targetVolume = Math.min(1, Math.max(0, volume));
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(
      Math.max(0.0001, this.targetVolume),
      now + 0.15
    );
  }

  public setDucked(ducked: boolean): void {
    this.isDucked = ducked;
    if (!this.ctx || !this.duckGain) return;
    const now = this.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(now);
    this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, now);
    this.duckGain.gain.linearRampToValueAtTime(ducked ? 0.25 : 1.0, now + 0.45);
  }

  public setAmbientEffectsEnabled(enabled: boolean): void {
    this.effectsEnabled = enabled;
    if (!this.ctx || !this.effectsGain) return;
    const now = this.ctx.currentTime;
    this.effectsGain.gain.cancelScheduledValues(now);
    this.effectsGain.gain.setValueAtTime(Math.max(0.0001, this.effectsGain.gain.value), now);
    this.effectsGain.gain.linearRampToValueAtTime(enabled ? 1.0 : 0.0001, now + 0.35);
  }

  public dispose(): void {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.activeLayer) {
      this.activeLayer.stop();
      this.activeLayer = null;
    }
    this.isPlaying = false;
    this.activePreset = null;
    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.duckGain = null;
      this.effectsGain = null;
      window.setTimeout(() => {
        ctxToClose.close().catch(() => {});
      }, 450);
    }
  }

  // 1. Forest: Canopy wind rustle + warm foliage body + subtle distant birdsong
  private buildForestLayer(
    ctx: AudioContext,
    output: GainNode,
    effectsOutput: GainNode
  ): () => void {
    const pinkBuffer = createNoiseBuffer(ctx, 6, 'pink');
    const brownBuffer = createNoiseBuffer(ctx, 6, 'brown');
    const space = createWarmSpaceBus(ctx, effectsOutput, 0.36, 0.32);

    // Layer A: Deep canopy breeze (brown noise lowpass)
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = brownBuffer;
    breezeSrc.loop = true;

    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.value = 320;

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.34;

    const breezeLfo = ctx.createOscillator();
    breezeLfo.frequency.value = 0.085;
    const breezeLfoGain = ctx.createGain();
    breezeLfoGain.gain.value = 140;
    breezeLfo.connect(breezeLfoGain);
    breezeLfoGain.connect(breezeFilter.frequency);

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(output);

    // Layer B: Soft rustling leaves (pink noise bandpass modulated slowly)
    const leafSrc = ctx.createBufferSource();
    leafSrc.buffer = pinkBuffer;
    leafSrc.loop = true;

    const leafFilter = ctx.createBiquadFilter();
    leafFilter.type = 'bandpass';
    leafFilter.frequency.value = 950;
    leafFilter.Q.value = 0.9;

    const leafGain = ctx.createGain();
    leafGain.gain.value = 0.11;

    const leafLfo = ctx.createOscillator();
    leafLfo.frequency.value = 0.13;
    const leafLfoGain = ctx.createGain();
    leafLfoGain.gain.value = 0.055;
    leafLfo.connect(leafLfoGain);
    leafLfoGain.connect(leafGain.gain);

    leafSrc.connect(leafFilter);
    leafFilter.connect(leafGain);
    leafGain.connect(output);

    breezeSrc.start();
    breezeLfo.start();
    leafSrc.start();
    leafLfo.start();

    // Gentle distant woodland birdsong chirps (pentatonic soft sine gestures)
    const scaleHz = [1318.5, 1480.0, 1760.0, 1975.5, 2217.5];
    let disposed = false;
    let birdTimer: number | null = null;

    const scheduleBirdPhrase = () => {
      if (disposed) return;
      const delayMs = 2600 + Math.random() * 4400;
      birdTimer = window.setTimeout(() => {
        if (disposed) return;
        const notesInPhrase = 1 + Math.floor(Math.random() * 3);
        const pan = (Math.random() * 1.4) - 0.7;

        for (let i = 0; i < notesInPhrase; i++) {
          const t0 = ctx.currentTime + i * (0.17 + Math.random() * 0.09);
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

          const baseFreq = scaleHz[Math.floor(Math.random() * scaleHz.length)];
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, t0);
          osc.frequency.exponentialRampToValueAtTime(
            baseFreq * (Math.random() > 0.45 ? 1.14 : 0.9),
            t0 + 0.12
          );

          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.022, t0 + 0.035);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

          osc.connect(gain);
          if (panner) {
            panner.pan.value = pan;
            gain.connect(panner);
            panner.connect(space.input);
          } else {
            gain.connect(space.input);
          }

          osc.start(t0);
          osc.stop(t0 + 0.19);
        }

        scheduleBirdPhrase();
      }, delayMs);
    };

    scheduleBirdPhrase();

    return () => {
      disposed = true;
      if (birdTimer !== null) window.clearTimeout(birdTimer);
      try {
        breezeSrc.stop();
        breezeLfo.stop();
        leafSrc.stop();
        leafLfo.stop();
      } catch {
        // Ignore already stopped
      }
      space.dispose();
    };
  }

  // 2. Rain: Warm steady rainfall + gentle droplet plinks
  private buildRainLayer(
    ctx: AudioContext,
    output: GainNode,
    effectsOutput: GainNode
  ): () => void {
    const pinkBuffer = createNoiseBuffer(ctx, 6, 'pink');
    const brownBuffer = createNoiseBuffer(ctx, 6, 'brown');
    const space = createWarmSpaceBus(ctx, effectsOutput, 0.24, 0.25);

    // Warm rain body (lowpass)
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = brownBuffer;
    bodySrc.loop = true;

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.value = 580;

    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.36;

    bodySrc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(output);

    // Steady rain shower patter (bandpass pink noise + slow intensity swell)
    const patterSrc = ctx.createBufferSource();
    patterSrc.buffer = pinkBuffer;
    patterSrc.loop = true;

    const patterFilter = ctx.createBiquadFilter();
    patterFilter.type = 'bandpass';
    patterFilter.frequency.value = 1850;
    patterFilter.Q.value = 0.55;

    const patterGain = ctx.createGain();
    patterGain.gain.value = 0.21;

    const swellLfo = ctx.createOscillator();
    swellLfo.frequency.value = 0.065;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 0.045;
    swellLfo.connect(swellDepth);
    swellDepth.connect(patterGain.gain);

    patterSrc.connect(patterFilter);
    patterFilter.connect(patterGain);
    patterGain.connect(output);

    bodySrc.start();
    patterSrc.start();
    swellLfo.start();

    // Delicate sporadic water droplets
    let disposed = false;
    let dropTimer: number | null = null;

    const scheduleDroplet = () => {
      if (disposed) return;
      const delayMs = 450 + Math.random() * 1450;
      dropTimer = window.setTimeout(() => {
        if (disposed) return;
        const t0 = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

        const startHz = 520 + Math.random() * 680;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startHz, t0);
        osc.frequency.exponentialRampToValueAtTime(startHz * 1.48, t0 + 0.065);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.015, t0 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.085);

        osc.connect(gain);
        if (panner) {
          panner.pan.value = Math.random() * 1.6 - 0.8;
          gain.connect(panner);
          panner.connect(space.input);
        } else {
          gain.connect(space.input);
        }

        osc.start(t0);
        osc.stop(t0 + 0.11);
        scheduleDroplet();
      }, delayMs);
    };

    scheduleDroplet();

    return () => {
      disposed = true;
      if (dropTimer !== null) window.clearTimeout(dropTimer);
      try {
        bodySrc.stop();
        patterSrc.stop();
        swellLfo.stop();
      } catch {
        // Ignore
      }
      space.dispose();
    };
  }

  // 3. Meditation Bowl: 432 Hz resonant Tibetan bowl strikes + warm harmonic breath pad
  private buildBowlLayer(
    ctx: AudioContext,
    output: GainNode,
    effectsOutput: GainNode
  ): () => void {
    const space = createWarmSpaceBus(ctx, effectsOutput, 0.42, 0.42);

    // Subtle grounding breath pad (108 Hz + 162 Hz gentle fifth)
    const padOsc1 = ctx.createOscillator();
    const padOsc2 = ctx.createOscillator();
    padOsc1.type = 'sine';
    padOsc2.type = 'sine';
    padOsc1.frequency.value = 108;
    padOsc2.frequency.value = 162;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.045;

    const padBreathLfo = ctx.createOscillator();
    padBreathLfo.frequency.value = 0.075;
    const padBreathDepth = ctx.createGain();
    padBreathDepth.gain.value = 0.018;
    padBreathLfo.connect(padBreathDepth);
    padBreathDepth.connect(padGain.gain);

    padOsc1.connect(padGain);
    padOsc2.connect(padGain);
    padGain.connect(output);

    padOsc1.start();
    padOsc2.start();
    padBreathLfo.start();

    // Bowl strike cycle (alternates gently between 216 Hz, 288 Hz, 324 Hz singing bowls)
    const bowlRoots = [216, 288, 324, 216];
    let stepIndex = 0;
    let disposed = false;
    let strikeTimer: number | null = null;

    const strikeBowl = (rootHz: number) => {
      if (disposed) return;
      const t0 = ctx.currentTime;
      const partials = [
        { ratio: 1.0, amp: 0.14, decay: 7.4 },
        { ratio: 1.003, amp: 0.1, decay: 7.0 }, // subtle warm binaural shimmer
        { ratio: 2.756, amp: 0.055, decay: 4.8 },
        { ratio: 5.404, amp: 0.02, decay: 3.1 },
      ];

      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(rootHz * p.ratio, t0);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(p.amp, t0 + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + p.decay);

        osc.connect(gain);
        gain.connect(effectsOutput);
        gain.connect(space.input);

        osc.start(t0);
        osc.stop(t0 + p.decay + 0.15);
      });
    };

    // Strike immediately upon entry, then every 6.5–8.5 seconds
    strikeBowl(bowlRoots[0]);
    stepIndex = 1;

    const scheduleNextStrike = () => {
      if (disposed) return;
      const intervalMs = 6400 + Math.random() * 2200;
      strikeTimer = window.setTimeout(() => {
        if (disposed) return;
        const root = bowlRoots[stepIndex % bowlRoots.length];
        stepIndex += 1;
        strikeBowl(root);
        scheduleNextStrike();
      }, intervalMs);
    };

    scheduleNextStrike();

    return () => {
      disposed = true;
      if (strikeTimer !== null) window.clearTimeout(strikeTimer);
      try {
        padOsc1.stop();
        padOsc2.stop();
        padBreathLfo.stop();
      } catch {
        // Ignore
      }
      space.dispose();
    };
  }

  // 4. Night Sanctuary: Deep nocturnal air + warm modal chord pad + sparse chimes
  private buildSanctuaryLayer(
    ctx: AudioContext,
    output: GainNode,
    effectsOutput: GainNode
  ): () => void {
    const brownBuffer = createNoiseBuffer(ctx, 6, 'brown');
    const space = createWarmSpaceBus(ctx, effectsOutput, 0.45, 0.44);

    // Soft velvet night air
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = brownBuffer;
    airSrc.loop = true;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = 185;

    const airGain = ctx.createGain();
    airGain.gain.value = 0.25;

    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(output);
    airSrc.start();

    // Warm dreamy pad voices (D3, A3, E4, F#4 gentle suspended timbre)
    const padFreqs = [146.83, 220.0, 329.63];
    const padOscs: OscillatorNode[] = [];
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 620;

    const padMaster = ctx.createGain();
    padMaster.gain.value = 0.04;

    const padLfo = ctx.createOscillator();
    padLfo.frequency.value = 0.055;
    const padLfoGain = ctx.createGain();
    padLfoGain.gain.value = 210;
    padLfo.connect(padLfoGain);
    padLfoGain.connect(padFilter.frequency);

    padFreqs.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      osc.detune.value = (idx - 1) * 4;
      osc.connect(padFilter);
      osc.start();
      padOscs.push(osc);
    });

    padFilter.connect(padMaster);
    padMaster.connect(output);
    padLfo.start();

    // Sparse delicate chime notes
    const chimeNotes = [587.33, 659.25, 880.0, 987.77, 1174.66];
    let disposed = false;
    let chimeTimer: number | null = null;

    const scheduleChime = () => {
      if (disposed) return;
      const delayMs = 3400 + Math.random() * 4800;
      chimeTimer = window.setTimeout(() => {
        if (disposed) return;
        const t0 = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

        osc.type = 'sine';
        osc.frequency.value = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.025, t0 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.4);

        osc.connect(gain);
        if (panner) {
          panner.pan.value = Math.random() * 1.4 - 0.7;
          gain.connect(panner);
          panner.connect(space.input);
        } else {
          gain.connect(space.input);
        }

        osc.start(t0);
        osc.stop(t0 + 3.5);
        scheduleChime();
      }, delayMs);
    };

    scheduleChime();

    return () => {
      disposed = true;
      if (chimeTimer !== null) window.clearTimeout(chimeTimer);
      try {
        airSrc.stop();
        padLfo.stop();
        padOscs.forEach((osc) => osc.stop());
      } catch {
        // Ignore
      }
      space.dispose();
    };
  }
}
