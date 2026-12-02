import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ReadingHistoryEntry } from '../types';
import {
  SynthesizedReadingAudio,
  buildReadingAudioFilename,
  buildReadingSpeechScript,
  formatAudioTime,
  triggerAudioBlobDownload,
} from '../utils/readingSpeech';
import { SynthesizedAudioCallbackPayload } from './ReadingAudioDownloadButton';

interface ReadingEntryAudioPlayerProps {
  entry: ReadingHistoryEntry;
  track?: SynthesizedReadingAudio;
  activePlayingEntryId: string | null;
  isBottomEdge?: boolean;
  onPlaybackStarted: (entryId: string) => void;
  onPlaybackStopped: (entryId: string) => void;
  onAudioSynthesized: (payload: SynthesizedAudioCallbackPayload) => void;
}

export const ReadingEntryAudioPlayer: React.FC<ReadingEntryAudioPlayerProps> = ({
  entry,
  track,
  activePlayingEntryId,
  isBottomEdge = false,
  onPlaybackStarted,
  onPlaybackStopped,
  onAudioSynthesized,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const probingInfinityRef = useRef(false);
  const shouldAutoPlayRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(track?.durationHintSeconds || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync audio element whenever synthesized track changes
  useEffect(() => {
    const audio = audioRef.current;
    probingInfinityRef.current = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(track?.durationHintSeconds || 0);
    setErrorMsg(null);

    if (!audio) return;
    audio.pause();

    if (track) {
      audio.src = track.objectUrl;
      audio.playbackRate = playbackRate;
      audio.muted = isMuted;
      audio.load();
      if (shouldAutoPlayRef.current) {
        shouldAutoPlayRef.current = false;
        void audio
          .play()
          .then(() => {
            setIsPlaying(true);
            onPlaybackStarted(entry.id);
          })
          .catch(() => {
            shouldAutoPlayRef.current = true;
          });
      }
    } else {
      audio.removeAttribute('src');
      audio.load();
    }
  }, [track?.objectUrl]);

  // Pause automatically if a different reading or player starts playing
  useEffect(() => {
    if (activePlayingEntryId !== entry.id && isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
    }
  }, [activePlayingEntryId, entry.id, isPlaying]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  const effectiveDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : track?.durationHintSeconds || 0;

  const synthesizeAndLoad = async (autoPlayAfter: boolean) => {
    const scriptText = buildReadingSpeechScript(entry);
    if (!scriptText) {
      setErrorMsg('No reading narrative available to synthesize.');
      return;
    }

    setIsSynthesizing(true);
    setErrorMsg(null);
    shouldAutoPlayRef.current = autoPlayAfter;

    try {
      const filename = buildReadingAudioFilename(entry, 'wav');
      const res = await fetch('/api/reading-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: scriptText,
          voiceName: 'Kore',
          filename,
        }),
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || `Audio synthesis failed (${res.status}).`);
      }

      const wavBlob = await res.blob();
      if (wavBlob.size === 0) {
        throw new Error('Synthesized audio file was empty.');
      }

      onAudioSynthesized({
        entry,
        blob: wavBlob,
        filename,
        source: 'studio-wav',
        autoPlay: false,
      });
    } catch (err) {
      shouldAutoPlayRef.current = false;
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to synthesize reading audio.'
      );
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleTogglePlayPause = async () => {
    setErrorMsg(null);
    if (!track) {
      await synthesizeAndLoad(true);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      onPlaybackStopped(entry.id);
    } else {
      try {
        if (effectiveDuration > 0 && audio.currentTime >= effectiveDuration - 0.25) {
          audio.currentTime = 0;
        }
        await audio.play();
        setIsPlaying(true);
        onPlaybackStarted(entry.id);
      } catch {
        setErrorMsg('Playback could not start in this browser.');
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio || !track) return;
    const clamped = Math.max(0, Math.min(effectiveDuration || 0, nextTime));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const progressPercentage =
    effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;

  return (
    <div
      role="region"
      aria-label={`Audio player for ${entry.spreadName}`}
      className={`px-5 sm:px-6 py-3 border-t border-amber-800/10 dark:border-amber-500/15 bg-[#f4efe4]/45 dark:bg-stone-950/45 space-y-1.5 ${
        isBottomEdge ? 'rounded-b-2xl' : ''
      }`}
    >
      <audio
        ref={audioRef}
        preload="metadata"
        onCanPlay={(e) => {
          if (shouldAutoPlayRef.current) {
            shouldAutoPlayRef.current = false;
            void e.currentTarget
              .play()
              .then(() => {
                setIsPlaying(true);
                onPlaybackStarted(entry.id);
              })
              .catch(() => setIsPlaying(false));
          }
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (el.duration === Infinity) {
            probingInfinityRef.current = true;
            el.currentTime = 1e101;
          } else if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onDurationChange={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (probingInfinityRef.current) {
            probingInfinityRef.current = false;
            el.currentTime = 0;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
            return;
          }
          setCurrentTime(el.currentTime);
        }}
        onPlay={() => {
          setIsPlaying(true);
          onPlaybackStarted(entry.id);
        }}
        onPause={() => {
          setIsPlaying(false);
          onPlaybackStopped(entry.id);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          onPlaybackStopped(entry.id);
        }}
        onError={() => {
          setIsPlaying(false);
          onPlaybackStopped(entry.id);
          setErrorMsg('Unable to decode this audio file in the current browser.');
        }}
      />

      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3">
        {/* Play / Pause Button */}
        <button
          type="button"
          onClick={() => void handleTogglePlayPause()}
          disabled={isSynthesizing}
          aria-label={
            isPlaying
              ? `Pause audio for ${entry.spreadName}`
              : track
              ? `Play audio for ${entry.spreadName}`
              : `Synthesize and play AI audio for ${entry.spreadName}`
          }
          className="w-9 h-9 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 hover:brightness-110 flex items-center justify-center shrink-0 transition-all disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          {isSynthesizing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>

        {/* Seek Backward / Forward 10s */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => handleSeek(currentTime - 10)}
            disabled={!track}
            aria-label={`Rewind ${entry.spreadName} 10 seconds`}
            title="Rewind 10s"
            className="p-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleSeek(currentTime + 10)}
            disabled={!track}
            aria-label={`Forward ${entry.spreadName} 10 seconds`}
            title="Forward 10s"
            className="p-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Seek Scrubber & Elapsed / Total Time */}
        {track ? (
          <div className="flex-1 min-w-[160px] flex items-center gap-2.5">
            <span className="text-[11px] font-mono text-stone-700 dark:text-stone-300 tabular-nums w-9 text-right shrink-0">
              {formatAudioTime(currentTime)}
            </span>

            <input
              type="range"
              min={0}
              max={effectiveDuration > 0 ? effectiveDuration : 100}
              step={0.1}
              value={effectiveDuration > 0 ? Math.min(currentTime, effectiveDuration) : 0}
              disabled={effectiveDuration <= 0}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label={`Seek audio timeline for ${entry.spreadName}`}
              className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-amber-600 dark:accent-amber-400 bg-amber-900/15 dark:bg-stone-800 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              style={{
                background:
                  effectiveDuration > 0
                    ? `linear-gradient(to right, #d97706 0%, #d97706 ${progressPercentage}%, rgba(120, 113, 108, 0.25) ${progressPercentage}%, rgba(120, 113, 108, 0.25) 100%)`
                    : undefined,
              }}
            />

            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 tabular-nums w-9 shrink-0">
              {formatAudioTime(effectiveDuration)}
            </span>
          </div>
        ) : (
          <div className="flex-1 min-w-[160px] flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-stone-600 dark:text-stone-300 truncate">
              {isSynthesizing
                ? 'Synthesizing AI audio narration...'
                : 'Press Play to synthesize & play AI narration for this reading'}
            </span>
            {!isSynthesizing && (
              <button
                type="button"
                onClick={() => void synthesizeAndLoad(true)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-[11px] font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <Sparkles className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                <span>Load AI Audio</span>
              </button>
            )}
          </div>
        )}

        {/* Rate, Mute & Save */}
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            disabled={!track}
            aria-label={`Playback speed for ${entry.spreadName}`}
            className="px-1.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-[11px] font-mono text-stone-800 dark:text-amber-100 tabular-nums disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <option value={0.85}>0.85x</option>
            <option value={1}>1.0x</option>
            <option value={1.15}>1.15x</option>
            <option value={1.3}>1.30x</option>
          </select>

          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            disabled={!track}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            aria-pressed={isMuted}
            className="p-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {track && (
            <button
              type="button"
              onClick={() => triggerAudioBlobDownload(track.blob, track.filename)}
              aria-label={`Download audio for ${entry.spreadName}`}
              title={`Download ${track.filename}`}
              className="p-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <p className="text-[11px] font-mono text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
};
