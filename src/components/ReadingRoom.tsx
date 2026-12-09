import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Compass,
  RefreshCw,
  Sparkles,
  Copy,
  AlertCircle,
  Info,
  X,
  Sun,
  Moon,
  Share2,
  Lock,
  ShieldCheck,
  Eye,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SPREADS, TAROT_CARDS } from '../data/tarotCards';
import {
  SpreadConfig,
  DrawnCard,
  ReadingResponse,
  User,
  ReadingHistoryEntry,
  READING_MOODS,
  StaffRoleType,
  PrivilegedCardLore,
  ReadingPattern,
} from '../types';
import { TarotCardFlip } from './TarotCardFlip';
import { ReadingSocialShareModal } from './ReadingSocialShareModal';
import { ReadingEntranceAnimation } from './ReadingEntranceAnimation';
import { ReadingListenButton } from './ReadingListenButton';
import { ReadingTagsEditor } from './ReadingTagsEditor';
import { MoonPhaseDisplay } from './MoonPhaseDisplay';
import { AmbientSoundscapeBar } from './AmbientSoundscapeBar';
import { buildReadingPermalink } from '../utils/readingPermalink';
import { publishSharedReading } from '../utils/firestoreService';
import {
  loadSfxPreference,
  subscribeSfxPreference,
  tarotSfxEngine,
  updateSfxPreference,
} from '../utils/tarotSfxEngine';
import { motion, useReducedMotion } from 'motion/react';

interface ReadingRoomProps {
  cardBackImage: string;
  selectedThemeId: string;
  user: User | null;
  staffRole: StaffRoleType | null;
  cardLoreMap: Record<string, PrivilegedCardLore>;
  readingPatterns: ReadingPattern[];
  onRequireLogin: (reason: string) => void;
  onSaveReading?: (entry: ReadingHistoryEntry) => void;
  onUpdateReading?: (readingId: string, readingResponse: ReadingResponse, mood?: string) => void;
  onUpdateReadingTags?: (readingId: string, tags: string[]) => void;
}

