import React, { useState, useEffect, useRef } from 'react';
import {
  RefreshCw,
  Compass,
  History,
  Sparkles,
  Sun,
  Moon,
  Share2,
  Lock,
  ShieldCheck,
  Instagram,
  ExternalLink,
  Check,
  X,
  RotateCcw,
  Link2,
  Download,
  Hand,
  Quote,
  Copy,
  CalendarDays,
  Heart,
} from 'lucide-react';
import {
  DailyCardDraw,
  PrivilegedCardLore,
  READING_MOODS,
  ReadingHistoryEntry,
  StaffRoleType,
  TarotCard,
  UiThemeMode,
} from '../types';
import { formatReadableDate, saveDailyAffirmationByDate } from '../utils/tarotStorage';
import { getMoodColor } from '../utils/moodColors';
import { buildReadingPermalink, copyTextToClipboard } from '../utils/readingPermalink';
import { publishSharedReading } from '../utils/firestoreService';
import { getLunarCycleSnapshot } from '../utils/lunarCycle';
import {
  buildDailyDrawShareCopy,
  downloadShareFile,
  generateDailyDrawShareImage,
  shareViaWebShareApi,
} from '../utils/dailyShareCard';
import { TarotCardPeel } from './TarotCardPeel';
import { ShareModal } from './ShareModal';

interface DailyCardWidgetProps {
  dailyDraw: DailyCardDraw | null;
  card: TarotCard | null;
  cardBackImage: string;
  selectedThemeId: string;
  uiTheme?: UiThemeMode;
  staffRole: StaffRoleType | null;
  verifiedUserId?: string;
  privilegedLore?: PrivilegedCardLore;
  onLogMood?: (date: string, mood?: string) => void;
  onNavigateTab: (tab: string) => void;
  onOpenDailyArchive?: () => void;
}

const DAILY_DISMISS_STORAGE_PREFIX = 'ankita_daily_card_dismissed_v1_';
const DAILY_REVEAL_STORAGE_PREFIX = 'ankita_daily_card_revealed_v1_';
const DAILY_AFFIRMATION_STORAGE_PREFIX = 'ankita_daily_card_affirmation_v1_';

interface CachedDailyAffirmation {
  date: string;
  cardId: string;
  isReversed: boolean;
  affirmation: string;
  cardContext?: string;
}

