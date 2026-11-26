import React, { useState, useEffect, useRef } from 'react';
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
import { TarotCardArtwork } from './TarotCardArtwork';
import { TarotCardBack } from './TarotCardBack';
import { ShareModal } from './ShareModal';
import { buildReadingPermalink } from '../utils/readingPermalink';
import { publishSharedReading } from '../utils/firestoreService';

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
}) => {
  const [selectedSpread, setSelectedSpread] = useState<SpreadConfig>(SPREADS[1]); // Default to 3-Card
  const [selectedMood, setSelectedMood] = useState<string>('Seeking Clarity');
  const [question, setQuestion] = useState<string>('');
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([]);
  const [currentReadingId, setCurrentReadingId] = useState<string | null>(null);
  const [isShuffling, setIsShuffling] = useState<boolean>(false);
  const [isLoadingReading, setIsLoadingReading] = useState<boolean>(false);
  const [readingResponse, setReadingResponse] = useState<ReadingResponse | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [inspectedCard, setInspectedCard] = useState<DrawnCard | null>(null);
  const [isInspectedFlipped, setIsInspectedFlipped] = useState<boolean>(false);

  const shuffleTimerRef = useRef<number | null>(null);
  const isStaff = staffRole === 'owner' || staffRole === 'admin';
  const verifiedUserId = user?.isLoggedIn && user?.emailVerified ? user.id : undefined;

  const currentReadingEntry: ReadingHistoryEntry | null =
    currentReadingId && drawnCards.length > 0
      ? {
          id: currentReadingId,
          timestamp: new Date().toISOString(),
          spreadType: selectedSpread.id,
          spreadName: selectedSpread.name,
          mood: selectedMood || undefined,
          question: question.trim() || undefined,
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
        }
      : null;
  const currentShareUrl = currentReadingEntry
    ? buildReadingPermalink(currentReadingEntry, verifiedUserId)
    : undefined;

  useEffect(() => {
    return () => {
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

  // Handle deck shuffle and unbiased Fisher-Yates random draw
  const handleStartDraw = () => {
    if (shuffleTimerRef.current !== null) {
      window.clearTimeout(shuffleTimerRef.current);
    }

    setIsShuffling(true);
    setReadingResponse(null);
    setDrawnCards([]);
    setErrorMessage(null);
    setInspectedCard(null);

    shuffleTimerRef.current = window.setTimeout(() => {
      const shuffled = [...TAROT_CARDS];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      const drawn: DrawnCard[] = [];

      for (let i = 0; i < selectedSpread.cardCount; i++) {
        const card = shuffled[i];
        const isReversed = Math.random() < 0.25;
        const pos = selectedSpread.positions[i];

        drawn.push({
          card,
          isReversed,
          positionTitle: pos.title,
          positionDescription: pos.description,
        });
      }

      setDrawnCards(drawn);
      setIsShuffling(false);

      const newReadingId = `rd_${Date.now()}`;
      setCurrentReadingId(newReadingId);
      if (onSaveReading) {
        onSaveReading({
          id: newReadingId,
          timestamp: new Date().toISOString(),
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
    }, 1200);
  };

  // Request AI Reading from backend Express server calling Gemini
  const handleFetchAiReading = async () => {
    if (drawnCards.length === 0) return;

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

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data: ReadingResponse = await res.json();
      setReadingResponse(data);
      if (currentReadingId && onUpdateReading) {
        onUpdateReading(currentReadingId, data, selectedMood || undefined);
      }
    } catch (err) {
      console.error('Error fetching tarot reading:', err);
      setErrorMessage(
        'Unable to connect to Ankita Swami AI Reading endpoint. Please verify server connection and GEMINI_API_KEY setting.'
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

  // Compute live spread pattern diagnostic strictly for Owner & Admin
  const spreadDiagnostics = (() => {
    if (!isStaff || drawnCards.length === 0) return null;
    const majorCount = drawnCards.filter((d) => d.card.arcana === 'major').length;
    const reversedCount = drawnCards.filter((d) => d.isReversed).length;
    const suitCounts = drawnCards.reduce<Record<string, number>>((acc, d) => {
      const key = d.card.suit || 'major';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    return { majorCount, reversedCount, suitCounts };
  })();

  const inspectedLore = inspectedCard ? cardLoreMap[inspectedCard.card.id] : undefined;

  return (
    <div className="max-w-6xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-12 text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono uppercase tracking-widest">
          <Compass className="w-3.5 h-3.5" />
          <span>Interactive Altar & AI Oracle</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-amber-100">
          Virtual Tarot Reading Room
        </h2>
        <p className="text-stone-300 text-sm font-light">
          Set an intention, select your spread, and shuffle the Ankita Swami Tarot Deck. Receive a personalized reading synthesized by Ankita's AI voice.
        </p>
      </div>

      {/* Step 1: Spread & Intention Config */}
      <div className="p-6 sm:p-8 rounded-3xl bg-stone-900/80 border border-amber-500/20 space-y-6">
        <div className="space-y-3">
          <label className="block text-xs uppercase font-mono tracking-widest text-amber-300">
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
                    setReadingResponse(null);
                    setErrorMessage(null);
                    setInspectedCard(null);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-400 text-amber-100 shadow-lg'
                      : 'bg-stone-950/60 border-amber-500/20 text-stone-400 hover:text-amber-200 hover:bg-stone-900'
                  }`}
                >
                  <span className="block font-serif text-sm font-medium text-amber-100">{s.name}</span>
                  <span className="block text-[11px] font-mono text-amber-400/80 mt-0.5">{s.cardCount} Card Spread</span>
                  <p className="text-[11px] text-stone-400 font-light mt-1.5 line-clamp-2">{s.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="block text-xs uppercase font-mono tracking-widest text-amber-300">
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
                      : 'bg-stone-950/70 border-amber-500/20 text-stone-300 hover:text-amber-100 hover:bg-stone-900'
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs uppercase font-mono tracking-widest text-amber-300">
            3. Enter Your Intention or Question (Optional):
          </label>
          <input
            type="text"
            placeholder="e.g. What guidance do I need regarding my creative direction?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full px-5 py-3 rounded-full bg-stone-950 border border-amber-500/30 text-xs text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={handleStartDraw}
            disabled={isShuffling}
            className="px-8 py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 active:scale-95 transition-all flex items-center space-x-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isShuffling ? 'animate-spin' : ''}`} />
            <span>{isShuffling ? 'Shuffling Deck...' : 'Shuffle & Draw Cards'}</span>
          </button>
        </div>
      </div>

      {/* Step 2: Drawn Spread Layout */}
      {drawnCards.length > 0 && (
        <div className="space-y-8 animate-fadeIn">
          <div className="text-center space-y-1">
            <h3 className="font-serif text-2xl font-normal text-amber-100">Drawn Spread: {selectedSpread.name}</h3>
            <p className="text-xs font-mono text-amber-400">Click any card to inspect details or view its unique card back</p>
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
            {drawnCards.map((drawn, index) => (
              <button
                type="button"
                key={index}
                onClick={() => {
                  setInspectedCard(drawn);
                  setIsInspectedFlipped(false);
                }}
                className="p-4 rounded-2xl bg-stone-900 border border-amber-500/30 hover:border-amber-400 flex flex-col items-center space-y-3 shadow-xl text-left transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <span className="text-[10px] font-mono uppercase text-amber-300 bg-stone-950 px-2.5 py-1 rounded-full border border-amber-500/20 text-center">
                  {drawn.positionTitle}
                </span>

                <div className="relative w-full aspect-[3/5] rounded-xl overflow-hidden border-2 border-amber-400/80 shadow-2xl group">
                  <TarotCardArtwork
                    src={drawn.card.image}
                    alt={drawn.card.name}
                    cardName={drawn.card.name}
                    arcana={drawn.card.arcana}
                    suit={drawn.card.suit}
                    element={drawn.card.element}
                    isReversed={drawn.isReversed}
                    className="transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-transparent to-transparent" />

                  {drawn.isReversed && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-rose-950/90 text-rose-200 text-[10px] font-mono border border-rose-500/30">
                      Reversed
                    </span>
                  )}
                </div>

                <div className="text-center space-y-0.5 w-full">
                  <h4 className="font-serif text-xs font-medium text-amber-100">{drawn.card.name}</h4>
                  <p className="text-[10px] text-stone-400 font-light line-clamp-2">
                    {drawn.isReversed ? drawn.card.reversedMeaning : drawn.card.uprightMeaning}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {/* Owner & Admin Exclusive: Live Reading Pattern & Card Resemblance Analysis */}
          {isStaff && spreadDiagnostics ? (
            <div className="rounded-3xl bg-stone-900/85 border border-amber-500/35 p-6 sm:p-8 space-y-5 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/15 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-emerald-400 uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {staffRole === 'owner' ? 'Website Owner (Ankita Swami)' : 'Admin (Jamal Ahmed)'} · Reading Pattern & Resemblance Scan
                    </span>
                  </div>
                  <h4 className="font-serif text-xl text-amber-100">
                    Spread Pattern Architecture & What Each Card Resembles
                  </h4>
                </div>
                <div className="text-xs font-mono text-amber-300">
                  Major Arcana: {spreadDiagnostics.majorCount}/{drawnCards.length} · Reversed: {spreadDiagnostics.reversedCount}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {drawnCards.map((drawn, i) => {
                  const lore = cardLoreMap[drawn.card.id];
                  return (
                    <div key={i} className="p-4 rounded-2xl bg-stone-950/80 border border-amber-500/20 space-y-1.5">
                      <span className="font-mono text-amber-400 uppercase block">
                        {drawn.positionTitle} · {drawn.card.name}
                      </span>
                      <p className="text-amber-100/90 font-light leading-relaxed">
                        {lore?.resembles || 'Resemblance notes loading...'}
                      </p>
                    </div>
                  );
                })}
              </div>

              {readingPatterns.length > 0 && (
                <div className="pt-2 space-y-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-amber-300 block">
                    Applicable Reading Patterns
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {readingPatterns.slice(0, 2).map((pat) => (
                      <div key={pat.id} className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1">
                        <span className="font-serif text-sm text-amber-200 block">{pat.title}</span>
                        <p className="text-stone-300 font-light leading-relaxed">{pat.patternMechanism}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-stone-900/60 border border-amber-500/20 text-xs text-stone-300 flex items-center gap-3">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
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
              <span>{isLoadingReading ? 'Ankita Swami Reading Cards...' : 'Synthesize AI Reading'}</span>
            </button>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/30 text-rose-200 text-xs font-mono max-w-md text-center flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 3: AI Reading Output */}
      {readingResponse && (
        <div className="p-8 sm:p-12 rounded-3xl bg-stone-900 border border-amber-500/40 space-y-8 shadow-2xl animate-fadeIn relative">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-amber-500/20">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-amber-400 font-mono text-xs uppercase tracking-widest">
                <span>Intuitive Guidance</span>
                {selectedMood && (
                  <>
                    <span aria-hidden="true" className="text-stone-600">·</span>
                    <span>Mood: {selectedMood}</span>
                  </>
                )}
              </div>
              <h3 className="font-serif text-2xl font-normal text-amber-100">Ankita Swami's Reading Synthesis</h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyReading}
                className="px-3.5 py-2 rounded-full bg-stone-950 border border-amber-500/30 text-amber-300 text-xs font-mono hover:bg-stone-800 flex items-center space-x-1.5 whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedNotice ? 'Copied!' : 'Copy Reading'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (verifiedUserId && currentReadingEntry) {
                    void publishSharedReading(verifiedUserId, currentReadingEntry).catch(() => {});
                  }
                  setIsShareOpen(true);
                }}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 text-xs font-mono font-semibold hover:brightness-110 flex items-center space-x-1.5 whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Insight</span>
              </button>
            </div>
          </div>

          {(readingResponse.keyThemes || []).length > 0 && (
            <div className="flex flex-wrap gap-2">
              {readingResponse.keyThemes.map((theme, i) => (
                <span key={i} className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono text-xs">
                  ✦ {theme}
                </span>
              ))}
            </div>
          )}

          <div className="prose prose-invert prose-amber max-w-none text-stone-200 font-light leading-relaxed text-sm whitespace-pre-line">
            {readingResponse.reading}
          </div>

          {readingResponse.ankitaBlessing && (
            <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
              <h5 className="font-serif text-xs uppercase tracking-widest text-amber-300">Ankita Swami's Blessing:</h5>
              <p className="font-serif text-sm italic text-amber-100">"{readingResponse.ankitaBlessing}"</p>
            </div>
          )}
        </div>
      )}

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        title={`Tarot Reading · ${selectedSpread.name}`}
        shareText={buildShareableReadingText()}
        shareUrl={currentShareUrl}
      />

      {/* Drawn Card Inspector / Unique Card Back Flip Modal */}
      {inspectedCard && (
        <div
          onClick={() => setInspectedCard(null)}
          className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl rounded-3xl bg-stone-900 border border-amber-500/40 p-6 sm:p-8 shadow-2xl my-8"
          >
            <button
              type="button"
              onClick={() => setInspectedCard(null)}
              aria-label="Close card inspector"
              className="absolute top-5 right-5 p-2 rounded-full bg-stone-950 text-stone-400 hover:text-amber-200 border border-amber-500/20"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-5 flex flex-col items-center space-y-3">
                <button
                  type="button"
                  onClick={() => setIsInspectedFlipped((prev) => !prev)}
                  className="relative w-48 aspect-[3/5] rounded-2xl overflow-hidden border-2 border-amber-400/80 shadow-2xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {isInspectedFlipped ? (
                    <TarotCardBack
                      card={inspectedCard.card}
                      themeId={selectedThemeId}
                      themeTextureImage={cardBackImage}
                    />
                  ) : (
                    <TarotCardArtwork
                      src={inspectedCard.card.image}
                      alt={inspectedCard.card.name}
                      cardName={inspectedCard.card.name}
                      arcana={inspectedCard.card.arcana}
                      suit={inspectedCard.card.suit}
                      element={inspectedCard.card.element}
                      isReversed={inspectedCard.isReversed}
                    />
                  )}
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-stone-950/90 border border-amber-500/30 text-[10px] font-mono text-amber-300 flex items-center justify-center gap-1.5">
                    <RefreshCw className="w-3 h-3 text-amber-400" />
                    <span>{isInspectedFlipped ? 'View Card Front' : 'View Card Back'}</span>
                  </div>
                </button>
              </div>

              <div className="sm:col-span-7 space-y-4 text-left">
                <div className="space-y-1">
                  <span className="text-xs font-mono text-amber-400 uppercase tracking-wider block">
                    {inspectedCard.positionTitle} · {inspectedCard.isReversed ? 'Reversed' : 'Upright'}
                  </span>
                  <h3 className="font-serif text-2xl font-medium text-amber-100">{inspectedCard.card.name}</h3>
                  <p className="text-xs text-stone-400 font-light">{inspectedCard.positionDescription}</p>
                </div>

                <div className="p-3.5 rounded-xl bg-stone-950/80 border border-amber-500/20 space-y-1 text-xs">
                  <h5 className="font-mono text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    {inspectedCard.isReversed ? (
                      <Moon className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>{inspectedCard.isReversed ? 'Reversed Meaning' : 'Upright Meaning'}</span>
                  </h5>
                  <p className="text-stone-300 font-light leading-relaxed">
                    {inspectedCard.isReversed
                      ? inspectedCard.card.reversedMeaning
                      : inspectedCard.card.uprightMeaning}
                  </p>
                </div>

                {isStaff && inspectedLore ? (
                  <div className="space-y-3 text-xs pt-2 border-t border-amber-500/15">
                    <div>
                      <h5 className="font-mono text-amber-400 uppercase tracking-wider">What This Card Resembles</h5>
                      <p className="text-amber-100/90 font-light leading-relaxed">{inspectedLore.resembles}</p>
                    </div>
                    <div>
                      <h5 className="font-mono text-amber-400 uppercase tracking-wider">Symbolism</h5>
                      <p className="text-stone-300 font-light leading-relaxed">{inspectedLore.symbolism}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                      <h5 className="font-serif text-amber-300 italic">Ankita Swami's Commentary</h5>
                      <p className="text-amber-100/90 font-light leading-relaxed">{inspectedLore.ankitaCommentary}</p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-stone-950/80 border border-amber-500/20 text-xs text-stone-400 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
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
      <div className="p-4 rounded-2xl bg-stone-900/60 border border-amber-500/15 text-[11px] text-stone-400 font-light flex items-center space-x-3">
        <Info className="w-4 h-4 text-amber-400 shrink-0" />
        <p>
          <strong className="text-amber-300 font-medium">Disclaimer:</strong> Readings synthesized in this virtual room are generated for self-reflection and personal insight. They do not constitute professional legal, medical, or financial advice.
        </p>
      </div>
    </div>
  );
};
