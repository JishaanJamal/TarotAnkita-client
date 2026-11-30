import { TarotCard } from '../types';

export interface CardPairAnalysis {
  sharedKeywords: string[];
  uniqueKeywordsA: string[];
  uniqueKeywordsB: string[];
  arcanaDynamicTitle: string;
  arcanaDynamicDetail: string;
  elementalDynamicTitle: string;
  elementalDynamicDetail: string;
  numerologyTitle: string;
  numerologyDetail: string;
  nuanceSummary: string;
}

export interface SuggestedComparePair {
  label: string;
  cardAId: string;
  cardBId: string;
  why: string;
}

export const SUGGESTED_COMPARE_PAIRS: SuggestedComparePair[] = [
  {
    label: 'High Priestess vs The Moon',
    cardAId: '2-the-high-priestess',
    cardBId: '18-the-moon',
    why: 'Still intuitive clarity vs. misty subconscious illusion',
  },
  {
    label: 'Death vs The Tower',
    cardAId: '13-death',
    cardBId: '16-the-tower',
    why: 'Organic seasonal release vs. sudden structural upheaval',
  },
  {
    label: 'The Fool vs The Hermit',
    cardAId: '0-the-fool',
    cardBId: '9-the-hermit',
    why: 'Uncharted beginner faith vs. seasoned solitary wisdom',
  },
  {
    label: 'Ace of Cups vs Ace of Wands',
    cardAId: 'ace-of-cups',
    cardBId: 'ace-of-wands',
    why: 'Receptive heart overflow vs. active creative spark',
  },
];

const SUIT_ELEMENT_FALLBACK: Record<string, string> = {
  wands: 'Fire',
  cups: 'Water',
  swords: 'Air',
  pentacles: 'Earth',
};

export const resolveCardElement = (card: TarotCard): string => {
  if (card.element && card.element.trim()) return card.element.trim();
  if (card.suit && SUIT_ELEMENT_FALLBACK[card.suit]) {
    return SUIT_ELEMENT_FALLBACK[card.suit];
  }
  return 'Spirit';
};

const formatRankLabel = (card: TarotCard): string => {
  if (card.arcana === 'major') return `Major ${card.number}`;
  const courtNames: Record<number, string> = {
    1: 'Ace (1)',
    11: 'Page (11)',
    12: 'Knight (12)',
    13: 'Queen (13)',
    14: 'King (14)',
  };
  return courtNames[card.number] || `Rank ${card.number}`;
};

const describeElementPair = (
  elemA: string,
  elemB: string,
  nameA: string,
  nameB: string
): { title: string; detail: string } => {
  const pair = [elemA.toLowerCase(), elemB.toLowerCase()].sort().join('+');

  if (elemA.toLowerCase() === elemB.toLowerCase()) {
    return {
      title: `Double ${elemA} Resonance`,
      detail: `Both ${nameA} and ${nameB} channel ${elemA}, amplifying the same energetic temperament while differing in maturity, focus, or expression.`,
    };
  }

  switch (pair) {
    case 'air+fire':
      return {
        title: 'Fire & Air · Vision Meets Catalyst',
        detail: `Air feeds Fire: ideas, clarity, and communication sharpen willpower and bold movement. Watch for burnout if reflection does not pace action.`,
      };
    case 'earth+water':
      return {
        title: 'Water & Earth · Feeling Takes Form',
        detail: `Water nourishes Earth: emotional resonance and intuition anchor into practical, tangible stability and steady care.`,
      };
    case 'fire+water':
      return {
        title: 'Fire & Water · Alchemy & Contrast',
        detail: `Desire and intuition pull in different directions—passion pushes outward while feeling turns inward. Together they invite emotional honesty without impulsivity.`,
      };
    case 'air+earth':
      return {
        title: 'Air & Earth · Abstract vs. Tangible',
        detail: `Mind meets matter: analytical perspective encounters grounded realism, asking you to bridge clever strategy with patient follow-through.`,
      };
    case 'air+water':
      return {
        title: 'Air & Water · Thought vs. Intuition',
        detail: `Discernment dialogues with sensitivity—one card weighs facts and language while the other listens through mood, dreams, and empathy.`,
      };
    case 'earth+fire':
      return {
        title: 'Fire & Earth · Spark vs. Endurance',
        detail: `Rapid inspiration meets methodical craftsmanship. One card ignites momentum; the other insists on sustainable foundations.`,
      };
    default:
      return {
        title: `${elemA} & ${elemB} Dialogue`,
        detail: `${nameA} (${elemA}) and ${nameB} (${elemB}) bring complementary lenses to the same situation.`,
      };
  }
};