function readStoredDate(storageKey: string): string | null {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function writeStoredDate(storageKey: string, dateStr: string | null): void {
  try {
    if (dateStr) {
      localStorage.setItem(storageKey, dateStr);
    } else {
      localStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function readCachedDailyAffirmation(
  storageKey: string,
  date: string,
  cardId: string,
  isReversed: boolean
): { affirmation: string; cardContext: string | null } | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedDailyAffirmation>;
    if (
      parsed &&
      parsed.date === date &&
      parsed.cardId === cardId &&
      Boolean(parsed.isReversed) === isReversed &&
      typeof parsed.affirmation === 'string' &&
      parsed.affirmation.trim()
    ) {
      return {
        affirmation: parsed.affirmation.trim(),
        cardContext:
          typeof parsed.cardContext === 'string' && parsed.cardContext.trim()
            ? parsed.cardContext.trim()
            : null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedDailyAffirmation(
  storageKey: string,
  entry: CachedDailyAffirmation
): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

export const DailyCardWidget: React.FC<DailyCardWidgetProps> = ({
  dailyDraw,
  card,
  cardBackImage,
  selectedThemeId,
  uiTheme = 'stone' as UiThemeMode,
  staffRole,
  verifiedUserId,
  privilegedLore,
  onLogMood,
  onNavigateTab,
  onOpenDailyArchive,
}) => {
  const revealStorageKey = `${DAILY_REVEAL_STORAGE_PREFIX}${verifiedUserId || 'guest'}`;
  const [isRevealed, setIsRevealed] = useState<boolean>(() => {
    if (!dailyDraw) return false;
    return readStoredDate(revealStorageKey) === dailyDraw.date;
  });
  const [isFlippedToBack, setIsFlippedToBack] = useState<boolean>(() => {
    if (!dailyDraw) return true;
    return readStoredDate(revealStorageKey) !== dailyDraw.date;
  });
  const [peelTriggerNonce, setPeelTriggerNonce] = useState(0);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareStatus, setShareStatus] = useState<{
    message: string;
    showInstagramLink?: boolean;
  } | null>(null);
  const [resolvedShareUrl, setResolvedShareUrl] = useState<string>('');
  const statusTimerRef = useRef<number | null>(null);

  const dismissStorageKey = `${DAILY_DISMISS_STORAGE_PREFIX}${verifiedUserId || 'guest'}`;
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    if (!dailyDraw) return false;
    return readStoredDate(dismissStorageKey) === dailyDraw.date;
  });

  // Mobile swipe-to-dismiss state (compositor transform & opacity only)
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [isDraggingSwipe, setIsDraggingSwipe] = useState(false);
  const [dismissAnimatingDir, setDismissAnimatingDir] = useState<-1 | 1 | 0>(0);
  const dismissTimerRef = useRef<number | null>(null);
  const touchGestureRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startTime: number;
    lock: 'none' | 'horizontal' | 'vertical';
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    lock: 'none',
  });

  const affirmationStorageKey = `${DAILY_AFFIRMATION_STORAGE_PREFIX}${verifiedUserId || 'guest'}`;
  const initialCachedAffirmation =
    dailyDraw && card
      ? readCachedDailyAffirmation(
          affirmationStorageKey,
          dailyDraw.date,
          card.id,
          dailyDraw.isReversed
        )
      : null;

  const [affirmation, setAffirmation] = useState<string | null>(
    initialCachedAffirmation?.affirmation ?? null
  );
  const [affirmationContext, setAffirmationContext] = useState<string | null>(
    initialCachedAffirmation?.cardContext ?? null
  );
  const [copiedAffirmation, setCopiedAffirmation] = useState(false);
  const [isLoadingAffirmation, setIsLoadingAffirmation] = useState(false);
  const [affirmationError, setAffirmationError] = useState<string | null>(null);
  const affirmationControllerRef = useRef<AbortController | null>(null);

  const entryId = dailyDraw ? `daily_${dailyDraw.date}` : '';

  useEffect(() => {
    if (!dailyDraw) {
      setIsDismissed(false);
      setIsRevealed(false);
      setIsFlippedToBack(true);
      setAffirmation(null);
      setAffirmationContext(null);
      setAffirmationError(null);
      return;
    }
    const revealedToday = readStoredDate(revealStorageKey) === dailyDraw.date;
    setIsRevealed(revealedToday);
    setIsFlippedToBack(!revealedToday);
    setIsDismissed(readStoredDate(dismissStorageKey) === dailyDraw.date);
    setSwipeOffsetX(0);
    setDismissAnimatingDir(0);
    setIsDraggingSwipe(false);
  }, [dailyDraw, dismissStorageKey, revealStorageKey]);

  const fetchDailyAffirmation = async (
    options?: { previousAffirmation?: string; signal?: AbortSignal }
  ) => {
    if (!dailyDraw || !card) return;
    setIsLoadingAffirmation(true);
    setAffirmationError(null);

    try {
      const lunarSnapshot = getLunarCycleSnapshot();
      const response = await fetch('/api/daily-affirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: options?.signal,
        body: JSON.stringify({
          cardName: card.name,
          isReversed: dailyDraw.isReversed,
          arcana: card.arcana,
          suit: card.suit,
          element: card.element,
          keywords: card.keywords,
          meaning: dailyDraw.isReversed ? card.reversedMeaning : card.uprightMeaning,
          interpretation: dailyDraw.interpretation,
          lunarPhase: lunarSnapshot.phaseName,
          lunarGuidance: lunarSnapshot.tarotArchetype,
          date: dailyDraw.date,
          previousAffirmation: options?.previousAffirmation,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        affirmation?: string;
        cardContext?: string;
        error?: string;
      };

      if (!response.ok || !data.affirmation) {
        throw new Error(data.error || 'Unable to generate daily tarot affirmation right now.');
      }

      const cleaned = data.affirmation.trim();
      const cleanedContext =
        typeof data.cardContext === 'string' && data.cardContext.trim()
          ? data.cardContext.trim()
          : null;
      setAffirmation(cleaned);
      setAffirmationContext(cleanedContext);
      writeCachedDailyAffirmation(affirmationStorageKey, {
        date: dailyDraw.date,
        cardId: card.id,
        isReversed: dailyDraw.isReversed,
        affirmation: cleaned,
        cardContext: cleanedContext || undefined,
      });
      saveDailyAffirmationByDate(verifiedUserId, dailyDraw.date, {
        cardId: card.id,
        isReversed: dailyDraw.isReversed,
        affirmation: cleaned,
        cardContext: cleanedContext || undefined,
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setAffirmationError(
        err?.message || 'Unable to generate daily tarot affirmation right now.'
      );
    } finally {
      if (!options?.signal?.aborted) {
        setIsLoadingAffirmation(false);
      }
    }
  };

  useEffect(() => {
    if (!dailyDraw || !card) return;

    const cached = readCachedDailyAffirmation(
      affirmationStorageKey,
      dailyDraw.date,
      card.id,
      dailyDraw.isReversed
    );
    if (cached) {
      setAffirmation(cached.affirmation);
      setAffirmationContext(cached.cardContext);
      setAffirmationError(null);
      setIsLoadingAffirmation(false);
      saveDailyAffirmationByDate(verifiedUserId, dailyDraw.date, {
        cardId: card.id,
        isReversed: dailyDraw.isReversed,
        affirmation: cached.affirmation,
        cardContext: cached.cardContext || undefined,
      });
      return;
    }

    affirmationControllerRef.current?.abort();
    const controller = new AbortController();
    affirmationControllerRef.current = controller;
    setAffirmation(null);
    setAffirmationContext(null);
    void fetchDailyAffirmation({ signal: controller.signal });

    return () => {
      controller.abort();
    };
  }, [dailyDraw?.date, card?.id, dailyDraw?.isReversed, affirmationStorageKey]);

  useEffect(() => {
    if (!dailyDraw || !card) return;
    const entry: ReadingHistoryEntry = {
      id: `daily_${dailyDraw.date}`,
      timestamp: dailyDraw.drawnAt,
      spreadType: 'daily',
      spreadName: 'Daily Card Guidance',
      drawnCards: [
        {
          cardId: card.id,
          cardName: card.name,
          isReversed: dailyDraw.isReversed,
          positionTitle: 'Card of the Day',
          image: card.image,
          arcana: card.arcana,
          suit: card.suit,
          element: card.element,
        },
      ],
      dailyInterpretation: dailyDraw.interpretation,
    };
    setResolvedShareUrl(buildReadingPermalink(entry, verifiedUserId));
  }, [dailyDraw, card, verifiedUserId, entryId]);

  useEffect(() => {
    return () => {
      affirmationControllerRef.current?.abort();
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  if (!dailyDraw || !card) return null;

  const isStaff = staffRole === 'owner' || staffRole === 'admin';
  const formattedDate = formatReadableDate(dailyDraw.date);
  const dailyEntry: ReadingHistoryEntry = {
    id: `daily_${dailyDraw.date}`,
    timestamp: dailyDraw.drawnAt,
    spreadType: 'daily',
    spreadName: 'Daily Card Guidance',
    drawnCards: [
      {
        cardId: card.id,
        cardName: card.name,
        isReversed: dailyDraw.isReversed,
        positionTitle: 'Card of the Day',
        image: card.image,
        arcana: card.arcana,
        suit: card.suit,
        element: card.element,
      },
    ],
    dailyInterpretation: dailyDraw.interpretation,
  };

  const activeShareUrl = resolvedShareUrl || buildReadingPermalink(dailyEntry, verifiedUserId);
  const shareCopy = buildDailyDrawShareCopy(
    dailyDraw,
    card,
    activeShareUrl,
    formattedDate,
    affirmation
  );
  const dailyShareText = `My Daily Card from the Ankita Swami Tarot Deck (${formattedDate}): ${card.name} (${
    dailyDraw.isReversed ? 'Reversed' : 'Upright'
  })\n\n${dailyDraw.interpretation}${affirmation ? `\n\nDaily Affirmation: "${affirmation}"` : ''}`;

  const arcanaLabel =
    card.arcana === 'major'
      ? 'Major Arcana'
      : `Minor Arcana · ${card.suit ? card.suit.charAt(0).toUpperCase() + card.suit.slice(1) : ''}`;

  const commitDismissDailyCard = (direction: -1 | 1 = 1) => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setIsDraggingSwipe(false);
    touchGestureRef.current.active = false;

    if (prefersReducedMotion) {
      writeStoredDate(dismissStorageKey, dailyDraw.date);
      setIsDismissed(true);
      setSwipeOffsetX(0);
      setDismissAnimatingDir(0);
      return;
    }

    setDismissAnimatingDir(direction);
    setSwipeOffsetX(direction * 360);

    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      writeStoredDate(dismissStorageKey, dailyDraw.date);
      setIsDismissed(true);
      setSwipeOffsetX(0);
      setDismissAnimatingDir(0);
    }, 190);
  };

  const handleRestoreDailyCard = () => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    writeStoredDate(dismissStorageKey, null);
    setIsDismissed(false);
    setSwipeOffsetX(0);
    setDismissAnimatingDir(0);
    setIsDraggingSwipe(false);
  };

  const handleCompletePeel = () => {
    if (!isRevealed) {
      writeStoredDate(revealStorageKey, dailyDraw.date);
      setIsRevealed(true);
      setIsFlippedToBack(false);
      return;
    }
    setIsFlippedToBack((prev) => !prev);
  };

  const triggerProgrammaticPeel = () => {
    setPeelTriggerNonce((prev) => prev + 1);
  };

  const isMobileViewport = () =>
    typeof window !== 'undefined' &&
    (window.innerWidth < 1024 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (dismissAnimatingDir !== 0 || e.touches.length !== 1 || !isMobileViewport()) return;
    const touch = e.touches[0];
    touchGestureRef.current = {
      active: true,
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      lock: 'none',
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const gesture = touchGestureRef.current;
    if (!gesture.active || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - gesture.startX;
    const dy = touch.clientY - gesture.startY;

    if (gesture.lock === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        gesture.lock = 'horizontal';
        setIsDraggingSwipe(true);
      } else {
        gesture.lock = 'vertical';
        gesture.active = false;
        return;
      }
    }

    if (gesture.lock === 'horizontal') {
      setSwipeOffsetX(dx);
    }
  };

  const handleTouchEnd = () => {
    const gesture = touchGestureRef.current;
    if (!gesture.active) {
      setIsDraggingSwipe(false);
      return;
    }

    const lock = gesture.lock;
    const elapsedMs = Math.max(1, Date.now() - gesture.startTime);
    const velocityX = Math.abs(swipeOffsetX) / elapsedMs;
    gesture.active = false;
    gesture.lock = 'none';
    setIsDraggingSwipe(false);

    if (lock !== 'horizontal') {
      setSwipeOffsetX(0);
      return;
    }

    const shouldDismiss =
      Math.abs(swipeOffsetX) >= 95 || (Math.abs(swipeOffsetX) >= 48 && velocityX >= 0.45);

    if (shouldDismiss) {
      commitDismissDailyCard(swipeOffsetX >= 0 ? 1 : -1);
    } else {
      setSwipeOffsetX(0);
    }
  };

  const showTransientStatus = (message: string, showInstagramLink = false) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setShareStatus({ message, showInstagramLink });
    statusTimerRef.current = window.setTimeout(() => {
      setShareStatus(null);
    }, showInstagramLink ? 8000 : 4000);
  };

  const resolveDailyPermalink = async (): Promise<string> => {
    if (!verifiedUserId) {
      const snapshotLink = buildReadingPermalink(dailyEntry, undefined);
      setResolvedShareUrl(snapshotLink);
      return snapshotLink;
    }

    try {
      await publishSharedReading(verifiedUserId, dailyEntry);
      const firestoreLink = buildReadingPermalink(dailyEntry, verifiedUserId);
      setResolvedShareUrl(firestoreLink);
      return firestoreLink;
    } catch {
      const fallbackLink = buildReadingPermalink(dailyEntry, undefined);
      setResolvedShareUrl(fallbackLink);
      return fallbackLink;
    }
  };

  const handleGenerateDailyShareFile = async (): Promise<File | null> => {
    return generateDailyDrawShareImage(dailyDraw, card, formattedDate, affirmation);
  };

  const handleWebShareDailyDraw = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      const url = await resolveDailyPermalink();
      const freshCopy = buildDailyDrawShareCopy(dailyDraw, card, url, formattedDate, affirmation);
      const cardImageFile = await handleGenerateDailyShareFile();

      const outcome = await shareViaWebShareApi({
        title: freshCopy.title,
        text: freshCopy.shortText,
        url,
        files: cardImageFile ? [cardImageFile] : undefined,
      });

      if (outcome === 'shared') {
        showTransientStatus('Daily draw shared via your device share sheet.');
      } else if (outcome === 'unsupported') {
        setIsShareOpen(true);
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleInstagramDirectShare = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      const url = await resolveDailyPermalink();
      const freshCopy = buildDailyDrawShareCopy(dailyDraw, card, url, formattedDate, affirmation);
      const cardImageFile = await handleGenerateDailyShareFile();

      const outcome = await shareViaWebShareApi({
        title: freshCopy.title,
        text: freshCopy.instagramCaption,
        url: cardImageFile ? undefined : url,
        files: cardImageFile ? [cardImageFile] : undefined,
      });

      if (outcome === 'shared') {
        showTransientStatus('Opened device share sheet for Instagram.');
        return;
      }
      if (outcome === 'cancelled') {
        return;
      }

      await copyTextToClipboard(freshCopy.instagramCaption);
      if (cardImageFile) {
        downloadShareFile(cardImageFile);
        showTransientStatus(
          'Daily card PNG downloaded and Instagram caption copied to clipboard.',
          true
        );
      } else {
        showTransientStatus(
          'Instagram caption copied to clipboard — ready to paste into your post or Story.',
          true
        );
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleCopyDailyLink = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      const url = await resolveDailyPermalink();
      const ok = await copyTextToClipboard(url);
      if (ok) {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2400);
        showTransientStatus('Shareable link for today’s daily card copied to clipboard.');
      } else {
        setIsShareOpen(true);
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleDownloadDailyImage = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      const cardImageFile = await handleGenerateDailyShareFile();
      if (cardImageFile) {
        downloadShareFile(cardImageFile);
        showTransientStatus('Generated and downloaded daily card share image (PNG).');
      } else {
        setIsShareOpen(true);
      }
    } finally {
      setIsSharing(false);
    }
  };

  if (isDismissed) {
    return (
      <section
        aria-label="Daily Tarot Card Cleared"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-2 text-stone-900 dark:text-amber-50"
      >
        <div className="rounded-2xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-stone-600 dark:text-stone-300">
            <span className="text-amber-800 dark:text-amber-300 font-semibold">
              Daily Card Cleared
            </span>
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
            <span className="font-serif text-sm text-stone-900 dark:text-amber-100">
              {isRevealed ? card.name : 'Unrevealed Draw'}
            </span>
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
            <span className="tabular-nums">{formattedDate}</span>
          </div>

          <button
            type="button"
            onClick={handleRestoreDailyCard}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-stone-800 text-xs font-mono font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            <span>Show Daily Card</span>
          </button>
        </div>
      </section>
    );
  }

  const swipeOpacity =
    dismissAnimatingDir !== 0
      ? 0
      : Math.max(0.25, 1 - Math.abs(swipeOffsetX) / 280);
  const swipeReadyToDismiss = Math.abs(swipeOffsetX) >= 95;

  return (
    <section
      aria-label="Daily Tarot Card"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-4 text-stone-900 dark:text-amber-50 overflow-x-clip"
    >
      <div className="relative">
        {/* Background cue revealed while horizontally swiping on mobile */}
        {Math.abs(swipeOffsetX) > 10 && (
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-3xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 flex items-center justify-center px-6 pointer-events-none"
          >
            <span className="text-xs font-mono uppercase tracking-wider text-amber-900 dark:text-amber-200">
              {swipeReadyToDismiss ? 'Release to clear daily card' : 'Swipe to clear daily card'}
            </span>
          </div>
        )}

        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          style={{
            transform: `translate3d(${swipeOffsetX}px, 0, 0)`,
            opacity: swipeOpacity,
            transition: isDraggingSwipe
              ? 'none'
              : 'transform 190ms cubic-bezier(0.16, 1, 0.3, 1), opacity 190ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="relative touch-pan-y rounded-3xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-10 shadow-xl shadow-amber-900/5 dark:shadow-xl"
        >
          {/* Mobile Swipe Hint & One-Tap Clear Control */}
          <div className="lg:hidden flex items-center justify-between gap-2 pb-4 mb-4 border-b border-amber-800/10 dark:border-amber-500/15">
            <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
              Swipe outer panel to clear
            </span>
            <button
              type="button"
              onClick={() => commitDismissDailyCard(1)}
              aria-label="Clear daily card view"
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <X className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Dismiss</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Tactile Swipe-to-Peel Daily Card */}
            <div className="lg:col-span-4 flex flex-col items-center space-y-3.5">
              <div className="w-56 sm:w-64 aspect-[3/5]">
                <TarotCardPeel
                  card={card}
                  isFaceDown={isFlippedToBack}
                  isReversed={dailyDraw.isReversed}
                  selectedThemeId={selectedThemeId}
                  cardBackImage={cardBackImage}
                  onCompletePeel={handleCompletePeel}
                  triggerPeelNonce={peelTriggerNonce}
                  className="w-full h-full"
                />
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <p className="text-[11px] font-mono text-stone-600 dark:text-stone-400 inline-flex items-center gap-1.5">
                  <Hand className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>
                    {isFlippedToBack
                      ? 'Swipe across card to peel & reveal'
                      : 'Swipe across card to peel back'}
                  </span>
                </p>

                <button
                  type="button"
                  onClick={triggerProgrammaticPeel}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-mono text-amber-900 dark:text-amber-200 bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 rounded-full py-2 px-5 hover:bg-amber-100/80 dark:hover:bg-stone-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>{isFlippedToBack ? 'Peel to Reveal Card' : 'Peel to Card Back'}</span>
                </button>
              </div>
            </div>

            {/* Right Column: Daily Interpretation & Guidance */}
            {!isRevealed ? (
              <div className="lg:col-span-8 space-y-6 animate-fadeIn">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-amber-700 dark:text-amber-400/90">
                    <span>Daily Card</span>
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                    <span className="tabular-nums">{formattedDate}</span>
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                    <span>Ready to Reveal</span>
                  </div>

                  <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-stone-900 dark:text-amber-100 text-balance">
                    Unveil Today&apos;s Tarot Card
                  </h2>

                  <p className="text-stone-700 dark:text-stone-300 text-sm sm:text-base font-light leading-relaxed max-w-2xl">
                    Your daily card has been drawn and rests face-down. Drag from any corner or swipe smoothly across the card to peel back the linen cardstock and reveal today&apos;s guidance.
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={triggerProgrammaticPeel}
                    className="min-h-[44px] px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-wider uppercase hover:brightness-110 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Peel &amp; Reveal Card</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('reading')}
                    className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 dark:hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <Compass className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Explore Full Spread</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenDailyArchive ? onOpenDailyArchive() : onNavigateTab('profile')
                    }
                    className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 dark:hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <CalendarDays className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Daily Archive</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('profile')}
                    className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 dark:hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <History className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>View Reading History</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="lg:col-span-8 space-y-6 animate-fadeIn">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-amber-700 dark:text-amber-400/90">
                    <span>Daily Card</span>
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                    <span className="tabular-nums">{formattedDate}</span>
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                    <span>{arcanaLabel}</span>
                    {card.element && (
                      <>
                        <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                        <span>{card.element}</span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline gap-3">
                    <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-stone-900 dark:text-amber-100 text-balance">
                      {card.name}
                    </h2>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-800 dark:text-amber-300">
                      {dailyDraw.isReversed ? (
                        <>
                          <Moon className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                          <span>Reversed Orientation</span>
                        </>
                      ) : (
                        <>
                          <Sun className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                          <span>Upright Orientation</span>
                        </>
                      )}
                    </span>
                    {dailyDraw.mood && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono text-stone-800 dark:text-amber-100 px-2.5 py-0.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: getMoodColor(dailyDraw.mood, uiTheme) }}
                        />
                        <span>Mood: {dailyDraw.mood}</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-mono text-stone-600 dark:text-stone-400">
                    {card.keywords.join(' · ')}
                  </p>
                </div>

                <div className="space-y-4 border-t border-amber-800/15 dark:border-amber-500/15 pt-5">
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Today's Inspiring Interpretation</span>
                    </h3>
                    <p className="text-stone-700 dark:text-stone-200 text-sm sm:text-base font-light leading-relaxed max-w-3xl">
                      {dailyDraw.interpretation}
                    </p>
                  </div>

                  {/* Gemini Daily Tarot Affirmation */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-[#f4efe4]/90 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/25 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <Quote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Daily Tarot Affirmation</span>
                      </h3>

                      <div className="flex items-center gap-1.5">
                        {affirmation && (
                          <button
                            type="button"
                            onClick={() => {
                              void copyTextToClipboard(`"${affirmation}"`).then((ok) => {
                                if (ok) {
                                  setCopiedAffirmation(true);
                                  window.setTimeout(() => setCopiedAffirmation(false), 2000);
                                }
                              });
                            }}
                            aria-label="Copy daily tarot affirmation"
                            className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-[11px] font-mono text-stone-800 dark:text-stone-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                          >
                            {copiedAffirmation ? (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                            )}
                            <span>{copiedAffirmation ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            affirmationControllerRef.current?.abort();
                            const controller = new AbortController();
                            affirmationControllerRef.current = controller;
                            void fetchDailyAffirmation({
                              previousAffirmation: affirmation || undefined,
                              signal: controller.signal,
                            });
                          }}
                          disabled={isLoadingAffirmation}
                          aria-label="Generate a new daily tarot affirmation"
                          className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-[11px] font-mono text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`w-3 h-3 text-amber-700 dark:text-amber-400 ${
                              isLoadingAffirmation ? 'animate-spin' : ''
                            }`}
                          />
                          <span>{isLoadingAffirmation ? 'Crafting...' : 'New Affirmation'}</span>
                        </button>
                      </div>
                    </div>

                    {isLoadingAffirmation && !affirmation ? (
                      <div className="space-y-2 py-0.5" aria-live="polite">
                        <div className="h-5 w-4/5 rounded bg-amber-800/10 dark:bg-amber-500/10 animate-pulse" />
                        <p className="text-xs font-mono text-stone-500 dark:text-stone-400">
                          Distilling a personal affirmation from {card.name}...
                        </p>
                      </div>
                    ) : affirmationError && !affirmation ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                        <span>{affirmationError}</span>
                        <button
                          type="button"
                          onClick={() => {
                            affirmationControllerRef.current?.abort();
                            const controller = new AbortController();
                            affirmationControllerRef.current = controller;
                            void fetchDailyAffirmation({ signal: controller.signal });
                          }}
                          className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg bg-white/80 dark:bg-stone-900 border border-rose-700/25 dark:border-rose-400/30 font-mono text-xs text-rose-800 dark:text-rose-200 hover:bg-rose-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          Try Again
                        </button>
                      </div>
                    ) : affirmation ? (
                      <div className="space-y-1.5">
                        <blockquote className="font-serif italic text-lg sm:text-xl leading-snug text-stone-900 dark:text-amber-100 text-pretty">
                          &ldquo;{affirmation}&rdquo;
                        </blockquote>
                        {affirmationContext && (
                          <p className="text-xs text-stone-600 dark:text-stone-400 font-light leading-relaxed">
                            {affirmationContext}
                          </p>
                        )}
                        {affirmationError && (
                          <p className="text-xs text-rose-700 dark:text-rose-300">
                            {affirmationError}
                          </p>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {/* Daily Mood Logging Alongside Today's Draw */}
                  {onLogMood && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#f4efe4]/90 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/25 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <Heart className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>Log Today&apos;s Mood</span>
                        </h3>

                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          {dailyDraw.mood ? (
                            <>
                              <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-medium">
                                <span
                                  aria-hidden="true"
                                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                                  style={{ backgroundColor: getMoodColor(dailyDraw.mood, uiTheme) }}
                                />
                                <span>Logged: {dailyDraw.mood}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => onLogMood(dailyDraw.date, undefined)}
                                aria-label="Clear logged daily mood"
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100 inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                              >
                                <X className="w-3 h-3" />
                                <span>Clear</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-stone-600 dark:text-stone-400">
                              Select a state of mind for your monthly archive
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        role="group"
                        aria-label="Log emotional mood alongside today's daily tarot card"
                        className="flex flex-wrap gap-2"
                      >
                        {READING_MOODS.map((moodOption) => {
                          const isSelected = dailyDraw.mood === moodOption;
                          const moodColor = getMoodColor(moodOption, uiTheme);
                          return (
                            <button
                              key={moodOption}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() =>
                                onLogMood(dailyDraw.date, isSelected ? undefined : moodOption)
                              }
                              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-mono inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                                isSelected
                                  ? 'bg-amber-600/15 dark:bg-amber-500/20 border-amber-700 dark:border-amber-400 text-stone-900 dark:text-amber-100 font-semibold shadow-sm'
                                  : 'bg-white/80 dark:bg-stone-900/90 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:border-amber-700/45 dark:hover:border-amber-400/50 hover:text-stone-900 dark:hover:text-amber-100'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: moodColor }}
                              />
                              <span>{moodOption}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {isStaff && privilegedLore ? (
                    <div className="pt-3 border-t border-amber-800/15 dark:border-amber-500/15 space-y-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          Unlocked for {staffRole === 'owner' ? 'Website Owner (Ankita Swami)' : 'Admin (Jamal Ahmed)'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="p-3.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 space-y-1">
                          <span className="font-mono uppercase text-amber-800 dark:text-amber-300 block">Complete Card Information</span>
                          <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">{privilegedLore.completeInfo}</p>
                        </div>
                        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-700/20 dark:border-amber-500/25 space-y-1">
                          <span className="font-mono uppercase text-amber-800 dark:text-amber-300 block">What This Card Resembles</span>
                          <p className="text-stone-800 dark:text-amber-100/90 font-light leading-relaxed">{privilegedLore.resembles}</p>
                        </div>
                      </div>
                      <p className="text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                        <strong className="font-mono text-amber-800 dark:text-amber-300 uppercase">Symbolism: </strong>
                        {privilegedLore.symbolism}
                      </p>
                    </div>
                  ) : (
                    <div className="pt-2 flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400 font-light">
                      <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span>
                        Complete card lore, reading patterns, and what this card resembles are visible exclusively to Website Owner Ankita Swami and Admin Jamal Ahmed.
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('reading')}
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-wider uppercase hover:brightness-110 transition-all flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Explore Full Spread</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenDailyArchive ? onOpenDailyArchive() : onNavigateTab('profile')
                      }
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 dark:hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <CalendarDays className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>Daily Archive</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigateTab('profile')}
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 dark:hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <History className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>View Reading History</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleWebShareDailyDraw()}
                      disabled={isSharing}
                      aria-label="Share daily tarot draw via Web Share API or social channels"
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 dark:hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
                    >
                      <Share2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>{isSharing ? 'Preparing Share...' : 'Share Daily Draw'}</span>
                    </button>

                    <span className="text-xs text-stone-600 dark:text-stone-400 font-light ml-auto">
                      One card drawn automatically each day
                    </span>
                  </div>

                  {/* Direct Social Media Bar (Instagram, Twitter/X, Facebook + All Channels) */}
                  <div className="pt-3 border-t border-amber-800/10 dark:border-amber-500/15 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 mr-1">
                      Share to:
                    </span>

                    <button
                      type="button"
                      onClick={() => void handleInstagramDirectShare()}
                      disabled={isSharing}
                      aria-label="Share daily tarot draw to Instagram"
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-xs font-mono text-stone-900 dark:text-amber-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
                    >
                      <Instagram className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span>Instagram</span>
                    </button>

                    <a
                      href={shareCopy.twitterHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void resolveDailyPermalink()}
                      aria-label="Share daily tarot draw to X (Twitter)"
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-xs font-mono text-stone-900 dark:text-amber-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <Share2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span>Twitter / X</span>
                    </a>

                    <a
                      href={shareCopy.facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void resolveDailyPermalink()}
                      aria-label="Share daily tarot draw to Facebook"
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-xs font-mono text-stone-900 dark:text-amber-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span>Facebook</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => void handleCopyDailyLink()}
                      disabled={isSharing}
                      aria-label="Copy shareable link for today's daily tarot card"
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-xs font-mono text-stone-900 dark:text-amber-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
                    >
                      {copiedLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      )}
                      <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownloadDailyImage()}
                      disabled={isSharing}
                      aria-label="Generate and download shareable PNG image of today's daily tarot card"
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-xs font-mono text-stone-900 dark:text-amber-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span>Save Card Image</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void resolveDailyPermalink();
                        setIsShareOpen(true);
                      }}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-xs font-mono text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <span>More Options</span>
                    </button>
                  </div>

                  {shareStatus && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-700/25 dark:border-emerald-500/30 text-xs text-stone-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{shareStatus.message}</span>
                      </span>
                      {shareStatus.showInstagramLink && (
                        <a
                          href="https://www.instagram.com/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono font-semibold text-amber-800 dark:text-amber-300 underline underline-offset-2 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <span>Open Instagram</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        title={`Daily Card · ${card.name}`}
        shareText={dailyShareText}
        shareUrl={activeShareUrl}
        instagramCaption={shareCopy.instagramCaption}
        onGenerateShareImage={handleGenerateDailyShareFile}
      />
    </section>
  );
};
