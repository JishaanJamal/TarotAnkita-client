import React, { useMemo } from 'react';
import { ArcanaType, SuitType } from '../types';
import { TAROT_CARDS } from '../data/tarotCards';
import { generateTarotCardFrontDataUri } from '../utils/tarotCardFrontGenerator';

interface TarotCardArtworkProps {
  src?: string;
  alt: string;
  cardId?: string;
  cardName: string;
  number?: number;
  arcana?: ArcanaType;
  suit?: SuitType;
  element?: string;
  className?: string;
  isReversed?: boolean;
  compact?: boolean;
}

export const TarotCardArtwork: React.FC<TarotCardArtworkProps> = ({
  alt,
  cardId,
  cardName,
  number,
  arcana,
  suit,
  element,
  className = '',
  isReversed = false,
}) => {
  const artworkUri = useMemo(() => {
    const matchedCard = TAROT_CARDS.find(
      (c) =>
        (cardId && c.id === cardId) ||
        c.name.toLowerCase() === cardName.trim().toLowerCase()
    );

    return generateTarotCardFrontDataUri({
      id: matchedCard?.id || cardId,
      name: matchedCard?.name || cardName,
      number: typeof number === 'number' ? number : matchedCard?.number,
      arcana: arcana || matchedCard?.arcana,
      suit: suit || matchedCard?.suit,
      element: element || matchedCard?.element,
    });
  }, [cardId, cardName, number, arcana, suit, element]);

  return (
    <img
      src={artworkUri}
      alt={isReversed ? `${alt} (Reversed)` : alt}
      draggable={false}
      className={`w-full h-full object-cover select-none transition-transform duration-500 ${
        isReversed ? 'rotate-180' : ''
      } ${className}`}
    />
  );
};
