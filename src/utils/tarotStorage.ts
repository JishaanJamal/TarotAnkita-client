import { TAROT_CARDS } from '../data/tarotCards';
import {
  Appointment,
  CartItem,
  DailyCardDraw,
  JournalEntry,
  OrderRecord,
  ReadingHistoryEntry,
  TarotCard,
  UiThemeMode,
  User,
} from '../types';

export function isSafeExternalUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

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
  const lowerGuidance = orientationGuidance
    ? orientationGuidance.charAt(0).toLowerCase() + orientationGuidance.slice(1)
    : '';

  if (isReversed) {
    return `Today's mirror turns inward through ${card.name} (Reversed), inviting gentle awareness around ${focusWords.toLowerCase()}. Notice where ${lowerGuidance}`;
  }

  return `Today's energy opens with ${card.name}, illuminating a path of ${focusWords.toLowerCase()}. ${orientationGuidance}`;
}

const DAILY_CARD_STORAGE_PREFIX = 'ankita_daily_card_v1_';
const DAILY_CARD_ARCHIVE_STORAGE_PREFIX = 'ankita_daily_card_archive_v1_';
const DAILY_AFFIRMATION_ARCHIVE_PREFIX = 'ankita_daily_affirmations_by_date_v1_';
const READING_HISTORY_STORAGE_PREFIX = 'ankita_reading_history_v1_';
const USER_STORAGE_KEY = 'ankita_user_profile_v1';
const CART_STORAGE_KEY = 'ankita_cart_items_v1';
const APPOINTMENTS_STORAGE_PREFIX = 'ankita_appointments_v1_';
const ORDERS_STORAGE_PREFIX = 'ankita_orders_v1_';

const DEFAULT_DEMO_USER: User = {
  id: 'demo_seeker_888',
  name: 'Ankita Seeker',
  email: 'seeker@ankitaswami.com',
  isLoggedIn: true,
  memberSince: '2026',
};

export function loadPersistedUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_DEMO_USER;
    }
    const parsed = JSON.parse(raw);
    if (parsed === null) return null;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.email === 'string') {
      return parsed as User;
    }
    return DEFAULT_DEMO_USER;
  } catch {
    return DEFAULT_DEMO_USER;
  }
}

