import React, { useState, useEffect } from 'react';
import { Sparkles, Flame, Droplets, Wind, Mountain } from 'lucide-react';
import { ArcanaType, SuitType } from '../types';

interface TarotCardArtworkProps {
  src: string;
  alt: string;
  cardName: string;
  arcana?: ArcanaType;
  suit?: SuitType;
  element?: string;
  className?: string;
  isReversed?: boolean;
  compact?: boolean;
}

export const TarotCardArtwork: React.FC<TarotCardArtworkProps> = ({
  src,
  alt,
  cardName,
  arcana,
  suit,
  element,
  className = '',
  isReversed = false,
  compact = false,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const renderElementIcon = () => {
    const el = (element || '').toLowerCase();
    const iconClass = compact ? 'w-4 h-4 text-amber-300/80' : 'w-7 h-7 text-amber-300/80';
    if (el === 'fire' || suit === 'wands') return <Flame className={iconClass} />;
    if (el === 'water' || suit === 'cups') return <Droplets className={iconClass} />;
    if (el === 'air' || suit === 'swords') return <Wind className={iconClass} />;
    if (el === 'earth' || suit === 'pentacles') return <Mountain className={iconClass} />;
    return <Sparkles className={iconClass} />;
  };

  if (hasError || !src) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-b from-stone-900 via-stone-950 to-amber-950/40 flex flex-col items-center justify-center p-3 text-center select-none ${
          isReversed ? 'rotate-180' : ''
        } ${className}`}
      >
        <div className="w-full h-full rounded-lg border border-amber-500/30 flex flex-col items-center justify-center p-2 gap-2">
          {renderElementIcon()}
          {!compact && (
            <>
              <span className="font-serif text-sm font-medium text-amber-100 leading-snug text-balance">
                {cardName}
              </span>
              <span className="text-[10px] font-mono text-amber-400/70 tracking-wider">
                {arcana === 'major' ? 'Major Arcana' : suit ? `${suit.charAt(0).toUpperCase() + suit.slice(1)}` : 'Tarot'}
              </span>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`w-full h-full object-cover ${isReversed ? 'rotate-180' : ''} ${className}`}
    />
  );
};
