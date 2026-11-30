import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileAudio,
  Loader2,
  Mic,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { ReadingHistoryEntry } from '../types';
import {
  buildReadingAudioFilename,
  buildReadingSpeechScript,
  pickPreferredVoice,
  sortVoicesForDisplay,
  splitIntoSpeechChunks,
  triggerAudioBlobDownload,
} from '../utils/readingSpeech';

export interface SynthesizedAudioCallbackPayload {
  entry: ReadingHistoryEntry;
  blob: Blob;
  filename: string;
  source: 'web-speech' | 'studio-wav';
  durationHintSeconds?: number;
  autoPlay?: boolean;
}

export interface ReadingAudioDownloadButtonProps {
  entry: ReadingHistoryEntry;
  variant?: 'row' | 'panel';
  hasLoadedAudio?: boolean;
  onAudioSynthesized?: (payload: SynthesizedAudioCallbackPayload) => void;
  onFocusInPlayer?: (entryId: string) => void;
}

type AudioTaskState =
  | 'idle'
  | 'listening'
  | 'recording'
  | 'synthesizing-wav'
  | 'downloaded';

const pickSupportedRecorderMime = (): { mimeType: string; ext: string } => {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'audio/webm', ext: 'webm' };
  }
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mimeType: 'audio/ogg', ext: 'ogg' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', ext: 'webm' };
};

