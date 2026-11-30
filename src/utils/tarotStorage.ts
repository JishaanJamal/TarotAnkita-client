import { TAROT_CARDS } from '../data/tarotCards';
import {
  Appointment,
  CartItem,
  DailyCardDraw,
  JournalEntry,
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
const READING_HISTORY_STORAGE_PREFIX = 'ankita_reading_history_v1_';
const USER_STORAGE_KEY = 'ankita_user_profile_v1';
const CART_STORAGE_KEY = 'ankita_cart_items_v1';
const APPOINTMENTS_STORAGE_PREFIX = 'ankita_appointments_v1_';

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