export function savePersistedUser(user: User | null): void {
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPersistedCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePersistedCart(items: CartItem[]): void {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAppointments(userId?: string): Appointment[] {
  const key = `${APPOINTMENTS_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAppointments(userId: string | undefined, appointments: Appointment[]): void {
  const key = `${APPOINTMENTS_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    localStorage.setItem(key, JSON.stringify(appointments));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOrders(userId?: string): OrderRecord[] {
  const key = `${ORDERS_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOrders(userId: string | undefined, orders: OrderRecord[]): void {
  const key = `${ORDERS_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    localStorage.setItem(key, JSON.stringify(orders.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

export interface ArchivedDailyAffirmation {
  cardId: string;
  isReversed: boolean;
  affirmation: string;
  cardContext?: string;
}

export function loadDailyCardArchive(userId?: string): DailyCardDraw[] {
  const key = `${DAILY_CARD_ARCHIVE_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(TAROT_CARDS.map((c) => c.id));
    const byDate = new Map<string, DailyCardDraw>();
    for (const item of parsed) {
      if (
        item &&
        typeof item.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
        typeof item.cardId === 'string' &&
        validIds.has(item.cardId)
      ) {
        const cleanedMood =
          typeof item.mood === 'string' && item.mood.trim()
            ? item.mood.trim().slice(0, 60)
            : undefined;
        byDate.set(item.date, {
          date: item.date,
          cardId: item.cardId,
          isReversed: Boolean(item.isReversed),
          interpretation:
            typeof item.interpretation === 'string' ? item.interpretation : '',
          drawnAt:
            typeof item.drawnAt === 'string'
              ? item.drawnAt
              : new Date(`${item.date}T09:00:00`).toISOString(),
          ...(cleanedMood ? { mood: cleanedMood } : {}),
        });
      }
    }
    return Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
  } catch {
    return [];
  }
}

export function saveDailyCardToArchive(
  userId: string | undefined,
  draw: DailyCardDraw
): DailyCardDraw[] {
  const key = `${DAILY_CARD_ARCHIVE_STORAGE_PREFIX}${userId || 'guest'}`;
  const existing = loadDailyCardArchive(userId);
  const byDate = new Map<string, DailyCardDraw>();
  for (const item of existing) {
    byDate.set(item.date, item);
  }
  byDate.set(draw.date, draw);
  const merged = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
  try {
    localStorage.setItem(key, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
  return merged;
}

export function updateDailyCardMood(
  userId: string | undefined,
  date: string,
  mood?: string,
  fallbackDraw?: DailyCardDraw | null
): DailyCardDraw | null {
  const cleanedMood = typeof mood === 'string' && mood.trim() ? mood.trim().slice(0, 60) : undefined;
  const archiveKey = `${DAILY_CARD_ARCHIVE_STORAGE_PREFIX}${userId || 'guest'}`;
  const dailyKey = `${DAILY_CARD_STORAGE_PREFIX}${userId || 'guest'}`;

  let updatedDraw: DailyCardDraw | null = null;

  try {
    const existingArchive = loadDailyCardArchive(userId);
    const byDate = new Map<string, DailyCardDraw>();
    for (const item of existingArchive) {
      byDate.set(item.date, item);
    }

    const target = byDate.get(date) || (fallbackDraw && fallbackDraw.date === date ? fallbackDraw : null);
    if (target) {
      const next: DailyCardDraw = {
        date: target.date,
        cardId: target.cardId,
        isReversed: target.isReversed,
        interpretation: target.interpretation,
        drawnAt: target.drawnAt,
        ...(cleanedMood ? { mood: cleanedMood } : {}),
      };
      byDate.set(date, next);
      updatedDraw = next;
      const merged = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
      localStorage.setItem(archiveKey, JSON.stringify(merged));
    }
  } catch {
    // Ignore storage quota errors
  }

  try {
    const rawDaily = localStorage.getItem(dailyKey);
    if (rawDaily) {
      const parsed = JSON.parse(rawDaily) as Partial<DailyCardDraw>;
      if (parsed && parsed.date === date && parsed.cardId) {
        const nextDaily: DailyCardDraw = {
          date: parsed.date,
          cardId: parsed.cardId,
          isReversed: Boolean(parsed.isReversed),
          interpretation: typeof parsed.interpretation === 'string' ? parsed.interpretation : '',
          drawnAt:
            typeof parsed.drawnAt === 'string'
              ? parsed.drawnAt
              : new Date(`${date}T09:00:00`).toISOString(),
          ...(cleanedMood ? { mood: cleanedMood } : {}),
        };
        localStorage.setItem(dailyKey, JSON.stringify(nextDaily));
        updatedDraw = nextDaily;
      }
    }
  } catch {
    // Ignore storage quota errors
  }

  return updatedDraw;
}

export function mergeDailyCardArchive(
  userId: string | undefined,
  readingHistory: ReadingHistoryEntry[],
  currentDailyDraw?: DailyCardDraw | null
): DailyCardDraw[] {
  const byDate = new Map<string, DailyCardDraw>();
  const validIds = new Set(TAROT_CARDS.map((c) => c.id));

  for (const entry of readingHistory) {
    if (entry.spreadType !== 'daily' || entry.drawnCards.length === 0) continue;
    const firstCard = entry.drawnCards[0];
    if (!firstCard || !validIds.has(firstCard.cardId)) continue;

    let dateKey = '';
    if (entry.id.startsWith('daily_') && /^\d{4}-\d{2}-\d{2}$/.test(entry.id.slice(6))) {
      dateKey = entry.id.slice(6);
    } else {
      const parsedDate = new Date(entry.timestamp);
      if (!Number.isNaN(parsedDate.getTime())) {
        dateKey = getLocalDateKey(parsedDate);
      }
    }
    if (!dateKey) continue;

    const matchedCard = TAROT_CARDS.find((c) => c.id === firstCard.cardId);
    const interpretation =
      (entry.dailyInterpretation && entry.dailyInterpretation.trim()) ||
      (matchedCard ? buildDailyInterpretation(matchedCard, firstCard.isReversed) : '');
    const cleanedMood =
      typeof entry.mood === 'string' && entry.mood.trim()
        ? entry.mood.trim().slice(0, 60)
        : undefined;

    byDate.set(dateKey, {
      date: dateKey,
      cardId: firstCard.cardId,
      isReversed: Boolean(firstCard.isReversed),
      interpretation,
      drawnAt: entry.timestamp,
      ...(cleanedMood ? { mood: cleanedMood } : {}),
    });
  }

  for (const archived of loadDailyCardArchive(userId)) {
    const existing = byDate.get(archived.date);
    if (!existing) {
      byDate.set(archived.date, archived);
    } else {
      byDate.set(archived.date, {
        ...existing,
        interpretation: existing.interpretation || archived.interpretation,
        ...(existing.mood ? { mood: existing.mood } : archived.mood ? { mood: archived.mood } : {}),
      });
    }
  }

  if (currentDailyDraw && validIds.has(currentDailyDraw.cardId)) {
    byDate.set(currentDailyDraw.date, currentDailyDraw);
  }

  return Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export function loadDailyAffirmationsByDate(
  userId?: string
): Record<string, ArchivedDailyAffirmation> {
  const key = `${DAILY_AFFIRMATION_ARCHIVE_PREFIX}${userId || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, ArchivedDailyAffirmation>)
      : {};
  } catch {
    return {};
  }
}

export function saveDailyAffirmationByDate(
  userId: string | undefined,
  date: string,
  record: ArchivedDailyAffirmation
): void {
  const key = `${DAILY_AFFIRMATION_ARCHIVE_PREFIX}${userId || 'guest'}`;
  try {
    const current = loadDailyAffirmationsByDate(userId);
    current[date] = record;
    localStorage.setItem(key, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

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
          saveDailyCardToArchive(userId, parsed);
          return { draw: parsed, card: existingCard, isNewToday: false };
        }
      }
    }
  } catch {
    // Ignore storage read errors and draw fresh card
  }

  const randomIndex = Math.floor(Math.random() * TAROT_CARDS.length);
  const chosenCard = TAROT_CARDS[randomIndex];
  const isReversed = false;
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
  saveDailyCardToArchive(userId, newDraw);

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

const JOURNAL_ENTRIES_STORAGE_PREFIX = 'ankita_journal_entries_v1_';

export function loadJournalEntries(userId?: string): JournalEntry[] {
  const key = `${JOURNAL_ENTRIES_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveJournalEntries(userId: string | undefined, entries: JournalEntry[]): void {
  const key = `${JOURNAL_ENTRIES_STORAGE_PREFIX}${userId || 'guest'}`;
  try {
    localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

const CARD_BACK_THEME_PREFIX = 'ankita_card_back_theme_v1_';

export function loadCardBackTheme(userId?: string): string {
  const key = `${CARD_BACK_THEME_PREFIX}${userId || 'guest'}`;
  try {
    return localStorage.getItem(key) || 'classic-gold';
  } catch {
    return 'classic-gold';
  }
}

export function saveCardBackTheme(userId: string | undefined, themeId: string): void {
  const key = `${CARD_BACK_THEME_PREFIX}${userId || 'guest'}`;
  try {
    localStorage.setItem(key, themeId);
  } catch {
    // Ignore storage quota errors
  }
}

const UI_THEME_PREFIX = 'ankita_ui_theme_v1_';
const UI_THEME_ACTIVE_KEY = 'ankita_ui_theme_v1_active';

export function loadUiTheme(userId?: string): UiThemeMode {
  const key = `${UI_THEME_PREFIX}${userId || 'guest'}`;
  try {
    const val = localStorage.getItem(key) || localStorage.getItem(UI_THEME_ACTIVE_KEY);
    return val === 'celestial' ? 'celestial' : 'stone';
  } catch {
    return 'stone';
  }
}

export function saveUiTheme(userId: string | undefined, theme: UiThemeMode): void {
  const key = `${UI_THEME_PREFIX}${userId || 'guest'}`;
  try {
    localStorage.setItem(key, theme);
    localStorage.setItem(UI_THEME_ACTIVE_KEY, theme);
  } catch {
    // Ignore storage quota errors
  }
}

export function applyDocumentUiTheme(theme: UiThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'stone') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.dataset.uiTheme = theme;
}

const FAVORITE_CARDS_PREFIX = 'ankita_favorite_cards_v1_';

export function loadFavoriteCardIds(userId?: string): string[] {
  const key = `${FAVORITE_CARDS_PREFIX}${userId || 'guest'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(TAROT_CARDS.map((c) => c.id));
    return Array.from(
      new Set(parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id)))
    );
  } catch {
    return [];
  }
}

export function saveFavoriteCardIds(userId: string | undefined, cardIds: string[]): void {
  const key = `${FAVORITE_CARDS_PREFIX}${userId || 'guest'}`;
  try {
    const validIds = new Set(TAROT_CARDS.map((c) => c.id));
    const cleaned = Array.from(
      new Set(cardIds.filter((id): id is string => typeof id === 'string' && validIds.has(id)))
    );
    localStorage.setItem(key, JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota errors
  }
}

