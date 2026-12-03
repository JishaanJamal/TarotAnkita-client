import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Compass,
  Eye,
  Flame,
  Heart,
  Lock,
  Moon,
  RefreshCw,
  RotateCw,
  Scale,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { PrivilegedCardLore, StaffRoleType, TarotCard } from '../types';
import { TAROT_CARDS } from '../data/tarotCards';
import { TarotCardFlip } from './TarotCardFlip';
import {
  analyzeCardPair,
  getCardImageryAndSymbolism,
  resolveCardElement,
} from '../utils/cardComparison';

interface CardComparisonModalProps {
  cardA: TarotCard;
  cardB: TarotCard;
  cardBackImage: string;
  selectedThemeId: string;
  isStaff: boolean;
  staffRole: StaffRoleType | null;
  cardLoreMap: Record<string, PrivilegedCardLore>;
  favoriteCardIds?: string[];
  onToggleFavorite?: (cardId: string) => void;
  onSelectCardA: (card: TarotCard) => void;
  onSelectCardB: (card: TarotCard) => void;
  onSwapCards: () => void;
  onClose: () => void;
}

interface AiComparisonResult {
  coreDistinction: string;
  sharedBridge: string;
  orientationNuance: string;
  whenDrawnTogether: string;
}

const GROUPED_CARDS = [
  {
    label: 'Major Arcana',
    cards: TAROT_CARDS.filter((c) => c.arcana === 'major'),
  },
  {
    label: 'Suit of Wands (Fire)',
    cards: TAROT_CARDS.filter((c) => c.suit === 'wands'),
  },
  {
    label: 'Suit of Cups (Water)',
    cards: TAROT_CARDS.filter((c) => c.suit === 'cups'),
  },
  {
    label: 'Suit of Swords (Air)',
    cards: TAROT_CARDS.filter((c) => c.suit === 'swords'),
  },
  {
    label: 'Suit of Pentacles (Earth)',
    cards: TAROT_CARDS.filter((c) => c.suit === 'pentacles'),
  },
];

