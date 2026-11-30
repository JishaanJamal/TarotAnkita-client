import { ReadingHistoryEntry } from '../types';

export const sanitizeForSpeech = (raw: string): string =>
  raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`~#>✦•]+/g, ' ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();

export const splitIntoSpeechChunks = (text: string, maxLength = 210): string[] => {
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

export const pickPreferredVoice = (
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null => {
  if (!voices.length) return null;
  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  const preferredKeywords = [
    'natural',
    'aria',
    'samantha',
    'daniel',
    'karen',
    'rishi',
    'veena',
    'google',
  ];
  for (const keyword of preferredKeywords) {
    const match = pool.find((v) => v.name.toLowerCase().includes(keyword));
    if (match) return match;
  }

  return pool.find((v) => v.default) || pool[0];
};

export const sortVoicesForDisplay = (
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice[] => {
  const preferred = pickPreferredVoice(voices);
  return [...voices].sort((a, b) => {
    if (preferred && a.voiceURI === preferred.voiceURI) return -1;
    if (preferred && b.voiceURI === preferred.voiceURI) return 1;
    const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
    const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
    if (aEn !== bEn) return aEn - bEn;
    return a.name.localeCompare(b.name);
  });
};

export const buildReadingSpeechScript = (entry: ReadingHistoryEntry): string => {
  const sections: string[] = [];

  if (entry.spreadName) {
    sections.push(`Your ${sanitizeForSpeech(entry.spreadName)} tarot reading from Ankita Swami.`);
  }

  if (entry.question && entry.question.trim()) {
    sections.push(`Your intention: ${sanitizeForSpeech(entry.question)}.`);
  }

  if (entry.drawnCards.length > 0) {
    const cardsList = entry.drawnCards
      .map(
        (c) =>
          `${sanitizeForSpeech(c.positionTitle)}: ${sanitizeForSpeech(c.cardName)}, ${
            c.isReversed ? 'reversed' : 'upright'
          }`
      )
      .join('. ');
    sections.push(`Cards drawn. ${cardsList}.`);
  }

  if (entry.readingResponse) {
    if ((entry.readingResponse.keyThemes || []).length > 0) {
      sections.push(
        `Key themes: ${entry.readingResponse.keyThemes.map(sanitizeForSpeech).join(', ')}.`
      );
    }
    if (entry.readingResponse.reading) {
      sections.push(sanitizeForSpeech(entry.readingResponse.reading));
    }
    if (entry.readingResponse.ankitaBlessing) {
      sections.push(
        `Ankita Swami's blessing: ${sanitizeForSpeech(entry.readingResponse.ankitaBlessing)}.`
      );
    }
  } else if (entry.dailyInterpretation && entry.dailyInterpretation.trim()) {
    sections.push(
      `Daily guidance interpretation. ${sanitizeForSpeech(entry.dailyInterpretation)}`
    );
  } else {
    sections.push(
      'These cards were drawn for quiet reflection without an extended narrative synthesis.'
    );
  }

  return sections.join(' ').replace(/\s{2,}/g, ' ').trim();
};

export const buildReadingAudioFilename = (
  entry: ReadingHistoryEntry,
  extension: string
): string => {
  const spreadSlug = (entry.spreadName || 'tarot-reading')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  const dateObj = new Date(entry.timestamp);
  const datePart = Number.isNaN(dateObj.getTime())
    ? 'reading'
    : dateObj.toISOString().slice(0, 10);

  const safeExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'wav';
  return `ankita-swami-${spreadSlug || 'tarot'}-${datePart}.${safeExt}`;
};

export const triggerAudioBlobDownload = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1500);
};

export interface SynthesizedReadingAudio {
  entryId: string;
  spreadName: string;
  readingTimestamp: string;
  blob: Blob;
  objectUrl: string;
  filename: string;
  mimeType: string;
  source: 'web-speech' | 'studio-wav';
  durationHintSeconds?: number;
  createdAt: number;
}

export const formatAudioTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};
