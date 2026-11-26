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
import { TarotCardBack } from './TarotCardBack';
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
  const [activeCardModal, setActiveCardModal] = useState<TarotCard | null>(null);
  const [isCardFlipped, setIsCardFlipped] = useState<boolean>(false);

  // Live web search state inside modal
  const [isSearchingWeb, setIsSearchingWeb] = useState<boolean>(false);
  const [webAnalysis, setWebAnalysis] = useState<string | null>(null);
  const [webSources, setWebSources] = useState<SearchCitation[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  const isStaff = staffRole === 'owner' || staffRole === 'admin';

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
          uprightOrReversed: isCardFlipped ? 'Reversed' : 'Upright',
          userQuestion: `Comprehensive web analysis for ${activeCardModal.name}`,
        }),
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      setWebAnalysis(data.analysis);
      setWebSources(data.webSources || []);
    } catch (err) {
      console.error('Error in card web search:', err);
      setSearchError('Unable to query Google web search index at this time.');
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
    <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-10 text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono uppercase tracking-widest">
          <BookOpen className="w-3.5 h-3.5" />
          <span>78-Card Deck Directory</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-amber-100">
          The Ankita Swami Tarot Deck Library
        </h2>
        <p className="text-stone-300 text-sm font-light">
          Explore all 78 Major and Minor Arcana cards. Click any card to view its unique card back design, upright/reversed meanings, and run live Google web search.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row gap-4 justify-between items-center bg-stone-900/80 p-4 rounded-2xl border border-amber-500/20 backdrop-blur-md">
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
                  : 'text-amber-200/70 hover:text-amber-100 hover:bg-stone-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setShowAllBacks((prev) => !prev)}
            className={`px-4 py-2 rounded-full text-xs font-mono border flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              showAllBacks
                ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold'
                : 'bg-stone-950 text-amber-200 border-amber-500/30 hover:bg-stone-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{showAllBacks ? 'Showing Unique Backs' : 'View Card Backs'}</span>
          </button>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search card or keyword..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-full bg-stone-950 border border-amber-500/30 text-xs text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-amber-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-5">
        {filteredCards.map((card) => (
          <div
            key={card.id}
            onClick={() => {
              setActiveCardModal(card);
              setIsCardFlipped(showAllBacks);
              setWebAnalysis(null);
              setWebSources([]);
              setSearchError(null);
            }}
            className="group relative rounded-2xl bg-stone-900 border border-amber-500/20 hover:border-amber-400 overflow-hidden cursor-pointer transition-all duration-300 hover:-translate-y-1 shadow-lg hover:shadow-amber-500/10 flex flex-col justify-between"
          >
            <div className="aspect-[3/4] overflow-hidden relative">
              {showAllBacks ? (
                <TarotCardBack
                  card={card}
                  themeId={selectedThemeId}
                  themeTextureImage={cardBackImage}
                />
              ) : (
                <TarotCardArtwork
                  src={card.image}
                  alt={card.name}
                  cardName={card.name}
                  arcana={card.arcana}
                  suit={card.suit}
                  element={card.element}
                  className="group-hover:scale-105 transition-transform duration-500"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-transparent to-transparent opacity-80 pointer-events-none" />

              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-stone-950/80 backdrop-blur-sm text-[10px] font-mono text-amber-300 border border-amber-500/30">
                {card.element || card.arcana}
              </span>
            </div>

            <div className="p-3 bg-stone-950 space-y-1 border-t border-amber-500/10">
              <h4 className="font-serif text-xs font-medium text-amber-100 truncate">{card.name}</h4>
              <div className="flex flex-wrap gap-1">
                {card.keywords.slice(0, 2).map((kw, i) => (
                  <span key={i} className="text-[9px] font-mono text-stone-400 bg-stone-900 px-1.5 py-0.5 rounded">
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredCards.length === 0 && (
        <div className="text-center py-16 text-stone-400 space-y-3 font-mono text-xs">
          <p>No cards match your search parameters.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
            }}
            className="px-4 py-2 rounded-full bg-stone-900 border border-amber-500/30 text-amber-300 hover:bg-stone-800"
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* Card Detail Modal */}
      {activeCardModal && (
        <div
          onClick={() => setActiveCardModal(null)}
          className="fixed inset-0 z-50 bg-stone-950/90 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl rounded-3xl bg-stone-900 border border-amber-500/40 p-6 sm:p-8 space-y-6 shadow-2xl my-8"
          >
            <button
              type="button"
              onClick={() => setActiveCardModal(null)}
              aria-label="Close card detail"
              className="absolute top-5 right-5 p-2 rounded-full bg-stone-950 text-stone-400 hover:text-amber-200 border border-amber-500/20"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
              {/* Card Image / Unique Back Flip Container */}
              <div className="md:col-span-5 flex flex-col items-center space-y-3">
                <button
                  type="button"
                  onClick={() => setIsCardFlipped(!isCardFlipped)}
                  className="relative w-56 aspect-[3/5] rounded-2xl overflow-hidden border-2 border-amber-400/80 shadow-2xl cursor-pointer group transition-transform duration-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {isCardFlipped ? (
                    <TarotCardBack
                      card={activeCardModal}
                      themeId={selectedThemeId}
                      themeTextureImage={cardBackImage}
                    />
                  ) : (
                    <TarotCardArtwork
                      src={activeCardModal.image}
                      alt={activeCardModal.name}
                      cardName={activeCardModal.name}
                      arcana={activeCardModal.arcana}
                      suit={activeCardModal.suit}
                      element={activeCardModal.element}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-stone-950/70 via-transparent to-transparent pointer-events-none" />

                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-stone-950/90 border border-amber-500/40 text-[10px] font-mono text-amber-300 flex items-center space-x-1 whitespace-nowrap">
                    <RefreshCw className="w-3 h-3 text-amber-400" />
                    <span>{isCardFlipped ? 'View Card Front' : 'View Card Back'}</span>
                  </div>
                </button>
              </div>

              {/* Meanings & Guidance */}
              <div className="md:col-span-7 space-y-5 text-left">
                <div>
                  <span className="text-amber-400 font-mono text-xs uppercase tracking-widest block">
                    {activeCardModal.arcana === 'major'
                      ? 'Major Arcana'
                      : `Minor Arcana · ${activeCardModal.suit}`}
                  </span>
                  <h3 className="font-serif text-2xl sm:text-3xl font-medium text-amber-100">
                    {activeCardModal.name}
                  </h3>
                </div>

                {/* Public Upright & Reversed Summary */}
                <div className="space-y-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-stone-950/80 border border-amber-500/20 space-y-1">
                    <h5 className="font-mono text-amber-300 uppercase tracking-wider flex items-center space-x-1.5">
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      <span>Upright Meaning</span>
                    </h5>
                    <p className="text-stone-300 font-light leading-relaxed">{activeCardModal.uprightMeaning}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-stone-950/80 border border-amber-500/20 space-y-1">
                    <h5 className="font-mono text-amber-300 uppercase tracking-wider flex items-center space-x-1.5">
                      <Moon className="w-3.5 h-3.5 text-purple-400" />
                      <span>Reversed Meaning</span>
                    </h5>
                    <p className="text-stone-300 font-light leading-relaxed">{activeCardModal.reversedMeaning}</p>
                  </div>
                </div>

                {/* Owner & Admin Restricted Complete Lore + Resemblance */}
                {isStaff && activeLore ? (
                  <div className="space-y-3 pt-2 border-t border-amber-500/20 text-xs">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        Owner & Admin Exclusive Lore ({staffRole === 'owner' ? 'Ankita Swami' : 'Jamal Ahmed'})
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-stone-950/80 border border-amber-500/25 space-y-1">
                      <h5 className="font-mono text-amber-300 uppercase tracking-wider">Complete Information</h5>
                      <p className="text-stone-300 font-light leading-relaxed">{activeLore.completeInfo}</p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-stone-950/80 border border-amber-500/25 space-y-1">
                      <h5 className="font-mono text-amber-300 uppercase tracking-wider">What This Card Resembles</h5>
                      <p className="text-amber-100/90 font-light leading-relaxed">{activeLore.resembles}</p>
                    </div>

                    <div className="space-y-1">
                      <h5 className="font-mono text-amber-400 uppercase tracking-wider">Symbolism & Cipher</h5>
                      <p className="text-stone-300 font-light leading-relaxed">{activeLore.symbolism}</p>
                      <p className="text-[11px] font-mono text-stone-400">
                        {activeLore.astrologicalCorrespondence} · {activeLore.cardBackCipher}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                      <h5 className="font-serif text-amber-300 font-medium italic">Ankita Swami's Commentary:</h5>
                      <p className="text-amber-100/90 font-light leading-relaxed">{activeLore.ankitaCommentary}</p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-stone-950/80 border border-amber-500/20 text-xs text-stone-300 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="font-mono uppercase text-[11px] text-amber-300 block">
                        Owner & Admin Restricted Information
                      </span>
                      <p className="text-stone-400 font-light leading-relaxed">
                        Complete deck information, Ankita Swami's esoteric commentary, symbolism ciphers, reading patterns, and what this card resembles are visible exclusively to Website Owner <strong>Ankita Swami</strong> and Admin <strong>Jamal Ahmed</strong>.
                      </p>
                    </div>
                  </div>
                )}

                {/* Live Google Web Search Section */}
                <div className="pt-2 border-t border-amber-500/20 space-y-3">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-amber-400 uppercase tracking-widest block">
                        Live Web Grounding
                      </span>
                      <h5 className="font-serif text-sm font-medium text-amber-100">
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
                    <p className="text-[11px] font-mono text-amber-400/80 flex items-center space-x-1">
                      <Lock className="w-3 h-3 text-amber-400" />
                      <span>Customer login required to perform live web search queries.</span>
                    </p>
                  )}

                  {searchError && (
                    <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/30 text-rose-200 text-xs font-mono flex items-center space-x-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{searchError}</span>
                    </div>
                  )}

                  {webAnalysis && (
                    <div className="p-4 rounded-2xl bg-stone-950 border border-amber-500/30 space-y-3 text-xs">
                      <div className="flex items-center space-x-2 text-amber-300 font-mono text-[11px] border-b border-amber-500/10 pb-2">
                        <Globe className="w-3.5 h-3.5 text-amber-400" />
                        <span>Google Search Grounded Analysis Output:</span>
                      </div>

                      <div className="text-stone-300 font-light leading-relaxed whitespace-pre-line text-xs max-h-60 overflow-y-auto pr-2">
                        {webAnalysis}
                      </div>

                      {webSources.filter((src) => isSafeExternalUrl(src.url)).length > 0 && (
                        <div className="pt-2 border-t border-amber-500/10 space-y-1">
                          <span className="text-[10px] font-mono text-amber-400 uppercase">Verified Web Sources:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {webSources
                              .filter((src) => isSafeExternalUrl(src.url))
                              .map((src, idx) => (
                                <a
                                  key={idx}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-stone-900 border border-amber-500/20 text-amber-300 hover:text-amber-100 text-[10px] font-mono"
                                >
                                  <span>{src.title}</span>
                                  <ExternalLink className="w-3 h-3 text-amber-400" />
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
    </div>
  );
};