export const analyzeCardPair = (cardA: TarotCard, cardB: TarotCard): CardPairAnalysis => {
  const kwALower = new Map(cardA.keywords.map((k) => [k.toLowerCase(), k]));
  const kwBLower = new Map(cardB.keywords.map((k) => [k.toLowerCase(), k]));

  const sharedKeywords: string[] = [];
  const uniqueKeywordsA: string[] = [];
  const uniqueKeywordsB: string[] = [];

  for (const [low, orig] of kwALower.entries()) {
    if (kwBLower.has(low)) {
      sharedKeywords.push(orig);
    } else {
      uniqueKeywordsA.push(orig);
    }
  }
  for (const [low, orig] of kwBLower.entries()) {
    if (!kwALower.has(low)) {
      uniqueKeywordsB.push(orig);
    }
  }

  // Arcana dynamic
  let arcanaDynamicTitle = '';
  let arcanaDynamicDetail = '';
  if (cardA.arcana === 'major' && cardB.arcana === 'major') {
    arcanaDynamicTitle = 'Dual Major Arcana · Archetypal Turning Points';
    arcanaDynamicDetail = `Both cards are Major Arcana, signaling deep soul lessons and pivotal life chapters rather than passing daily habits.`;
  } else if (cardA.arcana !== cardB.arcana) {
    const majorCard = cardA.arcana === 'major' ? cardA : cardB;
    const minorCard = cardA.arcana === 'minor' ? cardA : cardB;
    arcanaDynamicTitle = 'Major vs. Minor · Soul Lesson Meets Daily Life';
    arcanaDynamicDetail = `${majorCard.name} frames the broader spiritual or karmic theme, while ${minorCard.name} shows how that lesson plays out in everyday choices and practical routines.`;
  } else if (cardA.suit && cardA.suit === cardB.suit) {
    const suitTitle = cardA.suit.charAt(0).toUpperCase() + cardA.suit.slice(1);
    arcanaDynamicTitle = `Shared ${suitTitle} Suit · Progression Along One Current`;
    arcanaDynamicDetail = `Both cards belong to the Suit of ${suitTitle}, revealing two distinct stages or attitudes within the exact same domain of life.`;
  } else {
    const suitA = cardA.suit ? cardA.suit.charAt(0).toUpperCase() + cardA.suit.slice(1) : 'Minor';
    const suitB = cardB.suit ? cardB.suit.charAt(0).toUpperCase() + cardB.suit.slice(1) : 'Minor';
    arcanaDynamicTitle = `${suitA} vs. ${suitB} · Cross-Domain Contrast`;
    arcanaDynamicDetail = `Comparing ${suitA} against ${suitB} reveals how two separate arenas of daily life—such as heart versus intellect, or craft versus drive—mirror or challenge each other.`;
  }

  // Elemental dynamic
  const elemA = resolveCardElement(cardA);
  const elemB = resolveCardElement(cardB);
  const elemental = describeElementPair(elemA, elemB, cardA.name, cardB.name);

  // Numerology dynamic
  let numerologyTitle = `${formatRankLabel(cardA)} vs. ${formatRankLabel(cardB)}`;
  let numerologyDetail = '';
  if (cardA.number === cardB.number && cardA.arcana === 'minor' && cardB.arcana === 'minor') {
    numerologyTitle = `Shared Numerological Rank (${formatRankLabel(cardA)})`;
    numerologyDetail = `Both cards hold the same position in their respective suits—showing identical developmental tension expressed through ${elemA} versus ${elemB}.`;
  } else if (cardA.number === cardB.number) {
    numerologyTitle = `Matching Number ${cardA.number} Resonance`;
    numerologyDetail = `Sharing the number ${cardA.number} links their spiritual cadence even across different arcana levels.`;
  } else if (Math.abs(cardA.number - cardB.number) === 1 && cardA.arcana === cardB.arcana && cardA.suit === cardB.suit) {
    const earlier = cardA.number < cardB.number ? cardA : cardB;
    const later = cardA.number < cardB.number ? cardB : cardA;
    numerologyTitle = `Sequential Threshold (${earlier.number} → ${later.number})`;
    numerologyDetail = `${later.name} directly evolves out of ${earlier.name}, illustrating the next developmental step along this path.`;
  } else {
    const lower = cardA.number <= cardB.number ? cardA : cardB;
    const higher = cardA.number <= cardB.number ? cardB : cardA;
    numerologyTitle = `Numerological Arc (${formatRankLabel(cardA)} · ${formatRankLabel(cardB)})`;
    numerologyDetail = `${lower.name} sits earlier in its cycle (initiation or emerging tension), whereas ${higher.name} carries fuller culmination, mastery, or ripened consequence.`;
  }

  const nuanceA = uniqueKeywordsA.slice(0, 3).join(', ') || cardA.keywords.slice(0, 2).join(', ');
  const nuanceB = uniqueKeywordsB.slice(0, 3).join(', ') || cardB.keywords.slice(0, 2).join(', ');
  const nuanceSummary =
    sharedKeywords.length > 0
      ? `While both cards touch upon ${sharedKeywords.join(', ')}, ${cardA.name} leans into ${nuanceA} (${elemA}), whereas ${cardB.name} centers on ${nuanceB} (${elemB}).`
      : `${cardA.name} channels ${elemA} through ${nuanceA}, in clear contrast to ${cardB.name}, which expresses ${elemB} via ${nuanceB}.`;

  return {
    sharedKeywords,
    uniqueKeywordsA,
    uniqueKeywordsB,
    arcanaDynamicTitle,
    arcanaDynamicDetail,
    elementalDynamicTitle: elemental.title,
    elementalDynamicDetail: elemental.detail,
    numerologyTitle,
    numerologyDetail,
    nuanceSummary,
  };
};