export const ReadingRoom: React.FC<ReadingRoomProps> = ({
  cardBackImage,
  selectedThemeId,
  user,
  staffRole,
  cardLoreMap,
  readingPatterns,
  onSaveReading,
  onUpdateReading,
  onUpdateReadingTags,
}) => {
  const [selectedSpread, setSelectedSpread] = useState<SpreadConfig>(SPREADS[1]); // Default to 3-Card
  const [selectedMood, setSelectedMood] = useState<string>('Seeking Clarity');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [allowReversals, setAllowReversals] = useState<boolean>(false);
  const [question, setQuestion] = useState<string>('');
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([]);
  const [revealedIndices, setRevealedIndices] = useState<number[]>([]);
  const [currentReadingId, setCurrentReadingId] = useState<string | null>(null);
  const [currentReadingTimestamp, setCurrentReadingTimestamp] = useState<string | null>(null);
  const [isShuffling, setIsShuffling] = useState<boolean>(false);
  const [isLoadingReading, setIsLoadingReading] = useState<boolean>(false);
  const [readingResponse, setReadingResponse] = useState<ReadingResponse | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [publishedShareUrl, setPublishedShareUrl] = useState<string>('');
  const [isPublishingShareUrl, setIsPublishingShareUrl] = useState<boolean>(false);
  const [shareUrlSourceLabel, setShareUrlSourceLabel] = useState<string>(
    'Publicly viewable link · Ready to share'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [inspectedCard, setInspectedCard] = useState<DrawnCard | null>(null);
  const [isInspectedFlipped, setIsInspectedFlipped] = useState<boolean>(false);
  const [resultAnimationKey, setResultAnimationKey] = useState<number>(0);
  const [isNarrationPlaying, setIsNarrationPlaying] = useState<boolean>(false);
  const [cardSfxEnabled, setCardSfxEnabled] = useState<boolean>(
    () => loadSfxPreference().sfxEnabled
  );

  const shuffleTimerRef = useRef<number | null>(null);
  const readingResultRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const isStaff = staffRole === 'owner' || staffRole === 'admin';
  const verifiedUserId = user?.isLoggedIn && user?.emailVerified ? user.id : undefined;

  const allCardsRevealed =
    drawnCards.length > 0 && revealedIndices.length === drawnCards.length;

  const currentReadingEntry: ReadingHistoryEntry | null = useMemo(() => {
    if (!currentReadingId || drawnCards.length === 0) return null;
    return {
      id: currentReadingId,
      timestamp: currentReadingTimestamp || new Date().toISOString(),
      spreadType: selectedSpread.id,
      spreadName: selectedSpread.name,
      mood: selectedMood || undefined,
      question: question.trim() || undefined,
      tags: selectedTags.length > 0 ? selectedTags : undefined,
      drawnCards: drawnCards.map((d) => ({
        cardId: d.card.id,
        cardName: d.card.name,
        isReversed: d.isReversed,
        positionTitle: d.positionTitle,
        image: d.card.image,
        arcana: d.card.arcana,
        suit: d.card.suit,
        element: d.card.element,
      })),
      readingResponse: readingResponse || undefined,
    };
  }, [
    currentReadingId,
    currentReadingTimestamp,
    drawnCards,
    selectedSpread.id,
    selectedSpread.name,
    selectedMood,
    question,
    selectedTags,
    readingResponse,
  ]);

  const fallbackShareUrl = useMemo(
    () => (currentReadingEntry ? buildReadingPermalink(currentReadingEntry, verifiedUserId) : ''),
    [currentReadingEntry, verifiedUserId]
  );

  useEffect(() => {
    const unsubscribe = subscribeSfxPreference((pref) => {
      setCardSfxEnabled(pref.sfxEnabled);
    });
    return () => {
      unsubscribe();
      tarotSfxEngine.clearScheduledCues();
      if (shuffleTimerRef.current !== null) {
        window.clearTimeout(shuffleTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!inspectedCard) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedCard(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectedCard]);

  useEffect(() => {
    if (resultAnimationKey <= 0 || !readingResponse) return;
    const frameId = window.requestAnimationFrame(() => {
      readingResultRef.current?.scrollIntoView({
        behavior: shouldReduceMotion ? 'auto' : 'smooth',
        block: 'nearest',
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [resultAnimationKey, readingResponse, shouldReduceMotion]);

  const handleToggleQuickSfx = () => {
    const nextEnabled = !cardSfxEnabled;
    updateSfxPreference({ sfxEnabled: nextEnabled });
    if (nextEnabled) {
      tarotSfxEngine.playPreviewCue();
    } else {
      tarotSfxEngine.clearScheduledCues();
    }
  };

  // Fisher-Yates unbiased shuffle and face-down spread deal
  const handleStartDraw = () => {
    if (shuffleTimerRef.current !== null) {
      window.clearTimeout(shuffleTimerRef.current);
    }

    tarotSfxEngine.playShuffleAndDealCue(selectedSpread.cardCount, 950);

    setIsShuffling(true);
    setReadingResponse(null);
    setCurrentReadingId(null);
    setCurrentReadingTimestamp(null);
    setSelectedTags([]);
    setDrawnCards([]);
    setRevealedIndices([]);
    setErrorMessage(null);
    setInspectedCard(null);
    setPublishedShareUrl('');

    shuffleTimerRef.current = window.setTimeout(() => {
      const shuffled = [...TAROT_CARDS];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      const drawn: DrawnCard[] = [];

      for (let i = 0; i < selectedSpread.cardCount; i++) {
        const card = shuffled[i];
        const isReversed = allowReversals ? Math.random() < 0.25 : false;
        const pos = selectedSpread.positions[i];

        drawn.push({
          card,
          isReversed,
          positionTitle: pos.title,
          positionDescription: pos.description,
        });
      }

      const createdIso = new Date().toISOString();
      setDrawnCards(drawn);
      setRevealedIndices([]);
      setIsShuffling(false);

      const newReadingId = `rd_${Date.now()}`;
      setCurrentReadingId(newReadingId);
      setCurrentReadingTimestamp(createdIso);
      if (onSaveReading) {
        onSaveReading({
          id: newReadingId,
          timestamp: createdIso,
          spreadType: selectedSpread.id,
          spreadName: selectedSpread.name,
          mood: selectedMood || undefined,
          question: question.trim() || undefined,
          drawnCards: drawn.map((d) => ({
            cardId: d.card.id,
            cardName: d.card.name,
            isReversed: d.isReversed,
            positionTitle: d.positionTitle,
            image: d.card.image,
            arcana: d.card.arcana,
            suit: d.card.suit,
            element: d.card.element,
          })),
        });
      }
    }, 950);
  };

  const handleRevealCard = (index: number) => {
    if (revealedIndices.includes(index)) return;
    tarotSfxEngine.playCardFlipCue('reveal');
    setRevealedIndices((prev) => (prev.includes(index) ? prev : [...prev, index]));
  };

  const handleToggleCardFace = (index: number) => {
    const currentlyRevealed = revealedIndices.includes(index);
    tarotSfxEngine.playCardFlipCue(currentlyRevealed ? 'hide' : 'reveal');
    setRevealedIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const handleRevealAllCards = () => {
    const unrevealedCount = Math.max(0, drawnCards.length - revealedIndices.length);
    if (unrevealedCount > 0) {
      tarotSfxEngine.playRevealAllCascadeCue(unrevealedCount);
    }
    setRevealedIndices(drawnCards.map((_, i) => i));
  };

  // Request AI Reading from backend Express server calling Gemini
  const handleFetchAiReading = async () => {
    if (drawnCards.length === 0) return;

    if (!allCardsRevealed) {
      handleRevealAllCards();
    }

    setIsLoadingReading(true);
    setErrorMessage(null);

    try {
      const payload = {
        spreadType: selectedSpread.name,
        mood: selectedMood || undefined,
        question: question.trim() || undefined,
        drawnCards: drawnCards.map((d) => ({
          cardId: d.card.id,
          cardName: d.card.name,
          isReversed: d.isReversed,
          positionTitle: d.positionTitle,
        })),
      };

      const res = await fetch('/api/tarot-reading', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<ReadingResponse> & {
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Server returned HTTP ${res.status}`);
      }

      if (!data.reading) {
        throw new Error('The AI reading response was empty. Please try synthesizing again.');
      }

      const validResponse: ReadingResponse = {
        reading: data.reading,
        keyThemes: Array.isArray(data.keyThemes) ? data.keyThemes : [],
        ankitaBlessing: data.ankitaBlessing || '',
      };

      setReadingResponse(validResponse);
      setResultAnimationKey((prev) => prev + 1);
      tarotSfxEngine.playReadingCompleteChime();
      if (currentReadingId && onUpdateReading) {
        onUpdateReading(currentReadingId, validResponse, selectedMood || undefined);
      }
    } catch (err) {
      console.error('Error fetching tarot reading:', err);
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to reach Ankita Swami AI Reading endpoint right now. Please try again.'
      );
    } finally {
      setIsLoadingReading(false);
    }
  };

  const buildShareableReadingText = () => {
    if (!readingResponse) return '';
    const cardsLine = drawnCards
      .map((d) => `${d.positionTitle}: ${d.card.name}${d.isReversed ? ' (Reversed)' : ''}`)
      .join(' · ');
    const moodPart = selectedMood ? `Mood: ${selectedMood}\n` : '';
    const questionPart = question.trim() ? `Intention: "${question.trim()}"\n` : '';
    const blessingPart = readingResponse.ankitaBlessing
      ? `\n\nBlessing: "${readingResponse.ankitaBlessing}"`
      : '';

    return `Ankita Swami Tarot Reading — ${selectedSpread.name}\n${moodPart}${questionPart}Cards: ${cardsLine}\n\n${readingResponse.reading}${blessingPart}`;
  };

  const handleCopyReading = () => {
    if (!readingResponse) return;
    navigator.clipboard?.writeText(buildShareableReadingText()).catch(() => {});
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  const handleOpenShare = async () => {
    if (!currentReadingEntry) return;
    setIsShareOpen(true);

    if (!verifiedUserId) {
      const snapshotLink = buildReadingPermalink(currentReadingEntry, undefined);
      setPublishedShareUrl(snapshotLink);
      setShareUrlSourceLabel('Self-contained Public Link · Anyone with link can view');
      return;
    }

    const permalink = buildReadingPermalink(currentReadingEntry, verifiedUserId);
    setPublishedShareUrl(permalink);
    setIsPublishingShareUrl(true);
    setShareUrlSourceLabel('Publishing cloud permalink...');

    try {
      await publishSharedReading(verifiedUserId, currentReadingEntry);
      setPublishedShareUrl(permalink);
      setShareUrlSourceLabel('Public Cloud Permalink · Anyone with link can view');
    } catch {
      const snapshotFallback = buildReadingPermalink(currentReadingEntry, undefined);
      setPublishedShareUrl(snapshotFallback);
      setShareUrlSourceLabel('Self-contained Public Link · Anyone with link can view');
    } finally {
      setIsPublishingShareUrl(false);
    }
  };

  // Compute live spread pattern diagnostic strictly for Owner & Admin
  const spreadDiagnostics = useMemo(() => {
    if (!isStaff || drawnCards.length === 0) return null;
    const majorCount = drawnCards.filter((d) => d.card.arcana === 'major').length;
    const reversedCount = drawnCards.filter((d) => d.isReversed).length;
    const courtCount = drawnCards.filter(
      (d) => d.card.arcana === 'minor' && d.card.number >= 11
    ).length;

    const suitCounts = drawnCards.reduce<Record<string, number>>((acc, d) => {
      const key = d.card.suit || 'major';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    const minorNums = drawnCards
      .filter((d) => d.card.arcana === 'minor' && d.card.number <= 10)
      .map((d) => d.card.number);
    const hasRepeatedNumbers = new Set(minorNums).size < minorNums.length;

    const dominantSuitCount = Math.max(
      suitCounts.wands || 0,
      suitCounts.cups || 0,
      suitCounts.swords || 0,
      suitCounts.pentacles || 0
    );

    const matchedPatternIds = new Set<string>();
    if (majorCount >= 2 || (drawnCards.length === 1 && majorCount === 1)) {
      matchedPatternIds.add('pattern-major-cluster');
    }
    if (reversedCount > 0) {
      matchedPatternIds.add('pattern-reversal-mirror');
    }
    if (courtCount >= 1) {
      matchedPatternIds.add('pattern-court-triad');
    }
    if (dominantSuitCount >= 2 || selectedSpread.id === 'elemental') {
      matchedPatternIds.add('pattern-elemental-dominance');
    }
    if (hasRepeatedNumbers || minorNums.length >= 3) {
      matchedPatternIds.add('pattern-numerical-progression');
    }
    if (selectedSpread.id === 'three') {
      matchedPatternIds.add('pattern-three-card-momentum');
    }

    const matchedPatterns = readingPatterns.filter((p) => matchedPatternIds.has(p.id));
    const displayPatterns =
      matchedPatterns.length > 0 ? matchedPatterns.slice(0, 3) : readingPatterns.slice(0, 2);

    return { majorCount, reversedCount, suitCounts, displayPatterns };
  }, [isStaff, drawnCards, readingPatterns, selectedSpread.id]);

  const inspectedLore = inspectedCard ? cardLoreMap[inspectedCard.card.id] : undefined;

  return (
    <div className="max-w-6xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-12 text-stone-900 dark:text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono uppercase tracking-widest">
          <Compass className="w-3.5 h-3.5" />
          <span>Interactive Altar & AI Oracle</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-stone-900 dark:text-amber-100">
          Virtual Tarot Reading Room
        </h2>
        <p className="text-stone-700 dark:text-stone-300 text-sm font-light">
          Set an intention, select your spread, and shuffle the Ankita Swami Tarot Deck. Cards are dealt face-down so you can turn each card over in sequence.
        </p>
      </div>

      {/* Current Lunar Cycle & Practitioner Guidance */}
      <MoonPhaseDisplay onApplyLunarPrompt={(prompt) => setQuestion(prompt)} />

      {/* Ambient Sanctuary Soundscapes (Forest, Rain, Meditation Bowl, Night Sanctuary) */}
      <AmbientSoundscapeBar isNarrationPlaying={isNarrationPlaying} />

      {/* Step 1: Spread & Intention Config */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 shadow-lg dark:shadow-none space-y-6">
        <div className="space-y-3">
          <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300">
            1. Select Your Spread:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {SPREADS.map((s) => {
              const isSelected = selectedSpread.id === s.id;
              return (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => {
                    setSelectedSpread(s);
                    setDrawnCards([]);
                    setRevealedIndices([]);
                    setCurrentReadingId(null);
                    setSelectedTags([]);
                    setReadingResponse(null);
                    setErrorMessage(null);
                    setInspectedCard(null);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    isSelected
                      ? 'bg-amber-500/15 dark:bg-amber-500/10 border-amber-600 dark:border-amber-400 text-stone-900 dark:text-amber-100 shadow-lg'
                      : 'bg-[#f4efe4]/80 dark:bg-stone-950/60 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200 hover:bg-[#efe8d8] dark:hover:bg-stone-900'
                  }`}
                >
                  <span className="block font-serif text-sm font-medium text-stone-900 dark:text-amber-100">{s.name}</span>
                  <span className="block text-[11px] font-mono text-amber-700 dark:text-amber-400/80 mt-0.5">{s.cardCount} Card Spread</span>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 font-light mt-1.5 line-clamp-2">{s.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300">
            2. Choose Your Current State of Mind (Mood):
          </label>
          <div className="flex flex-wrap gap-2">
            {READING_MOODS.map((mood) => {
              const isSelected = selectedMood === mood;
              return (
                <button
                  type="button"
                  key={mood}
                  onClick={() => setSelectedMood(isSelected ? '' : mood)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-mono transition-colors border whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold shadow-sm'
                      : 'bg-[#f4efe4] dark:bg-stone-950/70 border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-amber-100 hover:bg-amber-100/70 dark:hover:bg-stone-900'
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300">
            3. Enter Your Intention or Question (Optional):
          </label>
          <input
            type="text"
            placeholder="e.g. What guidance do I need regarding my creative direction?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full px-5 py-3 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
          />
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setAllowReversals((prev) => !prev)}
            aria-pressed={allowReversals}
            className={`px-4 py-2.5 rounded-full border text-xs font-mono flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              allowReversals
                ? 'bg-[#f4efe4] dark:bg-stone-950 border-amber-700/40 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            <span>{allowReversals ? 'Reversals Enabled (Reversed Meanings)' : 'Upright Cards Only'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleQuickSfx}
            aria-pressed={cardSfxEnabled}
            title="Toggle tarot shuffle, card deal, and flip audio cues"
            className={`px-4 py-2.5 rounded-full border text-xs font-mono flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              cardSfxEnabled
                ? 'bg-[#f4efe4] dark:bg-stone-950 border-amber-700/40 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
            }`}
          >
            {cardSfxEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-stone-500" />
            )}
            <span>Shuffle & Card SFX: {cardSfxEnabled ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={handleStartDraw}
            disabled={isShuffling}
            className="px-8 py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 active:scale-95 transition-all flex items-center space-x-2 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isShuffling ? 'animate-spin' : ''}`} />
            <span>{isShuffling ? 'Shuffling 78 Cards...' : 'Shuffle & Deal Spread'}</span>
          </button>
        </div>
      </div>

      {/* Step 2: Drawn Spread Layout (Dealt Face-Down -> Interactive 3D Flip Reveal) */}
      {drawnCards.length > 0 && (
        <div className="space-y-8 animate-fadeIn">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-amber-800/15 dark:border-amber-500/15 pb-4">
            <div className="text-center sm:text-left space-y-1">
              <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
                Drawn Spread: {selectedSpread.name}
              </h3>
              <p className="text-xs font-mono text-amber-700 dark:text-amber-400">
                {allCardsRevealed
                  ? 'All cards revealed · Click any card to inspect details or view its unique card back'
                  : `Tap each face-down card to turn it over (${revealedIndices.length} of ${drawnCards.length} revealed)`}
              </p>
            </div>

            {!allCardsRevealed && (
              <button
                type="button"
                onClick={handleRevealAllCards}
                className="px-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-700/35 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Reveal All Cards</span>
              </button>
            )}
          </div>

          <div
            className={`grid gap-6 justify-center ${
              drawnCards.length === 1
                ? 'grid-cols-1 max-w-xs mx-auto'
                : drawnCards.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
            }`}
          >
            {drawnCards.map((drawn, index) => {
              const isRevealed = revealedIndices.includes(index);
              return (
                <div
                  key={drawn.card.id}
                  className="relative p-4 rounded-2xl bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 hover:border-amber-600 dark:hover:border-amber-400 flex flex-col items-center space-y-3 shadow-lg dark:shadow-xl transition-transform duration-200 hover:-translate-y-1"
                >
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase text-amber-900 dark:text-amber-300 bg-[#f4efe4] dark:bg-stone-950 px-2.5 py-1 rounded-full border border-amber-800/15 dark:border-amber-500/20 truncate">
                      {drawn.positionTitle}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleToggleCardFace(index)}
                      aria-label={
                        isRevealed
                          ? `Flip ${drawn.card.name} face down`
                          : `Flip ${drawn.card.name} face up`
                      }
                      title={isRevealed ? 'Flip card back' : 'Flip card face up'}
                      className="p-1.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-stone-800 shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!isRevealed) {
                        handleRevealCard(index);
                      } else {
                        setInspectedCard(drawn);
                        setIsInspectedFlipped(false);
                      }
                    }}
                    aria-label={
                      isRevealed
                        ? `Inspect ${drawn.positionTitle}: ${drawn.card.name}`
                        : `Turn over card for ${drawn.positionTitle}`
                    }
                    className="w-full flex flex-col items-center space-y-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-xl"
                  >
                    <div className="relative w-full aspect-[3/5] rounded-xl border-2 border-amber-600/75 dark:border-amber-400/80 shadow-2xl">
                      <TarotCardFlip
                        card={drawn.card}
                        isFaceDown={!isRevealed}
                        isReversed={drawn.isReversed}
                        selectedThemeId={selectedThemeId}
                        cardBackImage={cardBackImage}
                      />
                    </div>

                    {isRevealed ? (
                      <div className="text-center space-y-1 w-full">
                        <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono text-amber-700 dark:text-amber-400">
                          {drawn.isReversed ? (
                            <>
                              <Moon className="w-3 h-3" />
                              <span>Reversed</span>
                            </>
                          ) : (
                            <>
                              <Sun className="w-3 h-3" />
                              <span>Upright</span>
                            </>
                          )}
                        </div>
                        <h4 className="font-serif text-xs font-medium text-stone-900 dark:text-amber-100">
                          {drawn.card.name}
                        </h4>
                        <p className="text-[10px] text-stone-600 dark:text-stone-400 font-light line-clamp-2">
                          {drawn.isReversed ? drawn.card.reversedMeaning : drawn.card.uprightMeaning}
                        </p>
                      </div>
                    ) : (
                      <div className="text-center space-y-1 w-full py-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-800 dark:text-amber-300">
                          <Eye className="w-3 h-3" />
                          <span>Tap to Reveal Card</span>
                        </span>
                        <p className="text-[10px] text-stone-500 dark:text-stone-400 font-light line-clamp-2">
                          {drawn.positionDescription}
                        </p>
                      </div>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Owner & Admin Exclusive: Live Reading Pattern & Card Resemblance Analysis */}
          {isStaff && spreadDiagnostics ? (
            <div className="rounded-3xl bg-white/95 dark:bg-stone-900/85 border border-amber-800/20 dark:border-amber-500/35 p-6 sm:p-8 space-y-5 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-800/15 dark:border-amber-500/15 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {staffRole === 'owner' ? 'Website Owner (Ankita Swami)' : 'Admin (Jamal Ahmed)'} · Reading Pattern & Resemblance Scan
                    </span>
                  </div>
                  <h4 className="font-serif text-xl text-stone-900 dark:text-amber-100">
                    Spread Pattern Architecture & What Each Card Resembles
                  </h4>
                </div>
                <div className="text-xs font-mono text-amber-800 dark:text-amber-300">
                  Major Arcana: {spreadDiagnostics.majorCount}/{drawnCards.length} · Reversed: {spreadDiagnostics.reversedCount}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {drawnCards.map((drawn) => {
                  const lore = cardLoreMap[drawn.card.id];
                  return (
                    <div key={drawn.card.id} className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5">
                      <span className="font-mono text-amber-700 dark:text-amber-400 uppercase block">
                        {drawn.positionTitle} · {drawn.card.name} ({drawn.isReversed ? 'Reversed' : 'Upright'})
                      </span>
                      <p className="text-stone-800 dark:text-amber-100/90 font-light leading-relaxed">
                        {lore?.resembles || 'Resemblance notes loading...'}
                      </p>
                    </div>
                  );
                })}
              </div>

              {spreadDiagnostics.displayPatterns.length > 0 && (
                <div className="pt-2 space-y-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 block">
                    Matched Spread Reading Patterns
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {spreadDiagnostics.displayPatterns.map((pat) => (
                      <div key={pat.id} className="p-4 rounded-xl bg-amber-500/10 border border-amber-700/20 dark:border-amber-500/25 space-y-1">
                        <span className="font-serif text-sm text-amber-900 dark:text-amber-200 block">{pat.title}</span>
                        <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">{pat.patternMechanism}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-white/90 dark:bg-stone-900/60 border border-amber-800/15 dark:border-amber-500/20 text-xs text-stone-700 dark:text-stone-300 flex items-center gap-3">
              <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <p className="font-light">
                Master Reading Patterns, complete card lore, and what each card resembles are restricted exclusively to Website Owner <strong>Ankita Swami</strong> and Admin <strong>Jamal Ahmed</strong>.
              </p>
            </div>
          )}

          {/* AI Synthesis Request */}
          <div className="flex flex-col items-center justify-center space-y-4 pt-4">
            <button
              type="button"
              onClick={handleFetchAiReading}
              disabled={isLoadingReading}
              className="px-8 py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 active:scale-95 transition-all flex items-center space-x-2 disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${isLoadingReading ? 'animate-bounce' : ''}`} />
              <span>
                {isLoadingReading
                  ? 'Ankita Swami Reading Cards...'
                  : allCardsRevealed
                  ? 'Synthesize AI Reading'
                  : 'Reveal All & Synthesize Reading'}
              </span>
            </button>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono max-w-md text-center flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 3: AI Reading Output */}
      {readingResponse && (
        <ReadingEntranceAnimation
          animationKey={resultAnimationKey}
          containerRef={readingResultRef}
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-amber-800/15 dark:border-amber-500/20"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-amber-700 dark:text-amber-400 font-mono text-xs uppercase tracking-widest">
                <span>Intuitive Guidance</span>
                {selectedMood && (
                  <>
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                    <span>Mood: {selectedMood}</span>
                  </>
                )}
              </div>
              <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">Ankita Swami's Reading Synthesis</h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ReadingListenButton
                readingKey={`${currentReadingId ?? 'reading'}-${resultAnimationKey}`}
                spreadName={selectedSpread.name}
                readingResponse={readingResponse}
                onPlaybackStateChange={setIsNarrationPlaying}
              />

              <button
                type="button"
                onClick={handleCopyReading}
                className="px-3.5 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 text-xs font-mono hover:bg-amber-100 dark:hover:bg-stone-800 flex items-center space-x-1.5 whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedNotice ? 'Copied!' : 'Copy Reading'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleOpenShare()}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 text-xs font-mono font-semibold hover:brightness-110 flex items-center space-x-1.5 whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </motion.div>

          {(readingResponse.keyThemes || []).length > 0 && (
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap gap-2"
            >
              {readingResponse.keyThemes.map((theme, i) => (
                <span key={i} className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 font-mono text-xs">
                  ✦ {theme}
                </span>
              ))}
            </motion.div>
          )}

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="prose prose-amber dark:prose-invert max-w-none text-stone-800 dark:text-stone-200 font-light leading-relaxed text-sm whitespace-pre-line"
          >
            {readingResponse.reading}
          </motion.div>

          {readingResponse.ankitaBlessing && (
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.26, ease: [0.16, 1, 0.3, 1] }}
              className="p-5 rounded-2xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 space-y-2"
            >
              <h5 className="font-serif text-xs uppercase tracking-widest text-amber-800 dark:text-amber-300">Ankita Swami's Blessing:</h5>
              <p className="font-serif text-sm italic text-stone-900 dark:text-amber-100">"{readingResponse.ankitaBlessing}"</p>
            </motion.div>
          )}

          {currentReadingId && onUpdateReadingTags && (
            <ReadingTagsEditor
              tags={selectedTags}
              title="Tag This Reading for Your History"
              compact
              onChangeTags={(nextTags) => {
                setSelectedTags(nextTags);
                onUpdateReadingTags(currentReadingId, nextTags);
              }}
            />
          )}
        </ReadingEntranceAnimation>
      )}

      <ReadingSocialShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        readingEntry={currentReadingEntry}
        shareUrl={publishedShareUrl || fallbackShareUrl}
        isPublishingUrl={isPublishingShareUrl}
        urlSourceLabel={shareUrlSourceLabel}
      />

      {/* Drawn Card Inspector / Unique Card Back 3D Flip Modal */}
      {inspectedCard && (
        <div
          onClick={() => setInspectedCard(null)}
          className="fixed inset-0 z-50 bg-stone-900/65 dark:bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 shadow-2xl my-8 text-stone-900 dark:text-amber-50"
          >
            <button
              type="button"
              onClick={() => setInspectedCard(null)}
              aria-label="Close card inspector"
              className="absolute top-5 right-5 p-2 rounded-full bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-5 flex flex-col items-center space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    tarotSfxEngine.playCardFlipCue(isInspectedFlipped ? 'reveal' : 'hide');
                    setIsInspectedFlipped((prev) => !prev);
                  }}
                  aria-label={isInspectedFlipped ? 'View card front' : 'View unique card back'}
                  className="relative w-48 aspect-[3/5] rounded-2xl border-2 border-amber-600/80 dark:border-amber-400/80 shadow-2xl bg-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <TarotCardFlip
                    card={inspectedCard.card}
                    isFaceDown={isInspectedFlipped}
                    isReversed={inspectedCard.isReversed}
                    selectedThemeId={selectedThemeId}
                    cardBackImage={cardBackImage}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    tarotSfxEngine.playCardFlipCue(isInspectedFlipped ? 'reveal' : 'hide');
                    setIsInspectedFlipped((prev) => !prev);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/35 text-[11px] font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                  <span>{isInspectedFlipped ? 'View Card Front' : 'View Card Back'}</span>
                </button>
              </div>

              <div className="sm:col-span-7 space-y-4 text-left">
                <div className="space-y-1">
                  <span className="text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-wider block">
                    {inspectedCard.positionTitle} · {inspectedCard.isReversed ? 'Reversed' : 'Upright'}
                  </span>
                  <h3 className="font-serif text-2xl font-medium text-stone-900 dark:text-amber-100">{inspectedCard.card.name}</h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400 font-light">{inspectedCard.positionDescription}</p>
                </div>

                <div className="p-3.5 rounded-xl bg-white/95 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 space-y-1 text-xs">
                  <h5 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    {inspectedCard.isReversed ? (
                      <Moon className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    )}
                    <span>{inspectedCard.isReversed ? 'Reversed Meaning' : 'Upright Meaning'}</span>
                  </h5>
                  <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                    {inspectedCard.isReversed
                      ? inspectedCard.card.reversedMeaning
                      : inspectedCard.card.uprightMeaning}
                  </p>
                </div>

                {isStaff && inspectedLore ? (
                  <div className="space-y-3 text-xs pt-2 border-t border-amber-800/15 dark:border-amber-500/15">
                    <div>
                      <h5 className="font-mono text-amber-700 dark:text-amber-400 uppercase tracking-wider">What This Card Resembles</h5>
                      <p className="text-stone-800 dark:text-amber-100/90 font-light leading-relaxed">{inspectedLore.resembles}</p>
                    </div>
                    <div>
                      <h5 className="font-mono text-amber-700 dark:text-amber-400 uppercase tracking-wider">Symbolism</h5>
                      <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">{inspectedLore.symbolism}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 space-y-1">
                      <h5 className="font-serif text-amber-900 dark:text-amber-300 italic">Ankita Swami's Commentary</h5>
                      <p className="text-stone-800 dark:text-amber-100/90 font-light leading-relaxed">{inspectedLore.ankitaCommentary}</p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 text-xs text-stone-600 dark:text-stone-400 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                    <span>
                      Complete lore, reading patterns, and card resemblances are visible only to Ankita Swami and Jamal Ahmed.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Spiritual Guidance Disclaimer Note */}
      <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-900/60 border border-amber-800/15 dark:border-amber-500/15 text-[11px] text-stone-600 dark:text-stone-400 font-light flex items-center space-x-3">
        <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
        <p>
          <strong className="text-amber-900 dark:text-amber-300 font-medium">Disclaimer:</strong> Readings synthesized in this virtual room are generated for self-reflection and personal insight. They do not constitute professional legal, medical, or financial advice.
        </p>
      </div>
    </div>
  );
};
