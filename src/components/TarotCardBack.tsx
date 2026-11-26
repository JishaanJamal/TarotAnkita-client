import React, { useMemo } from 'react';
import { TarotCard } from '../types';
import { generateUniqueCardBackDataUri } from '../utils/cardBackGenerator';

interface TarotCardBackProps {
  card: TarotCard;
  themeId: string;
  themeTextureImage?: string;
  className?: string;
}

export const TarotCardBack: React.FC<TarotCardBackProps> = ({
  card,
  themeId,
  themeTextureImage,
  className = '',
}) => {
  const uniqueBackSrc = useMemo(
    () => generateUniqueCardBackDataUri(card, themeId),
    [card, themeId]
  );

  return (
    <div className={`relative w-full h-full overflow-hidden bg-stone-950 ${className}`}>
      {themeTextureImage && (
        <img
          src={themeTextureImage}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-screen pointer-events-none"
        />
      )}
      <img
        src={uniqueBackSrc}
        alt={`Unique card back pattern for ${card.name}`}
        className="relative w-full h-full object-cover"
      />
    </div>
  );
};
