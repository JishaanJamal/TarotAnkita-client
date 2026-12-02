import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileAudio,
  Headphones,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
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

interface ReadingAudioPlayerWidgetProps {
  readingHistory: ReadingHistoryEntry[];
  audioTracksByEntryId: Record<string, SynthesizedReadingAudio>;
  activeEntryId: string | null;
  playRequestNonce: number;
  activePlayingSource?: string | null;
  onPlaybackStarted?: (sourceKey: string) => void;
  onPlaybackStopped?: (sourceKey: string) => void;
  onSelectEntryId: (entryId: string) => void;
  onAudioSynthesized: (payload: SynthesizedAudioCallbackPayload) => void;
}

export const ReadingAudioPlayerWidget: React.FC<ReadingAudioPlayerWidgetProps> = ({
  readingHistory,
  audioTracksByEntryId,
  activeEntryId,
  playRequestNonce,
  activePlayingSource,
  onPlaybackStarted,
  onPlaybackStopped,
  onSelectEntryId,
  onAudioSynthesized,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const probingInfinityRef = useRef<boolean>(false);
  const shouldAutoPlayRef = useRef<boolean>(false);
  const lastHandledNonceRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);

  const resolvedEntry = useMemo(() => {
    if (activeEntryId) {
      const matched = readingHistory.find((r) => r.id === activeEntryId);
      if (matched) return matched;
    }
    const firstWithAudio = readingHistory.find((r) => Boolean(audioTracksByEntryId[r.id]));
    return firstWithAudio || readingHistory[0] || null;
  }, [activeEntryId, readingHistory, audioTracksByEntryId]);

  const activeTrack: SynthesizedReadingAudio | null = resolvedEntry
    ? audioTracksByEntryId[resolvedEntry.id] || null
    : null;

  const readyTracksCount = useMemo(
    () => readingHistory.filter((r) => Boolean(audioTracksByEntryId[r.id])).length,
    [readingHistory, audioTracksByEntryId]
  );

  // Reset playback state cleanly whenever active audio URL changes
  useEffect(() => {
    const audio = audioRef.current;
    probingInfinityRef.current = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(activeTrack?.durationHintSeconds || 0);
    setPlayerError(null);

    const hasPendingPlayRequest = playRequestNonce > lastHandledNonceRef.current;
    if (hasPendingPlayRequest && activeTrack) {
      lastHandledNonceRef.current = playRequestNonce;
      shouldAutoPlayRef.current = true;
    }

    if (!audio) return;
    audio.pause();
    if (activeTrack) {
      audio.src = activeTrack.objectUrl;
      audio.playbackRate = playbackRate;
      audio.muted = isMuted;
      audio.load();
      if (shouldAutoPlayRef.current) {
        shouldAutoPlayRef.current = false;
        void audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            shouldAutoPlayRef.current = true;
          });
      }
    } else {
      audio.removeAttribute('src');
      audio.load();
    }
  }, [activeTrack?.objectUrl]);

  // Honor explicit Play-in-Player trigger when the active track URL did not change
  useEffect(() => {
    if (playRequestNonce <= lastHandledNonceRef.current || !activeTrack || !audioRef.current) return;
    lastHandledNonceRef.current = playRequestNonce;
    const audio = audioRef.current;
    if (audio.currentTime >= (duration || 1) - 0.25) {
      audio.currentTime = 0;
    }
    void audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, [playRequestNonce, activeTrack, duration]);

  // Sync playback rate & mute dynamically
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

  useEffect(() => {
    if (activePlayingSource !== undefined && activePlayingSource !== 'global-player' && isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
    }
  }, [activePlayingSource, isPlaying]);

  if (readingHistory.length === 0) {
    return null;
  }

  const effectiveDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : activeTrack?.durationHintSeconds || 0;

  const handleTogglePlayPause = async () => {
    setPlayerError(null);
    const audio = audioRef.current;

    if (!activeTrack) {
      if (resolvedEntry) {
        await handleSynthesizeIntoPlayer(resolvedEntry, true);
      }
      return;
    }

    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setPlayerError('Playback could not start in this browser.');
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio || !activeTrack) return;
    const clamped = Math.max(0, Math.min(effectiveDuration || 0, nextTime));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handleSynthesizeIntoPlayer = async (
    targetEntry: ReadingHistoryEntry,
    autoPlayAfterLoad: boolean
  ) => {
    const scriptText = buildReadingSpeechScript(targetEntry);
    if (!scriptText) {
      setPlayerError('No reading narrative available to synthesize.');
      return;
    }

    setIsSynthesizing(true);
    setPlayerError(null);

    try {
      const filename = buildReadingAudioFilename(targetEntry, 'wav');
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
        entry: targetEntry,
        blob: wavBlob,
        filename,
        source: 'studio-wav',
        autoPlay: autoPlayAfterLoad,
      });
    } catch (err) {
      setPlayerError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to synthesize reading audio.'
      );
    } finally {
      setIsSynthesizing(false);
    }
  };

  const progressPercentage =
    effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;

  return (
    <section
      aria-label="Synthesized reading audio player"
      className="rounded-2xl bg-white/95 dark:bg-stone-900/85 border border-amber-700/20 dark:border-amber-500/30 p-4 sm:p-5 space-y-4 shadow-md dark:shadow-none"
    >
      <audio
        ref={audioRef}
        preload="metadata"
        onCanPlay={(e) => {
          if (shouldAutoPlayRef.current) {
            shouldAutoPlayRef.current = false;
            void e.currentTarget
              .play()
              .then(() => setIsPlaying(true))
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
          onPlaybackStarted?.('global-player');
        }}
        onPause={() => {
          setIsPlaying(false);
          onPlaybackStopped?.('global-player');
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          onPlaybackStopped?.('global-player');
        }}
        onError={() => {
          setIsPlaying(false);
          onPlaybackStopped?.('global-player');
          setPlayerError('Unable to decode this audio file in the current browser.');
        }}
      />

      {/* Top Bar: Widget Title + Track Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 border border-amber-700/25 dark:border-amber-500/30 flex items-center justify-center shrink-0">
            <Headphones className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
              <span>Reading Audio Player</span>
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
              <span className="tabular-nums text-stone-600 dark:text-stone-400">
                {readyTracksCount} synthesized {readyTracksCount === 1 ? 'file' : 'files'} loaded
              </span>
            </div>
            <p className="font-serif text-base text-stone-900 dark:text-amber-100 truncate">
              {resolvedEntry ? resolvedEntry.spreadName : 'Select a Past Reading'}
              {activeTrack && (
                <span className="ml-2 text-xs font-mono text-emerald-700 dark:text-emerald-400">
                  ({activeTrack.source === 'web-speech' ? 'Web Speech Capture' : 'Studio .WAV'})
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={resolvedEntry?.id || ''}
            onChange={(e) => onSelectEntryId(e.target.value)}
            aria-label="Choose past reading for audio playback"
            className="max-w-xs px-3 py-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-800 dark:text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {readingHistory.map((item) => {
              const hasFile = Boolean(audioTracksByEntryId[item.id]);
              const dateText = new Date(item.timestamp).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              });
              return (
                <option key={item.id} value={item.id}>
                  {hasFile ? '● ' : ''}
                  {item.spreadName} ({dateText}){hasFile ? ' — Ready' : ''}
                </option>
              );
            })}
          </select>

          {!activeTrack && resolvedEntry && (
            <button
              type="button"
              disabled={isSynthesizing}
              onClick={() => void handleSynthesizeIntoPlayer(resolvedEntry, true)}
              className="px-3.5 py-2 rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono font-semibold text-xs hover:brightness-110 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {isSynthesizing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Synthesizing...</span>
                </>
              ) : (
                <>
                  <FileAudio className="w-3.5 h-3.5" />
                  <span>Synthesize & Play</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Main Transport + Seek Bar */}
      <div className="rounded-xl bg-[#f4efe4]/80 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
          {/* Play / Pause Button */}
          <button
            type="button"
            onClick={() => void handleTogglePlayPause()}
            disabled={isSynthesizing || !resolvedEntry}
            aria-label={isPlaying ? 'Pause reading audio' : 'Play reading audio'}
            className="w-10 h-10 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 hover:brightness-110 flex items-center justify-center shrink-0 transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {isSynthesizing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          {/* -10s / +10s Seek Buttons */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleSeek(currentTime - 10)}
              disabled={!activeTrack}
              aria-label="Rewind 10 seconds"
              title="Rewind 10 seconds"
              className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => handleSeek(currentTime + 10)}
              disabled={!activeTrack}
              aria-label="Forward 10 seconds"
              title="Forward 10 seconds"
              className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Seek Scrubber & Time Readout */}
          <div className="flex-1 min-w-[180px] flex items-center gap-3">
            <span className="text-xs font-mono text-stone-700 dark:text-stone-300 tabular-nums w-10 text-right shrink-0">
              {formatAudioTime(currentTime)}
            </span>

            <div className="relative flex-1 flex items-center">
              <input
                type="range"
                min={0}
                max={effectiveDuration > 0 ? effectiveDuration : 100}
                step={0.1}
                value={effectiveDuration > 0 ? Math.min(currentTime, effectiveDuration) : 0}
                disabled={!activeTrack || effectiveDuration <= 0}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="Seek audio timeline"
                className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-amber-600 dark:accent-amber-400 bg-amber-900/15 dark:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                style={{
                  background: activeTrack && effectiveDuration > 0
                    ? `linear-gradient(to right, #d97706 0%, #d97706 ${progressPercentage}%, rgba(120, 113, 108, 0.25) ${progressPercentage}%, rgba(120, 113, 108, 0.25) 100%)`
                    : undefined,
                }}
              />
            </div>

            <span className="text-xs font-mono text-stone-600 dark:text-stone-400 tabular-nums w-10 shrink-0">
              {formatAudioTime(effectiveDuration)}
            </span>
          </div>

          {/* Speed, Mute & Save File Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <select
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              disabled={!activeTrack}
              aria-label="Audio playback speed"
              className="px-2 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-xs font-mono text-stone-800 dark:text-amber-100 tabular-nums disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <option value={0.85}>0.85x</option>
              <option value={1}>1.0x</option>
              <option value={1.15}>1.15x</option>
              <option value={1.3}>1.30x</option>
            </select>

            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              disabled={!activeTrack}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              aria-pressed={isMuted}
              className="p-2 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            {activeTrack && (
              <button
                type="button"
                onClick={() => triggerAudioBlobDownload(activeTrack.blob, activeTrack.filename)}
                aria-label={`Download ${activeTrack.filename}`}
                title={`Download ${activeTrack.filename}`}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 flex items-center gap-1 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span className="hidden sm:inline">Save</span>
              </button>
            )}
          </div>
        </div>

        {!activeTrack && !isSynthesizing && (
          <p className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
            Click <strong>Play</strong> or <strong>Synthesize &amp; Play</strong> above—or generate an audio file from any reading below—to load and scrub it in this player.
          </p>
        )}

        {activeTrack && (
          <p className="text-[11px] font-mono text-stone-600 dark:text-stone-400 truncate">
            Loaded File: <span className="text-amber-800 dark:text-amber-300">{activeTrack.filename}</span>
          </p>
        )}

        {playerError && (
          <p className="text-xs font-mono text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{playerError}</span>
          </p>
        )}
      </div>
    </section>
  );
};
