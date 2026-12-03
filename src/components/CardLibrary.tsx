import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  X,
  RefreshCw,
  BookOpen,
  Sun,
  Moon,
  Globe,
  ExternalLink,
  Lock,
  AlertCircle,
  ShieldCheck,
  Layers,
  RotateCw,
  Scale,
  ArrowLeftRight,
  Check,
  Plus,
} from 'lucide-react';
import { TAROT_CARDS } from '../data/tarotCards';
import {
  TarotCard,
  User,
  SearchCitation,
  StaffRoleType,
  PrivilegedCardLore,
} from '../types';
import { TarotCardArtwork } from './TarotCardArtwork';
import { TarotCardFlip } from './TarotCardFlip';
import { CardComparisonModal } from './CardComparisonModal';
import { SUGGESTED_COMPARE_PAIRS } from '../utils/cardComparison';
import { isSafeExternalUrl } from '../utils/tarotStorage';

interface CardLibraryProps {
  cardBackImage: string;
  selectedThemeId: string;
  user: User | null;
  staffRole: StaffRoleType | null;
  cardLoreMap: Record<string, PrivilegedCardLore>;
  onRequireLogin: (reason: string) => void;
}

export const CardLibrary: React.FC<CardLibraryProps> = ({
  cardBackImage,
  selectedThemeId,
  user,
  staffRole,
  cardLoreMap,
  onRequireLogin,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showAllBacks, setShowAllBacks] = useState<boolean>(false);
  const [flippedCardIds, setFlippedCardIds] = useState<Record<string, boolean>>({});
  const [activeCardModal, setActiveCardModal] = useState<TarotCard | null>(null);
  const [isCardFlippedToBack, setIsCardFlippedToBack] = useState<boolean>(false);
  const [isReversedPreview, setIsReversedPreview] = useState<boolean>(false);

  // Live web search state inside modal
  const [isSearchingWeb, setIsSearchingWeb] = useState<boolean>(false);
  const [webAnalysis, setWebAnalysis] = useState<string | null>(null);
  const [webSources, setWebSources] = useState<SearchCitation[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Side-by-side card comparison state
  const [isCompareMode, setIsCompareMode] = useState<boolean>(false);
  const [compareCards, setCompareCards] = useState<TarotCard[]>([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState<boolean>(false);

  const isStaff = staffRole === 'owner' || staffRole === 'admin';

  const handleToggleCompareCard = (card: TarotCard) => {
    setCompareCards((prev) => {
      const exists = prev.some((c) => c.id === card.id);
      if (exists) {
        return prev.filter((c) => c.id !== card.id);
      }
      if (prev.length >= 2) {
        return [prev[0], card];
      }
      return [...prev, card];
    });
    setIsCompareMode(true);
  };

  const handleStartCompareFromModal = (card: TarotCard) => {
    setActiveCardModal(null);
    setIsCompareMode(true);
    setCompareCards((prev) => {
      const alreadyIn = prev.some((c) => c.id === card.id);
      if (alreadyIn) {
        if (prev.length === 2) {
          setIsCompareModalOpen(true);
        }
        return prev;
      }
      if (prev.length === 1) {
        setIsCompareModalOpen(true);
        return [prev[0], card];
      }
      return [card];
    });
  };

  useEffect(() => {
    if (!activeCardModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCardModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCardModal]);

  const handleRunWebSearch = async () => {
    if (!activeCardModal) return;

    if (!user || !user.isLoggedIn) {
      onRequireLogin('Login required to perform live Google web search analysis on cards.');
      return;
    }

    setIsSearchingWeb(true);
    setSearchError(null);

    try {
      const res = await fetch('/api/card-web-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cardName: activeCardModal.name,
          uprightOrReversed: isReversedPreview ? 'Reversed' : 'Upright',
          userQuestion: `Comprehensive web analysis for ${activeCardModal.name} (${
            isReversedPreview ? 'Reversed' : 'Upright'
          })`,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        analysis?: string;
        webSources?: SearchCitation[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Server returned HTTP ${res.status}`);
      }

      setWebAnalysis(data.analysis || '');
      setWebSources(data.webSources || []);
    } catch (err) {
      console.error('Error in card web search:', err);
      setSearchError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to query Google web search index at this time.'
      );
    } finally {
      setIsSearchingWeb(false);
    }
  };

  const filteredCards = useMemo(() => {
    return TAROT_CARDS.filter((card) => {
      const matchesSearch =
        card.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        card.keywords.some((k) => k.toLowerCase().includes(searchQuery.toLowerCase())) ||
        card.uprightMeaning.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (selectedCategory === 'all') return true;
      if (selectedCategory === 'major') return card.arcana === 'major';
      if (selectedCategory === 'wands') return card.suit === 'wands';
      if (selectedCategory === 'cups') return card.suit === 'cups';
      if (selectedCategory === 'swords') return card.suit === 'swords';
      if (selectedCategory === 'pentacles') return card.suit === 'pentacles';

      return true;
    });
  }, [searchQuery, selectedCategory]);

  const activeLore = activeCardModal ? cardLoreMap[activeCardModal.id] : undefined;

  return (
    <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-10 text-stone-900 dark:text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono uppercase tracking-widest">
          <BookOpen className="w-3.5 h-3.5" />
          <span>78-Card Deck Directory</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-stone-900 dark:text-amber-100">
          The Ankita Swami Tarot Deck Library
        </h2>
        <p className="text-stone-700 dark:text-stone-300 text-sm font-light">
          Explore all 78 Major and Minor Arcana cards. Click any card to inspect its upright & reversed orientation, unique card back pattern, and run live web analysis.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row gap-4 justify-between items-center bg-white/95 dark:bg-stone-900/80 p-4 rounded-2xl border border-amber-800/15 dark:border-amber-500/20 backdrop-blur-md shadow-sm dark:shadow-none">
        <div className="flex flex-wrap gap-2 justify-center">
          {[
            { id: 'all', label: `All Cards (${TAROT_CARDS.length})` },
            { id: 'major', label: `Major Arcana (${TAROT_CARDS.filter((c) => c.arcana === 'major').length})` },
            { id: 'wands', label: `Wands (${TAROT_CARDS.filter((c) => c.suit === 'wands').length})` },
            { id: 'cups', label: `Cups (${TAROT_CARDS.filter((c) => c.suit === 'cups').length})` },
            { id: 'swords', label: `Swords (${TAROT_CARDS.filter((c) => c.suit === 'swords').length})` },
            { id: 'pentacles', label: `Pentacles (${TAROT_CARDS.filter((c) => c.suit === 'pentacles').length})` },
          ].map((cat) => (
            <button
              type="button"
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-mono transition-all ${
                selectedCategory === cat.id
                  ? 'bg-amber-500 text-stone-950 font-bold shadow-md shadow-amber-500/20'
                  : 'text-stone-700 dark:text-amber-200/70 hover:text-amber-900 dark:hover:text-amber-100 hover:bg-amber-500/10 dark:hover:bg-stone-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => {
              if (compareCards.length === 2) {
                setIsCompareModalOpen(true);
              } else {
                setIsCompareMode((prev) => !prev);
              }
            }}
            aria-pressed={isCompareMode || compareCards.length > 0}
            className={`px-3.5 py-2 rounded-full text-xs font-mono border flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              isCompareMode || compareCards.length > 0
                ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                : 'bg-[#f4efe4] dark:bg-stone-950 text-amber-900 dark:text-amber-200 border-amber-800/20 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-stone-800'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {compareCards.length === 2
                ? 'Compare (2/2)'
                : compareCards.length === 1
                ? 'Compare (1/2)'
                : 'Compare Cards'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAllBacks((prev) => !prev);
              setFlippedCardIds({});
            }}
            aria-pressed={showAllBacks}
            className={`px-3.5 py-2 rounded-full text-xs font-mono border flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              showAllBacks
                ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold'
                : 'bg-[#f4efe4] dark:bg-stone-950 text-amber-900 dark:text-amber-200 border-amber-800/20 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-stone-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{showAllBacks ? 'Show Card Faces' : 'Flip All to Backs'}</span>
          </button>

          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-amber-700 dark:text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search card or keyword..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear card search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison Dock */}
      {(isCompareMode || compareCards.length > 0) && (
        <section
          aria-label="Side-by-side card comparison tray"
          className="rounded-2xl bg-white/95 dark:bg-stone-900/90 border border-amber-700/25 dark:border-amber-500/35 p-4 sm:p-5 space-y-4 shadow-md dark:shadow-none"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 font-semibold">
                <Scale className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Side-by-Side Card Comparison</span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-300 font-light">
                Select any two cards from the deck below (or choose from the quick pickers) to contrast their meanings, elements, and nuances.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {compareCards.length === 2 && (
                <button
                  type="button"
                  onClick={() => setCompareCards((prev) => [prev[1], prev[0]])}
                  className="px-3 py-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Swap</span>
                </button>
              )}

              <button
                type="button"
                disabled={compareCards.length < 2}
                onClick={() => setIsCompareModalOpen(true)}
                className="px-4 py-2 rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono font-semibold text-xs hover:brightness-110 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Compare Side-by-Side</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCompareCards([]);
                  setIsCompareMode(false);
                }}
                aria-label="Close comparison tray"
                className="px-3 py-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 text-xs font-mono whitespace-nowrap shrink-0"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[0, 1].map((slotIndex) => {
              const slotCard = compareCards[slotIndex];
              const otherCard = compareCards[slotIndex === 0 ? 1 : 0];
              const slotName = slotIndex === 0 ? 'Card A' : 'Card B';

              return (
                <div
                  key={slotIndex}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                    slotCard
                      ? 'bg-[#faf7f0] dark:bg-stone-950 border-amber-700/35 dark:border-amber-500/40'
                      : 'bg-[#f4efe4]/50 dark:bg-stone-950/50 border-dashed border-amber-800/25 dark:border-amber-500/25'
                  }`}
                >
                  {slotCard ? (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-16 rounded-lg overflow-hidden border border-amber-700/30 shrink-0 bg-stone-950">
                          <TarotCardArtwork
                            src={slotCard.image}
                            alt={slotCard.name}
                            cardId={slotCard.id}
                            cardName={slotCard.name}
                            number={slotCard.number}
                            arcana={slotCard.arcana}
                            suit={slotCard.suit}
                            element={slotCard.element}
                            compact
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 block">
                            {slotName}
                          </span>
                          <p className="font-serif text-sm font-medium text-stone-900 dark:text-amber-100 truncate">
                            {slotCard.name}
                          </p>
                          <p className="text-[11px] font-mono text-stone-600 dark:text-stone-400 truncate">
                            {slotCard.keywords.slice(0, 2).join(' · ')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCompareCards((prev) => prev.filter((c) => c.id !== slotCard.id))
                        }
                        aria-label={`Remove ${slotCard.name} from ${slotName}`}
                        className="p-1.5 rounded-lg text-stone-500 dark:text-stone-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-white dark:hover:bg-stone-900 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
                      <span className="text-xs font-mono text-stone-600 dark:text-stone-400">
                        {slotName}: Pick a card tile or select
                      </span>
                      <select
                        value=""
                        onChange={(e) => {
                          const picked = TAROT_CARDS.find((c) => c.id === e.target.value);
                          if (!picked) return;
                          setCompareCards((prev) =>
                            slotIndex === 0 ? [picked, ...prev].slice(0, 2) : [...prev, picked].slice(0, 2)
                          );
                        }}
                        aria-label={`Quick pick ${slotName}`}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-800 dark:text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        <option value="">Choose a card...</option>
                        {TAROT_CARDS.filter((c) => c.id !== otherCard?.id).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {compareCards.length === 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
                Classic pairs:
              </span>
              {SUGGESTED_COMPARE_PAIRS.map((pair) => {
                const a = TAROT_CARDS.find((c) => c.id === pair.cardAId);
                const b = TAROT_CARDS.find((c) => c.id === pair.cardBId);
                if (!a || !b) return null;
                return (
                  <button
                    key={pair.label}
                    type="button"
                    title={pair.why}
                    onClick={() => {
                      setCompareCards([a, b]);
                      setIsCompareModalOpen(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-600 dark:hover:border-amber-400 text-[11px] font-mono text-amber-900 dark:text-amber-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    {pair.label}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-5">
        {filteredCards.map((card) => {
          const isFaceDown =
            flippedCardIds[card.id] !== undefined ? flippedCardIds[card.id] : showAllBacks;
          const compareIdx = compareCards.findIndex((c) => c.id === card.id);
          const isSelectedForCompare = compareIdx !== -1;

          return (
            <div
              key={card.id}
              className={`group relative text-left rounded-2xl bg-white dark:bg-stone-900 border transition-all duration-300 hover:-translate-y-1 shadow-md flex flex-col justify-between ${
                isSelectedForCompare
                  ? 'border-amber-600 dark:border-amber-400 ring-2 ring-amber-500/35 shadow-amber-500/20'
                  : 'border-amber-800/15 dark:border-amber-500/20 hover:border-amber-600 dark:hover:border-amber-400 hover:shadow-amber-500/15 dark:shadow-lg dark:hover:shadow-amber-500/10'
              }`}
            >
              <button
                type="button"
                onClick={() => handleToggleCompareCard(card)}
                aria-pressed={isSelectedForCompare}
                aria-label={
                  isSelectedForCompare
                    ? `Remove ${card.name} from comparison`
                    : `Select ${card.name} for side-by-side comparison`
                }
                title={
                  isSelectedForCompare
                    ? `Selected as Card ${compareIdx === 0 ? 'A' : 'B'} — click to remove`
                    : 'Compare this card'
                }
                className={`absolute top-2.5 left-2.5 z-20 px-2 py-1 rounded-full border text-[10px] font-mono font-semibold flex items-center gap-1 transition-colors shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isSelectedForCompare
                    ? 'bg-amber-500 text-stone-950 border-amber-300'
                    : 'bg-stone-950/80 text-amber-200 border-amber-400/45 hover:bg-amber-500 hover:text-stone-950 opacity-95 sm:opacity-85 sm:group-hover:opacity-100'
                }`}
              >
                {isSelectedForCompare ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>{compareIdx === 0 ? 'A' : 'B'}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3 h-3" />
                    <span>Compare</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setFlippedCardIds((prev) => ({
                    ...prev,
                    [card.id]: !isFaceDown,
                  }))
                }
                aria-label={isFaceDown ? `Flip ${card.name} to front` : `Flip ${card.name} to back`}
                title={isFaceDown ? 'Flip to Front' : 'Flip to Card Back'}
                className="absolute top-2.5 right-2.5 z-20 p-1.5 rounded-full bg-stone-950/80 text-amber-200 border border-amber-400/45 hover:bg-amber-500 hover:text-stone-950 transition-colors shadow-md"
              >
                <RefreshCw className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isCompareMode && compareCards.length < 2) {
                    handleToggleCompareCard(card);
                    return;
                  }
                  setActiveCardModal(card);
                  setIsCardFlippedToBack(isFaceDown);
                  setIsReversedPreview(false);
                  setWebAnalysis(null);
                  setWebSources([]);
                  setSearchError(null);
                }}
                aria-label={`Inspect ${card.name}`}
                className="w-full text-left flex flex-col justify-between flex-1 rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <div className="aspect-[3/5] w-full relative rounded-t-2xl p-1">
                  <TarotCardFlip
                    card={card}
                    isFaceDown={isFaceDown}
                    selectedThemeId={selectedThemeId}
                    cardBackImage={cardBackImage}
                    className="rounded-xl"
                  />
                </div>

                <div className="p-3 w-full bg-white dark:bg-stone-950 space-y-1 border-t border-amber-800/10 dark:border-amber-500/10 rounded-b-2xl">
                  <h4 className="font-serif text-xs font-medium text-stone-900 dark:text-amber-100 truncate">
                    {card.name}
                  </h4>
                  <div className="flex flex-wrap gap-1">
                    {card.keywords.slice(0, 2).map((kw, i) => (
                      <span key={i} className="text-[9px] font-mono text-stone-600 dark:text-stone-400 bg-[#f4efe4] dark:bg-stone-900 px-1.5 py-0.5 rounded">
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {filteredCards.length === 0 && (
        <div className="text-center py-16 text-stone-600 dark:text-stone-400 space-y-3 font-mono text-xs">
          <p>No cards match your search parameters.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
            }}
            className="px-4 py-2 rounded-full bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-stone-800"
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* Card Detail Modal */}
      {activeCardModal && (
        <div
          onClick={() => setActiveCardModal(null)}
          className="fixed inset-0 z-50 bg-stone-900/65 dark:bg-stone-950/90 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 space-y-6 shadow-2xl my-8 text-stone-900 dark:text-amber-50"
          >
            <button
              type="button"
              onClick={() => setActiveCardModal(null)}
              aria-label="Close card detail"
              className="absolute top-5 right-5 p-2 rounded-full bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              {/* Card Image / Unique Back 3D Flip + Upright/Reversed Controls */}
              <div className="md:col-span-5 flex flex-col items-center space-y-3">
                <button
                  type="button"
                  onClick={() => setIsCardFlippedToBack((prev) => !prev)}
                  aria-label={
                    isCardFlippedToBack
                      ? `Flip ${activeCardModal.name} to front`
                      : `Flip ${activeCardModal.name} to unique card back`
                  }
                  className="relative w-56 aspect-[3/5] rounded-2xl border-2 border-amber-600/80 dark:border-amber-400/80 shadow-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 bg-stone-950"
                >
                  <TarotCardFlip
                    card={activeCardModal}
                    isFaceDown={isCardFlippedToBack}
                    isReversed={isReversedPreview}
                    selectedThemeId={selectedThemeId}
                    cardBackImage={cardBackImage}
                  />
                </button>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCardFlippedToBack((prev) => !prev)}
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/35 text-[11px] font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                    <span>{isCardFlippedToBack ? 'View Card Front' : 'View Card Back'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsCardFlippedToBack(false);
                      setIsReversedPreview((prev) => !prev);
                    }}
                    aria-pressed={isReversedPreview}
                    className={`px-3 py-1.5 rounded-full border text-[11px] font-mono flex items-center gap-1.5 transition-colors ${
                      isReversedPreview
                        ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                        : 'bg-white dark:bg-stone-950 border-amber-800/20 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800'
                    }`}
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>{isReversedPreview ? 'Reversed Meaning' : 'Upright Meaning'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleStartCompareFromModal(activeCardModal)}
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/35 text-[11px] font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 flex items-center gap-1.5"
                  >
                    <Scale className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                    <span>
                      {compareCards.length === 1 && compareCards[0].id !== activeCardModal.id
                        ? `Compare with ${compareCards[0].name}`
                        : 'Compare with Another Card'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Meanings & Guidance */}
              <div className="md:col-span-7 space-y-5 text-left">
                <div>
                  <span className="text-amber-700 dark:text-amber-400 font-mono text-xs uppercase tracking-widest block">
                    {activeCardModal.arcana === 'major'
                      ? 'Major Arcana'
                      : `Minor Arcana · ${activeCardModal.suit}`}
                    {activeCardModal.element ? ` · ${activeCardModal.element}` : ''}
                  </span>
                  <h3 className="font-serif text-2xl sm:text-3xl font-medium text-stone-900 dark:text-amber-100">
                    {activeCardModal.name}
                  </h3>
                </div>

                {/* Public Upright & Reversed Summary */}
                <div className="space-y-3 text-xs">
                  <div
                    className={`p-3.5 rounded-xl border space-y-1 transition-colors ${
                      !isReversedPreview
                        ? 'bg-white dark:bg-stone-950 border-amber-600/50 dark:border-amber-400/50 shadow-sm'
                        : 'bg-white/70 dark:bg-stone-950/60 border-amber-800/15 dark:border-amber-500/15 opacity-75'
                    }`}
                  >
                    <h5 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center space-x-1.5">
                      <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Upright Meaning {!isReversedPreview ? '· Active Preview' : ''}</span>
                    </h5>
                    <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">{activeCardModal.uprightMeaning}</p>
                  </div>

                  <div
                    className={`p-3.5 rounded-xl border space-y-1 transition-colors ${
                      isReversedPreview
                        ? 'bg-white dark:bg-stone-950 border-purple-600/50 dark:border-purple-400/60 shadow-sm'
                        : 'bg-white/70 dark:bg-stone-950/60 border-amber-800/15 dark:border-amber-500/15 opacity-75'
                    }`}
                  >
                    <h5 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center space-x-1.5">
                      <Moon className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>Reversed Meaning {isReversedPreview ? '· Active Preview' : ''}</span>
                    </h5>
                    <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">{activeCardModal.reversedMeaning}</p>
                  </div>
                </div>

                {/* Owner & Admin Restricted Complete Lore + Resemblance */}
                {isStaff && activeLore ? (
                  <div className="space-y-3 pt-2 border-t border-amber-800/15 dark:border-amber-500/20 text-xs">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        Owner & Admin Exclusive Lore ({staffRole === 'owner' ? 'Ankita Swami' : 'Jamal Ahmed'})
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white/95 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/25 space-y-1">
                      <h5 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider">Complete Information</h5>
                      <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">{activeLore.completeInfo}</p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white/95 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/25 space-y-1">
                      <h5 className="font-mono text-amber-800 dark:text-amber-300 uppercase tracking-wider">What This Card Resembles</h5>
                      <p className="text-stone-800 dark:text-amber-100/90 font-light leading-relaxed">{activeLore.resembles}</p>
                    </div>

                    <div className="space-y-1">
                      <h5 className="font-mono text-amber-700 dark:text-amber-400 uppercase tracking-wider">Symbolism & Cipher</h5>
                      <p className="text-stone-700 dark:text-stone-300 font-light leading-relaxed">{activeLore.symbolism}</p>
                      <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                        {activeLore.astrologicalCorrespondence} · {activeLore.cardBackCipher}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 space-y-1">
                      <h5 className="font-serif text-amber-900 dark:text-amber-300 font-medium italic">Ankita Swami's Commentary:</h5>
                      <p className="text-stone-800 dark:text-amber-100/90 font-light leading-relaxed">{activeLore.ankitaCommentary}</p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 text-xs text-stone-700 dark:text-stone-300 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="font-mono uppercase text-[11px] text-amber-800 dark:text-amber-300 block">
                        Owner & Admin Restricted Information
                      </span>
                      <p className="text-stone-600 dark:text-stone-400 font-light leading-relaxed">
                        Complete deck information, Ankita Swami's esoteric commentary, symbolism ciphers, reading patterns, and what this card resembles are visible exclusively to Website Owner <strong>Ankita Swami</strong> and Admin <strong>Jamal Ahmed</strong>.
                      </p>
                    </div>
                  </div>
                )}

                {/* Live Google Web Search Section */}
                <div className="pt-2 border-t border-amber-800/15 dark:border-amber-500/20 space-y-3">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400 uppercase tracking-widest block">
                        Live Web Grounding ({isReversedPreview ? 'Reversed' : 'Upright'})
                      </span>
                      <h5 className="font-serif text-sm font-medium text-stone-900 dark:text-amber-100">
                        Deep Web Search Analysis for {activeCardModal.name}
                      </h5>
                    </div>

                    <button
                      type="button"
                      onClick={handleRunWebSearch}
                      disabled={isSearchingWeb}
                      className="px-4 py-2 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 text-xs font-mono font-medium hover:brightness-110 flex items-center space-x-1.5 disabled:opacity-50 shrink-0"
                    >
                      {isSearchingWeb ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Searching Google...</span>
                        </>
                      ) : (
                        <>
                          <Globe className="w-3.5 h-3.5" />
                          <span>Search Entire Web Live</span>
                        </>
                      )}
                    </button>
                  </div>

                  {!user?.isLoggedIn && (
                    <p className="text-[11px] font-mono text-amber-800 dark:text-amber-400/80 flex items-center space-x-1">
                      <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                      <span>Customer login required to perform live web search queries.</span>
                    </p>
                  )}

                  {searchError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center space-x-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>{searchError}</span>
                    </div>
                  )}

                  {webAnalysis && (
                    <div className="p-4 rounded-2xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 space-y-3 text-xs">
                      <div className="flex items-center space-x-2 text-amber-800 dark:text-amber-300 font-mono text-[11px] border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
                        <Globe className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        <span>Google Search Grounded Analysis Output:</span>
                      </div>

                      <div className="text-stone-700 dark:text-stone-300 font-light leading-relaxed whitespace-pre-line text-xs max-h-60 overflow-y-auto pr-2">
                        {webAnalysis}
                      </div>

                      {webSources.filter((src) => isSafeExternalUrl(src.url)).length > 0 && (
                        <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/10 space-y-1">
                          <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 uppercase">Verified Web Sources:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {webSources
                              .filter((src) => isSafeExternalUrl(src.url))
                              .map((src, idx) => (
                                <a
                                  key={idx}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-[#f4efe4] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/20 text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-100 text-[10px] font-mono"
                                >
                                  <span>{src.title}</span>
                                  <ExternalLink className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                                </a>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side Comparison Modal */}
      {isCompareModalOpen && compareCards.length === 2 && (
        <CardComparisonModal
          cardA={compareCards[0]}
          cardB={compareCards[1]}
          cardBackImage={cardBackImage}
          selectedThemeId={selectedThemeId}
          isStaff={isStaff}
          staffRole={staffRole}
          cardLoreMap={cardLoreMap}
          onSelectCardA={(next) =>
            setCompareCards((prev) => [next, prev[1] || next])
          }
          onSelectCardB={(next) =>
            setCompareCards((prev) => [prev[0] || next, next])
          }
          onSwapCards={() =>
            setCompareCards((prev) => (prev.length === 2 ? [prev[1], prev[0]] : prev))
          }
          onClose={() => setIsCompareModalOpen(false)}
        />
      )}
    </div>
  );
};
