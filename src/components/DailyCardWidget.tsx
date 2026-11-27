import React, { useState } from 'react';
import { RefreshCw, Compass, History, Sparkles, Sun, Moon, Share2, Lock, ShieldCheck } from 'lucide-react';
import { DailyCardDraw, PrivilegedCardLore, ReadingHistoryEntry, StaffRoleType, TarotCard } from '../types';
import { formatReadableDate } from '../utils/tarotStorage';
import { buildReadingPermalink } from '../utils/readingPermalink';
import { publishSharedReading } from '../utils/firestoreService';
import { TarotCardFlip } from './TarotCardFlip';
import { ShareModal } from './ShareModal';

interface DailyCardWidgetProps {
  dailyDraw: DailyCardDraw | null;
  card: TarotCard | null;
  cardBackImage: string;
  selectedThemeId: string;
  staffRole: StaffRoleType | null;
  verifiedUserId?: string;
  privilegedLore?: PrivilegedCardLore;
  onNavigateTab: (tab: string) => void;
}

export const DailyCardWidget: React.FC<DailyCardWidgetProps> = ({
  dailyDraw,
  card,
  cardBackImage,
  selectedThemeId,
  staffRole,
  verifiedUserId,
  privilegedLore,
  onNavigateTab,
}) => {
  const [isFlippedToBack, setIsFlippedToBack] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);

  if (!dailyDraw || !card) return null;

  const isStaff = staffRole === 'owner' || staffRole === 'admin';
  const formattedDate = formatReadableDate(dailyDraw.date);
  const dailyShareText = `My Daily Card from the Ankita Swami Tarot Deck (${formattedDate}): ${card.name} (${
    dailyDraw.isReversed ? 'Reversed' : 'Upright'
  })\n\n${dailyDraw.interpretation}`;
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
  const dailyShareUrl = buildReadingPermalink(dailyEntry, verifiedUserId);
  const arcanaLabel =
    card.arcana === 'major'
      ? 'Major Arcana'
      : `Minor Arcana · ${card.suit ? card.suit.charAt(0).toUpperCase() + card.suit.slice(1) : ''}`;

  return (
    <section
      aria-label="Daily Tarot Card"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-4 text-stone-900 dark:text-amber-50"
    >
      <div className="rounded-3xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-10 shadow-xl shadow-amber-900/5 dark:shadow-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Interactive 3D Daily Card */}
          <div className="lg:col-span-4 flex flex-col items-center space-y-3">
            <button
              type="button"
              onClick={() => setIsFlippedToBack((prev) => !prev)}
              aria-label={
                isFlippedToBack
                  ? `Flip ${card.name} to reveal card front`
                  : `Flip ${card.name} to view unique card back`
              }
              aria-pressed={isFlippedToBack}
              className="group relative w-56 sm:w-64 aspect-[3/5] rounded-2xl border border-amber-600/60 dark:border-amber-400/70 shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-transform duration-200 hover:-translate-y-1 bg-stone-950"
            >
              <TarotCardFlip
                card={card}
                isFaceDown={isFlippedToBack}
                isReversed={dailyDraw.isReversed}
                selectedThemeId={selectedThemeId}
                cardBackImage={cardBackImage}
              />
            </button>

            <button
              type="button"
              onClick={() => setIsFlippedToBack((prev) => !prev)}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-mono text-amber-900 dark:text-amber-200 bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 rounded-full py-1.5 px-4 hover:bg-amber-100/80 dark:hover:bg-stone-800 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>{isFlippedToBack ? 'Reveal Card Face' : 'View Unique Card Back'}</span>
            </button>
          </div>

          {/* Right Column: Daily Interpretation & Guidance */}
          <div className="lg:col-span-8 space-y-6">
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
                className="px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 dark:hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <History className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>View Reading History</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (verifiedUserId) {
                    void publishSharedReading(verifiedUserId, dailyEntry).catch(() => {});
                  }
                  setIsShareOpen(true);
                }}
                className="px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 dark:hover:text-amber-100 font-medium text-xs tracking-wider uppercase transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Share Card</span>
              </button>

              <span className="text-xs text-stone-600 dark:text-stone-400 font-light ml-auto">
                One card drawn automatically each day
              </span>
            </div>
          </div>
        </div>
      </div>

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        title={`Daily Card · ${card.name}`}
        shareText={dailyShareText}
        shareUrl={dailyShareUrl}
      />
    </section>
  );
};