export const ReadingAudioDownloadButton: React.FC<ReadingAudioDownloadButtonProps> = ({
  entry,
  variant = 'row',
  hasLoadedAudio = false,
  onAudioSynthesized,
  onFocusInPlayer,
}) => {
  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const tabCaptureSupported =
    speechSupported &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    typeof MediaRecorder !== 'undefined';

  const [taskState, setTaskState] = useState<AudioTaskState>('idle');
  const [showPopover, setShowPopover] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [speechRate, setSpeechRate] = useState<number>(0.96);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const sessionIdRef = useRef<number>(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cancelledRef = useRef<boolean>(false);
  const resetTimerRef = useRef<number | null>(null);

  const scriptText = useMemo(() => buildReadingSpeechScript(entry), [entry]);
  const speechChunks = useMemo(() => splitIntoSpeechChunks(scriptText), [scriptText]);

  const sortedVoices = useMemo(() => sortVoicesForDisplay(voices), [voices]);

  const activeVoice = useMemo(() => {
    if (selectedVoiceUri) {
      const explicit = sortedVoices.find((v) => v.voiceURI === selectedVoiceUri);
      if (explicit) return explicit;
    }
    return pickPreferredVoice(sortedVoices);
  }, [sortedVoices, selectedVoiceUri]);

  const cleanupStreamsAndSpeech = useCallback(() => {
    sessionIdRef.current += 1;

    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore locked tab speech cancellation errors
      }
    }

    if (recorderRef.current) {
      try {
        if (recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {
        // Ignore recorder stop errors
      }
      recorderRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
  }, [speechSupported]);

  useEffect(() => {
    if (!speechSupported) return;
    const synth = window.speechSynthesis;
    const syncVoices = () => {
      try {
        const available = synth.getVoices();
        setVoices(available);
        if (!selectedVoiceUri && available.length > 0) {
          const preferred = pickPreferredVoice(available);
          if (preferred) setSelectedVoiceUri(preferred.voiceURI);
        }
      } catch {
        // Ignore browser voice enumeration issues
      }
    };
    syncVoices();
    synth.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, [speechSupported, selectedVoiceUri]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      cleanupStreamsAndSpeech();
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, [cleanupStreamsAndSpeech]);

  useEffect(() => {
    if (!showPopover) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowPopover(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPopover(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showPopover]);

  const scheduleDownloadedReset = () => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setTaskState('idle');
    }, 3200);
  };

  const handleStopActiveTask = () => {
    cancelledRef.current = true;
    cleanupStreamsAndSpeech();
    setProgress(null);
    setTaskState('idle');
  };

  const speakChunksSequentially = (
    chunks: string[],
    sessionId: number,
    onChunkIndex: (idx: number) => void
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (!speechSupported || chunks.length === 0) {
        resolve();
        return;
      }

      const speakNext = (index: number) => {
        if (sessionId !== sessionIdRef.current || cancelledRef.current) {
          reject(new Error('SPEECH_CANCELLED'));
          return;
        }
        if (index >= chunks.length) {
          resolve();
          return;
        }

        onChunkIndex(index + 1);
        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        if (activeVoice) {
          utterance.voice = activeVoice;
          utterance.lang = activeVoice.lang;
        } else {
          utterance.lang = 'en-US';
        }
        utterance.rate = speechRate;
        utterance.pitch = 1.0;

        utterance.onend = () => {
          if (sessionId !== sessionIdRef.current || cancelledRef.current) {
            reject(new Error('SPEECH_CANCELLED'));
            return;
          }
          speakNext(index + 1);
        };

        utterance.onerror = (event) => {
          if (sessionId !== sessionIdRef.current || cancelledRef.current) {
            reject(new Error('SPEECH_CANCELLED'));
            return;
          }
          if (event.error === 'canceled' || event.error === 'interrupted') {
            reject(new Error('SPEECH_CANCELLED'));
            return;
          }
          reject(new Error(`Web Speech synthesis error: ${event.error || 'unavailable'}`));
        };

        window.speechSynthesis.speak(utterance);
      };

      speakNext(0);
    });
  };

  const handlePreviewVoice = async () => {
    if (!speechSupported || speechChunks.length === 0) {
      setErrorMsg('Web Speech API playback is unavailable in this browser.');
      return;
    }

    if (taskState === 'listening') {
      handleStopActiveTask();
      return;
    }

    setErrorMsg(null);
    setStatusNotice(null);
    cancelledRef.current = false;
    cleanupStreamsAndSpeech();

    const nextSessionId = sessionIdRef.current + 1;
    sessionIdRef.current = nextSessionId;
    setTaskState('listening');
    setProgress({ current: 1, total: speechChunks.length });

    try {
      await speakChunksSequentially(speechChunks, nextSessionId, (current) => {
        setProgress({ current, total: speechChunks.length });
      });
      if (!cancelledRef.current) {
        setProgress(null);
        setTaskState('idle');
      }
    } catch (err: any) {
      setProgress(null);
      setTaskState('idle');
      if (err?.message !== 'SPEECH_CANCELLED') {
        setErrorMsg('Voice playback failed in this browser.');
      }
    }
  };

  const downloadServerWavAudio = async (noticePrefix?: string) => {
    setErrorMsg(null);
    if (noticePrefix) {
      setStatusNotice(noticePrefix);
    } else {
      setStatusNotice('Synthesizing downloadable .wav narration...');
    }
    setTaskState('synthesizing-wav');
    setProgress(null);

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

      onAudioSynthesized?.({
        entry,
        blob: wavBlob,
        filename,
        source: 'studio-wav',
      });
      triggerAudioBlobDownload(wavBlob, filename);
      setTaskState('downloaded');
      setStatusNotice(`Downloaded ${filename} & loaded in audio player`);
      scheduleDownloadedReset();
    } catch (err: any) {
      setTaskState('idle');
      setStatusNotice(null);
      setErrorMsg(err?.message || 'Unable to synthesize reading audio file.');
    }
  };

  const handleCaptureWebSpeechDownload = async () => {
    if (speechChunks.length === 0) {
      setErrorMsg('No reading interpretation text available to synthesize.');
      return;
    }

    if (!tabCaptureSupported) {
      await downloadServerWavAudio(
        'Browser tab-audio recording is unsupported here — generating .wav audio file instead...'
      );
      return;
    }

    setErrorMsg(null);
    setStatusNotice(
      'Select this tab and enable "Share tab audio" to record Web Speech directly into an audio file.'
    );
    cancelledRef.current = false;
    cleanupStreamsAndSpeech();

    let displayStream: MediaStream | null = null;
    try {
      const displayConstraints = {
        video: true,
        audio: true,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
      } as DisplayMediaStreamOptions;

      displayStream = await navigator.mediaDevices.getDisplayMedia(displayConstraints);
    } catch (err: any) {
      const name = typeof err?.name === 'string' ? err.name : '';
      const msg = typeof err?.message === 'string' ? err.message.toLowerCase() : '';
      const blockedByPolicyOrEnv =
        msg.includes('permissions policy') ||
        msg.includes('disallowed') ||
        name === 'NotSupportedError' ||
        name === 'SecurityError' ||
        name === 'TypeError';

      if (blockedByPolicyOrEnv) {
        await downloadServerWavAudio(
          'Embedded preview restricts tab-audio capture — synthesizing .wav reading audio directly...'
        );
        return;
      }

      setStatusNotice(null);
      if (name === 'AbortError' || name === 'NotAllowedError') {
        setErrorMsg(
          'Tab audio capture was cancelled or blocked. You can retry Web Speech capture or use Direct .WAV Download below.'
        );
      } else {
        setErrorMsg('Unable to start tab audio recording. Try Direct .WAV Download below.');
      }
      return;
    }

    // Stop any video track immediately — we only record audio
    displayStream.getVideoTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore video track stop errors
      }
    });

    const audioTracks = displayStream.getAudioTracks();
    if (audioTracks.length === 0) {
      displayStream.getTracks().forEach((t) => t.stop());
      await downloadServerWavAudio(
        'No tab audio track was shared — synthesizing .wav reading audio directly...'
      );
      return;
    }

    const audioOnlyStream = new MediaStream(audioTracks);
    streamRef.current = audioOnlyStream;

    const { mimeType, ext } = pickSupportedRecorderMime();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(audioOnlyStream, { mimeType })
        : new MediaRecorder(audioOnlyStream);
    } catch {
      audioOnlyStream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      await downloadServerWavAudio(
        'MediaRecorder audio encoding unavailable — synthesizing .wav reading audio directly...'
      );
      return;
    }

    recorderRef.current = recorder;
    const recordedChunks: BlobPart[] = [];
    const nextSessionId = sessionIdRef.current + 1;
    sessionIdRef.current = nextSessionId;

    const recordingFinishedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunks.push(ev.data);
        }
      };
      recorder.onerror = () => {
        reject(new Error('Audio recording failed mid-stream.'));
      };
      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        resolve(new Blob(recordedChunks, { type: finalType }));
      };
    });

    setTaskState('recording');
    setStatusNotice('Speaking & recording Web Speech narration...');
    setProgress({ current: 1, total: speechChunks.length });

    const recordingStartedAt = Date.now();
    try {
      recorder.start(250);
      await speakChunksSequentially(speechChunks, nextSessionId, (current) => {
        setProgress({ current, total: speechChunks.length });
      });

      if (cancelledRef.current) {
        cleanupStreamsAndSpeech();
        return;
      }

      // Brief pause so tail resonance is captured before stopping recorder
      await new Promise((resolve) => window.setTimeout(resolve, 250));

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const audioBlob = await recordingFinishedPromise;
      const elapsedSeconds = Math.max(1, (Date.now() - recordingStartedAt) / 1000);
      cleanupStreamsAndSpeech();

      if (audioBlob.size === 0) {
        await downloadServerWavAudio(
          'Captured Web Speech track was empty — synthesizing .wav reading audio directly...'
        );
        return;
      }

      const filename = buildReadingAudioFilename(entry, ext);
      onAudioSynthesized?.({
        entry,
        blob: audioBlob,
        filename,
        source: 'web-speech',
        durationHintSeconds: elapsedSeconds,
      });
      triggerAudioBlobDownload(audioBlob, filename);
      setProgress(null);
      setTaskState('downloaded');
      setStatusNotice(`Downloaded Web Speech recording (${filename}) & loaded in audio player`);
      scheduleDownloadedReset();
    } catch (err: any) {
      cleanupStreamsAndSpeech();
      setProgress(null);
      setTaskState('idle');
      if (err?.message !== 'SPEECH_CANCELLED') {
        setErrorMsg(err?.message || 'Unable to finish Web Speech audio recording.');
      } else {
        setStatusNotice(null);
      }
    }
  };

  const isBusy =
    taskState === 'recording' || taskState === 'synthesizing-wav';

  if (variant === 'panel') {
    return (
      <div className="pt-4 border-t border-amber-800/15 dark:border-amber-500/15 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
              Web Speech Audio Synthesis
            </span>
            <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
              Listen live or save this tarot reading interpretation as a downloadable audio file.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {speechSupported && (
              <button
                type="button"
                onClick={() => void handlePreviewVoice()}
                disabled={isBusy}
                aria-pressed={taskState === 'listening'}
                className={`px-3.5 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50 ${
                  taskState === 'listening'
                    ? 'bg-amber-600/15 dark:bg-amber-500/20 border-amber-700/40 dark:border-amber-400 text-amber-900 dark:text-amber-200'
                    : 'bg-white dark:bg-stone-900 border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-[#f4efe4] dark:hover:bg-stone-800'
                }`}
              >
                {taskState === 'listening' ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span className="tabular-nums">
                      Stop{progress ? ` (${progress.current}/${progress.total})` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Listen (Web Speech)</span>
                  </>
                )}
              </button>
            )}

            {isBusy ? (
              <button
                type="button"
                onClick={handleStopActiveTask}
                className="px-4 py-2 rounded-lg bg-rose-700 dark:bg-rose-600 text-white font-mono font-semibold text-xs hover:brightness-110 flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span className="tabular-nums">
                  {taskState === 'recording' && progress
                    ? `Cancel Recording (${progress.current}/${progress.total})`
                    : 'Cancel'}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleCaptureWebSpeechDownload()}
                  className="px-4 py-2 rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono font-semibold text-xs hover:brightness-110 flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  {taskState === 'downloaded' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {taskState === 'downloaded'
                      ? 'Audio Downloaded'
                      : 'Download Reading as Audio'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void downloadServerWavAudio()}
                  className="px-3.5 py-2 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <FileAudio className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Direct .WAV</span>
                </button>

                {hasLoadedAudio && onFocusInPlayer && (
                  <button
                    type="button"
                    onClick={() => onFocusInPlayer(entry.id)}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600/15 dark:bg-emerald-500/20 border border-emerald-700/35 dark:border-emerald-400/40 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-600/25 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Play in Audio Player</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {speechSupported && sortedVoices.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
            <label className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
              <span>Voice:</span>
              <select
                value={activeVoice?.voiceURI || ''}
                onChange={(e) => setSelectedVoiceUri(e.target.value)}
                disabled={isBusy}
                aria-label="Select Web Speech narrator voice"
                className="max-w-[230px] px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-stone-800 dark:text-amber-100 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                {sortedVoices.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
              <span>Pace:</span>
              <select
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                disabled={isBusy}
                aria-label="Select Web Speech narration pace"
                className="px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-stone-800 dark:text-amber-100 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <option value={0.85}>0.85x Slow</option>
                <option value={0.96}>0.96x Natural</option>
                <option value={1.1}>1.10x Brisk</option>
              </select>
            </label>
          </div>
        )}

        {statusNotice && (
          <p className="text-xs font-mono text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            <span>{statusNotice}</span>
          </p>
        )}

        {errorMsg && (
          <p className="text-xs font-mono text-rose-700 dark:text-rose-300">{errorMsg}</p>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex items-center gap-1.5 shrink-0" ref={popoverRef}>
      <button
        type="button"
        onClick={() => {
          setErrorMsg(null);
          setShowPopover((prev) => !prev);
        }}
        aria-expanded={showPopover}
        aria-label={`Download ${entry.spreadName} reading as audio`}
        title="Synthesize and download reading as audio"
        className={`px-3 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
          isBusy || showPopover
            ? 'bg-amber-600/15 dark:bg-amber-500/20 border-amber-700/45 dark:border-amber-400 text-amber-900 dark:text-amber-200'
            : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 hover:border-amber-700/50 dark:hover:border-amber-400/60'
        }`}
      >
        {isBusy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700 dark:text-amber-400 shrink-0" />
        ) : taskState === 'downloaded' ? (
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
        )}
        <span className="tabular-nums">
          {taskState === 'recording'
            ? progress
              ? `Recording ${progress.current}/${progress.total}`
              : 'Recording...'
            : taskState === 'synthesizing-wav'
            ? 'Synthesizing...'
            : taskState === 'downloaded'
            ? 'Audio Saved'
            : 'Audio'}
        </span>
      </button>

      {showPopover && (
        <div
          role="dialog"
          aria-label="Download reading as audio options"
          className="absolute right-0 top-full mt-2 z-30 w-80 sm:w-96 rounded-2xl bg-white dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/35 shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 font-semibold">
              Download Reading as Audio
            </span>
            <button
              type="button"
              onClick={() => setShowPopover(false)}
              aria-label="Close audio synthesis popover"
              className="p-1 rounded-lg text-stone-500 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {speechSupported && sortedVoices.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Web Speech Voice
                </label>
                <select
                  value={activeVoice?.voiceURI || ''}
                  onChange={(e) => setSelectedVoiceUri(e.target.value)}
                  disabled={isBusy}
                  aria-label="Select Web Speech voice"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-stone-800 dark:text-amber-100 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  {sortedVoices.map((voice) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {voice.name} ({voice.lang})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Pace
                </label>
                <select
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  disabled={isBusy}
                  aria-label="Select speech rate"
                  className="w-full px-2 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-stone-800 dark:text-amber-100 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <option value={0.85}>0.85x</option>
                  <option value={0.96}>0.96x</option>
                  <option value={1.1}>1.10x</option>
                </select>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {isBusy ? (
              <button
                type="button"
                onClick={handleStopActiveTask}
                className="w-full py-2 px-3 rounded-lg bg-rose-700 dark:bg-rose-600 text-white font-mono text-xs font-semibold hover:brightness-110 flex items-center justify-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span className="tabular-nums">
                  {taskState === 'recording' && progress
                    ? `Stop Recording (${progress.current}/${progress.total})`
                    : 'Cancel Synthesis'}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleCaptureWebSpeechDownload()}
                  className="w-full py-2 px-3 rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono text-xs font-semibold hover:brightness-110 flex items-center justify-center gap-1.5 transition-all"
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" />
                  <span>Synthesize & Download (Web Speech)</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={() => void handlePreviewVoice()}
                      className="py-2 px-2.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      {taskState === 'listening' ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                          <span>Listen Live</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void downloadServerWavAudio()}
                    className={`py-2 px-2.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      speechSupported ? '' : 'col-span-2'
                    }`}
                  >
                    <FileAudio className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Instant .WAV</span>
                  </button>
                </div>

                {hasLoadedAudio && onFocusInPlayer && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPopover(false);
                      onFocusInPlayer(entry.id);
                    }}
                    className="w-full py-2 px-3 rounded-lg bg-emerald-600/15 dark:bg-emerald-500/20 border border-emerald-700/35 dark:border-emerald-400/40 text-xs font-mono text-emerald-900 dark:text-emerald-200 hover:bg-emerald-600/25 flex items-center justify-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Play Loaded File in Player</span>
                  </button>
                )}
              </>
            )}
          </div>

          {statusNotice && (
            <p className="text-[11px] font-mono text-amber-800 dark:text-amber-300 leading-relaxed flex items-start gap-1.5">
              {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 mt-0.5" />}
              <span>{statusNotice}</span>
            </p>
          )}

          {errorMsg && (
            <p className="text-[11px] font-mono text-rose-700 dark:text-rose-300 leading-relaxed">
              {errorMsg}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
