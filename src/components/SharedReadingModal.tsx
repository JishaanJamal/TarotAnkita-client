import React, { useEffect } from 'react';
import { X, Calendar, Sun, Moon, Compass, Info } from 'lucide-react';
import { ReadingHistoryEntry } from '../types';
import { TarotCardArtwork } from './TarotCardArtwork';
import { SocialShare } from './SocialShare';

interface SharedReadingModalProps {
  entry: ReadingHistoryEntry | null;
  isLoading: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onStartNewReading: () => void;
}

export const SharedReadingModal: React.FC<SharedReadingModalProps> = ({
  entry,
  isLoading,
  errorMessage,
  onClose,
  onStartNewReading,
}) => {
  useEffect(() => {
    if (!entry && !isLoading && !errorMessage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entry, isLoading, errorMessage, onClose]);

  if (!entry && !isLoading && !errorMessage) return null;

  const formattedDate = entry?.timestamp
    ? new Date(entry.timestamp).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-stone-900/65 dark:bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 shadow-2xl text-stone-900 dark:text-amber-50 my-8 space-y-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close shared reading"
          className="absolute top-5 right-5 p-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20"
        >
          <X className="w-4 h-4" />
        </button>

        {isLoading ? (
          <div className="py-12 text-center space-y-2">
            <span className="font-serif text-xl text-stone-900 dark:text-amber-100 block">
              Loading Shared Tarot Reading...
            </span>
            <p className="text-xs font-mono text-stone-600 dark:text-stone-400">
              Retrieving reading permalink details.
            </p>
          </div>
        ) : errorMessage || !entry ? (
          <div className="py-10 text-center space-y-4">
            <h2 className="font-serif text-2xl text-stone-900 dark:text-amber-100">Shared Reading Unavailable</h2>
            <p className="text-sm text-stone-700 dark:text-stone-300 font-light max-w-md mx-auto">
              {errorMessage || 'This reading permalink could not be found or is no longer available.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 text-xs font-medium uppercase tracking-wider hover:brightness-110"
            >
              Return to Deck
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-2 pr-10">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-amber-700 dark:text-amber-400">
                <span>Shared Reading Permalink</span>
                {formattedDate && (
                  <>
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5" />
                      {formattedDate}
                    </span>
                  </>
                )}
                {entry.mood && (
                  <>
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                    <span className="text-amber-900 dark:text-amber-200">Mood: {entry.mood}</span>
                  </>
                )}
              </div>

              <h2 className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100">
                {entry.spreadName}
              </h2>

              {entry.question && (
                <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 font-light italic">
                  Intention: "{entry.question}"
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {entry.drawnCards.map((c, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="relative aspect-[3/5] rounded-xl overflow-hidden border border-amber-800/20 dark:border-amber-500/30 bg-stone-950">
                    <TarotCardArtwork
                      src={c.image}
                      alt={c.cardName}
                      cardId={c.cardId}
                      cardName={c.cardName}
                      arcana={c.arcana}
                      suit={c.suit}
                      element={c.element}
                      isReversed={c.isReversed}
                    />
                  </div>
                  <div className="space-y-0.5">
                    <span className="block text-[11px] font-mono text-amber-700 dark:text-amber-400/90 truncate">
                      {c.positionTitle}
                    </span>
                    <span className="block font-serif text-sm text-stone-900 dark:text-amber-100 leading-tight">
                      {c.cardName}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-stone-600 dark:text-stone-400">
                      {c.isReversed ? (
                        <>
                          <Moon className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                          <span>Reversed</span>
                        </>
                      ) : (
                        <>
                          <Sun className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                          <span>Upright</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {entry.readingResponse ? (
              <div className="space-y-4 pt-4 border-t border-amber-800/15 dark:border-amber-500/15">
                {entry.readingResponse.keyThemes.length > 0 && (
                  <div className="text-xs font-mono text-amber-800 dark:text-amber-300">
                    Key Themes: {entry.readingResponse.keyThemes.join(' · ')}
                  </div>
                )}
                <div className="text-sm text-stone-800 dark:text-stone-200 font-light leading-relaxed whitespace-pre-line">
                  {entry.readingResponse.reading}
                </div>
                {entry.readingResponse.ankitaBlessing && (
                  <div className="pt-2 space-y-1">
                    <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                      Ankita Swami's Blessing
                    </span>
                    <p className="font-serif text-base italic text-stone-900 dark:text-amber-100">
                      "{entry.readingResponse.ankitaBlessing}"
                    </p>
                  </div>
                )}
              </div>
            ) : entry.dailyInterpretation ? (
              <div className="space-y-2 pt-4 border-t border-amber-800/15 dark:border-amber-500/15">
                <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                  Daily Guidance Interpretation
                </span>
                <p className="text-sm text-stone-800 dark:text-stone-200 font-light leading-relaxed">
                  {entry.dailyInterpretation}
                </p>
              </div>
            ) : null}

            <SocialShare entry={entry} variant="panel" />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-amber-800/15 dark:border-amber-500/15">
              <div className="flex items-center gap-2 text-[11px] text-stone-600 dark:text-stone-400 font-light">
                <Info className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Readings are for personal insight and entertainment, not professional advice.</span>
              </div>

              <button
                type="button"
                onClick={onStartNewReading}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs tracking-wider uppercase hover:brightness-110 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Draw Your Own Spread</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
