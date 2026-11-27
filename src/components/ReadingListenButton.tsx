import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { ReadingResponse } from '../types';

type PlaybackState = 'idle' | 'speaking' | 'paused';

interface ReadingListenButtonProps {
  readingKey: string;
  spreadName: string;
  readingResponse: ReadingResponse;
}

const sanitizeForSpeech = (raw: string): string =>
  raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`~#>✦•]+/g, ' ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();

const splitIntoSpeechChunks = (text: string, maxLength = 210): string[] => {
  if (!text) return [];
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? [text];
  const chunks: string[] = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (sentence.length > maxLength) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      const words = sentence.split(/\s+/);
      let piece = '';
      for (const word of words) {
        if ((piece + ' ' + word).trim().length > maxLength && piece) {
          chunks.push(piece.trim());
          piece = word;
        } else {
          piece = (piece + ' ' + word).trim();
        }
      }
      if (piece) chunks.push(piece.trim());
      continue;
    }

    if ((current + ' ' + sentence).trim().length > maxLength && current) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = (current + ' ' + sentence).trim();
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
};

const pickPreferredVoice = (voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => {
  if (!voices.length) return null;
  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  const preferredKeywords = ['natural', 'aria', 'samantha', 'daniel', 'karen', 'rishi', 'veena', 'google'];
  for (const keyword of preferredKeywords) {
    const match = pool.find((v) => v.name.toLowerCase().includes(keyword));
    if (match) return match;
  }

  return pool.find((v) => v.default) || pool[0];
};

export const ReadingListenButton: React.FC<ReadingListenButtonProps> = ({
  readingKey,
  spreadName,
  readingResponse,
}) => {
  const isSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const [playbackState, setPlaybackState] = useState<PlaybackState>('idle');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const sessionIdRef = useRef<number>(0);
  const chunksRef = useRef<string[]>([]);
  const chunkIndexRef = useRef<number>(0);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const speechChunks = useMemo(() => {
    const sections: string[] = [];
    if (spreadName) {
      sections.push(`Your ${spreadName} tarot reading.`);
    }
    if ((readingResponse.keyThemes || []).length > 0) {
      sections.push(`Key themes: ${readingResponse.keyThemes.join(', ')}.`);
    }
    if (readingResponse.reading) {
      sections.push(sanitizeForSpeech(readingResponse.reading));
    }
    if (readingResponse.ankitaBlessing) {
      sections.push(`Ankita Swami's blessing: ${sanitizeForSpeech(readingResponse.ankitaBlessing)}`);
    }
    return splitIntoSpeechChunks(sections.join(' '));
  }, [spreadName, readingResponse]);

  const stopNarration = useCallback(() => {
    sessionIdRef.current += 1;
    activeUtteranceRef.current = null;
    chunksRef.current = [];
    chunkIndexRef.current = 0;

    if (isSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation failures on unsupported/locked tabs
      }
    }
    setPlaybackState('idle');
  }, [isSupported]);

  useEffect(() => {
    if (!isSupported) return;
    const synth = window.speechSynthesis;
    const syncVoices = () => {
      try {
        setVoices(synth.getVoices());
      } catch {
        // Ignore voice listing issues
      }
    };
    syncVoices();
    synth.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, [isSupported]);

  // Cancel speech cleanly whenever reading changes or component unmounts
  useEffect(() => {
    stopNarration();
    setSpeechError(null);
    return () => {
      stopNarration();
    };
  }, [readingKey, stopNarration]);

  const speakChunkAt = useCallback(
    (index: number, sessionId: number) => {
      if (!isSupported || sessionId !== sessionIdRef.current) return;

      const chunks = chunksRef.current;
      if (index >= chunks.length) {
        activeUtteranceRef.current = null;
        setPlaybackState('idle');
        return;
      }

      chunkIndexRef.current = index;
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      const chosenVoice = pickPreferredVoice(voices);
      if (chosenVoice) {
        utterance.voice = chosenVoice;
        utterance.lang = chosenVoice.lang;
      } else {
        utterance.lang = 'en-US';
      }
      utterance.rate = 0.96;
      utterance.pitch = 1.0;

      utterance.onend = () => {
        if (sessionId !== sessionIdRef.current) return;
        speakChunkAt(index + 1, sessionId);
      };

      utterance.onerror = (event) => {
        if (sessionId !== sessionIdRef.current) return;
        const reason = event.error;
        if (reason === 'canceled' || reason === 'interrupted') {
          return;
        }
        setSpeechError('Voice playback unavailable in this browser.');
        stopNarration();
      };

      activeUtteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [isSupported, voices, stopNarration]
  );

  const handleListenToggle = () => {
    if (!isSupported) {
      setSpeechError('Speech playback is not supported in this browser.');
      return;
    }

    setSpeechError(null);
    const synth = window.speechSynthesis;

    if (playbackState === 'speaking') {
      try {
        synth.pause();
        setPlaybackState('paused');
      } catch {
        stopNarration();
      }
      return;
    }

    if (playbackState === 'paused') {
      try {
        synth.resume();
        setPlaybackState('speaking');
      } catch {
        stopNarration();
      }
      return;
    }

    if (speechChunks.length === 0) return;

    try {
      synth.cancel();
    } catch {
      // Ignore pre-play cancel error
    }

    const nextSessionId = sessionIdRef.current + 1;
    sessionIdRef.current = nextSessionId;
    chunksRef.current = speechChunks;
    chunkIndexRef.current = 0;
    setPlaybackState('speaking');
    speakChunkAt(0, nextSessionId);
  };

  if (!isSupported) {
    return null;
  }

  return (
    <div className="inline-flex flex-col items-start sm:items-end gap-1">
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleListenToggle}
          aria-pressed={playbackState !== 'idle'}
          aria-label={
            playbackState === 'speaking'
              ? 'Pause reading narration'
              : playbackState === 'paused'
              ? 'Resume reading narration'
              : 'Listen to tarot reading aloud'
          }
          className={`px-3.5 py-2 rounded-full border text-xs font-mono transition-colors flex items-center space-x-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            playbackState === 'idle'
              ? 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-stone-800'
              : 'bg-amber-500/15 dark:bg-amber-500/15 border-amber-700/50 dark:border-amber-400/60 text-amber-900 dark:text-amber-200 hover:bg-amber-500/25'
          }`}
        >
          {playbackState === 'speaking' ? (
            <>
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </>
          ) : playbackState === 'paused' ? (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>Resume</span>
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5" />
              <span>Listen</span>
            </>
          )}
        </button>

        {playbackState !== 'idle' && (
          <button
            type="button"
            onClick={stopNarration}
            aria-label="Stop reading narration"
            className="px-3 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-700 dark:text-stone-300 hover:text-stone-950 dark:hover:text-amber-100 hover:bg-amber-100 dark:hover:bg-stone-800 text-xs font-mono transition-colors flex items-center space-x-1 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Stop</span>
          </button>
        )}
      </div>

      {speechError && (
        <span className="text-[11px] font-mono text-rose-700 dark:text-rose-300">
          {speechError}
        </span>
      )}
    </div>
  );
};
