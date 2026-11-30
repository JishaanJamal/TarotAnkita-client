import { ReadingHistoryEntry } from '../types';
import { TAROT_CARDS } from '../data/tarotCards';
import { getDeterministicShareId } from './firestoreService';

interface CompactSharedPayload {
  id: string;
  ts: string;
  st: ReadingHistoryEntry['spreadType'];
  sn: string;
  md?: string;
  q?: string;
  dc: Array<{
    cid: string;
    cn: string;
    rev: 0 | 1;
    pos: string;
  }>;
  di?: string;
  rt?: string;
  kt?: string[];
  ab?: string;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeReadingSnapshot(entry: ReadingHistoryEntry): string {
  const payload: CompactSharedPayload = {
    id: entry.id,
    ts: entry.timestamp,
    st: entry.spreadType,
    sn: entry.spreadName,
    dc: entry.drawnCards.slice(0, 10).map((c) => ({
      cid: c.cardId,
      cn: c.cardName,
      rev: c.isReversed ? 1 : 0,
      pos: c.positionTitle,
    })),
  };

  if (entry.mood) payload.md = entry.mood.slice(0, 60);
  if (entry.question) payload.q = entry.question.slice(0, 240);
  if (entry.dailyInterpretation) payload.di = entry.dailyInterpretation.slice(0, 1200);
  if (entry.readingResponse) {
    payload.rt = entry.readingResponse.reading.slice(0, 1800);
    payload.kt = entry.readingResponse.keyThemes.slice(0, 6);
    payload.ab = entry.readingResponse.ankitaBlessing.slice(0, 320);
  }

  return toBase64Url(JSON.stringify(payload));
}

export function decodeReadingSnapshot(encoded: string): ReadingHistoryEntry | null {
  try {
    if (!encoded || encoded.length > 6000) return null;
    const parsed = JSON.parse(fromBase64Url(encoded)) as Partial<CompactSharedPayload>;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.sn !== 'string' || !Array.isArray(parsed.dc)) {
      return null;
    }

    const validTypes = new Set(['single', 'three', 'elemental', 'chakra', 'daily']);
    const spreadType =
      typeof parsed.st === 'string' && validTypes.has(parsed.st)
        ? (parsed.st as ReadingHistoryEntry['spreadType'])
        : 'three';

    const drawnCards = parsed.dc.slice(0, 10).map((item) => {
      const cardMeta = TAROT_CARDS.find((c) => c.id === item.cid);
      return {
        cardId: String(item.cid || ''),
        cardName: String(item.cn || cardMeta?.name || 'Tarot Card'),
        isReversed: item.rev === 1,
        positionTitle: String(item.pos || 'Card Position'),
        image: cardMeta?.image || '',
        arcana: cardMeta?.arcana,
        suit: cardMeta?.suit,
        element: cardMeta?.element,
      };
    });

    if (drawnCards.length === 0) return null;

    return {
      id: parsed.id,
      timestamp: typeof parsed.ts === 'string' ? parsed.ts : new Date().toISOString(),
      spreadType,
      spreadName: parsed.sn,
      mood: typeof parsed.md === 'string' ? parsed.md : undefined,
      question: typeof parsed.q === 'string' ? parsed.q : undefined,
      drawnCards,
      dailyInterpretation: typeof parsed.di === 'string' ? parsed.di : undefined,
      readingResponse:
        typeof parsed.rt === 'string'
          ? {
              reading: parsed.rt,
              keyThemes: Array.isArray(parsed.kt) ? parsed.kt.map(String) : [],
              ankitaBlessing: typeof parsed.ab === 'string' ? parsed.ab : '',
            }
          : undefined,
    };
  } catch {
    return null;
  }
}

export function buildReadingPermalink(entry: ReadingHistoryEntry, verifiedUserId?: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://ankitaswami.com';

  if (verifiedUserId) {
    const shareId = getDeterministicShareId(verifiedUserId, entry.id);
    return `${origin}/?share=${encodeURIComponent(shareId)}`;
  }

  const snapshot = encodeReadingSnapshot(entry);
  return `${origin}/?reading=${encodeURIComponent(entry.id)}&s=${encodeURIComponent(snapshot)}`;
}

export function formatShareableReadingText(
  entry: ReadingHistoryEntry,
  permalink: string
): string {
  const dateLabel = new Date(entry.timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const cardsList = entry.drawnCards
    .map((c) => `• ${c.positionTitle}: ${c.cardName} (${c.isReversed ? 'Reversed' : 'Upright'})`)
    .join('\n');

  const lines = [
    `Ankita Swami Tarot — ${entry.spreadName}`,
    `Date: ${dateLabel}${entry.mood ? ` · Mood: ${entry.mood}` : ''}`,
    entry.question ? `Intention: "${entry.question}"` : null,
    '',
    'Drawn Cards:',
    cardsList,
    entry.readingResponse?.reading
      ? `\nReading:\n${entry.readingResponse.reading}`
      : entry.dailyInterpretation
      ? `\nDaily Guidance:\n${entry.dailyInterpretation}`
      : null,
    entry.readingResponse?.ankitaBlessing
      ? `\nBlessing: "${entry.readingResponse.ankitaBlessing}"`
      : null,
    `\nView this reading: ${permalink}`,
  ].filter((line): line is string => line !== null);

  return lines.join('\n');
}

export function isMobileShareEnvironment(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return mobileUa || (coarsePointer && window.innerWidth < 1024);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }

  return false;
}
