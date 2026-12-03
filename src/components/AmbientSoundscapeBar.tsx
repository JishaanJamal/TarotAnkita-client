import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudRain,
  Disc,
  MoonStar,
  Pause,
  Play,
  Trees,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AMBIENT_PRESETS,
  AmbientAudioEngine,
  AmbientPresetId,
  isWebAudioSupported,
  loadAmbientPreference,
  saveAmbientPreference,
} from '../utils/ambientAudioEngine';

interface AmbientSoundscapeBarProps {
  isNarrationPlaying?: boolean;
}

const PRESET_ICONS: Record<AmbientPresetId, React.ComponentType<{ className?: string }>> = {
  forest: Trees,
  rain: CloudRain,
  bowl: Disc,
  sanctuary: MoonStar,
};

export const AmbientSoundscapeBar: React.FC<AmbientSoundscapeBarProps> = ({
  isNarrationPlaying = false,
}) => {
  const isSupported = useMemo(() => isWebAudioSupported(), []);
  const initialPref = useMemo(() => loadAmbientPreference(), []);

  const [selectedPreset, setSelectedPreset] = useState<AmbientPresetId>(initialPref.presetId);
  const [volume, setVolume] = useState<number>(initialPref.volume);
  const [duckDuringNarration, setDuckDuringNarration] = useState<boolean>(
    initialPref.duckDuringNarration
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const engineRef = useRef<AmbientAudioEngine | null>(null);
  const lastNonZeroVolumeRef = useRef<number>(initialPref.volume > 0 ? initialPref.volume : 0.45);

  const activeMeta = useMemo(
    () => AMBIENT_PRESETS.find((p) => p.id === selectedPreset) || AMBIENT_PRESETS[0],
    [selectedPreset]
  );

  // Persist user preferences
  useEffect(() => {
    saveAmbientPreference({
      presetId: selectedPreset,
      volume,
      duckDuringNarration,
    });
  }, [selectedPreset, volume, duckDuringNarration]);

  // Keep engine ducking synchronized with reading voice narration
  useEffect(() => {
    engineRef.current?.setDucked(Boolean(isNarrationPlaying && duckDuringNarration));
  }, [isNarrationPlaying, duckDuringNarration]);

  // Cleanly fade out and release AudioContext when leaving Reading Room
  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const getOrCreateEngine = (): AmbientAudioEngine => {
    if (!engineRef.current) {
      engineRef.current = new AmbientAudioEngine();
    }
    return engineRef.current;
  };

  const startPreset = async (presetId: AmbientPresetId, nextVolume = volume) => {
    if (!isSupported) {
      setAudioError('Ambient audio playback is unavailable in this browser.');
      return;
    }
    setAudioError(null);
    const engine = getOrCreateEngine();
    engine.setDucked(Boolean(isNarrationPlaying && duckDuringNarration));
    const started = await engine.start(presetId, nextVolume);
    if (!started) {
      setIsPlaying(false);
      setAudioError('Click play again to allow browser audio playback.');
      return;
    }
    setIsPlaying(true);
  };

  const stopPlayback = () => {
    engineRef.current?.stop();
    setIsPlaying(false);
    setAudioError(null);
  };

  const handleTogglePlayPause = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      const targetVol = volume === 0 ? lastNonZeroVolumeRef.current : volume;
      if (volume === 0) {
        setVolume(targetVol);
      }
      void startPreset(selectedPreset, targetVol);
    }
  };

  const handleSelectPreset = (presetId: AmbientPresetId) => {
    if (presetId === selectedPreset && isPlaying) {
      stopPlayback();
      return;
    }
    setSelectedPreset(presetId);
    const targetVol = volume === 0 ? lastNonZeroVolumeRef.current : volume;
    if (volume === 0) {
      setVolume(targetVol);
    }
    void startPreset(presetId, targetVol);
  };

  const handleVolumeChange = (nextVal: number) => {
    const clamped = Math.min(1, Math.max(0, nextVal));
    if (clamped > 0) {
      lastNonZeroVolumeRef.current = clamped;
    }
    setVolume(clamped);
    engineRef.current?.setVolume(clamped);
  };

  const handleToggleMute = () => {
    if (volume > 0) {
      lastNonZeroVolumeRef.current = volume;
      handleVolumeChange(0);
    } else {
      handleVolumeChange(lastNonZeroVolumeRef.current || 0.45);
    }
  };

  const volumePercent = Math.round(volume * 100);
  const isActivelyDucked = isPlaying && isNarrationPlaying && duckDuringNarration;

  return (
    <section
      aria-label="Reading Room Ambient Soundscapes"
      className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none px-5 py-5 sm:px-7 sm:py-6 space-y-4"
    >
      {/* Top Control Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
            <span>Reading Room Atmosphere</span>
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
              ·
            </span>
            <span className="text-stone-700 dark:text-stone-300">
              {isPlaying ? 'Playing' : 'Paused'}
            </span>
            {isActivelyDucked && (
              <>
                <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
                  ·
                </span>
                <span className="text-amber-700 dark:text-amber-300">
                  Lowered for Voice
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="font-serif text-xl sm:text-2xl font-medium text-stone-900 dark:text-amber-100">
              Ambient Soundscape: {activeMeta.name}
            </h3>
            <span className="text-xs font-light text-stone-600 dark:text-stone-400">
              {activeMeta.description}
            </span>
          </div>
        </div>

        {/* Playback, Volume & Narration Ducking Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleTogglePlayPause}
            aria-pressed={isPlaying}
            className={`px-4 py-2.5 rounded-xl border text-xs font-mono inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              isPlaying
                ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold hover:brightness-105'
                : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/75 dark:hover:bg-stone-800'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause Sound</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Play {activeMeta.name}</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#f4efe4]/80 dark:bg-stone-950/70 border border-amber-800/15 dark:border-amber-500/20">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={volume === 0 ? 'Unmute ambient audio' : 'Mute ambient audio'}
              className="p-1 rounded-lg text-amber-800 dark:text-amber-300 hover:text-stone-950 dark:hover:text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={volumePercent}
              onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
              aria-label="Ambient soundscape volume"
              className="w-20 sm:w-24 accent-amber-600 dark:accent-amber-400 cursor-pointer"
            />

            <span className="text-[11px] font-mono text-stone-700 dark:text-stone-300 tabular-nums w-8 text-right">
              {volumePercent}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDuckDuringNarration((prev) => !prev)}
            aria-pressed={duckDuringNarration}
            title="Automatically soften ambient sound while reading narration is speaking"
            className={`px-3 py-2.5 rounded-xl border text-[11px] font-mono whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              duckDuringNarration
                ? 'bg-amber-500/15 border-amber-700/40 dark:border-amber-400/50 text-amber-900 dark:text-amber-200'
                : 'bg-[#f4efe4]/60 dark:bg-stone-950/50 border-amber-800/15 dark:border-amber-500/15 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200'
            }`}
          >
            Auto-Soften Voice: {duckDuringNarration ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Soundscape Option Grid */}
      <div
        role="group"
        aria-label="Choose ambient soundscape"
        className="pt-3 border-t border-amber-800/10 dark:border-amber-500/15 grid grid-cols-2 lg:grid-cols-4 gap-2.5"
      >
        {AMBIENT_PRESETS.map((preset) => {
          const Icon = PRESET_ICONS[preset.id];
          const isSelected = selectedPreset === preset.id;
          const isPresetActive = isSelected && isPlaying;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset.id)}
              aria-pressed={isPresetActive}
              className={`px-3.5 py-3 rounded-2xl border text-left transition-colors flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isPresetActive
                  ? 'bg-amber-500/15 dark:bg-amber-500/15 border-amber-700/55 dark:border-amber-400/65 text-stone-900 dark:text-amber-100'
                  : isSelected
                  ? 'bg-[#f4efe4] dark:bg-stone-950/85 border-amber-700/35 dark:border-amber-500/35 text-stone-900 dark:text-amber-100 hover:border-amber-700/55 dark:hover:border-amber-400/55'
                  : 'bg-[#f4efe4]/60 dark:bg-stone-950/50 border-amber-800/10 dark:border-amber-500/15 text-stone-700 dark:text-stone-400 hover:border-amber-700/35 dark:hover:border-amber-500/35 hover:text-stone-900 dark:hover:text-amber-200'
              }`}
            >
              <div
                className={`p-2 rounded-xl border shrink-0 transition-colors ${
                  isPresetActive
                    ? 'bg-amber-500 text-stone-950 border-amber-400'
                    : 'bg-white/90 dark:bg-stone-900 border-amber-800/15 dark:border-amber-500/20 text-amber-700 dark:text-amber-400'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1">
                <span className="block font-serif text-sm font-medium truncate">
                  {preset.name}
                </span>
                <span className="block text-[11px] font-mono text-stone-600 dark:text-stone-400 truncate">
                  {isPresetActive ? 'Playing · Tap to pause' : preset.subtitle}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {audioError && (
        <p className="text-xs font-mono text-rose-700 dark:text-rose-300" role="status">
          {audioError}
        </p>
      )}
    </section>
  );
};
