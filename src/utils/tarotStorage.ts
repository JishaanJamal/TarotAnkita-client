import { TAROT_CARDS } from '../data/tarotCards';
import { DailyCardDraw, ReadingHistoryEntry, TarotCard } from '../types';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const dateObj = new Date(year, (month || 1) - 1, day || 1);
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function buildDailyInterpretation(card: TarotCard, isReversed: boolean): string {
  const orientationGuidance = isReversed ? card.reversedMeaning : card.uprightMeaning;
  const focusWords = card.keywords.slice(0, 3).join(', ');

  if (isReversed) {
    return `Today's mirror turns inward through ${card.name} (Reversed), inviting gentle awareness around ${focusWords.toLowerCase()}. Notice where ${orientationGuidance.charAt(0).toLowerCase() + orientationGuidance.slice(1)} ${card.ankitaCommentary}`;
  }

  return `Today's energy opens with ${card.name}, illuminating a path of ${focusWords.toLowerCase()}. ${orientationGuidance} ${card.ankitaCommentary}`;
}

const DAILY_CARD_STORAGE_PREFIX = 'ankita_daily_card_v1_';
const READING_HISTORY_STORAGE_PREFIX = 'ankita_reading_history_v1_';

export function getOrCreateDailyCard(userId?: string): {
  draw: DailyCardDraw;
  card: TarotCard;
  isNewToday: boolean;
} {
  const key = `${DAILY_CARD_STORAGE_PREFIX}${userId || 'guest'}`;
  const todayKey = getLocalDateKey();

  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed: DailyCardDraw = JSON.parse(raw);
      if (parsed && parsed.date === todayKey && parsed.cardId) {
        const existingCard = TAROT_CARDS.find((c) => c.id === parsed.cardId);
        if (existingCard) {
          return { draw: parsed, card: existingCard, isNewToday: false };
        }
      }
    }
  } catch {
    // Ignore storage read errors and draw fresh card
  }

  const randomIndex = Math.floor(Math.random() * TAROT_CARDS.length);
  const chosenCard = TAROT_CARDS[randomIndex];
  const isReversed = Math.random() < 0.2;
  const interpretation = buildDailyInterpretation(chosenCard, isReversed);

  const newDraw: DailyCardDraw = {
    date: todayKey,
    cardId: chosenCard.id,
    isReversed,
    interpretation,
    drawnAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(key, JSON.stringify(newDraw));
  } catch {
    // Ignore storage quota errors
  }

  return { draw: newDraw, card: chosenCard, isNewToday: true };
}

export function loadReadingHistory(userId?: string): ReadingHistoryEntry[] {
  const key = `${READING_HISTORY_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReadingHistory(userId: string | undefined, entries: ReadingHistoryEntry[]): void {
  const key = `${READING_HISTORY_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}