export const CardComparisonModal: React.FC<CardComparisonModalProps> = ({
  cardA,
  cardB,
  cardBackImage,
  selectedThemeId,
  isStaff,
  staffRole,
  cardLoreMap,
  favoriteCardIds = [],
  onToggleFavorite,
  onSelectCardA,
  onSelectCardB,
  onSwapCards,
  onClose,
}) => {
  const [reversedA, setReversedA] = useState(false);
  const [reversedB, setReversedB] = useState(false);
  const [flippedBackA, setFlippedBackA] = useState(false);
  const [flippedBackB, setFlippedBackB] = useState(false);
  const [isLargeArtwork, setIsLargeArtwork] = useState(false);

  const [isSynthesizingAi, setIsSynthesizingAi] = useState(false);
  const [aiComparison, setAiComparison] = useState<AiComparisonResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const favoriteSet = useMemo(() => new Set(favoriteCardIds), [favoriteCardIds]);
  const favoriteCards = useMemo(
    () =>
      favoriteCardIds
        .map((id) => TAROT_CARDS.find((c) => c.id === id))
        .filter((c): c is TarotCard => Boolean(c)),
    [favoriteCardIds]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Reset stale AI output when pair or orientations change
  useEffect(() => {
    setAiComparison(null);
    setAiError(null);
  }, [cardA.id, cardB.id, reversedA, reversedB]);

  const analysis = useMemo(() => analyzeCardPair(cardA, cardB), [cardA, cardB]);

  const loreA = cardLoreMap[cardA.id];
  const loreB = cardLoreMap[cardB.id];

  const handleSynthesizeAiComparison = async () => {
    setIsSynthesizingAi(true);
    setAiError(null);

    try {
      const res = await fetch('/api/compare-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cardA: {
            id: cardA.id,
            name: cardA.name,
            orientation: reversedA ? 'Reversed' : 'Upright',
            arcana: cardA.arcana,
            suit: cardA.suit,
            element: resolveCardElement(cardA),
            keywords: cardA.keywords,
            uprightMeaning: cardA.uprightMeaning,
            reversedMeaning: cardA.reversedMeaning,
          },
          cardB: {
            id: cardB.id,
            name: cardB.name,
            orientation: reversedB ? 'Reversed' : 'Upright',
            arcana: cardB.arcana,
            suit: cardB.suit,
            element: resolveCardElement(cardB),
            keywords: cardB.keywords,
            uprightMeaning: cardB.uprightMeaning,
            reversedMeaning: cardB.reversedMeaning,
          },
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<AiComparisonResult> & {
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Comparison service returned HTTP ${res.status}.`);
      }

      if (!data.coreDistinction) {
        throw new Error('Received an incomplete comparison synthesis.');
      }

      setAiComparison({
        coreDistinction: data.coreDistinction,
        sharedBridge: data.sharedBridge || '',
        orientationNuance: data.orientationNuance || '',
        whenDrawnTogether: data.whenDrawnTogether || '',
      });
    } catch (err) {
      setAiError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to synthesize AI card comparison right now.'
      );
    } finally {
      setIsSynthesizingAi(false);
    }
  };

  const renderCardColumn = (
    slotLabel: string,
    card: TarotCard,
    otherCardId: string,
    isReversed: boolean,
    setIsReversed: React.Dispatch<React.SetStateAction<boolean>>,
    isFlippedBack: boolean,
    setIsFlippedBack: React.Dispatch<React.SetStateAction<boolean>>,
    onChangeCard: (next: TarotCard) => void,
    lore?: PrivilegedCardLore
  ) => {
    const sharedSet = new Set(analysis.sharedKeywords.map((k) => k.toLowerCase()));
    const element = resolveCardElement(card);
    const visualProfile = getCardImageryAndSymbolism(card);
    const isFav = favoriteSet.has(card.id);

    return (
      <div className="rounded-2xl bg-white/95 dark:bg-stone-950/85 border border-amber-800/15 dark:border-amber-500/25 p-5 space-y-5 flex flex-col">
        {/* Slot Header + Quick Switcher */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 font-semibold">
                {slotLabel}
              </span>
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(card.id)}
                  aria-pressed={isFav}
                  aria-label={isFav ? `Remove ${card.name} from favorites` : `Save ${card.name} to favorites`}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono inline-flex items-center gap-1 border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isFav
                      ? 'bg-rose-500/15 border-rose-600/35 text-rose-700 dark:text-rose-300'
                      : 'bg-[#f4efe4] dark:bg-stone-900 border-amber-800/15 dark:border-amber-500/20 text-stone-600 dark:text-stone-400 hover:text-rose-700 dark:hover:text-rose-300'
                  }`}
                >
                  <Heart className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`} />
                  <span>{isFav ? 'Favorited' : 'Favorite'}</span>
                </button>
              )}
            </div>
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
              {card.arcana === 'major'
                ? `Major · #${card.number}`
                : `${card.suit ? card.suit.charAt(0).toUpperCase() + card.suit.slice(1) : 'Minor'} · #${card.number}`}{' '}
              · {element}
            </span>
          </div>

          <select
            value={card.id}
            onChange={(e) => {
              const found = TAROT_CARDS.find((c) => c.id === e.target.value);
              if (found) onChangeCard(found);
            }}
            aria-label={`Select ${slotLabel}`}
            className="w-full px-3 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 font-serif text-base text-stone-900 dark:text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {favoriteCards.length > 0 && (
              <optgroup label="Favorite Cards">
                {favoriteCards.map((candidate) => (
                  <option
                    key={`fav-${candidate.id}`}
                    value={candidate.id}
                    disabled={candidate.id === otherCardId}
                  >
                    ★ {candidate.name}
                    {candidate.id === otherCardId ? ' (Selected in other slot)' : ''}
                  </option>
                ))}
              </optgroup>
            )}
            {GROUPED_CARDS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.cards.map((candidate) => (
                  <option
                    key={candidate.id}
                    value={candidate.id}
                    disabled={candidate.id === otherCardId}
                  >
                    {candidate.name}
                    {candidate.id === otherCardId ? ' (Selected in other slot)' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Visual Card + Controls */}
        <div
          className={`flex gap-4 ${
            isLargeArtwork
              ? 'flex-col items-center text-center sm:text-left'
              : 'flex-col sm:flex-row items-center sm:items-start'
          }`}
        >
          <div className="flex flex-col items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsFlippedBack((prev) => !prev)}
              aria-label={
                isFlippedBack
                  ? `Flip ${card.name} to front`
                  : `Flip ${card.name} to back`
              }
              className={`relative aspect-[3/5] rounded-xl border border-amber-600/70 dark:border-amber-400/70 shadow-lg bg-stone-950 cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isLargeArtwork ? 'w-48 sm:w-56' : 'w-32 sm:w-36'
              }`}
            >
              <TarotCardFlip
                card={card}
                isFaceDown={isFlippedBack}
                isReversed={isReversed}
                selectedThemeId={selectedThemeId}
                cardBackImage={cardBackImage}
              />
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsFlippedBack(false);
                  setIsReversed((prev) => !prev);
                }}
                aria-pressed={isReversed}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isReversed
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                    : 'bg-[#f4efe4] dark:bg-stone-900 border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800'
                }`}
              >
                <RotateCw className="w-3 h-3" />
                <span>{isReversed ? 'Reversed' : 'Upright'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsFlippedBack((prev) => !prev)}
                title={isFlippedBack ? 'Show card face' : 'Show card back'}
                aria-label={isFlippedBack ? `Show ${card.name} face` : `Show ${card.name} back`}
                className="p-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-3 w-full">
            <div>
              <h3 className="font-serif text-xl font-medium text-stone-900 dark:text-amber-100">
                {card.name}
              </h3>
              <p className="text-xs font-mono text-stone-600 dark:text-stone-400 mt-0.5">
                Active Focus:{' '}
                <span className="text-amber-800 dark:text-amber-300 font-semibold">
                  {isReversed ? 'Reversed (Shadow / Internal)' : 'Upright (Direct / Expressed)'}
                </span>
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 block">
                Archetypal Keywords
              </span>
              <div className="flex flex-wrap gap-1.5">
                {card.keywords.map((kw) => {
                  const isShared = sharedSet.has(kw.toLowerCase());
                  return (
                    <span
                      key={kw}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono border ${
                        isShared
                          ? 'bg-amber-500/15 dark:bg-amber-500/20 border-amber-700/40 dark:border-amber-400/50 text-amber-900 dark:text-amber-200 font-semibold'
                          : 'bg-[#f4efe4] dark:bg-stone-900 border-amber-800/15 dark:border-amber-500/15 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {kw}
                      {isShared ? ' (Shared)' : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Side-by-Side Imagery & Symbolism */}
        <div className="space-y-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#f4efe4]/80 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5">
            <h4 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>Imagery · {visualProfile.visualMotifTitle}</span>
            </h4>
            <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">
              {visualProfile.imageryDescription}
            </p>
            <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
              Palette: {visualProfile.paletteNote}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#f4efe4]/80 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5">
            <h4 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>Symbolism · {visualProfile.numerologyArchetype}</span>
            </h4>
            <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">
              {visualProfile.symbolismDescription}
            </p>
          </div>
        </div>

        {/* Upright & Reversed Meanings */}
        <div className="space-y-3 text-xs flex-1">
          <div
            className={`p-3.5 rounded-xl border space-y-1 transition-all ${
              !isReversed
                ? 'bg-[#faf7f0] dark:bg-stone-900 border-amber-600/55 dark:border-amber-400/55 shadow-sm'
                : 'bg-[#f4efe4]/50 dark:bg-stone-900/40 border-amber-800/15 dark:border-amber-500/15 opacity-75'
            }`}
          >
            <h4 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Upright Meaning {!isReversed ? '· Active' : ''}</span>
            </h4>
            <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">
              {card.uprightMeaning}
            </p>
          </div>

          <div
            className={`p-3.5 rounded-xl border space-y-1 transition-all ${
              isReversed
                ? 'bg-[#faf7f0] dark:bg-stone-900 border-purple-600/55 dark:border-purple-400/60 shadow-sm'
                : 'bg-[#f4efe4]/50 dark:bg-stone-900/40 border-amber-800/15 dark:border-amber-500/15 opacity-75'
            }`}
          >
            <h4 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span>Reversed Meaning {isReversed ? '· Active' : ''}</span>
            </h4>
            <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">
              {card.reversedMeaning}
            </p>
          </div>

          {/* Staff-Only Lore Comparison */}
          {isStaff && lore && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  Exclusive Lore ({staffRole === 'owner' ? 'Ankita Swami' : 'Admin'})
                </span>
              </div>
              <p className="text-stone-800 dark:text-amber-100/90 font-light leading-relaxed">
                <strong>Symbolism:</strong> {lore.symbolism}
              </p>
              <p className="text-stone-800 dark:text-amber-100/90 font-light leading-relaxed">
                {lore.ankitaCommentary}
              </p>
              <p className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
                Resembles: {lore.resembles}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Compare ${cardA.name} and ${cardB.name}`}
      className="fixed inset-0 z-50 bg-stone-900/70 dark:bg-stone-950/90 backdrop-blur-md flex items-start justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-6xl rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-5 sm:p-8 space-y-6 shadow-2xl my-6 text-stone-900 dark:text-amber-50"
      >
        {/* Top Modal Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-10">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
              <Scale className="w-3.5 h-3.5" />
              <span>Side-by-Side Card Comparison</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-stone-900 dark:text-amber-100">
              {cardA.name} <span className="text-amber-700 dark:text-amber-400 italic font-normal">vs.</span> {cardB.name}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsLargeArtwork((prev) => !prev)}
              aria-pressed={isLargeArtwork}
              className={`px-3.5 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isLargeArtwork
                  ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                  : 'bg-white dark:bg-stone-950 border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isLargeArtwork ? 'Compact Imagery' : 'Zoom Imagery'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const prevA = reversedA;
                const prevBackA = flippedBackA;
                setReversedA(reversedB);
                setReversedB(prevA);
                setFlippedBackA(flippedBackB);
                setFlippedBackB(prevBackA);
                onSwapCards();
              }}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Swap Sides</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close card comparison"
          className="absolute top-5 right-5 p-2 rounded-full bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Side-by-Side Card Columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {renderCardColumn(
            'Card A',
            cardA,
            cardB.id,
            reversedA,
            setReversedA,
            flippedBackA,
            setFlippedBackA,
            onSelectCardA,
            loreA
          )}
          {renderCardColumn(
            'Card B',
            cardB,
            cardA.id,
            reversedB,
            setReversedB,
            flippedBackB,
            setFlippedBackB,
            onSelectCardB,
            loreB
          )}
        </div>

        {/* Deterministic Nuanced Differences & Resonance Matrix */}
        <section
          aria-label="Nuanced differences and archetypal comparison"
          className="rounded-2xl bg-white/95 dark:bg-stone-950/85 border border-amber-800/20 dark:border-amber-500/30 p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-800/10 dark:border-amber-500/15 pb-4">
            <div className="space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                Nuance & Contrast Matrix
              </span>
              <p className="text-sm text-stone-800 dark:text-amber-100/95 font-light leading-relaxed">
                {analysis.nuanceSummary}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleSynthesizeAiComparison()}
              disabled={isSynthesizingAi}
              className="px-4 py-2.5 rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono font-semibold text-xs hover:brightness-110 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {isSynthesizingAi ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Synthesizing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI Nuance Synthesis</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#f4efe4]/70 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5">
              <div className="flex items-center gap-1.5 font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 font-semibold">
                <Compass className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>{analysis.arcanaDynamicTitle}</span>
              </div>
              <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                {analysis.arcanaDynamicDetail}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#f4efe4]/70 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5">
              <div className="flex items-center gap-1.5 font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 font-semibold">
                <Flame className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>{analysis.elementalDynamicTitle}</span>
              </div>
              <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                {analysis.elementalDynamicDetail}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#f4efe4]/70 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5">
              <div className="flex items-center gap-1.5 font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 font-semibold">
                <Scale className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>{analysis.numerologyTitle}</span>
              </div>
              <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                {analysis.numerologyDetail}
              </p>
            </div>
          </div>

          {!isStaff && (
            <p className="text-[11px] font-mono text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                Comparing public meanings and correspondences. Exclusive deck lore remains restricted to Owner & Admin.
              </span>
            </p>
          )}

          {aiError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/75 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}

          {aiComparison && (
            <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 dark:bg-stone-900 border border-amber-700/25 dark:border-amber-500/35 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-amber-800/15 dark:border-amber-500/20 pb-2.5">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-amber-900 dark:text-amber-300 font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Ankita Swami AI Pair Synthesis</span>
                </div>
                <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
                  {cardA.name} ({reversedA ? 'Reversed' : 'Upright'}) vs. {cardB.name} (
                  {reversedB ? 'Reversed' : 'Upright'})
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <h4 className="font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Core Nuanced Distinction
                  </h4>
                  <p className="text-stone-800 dark:text-stone-200 font-light leading-relaxed">
                    {aiComparison.coreDistinction}
                  </p>
                </div>

                <div className="space-y-1">
                  <h4 className="font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Where They Mirror Each Other
                  </h4>
                  <p className="text-stone-800 dark:text-stone-200 font-light leading-relaxed">
                    {aiComparison.sharedBridge}
                  </p>
                </div>

                <div className="space-y-1">
                  <h4 className="font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Orientation Nuance
                  </h4>
                  <p className="text-stone-800 dark:text-stone-200 font-light leading-relaxed">
                    {aiComparison.orientationNuance}
                  </p>
                </div>

                <div className="space-y-1">
                  <h4 className="font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    When Both Appear Together
                  </h4>
                  <p className="text-stone-800 dark:text-stone-200 font-light leading-relaxed">
                    {aiComparison.whenDrawnTogether}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
