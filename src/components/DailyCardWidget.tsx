import React, { useState } from 'react';
import { RefreshCw, Compass, History, Sparkles, Sun, Moon } from 'lucide-react';
import { DailyCardDraw, TarotCard } from '../types';
import { formatReadableDate } from '../utils/tarotStorage';
import { TarotCardArtwork } from './TarotCardArtwork';

interface DailyCardWidgetProps {
  dailyDraw: DailyCardDraw | null;
  card: TarotCard | null;
  cardBackImage: string;
  onNavigateTab: (tab: string) => void;
}

export const DailyCardWidget: React.FC<DailyCardWidgetProps> = ({
  dailyDraw,
  card,
  cardBackImage,
  onNavigateTab,
}) => {
  const [isFlipped, setIsFlipped] = useState(false);

  if (!dailyDraw || !card) return null;

  const formattedDate = formatReadableDate(dailyDraw.date);
  const arcanaLabel =
    card.arcana === 'major'
      ? 'Major Arcana'
      : `Minor Arcana · ${card.suit ? card.suit.charAt(0).toUpperCase() + card.suit.slice(1) : ''}`;

  return (
    <section
      aria-label="Daily Tarot Card"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-4 text-amber-50"
    >
      <div className="rounded-3xl bg-stone-900/75 border border-amber-500/25 p-6 sm:p-10 shadow-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Interactive Daily Card */}
          <div className="lg:col-span-4 flex flex-col items-center space-y-4">
            <button
              type="button"
              onClick={() => setIsFlipped((prev) => !prev)}
              aria-label={isFlipped ? `Show front of ${card.name}` : `Flip ${card.name} to view card back`}
              className="group relative w-56 sm:w-64 aspect-[3/5] rounded-2xl overflow-hidden border border-amber-400/70 shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-transform duration-200 hover:-translate-y-1"
            >
              {isFlipped ? (
                <img
                  src={cardBackImage}
                  alt="Ankita Swami Tarot Deck Gilded Back"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <TarotCardArtwork
                  src={card.image}
                  alt={card.name}
                  cardName={card.name}
                  arcana={card.arcana}
                  suit={card.suit}
                  element={card.element}
                  isReversed={dailyDraw.isReversed}
                  className="group-hover:scale-[1.03] transition-transform duration-300"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950/75 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-center gap-1.5 text-[11px] font-mono text-amber-200 bg-stone-950/85 border border-amber-500/30 rounded-lg py-1.5 px-3">
                <RefreshCw className="w-3 h-3 text-amber-400" />
                <span>{isFlipped ? 'Reveal Card Face' : 'View Card Back'}</span>
              </div>
            </button>
          </div>

          {/* Right Column: Daily Interpretation & Guidance */}
          <div className="lg:col-span-8 space-y-6">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-amber-400/90">
                <span>Daily Card</span>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <span className="tabular-nums">{formattedDate}</span>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <span>{arcanaLabel}</span>
                {card.element && (
                  <>
                    <span aria-hidden="true" className="text-stone-600">·</span>
                    <span>{card.element}</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-amber-100 text-balance">
                  {card.name}
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-300">
                  {dailyDraw.isReversed ? (
                    <>
                      <Moon className="w-3.5 h-3.5 text-amber-400" />
                      <span>Reversed Orientation</span>
                    </>
                  ) : (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      <span>Upright Orientation</span>
                    </>
                  )}
                </span>
              </div>

              <p className="text-xs font-mono text-stone-400">
                {card.keywords.join(' · ')}
              </p>
            </div>

            <div className="space-y-4 border-t border-amber-500/15 pt-5">
              <div className="space-y-1.5">
                <h3 className="text-xs font-mono uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Today's Inspiring Interpretation</span>
                </h3>
                <p className="text-stone-200 text-sm sm:text-base font-light leading-relaxed max-w-3xl">
                  {dailyDraw.interpretation}
                </p>
              </div>

              <div className="pt-2 space-y-1">
                <span className="text-xs font-mono uppercase tracking-widest text-stone-400 block">
                  Symbolic Focus
                </span>
                <p className="text-xs text-stone-300 font-light leading-relaxed max-w-3xl">
                  {card.symbolism}
                </p>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('reading')}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-wider uppercase hover:brightness-110 transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Explore Full Spread</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('profile')}
                className="px-5 py-2.5 rounded-full bg-stone-950 border border-amber-500/30 text-amber-200 hover:bg-stone-800 hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <History className="w-3.5 h-3.5 text-amber-400" />
                <span>View Reading History</span>
              </button>

              <span className="text-xs text-stone-400 font-light ml-auto">
                One card drawn automatically each day
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
