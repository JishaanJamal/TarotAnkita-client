import React from 'react';
import { useReducedMotion } from 'motion/react';
import { TarotCard } from '../types';
import { TarotCardArtwork } from './TarotCardArtwork';
import { TarotCardBack } from './TarotCardBack';

interface TarotCardFlipProps {
  card: TarotCard;
  isFaceDown: boolean;
  isReversed?: boolean;
  selectedThemeId: string;
  cardBackImage?: string;
  className?: string;
  compact?: boolean;
}

export const TarotCardFlip: React.FC<TarotCardFlipProps> = ({
  card,
  isFaceDown,
  isReversed = false,
  selectedThemeId,
  cardBackImage,
  className = '',
  compact = false,
}) => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className={`relative w-full h-full perspective-1000 ${className}`}>
      <div
        className={`relative w-full h-full preserve-3d ${
          shouldReduceMotion ? 'transition-none' : 'tarot-flip-transition'
        } ${isFaceDown ? 'rotate-y-180' : 'rotate-y-0'}`}
      >
        {/* Front Face (0deg) */}
        <div className="absolute inset-0 w-full h-full backface-hidden rotate-y-0 rounded-[inherit] overflow-hidden bg-stone-950">
          <TarotCardArtwork
            src={card.image}
            alt={card.name}
            cardId={card.id}
            cardName={card.name}
            number={card.number}
            arcana={card.arcana}
            suit={card.suit}
            element={card.element}
            isReversed={isReversed}
            compact={compact}
          />
        </div>

        {/* Back Face (180deg) */}
        <div className="absolute inset-0 w-full h-full backface-hidden rotate-y-180 rounded-[inherit] overflow-hidden bg-stone-950">
          <TarotCardBack
            card={card}
            themeId={selectedThemeId}
            themeTextureImage={cardBackImage}
          />
        </div>
      </div>
    </div>
  );
};
