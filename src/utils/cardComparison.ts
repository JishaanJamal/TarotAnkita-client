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

export interface CardImagerySymbolismProfile {
  visualMotifTitle: string;
  imageryDescription: string;
  symbolismDescription: string;
  paletteNote: string;
  numerologyArchetype: string;
}

const MAJOR_IMAGERY_SYMBOLISM: Record<
  number,
  { motif: string; imagery: string; symbolism: string }
> = {
  0: {
    motif: 'Radiant Sunburst & Cliff Threshold',
    imagery:
      'A blazing 12-ray sun crowns a high cliff edge, with an upward dotted path leading toward a guiding five-pointed star.',
    symbolism:
      'Represents unconditioned faith before worldly labels—the sunlit zero point where pure potential meets uncharted experience.',
  },
  1: {
    motif: 'Lemniscate Infinity & Four Elemental Altar',
    imagery:
      'An infinity figure-eight hovers above an altar displaying all four suit emblems—wand, cup, sword, and pentacle.',
    symbolism:
      'Embodies conscious alignment ("as above, so below"), signaling that ethereal inspiration can now be forged into tangible craft.',
  },
  2: {
    motif: 'Dual Pillars B & J with Lunar Veil',
    imagery:
      'Twin dark-and-light pillars inscribed B and J frame a horned solar disc crown and a luminous crescent moon resting below.',
    symbolism:
      'Guards the threshold between duality and stillness, symbolizing receptive intuition, esoteric memory, and unspoken inner truth.',
  },
  3: {
    motif: 'Crowned Venus Sigil & Botanical Vines',
    imagery:
      'A central Venus emblem sits beneath a starry halo and six-pointed crown star, framed by ascending organic botanical curves.',
    symbolism:
      'Celebrates living fertility, sensory abundance, and creative gestation rooted in earth rhythms and maternal warmth.',
  },
  4: {
    motif: 'Gilded Stone Throne & Ram Horns',
    imagery:
      'An architectural throne silhouette flanked by curved ram horns encloses a sovereign orb and cross scepter.',
    symbolism:
      'Anchors protective authority, structural clarity, and disciplined stewardship over one’s domain and boundaries.',
  },
  5: {
    motif: 'Triple Papal Cross & Crossed Sanctuary Keys',
    imagery:
      'A three-tiered ceremonial staff rises above two interlocking sanctuary keys of silver and gold.',
    symbolism:
      'Signifies sacred lineage, transmitted teachings, and the keys uniting outer ethical tradition with inner conscience.',
  },
  6: {
    motif: 'Solar Aureole & Twin Harmonized Spheres',
    imagery:
      'Two overlapping circles meet beneath a 12-ray solar disc, forming an illuminated flame-shaped vesica piscis at their center.',
    symbolism:
      'Reflects conscious union, sacred choice, and magnetic alignment between complementary hearts or dual facets of the self.',
  },
  7: {
    motif: 'Starry Canopy & Twin Chariot Wheels',
    imagery:
      'A vaulted celestial canopy shelters a central eight-pointed star framed above two balanced chariot wheels.',
    symbolism:
      'Demonstrates triumphant momentum forged by steering opposing drives with poised, unwavering self-command.',
  },
  8: {
    motif: 'Infinity Crown & Radiant Lion Heart',
    imagery:
      'A golden infinity loop floats above a 12-rayed solar mane cradling a tranquil central heart flame.',
    symbolism:
      'Illustrates quiet, compassionate fortitude—taming instinctual fire through gentleness and steady presence rather than brute force.',
  },
  9: {
    motif: 'Summit Peaks & Star-Lit Lantern',
    imagery:
      'Jagged mountain silhouettes rise behind a suspended six-pointed lantern radiating inner starlight.',
    symbolism:
      'Honors deliberate solitude and contemplative withdrawal, turning inward to illuminate truth one step at a time.',
  },
  10: {
    motif: 'Eight-Spoked Cosmic Wheel',
    imagery:
      'A concentric wheel with eight radial spokes surrounds an illuminated central hub of perpetual motion.',
    symbolism:
      'Mirrors karmic turning points, seasonal cycles, and the timeless center that remains steady while fortune rotates.',
  },
  11: {
    motif: 'Upright Double-Edged Sword & Twin Scales',
    imagery:
      'A vertical sword bisects a horizontal beam suspending two identical balanced weighing pans.',
    symbolism:
      'Embodies impartial truth, ethical cause and effect, and crisp mental discernment free of bias or illusion.',
  },
  12: {
    motif: 'Tau Cross Suspension & Inverted Halo',
    imagery:
      'A vertical cord drops from a horizontal wooden beam into a dashed golden halo encircling stillness.',
    symbolism:
      'Invites voluntary surrender and reframed vision, revealing spiritual illumination when urgent striving pauses.',
  },
  13: {
    motif: 'Mystic Rose Star & Rising Horizon Sun',
    imagery:
      'Twin boundary pillars flank a golden sun cresting the horizon beneath a five-petaled rose star emblem.',
    symbolism:
      'Marks natural, irreversible transformation—clearing stagnant forms so essential life force can dawn anew.',
  },
  14: {
    motif: 'Flowing Alchemical Chalices & Triangle Sigil',
    imagery:
      'Two tilted chalices pour intertwined streams of living water beneath an upright elemental triangle.',
    symbolism:
      'Synthesizes opposing temperaments into patient alchemy, healing extremes through measured grace and harmony.',
  },
  15: {
    motif: 'Inverted Pentagram & Linked Shadow Chains',
    imagery:
      'A circumscribed five-pointed star points downward above two loosely paired oval links along a dashed tether.',
    symbolism:
      'Exposes attachment, shadow desire, and self-imposed bondage—reminding the seeker that the loose chains can be lifted.',
  },
  16: {
    motif: 'Struck Stone Tower & Tilted Crown',
    imagery:
      'A diagonal lightning bolt cleaves a rigid spire, knocking a golden crown sideways into open night air.',
    symbolism:
      'Breaks brittle illusions and false ego structures through sudden awakening, making space for authentic truth.',
  },
  17: {
    motif: 'Eight-Pointed Star & Flowing Waters',
    imagery:
      'A large eight-rayed celestial star flanked by smaller guide stars shines above rippling double streams.',
    symbolism:
      'Bestows serene renewal, cosmic guidance, and unguarded hope flowing freely after upheaval.',
  },
  18: {
    motif: 'Crescent Moon, Twin Towers & Winding Path',
    imagery:
      'A veiled lunar crescent watches over two distant sentinel towers divided by a winding twilight path.',
    symbolism:
      'Navigates the misty realm of dreams, subconscious memory, and intuition where clarity emerges slowly through shadow.',
  },
  19: {
    motif: '16-Rayed Solar Disc & Grounded Horizon',
    imagery:
      'An expansive 16-pointed radiant sun shines brightly above an open, steady horizon line.',
    symbolism:
      'Radiates vitality, joyful transparency, and warm self-expression illuminated by unmistakable truth.',
  },
  20: {
    motif: 'Awakening Horn, Cross Banner & Rising Waves',
    imagery:
      'A celestial trumpet heralds a square cross banner above rising dual arcs of collective renewal.',
    symbolism:
      'Echoes an inner spiritual calling—forgiving the past and answering a higher chapter of integrated purpose.',
  },
  21: {
    motif: 'Laurel Oval Wreath & Four Corner Mandalas',
    imagery:
      'A braided oval wreath encircles a central eight-pointed star framed by four balanced corner rings.',
    symbolism:
      'Culminates the Major Arcana cycle in wholeness, cosmic integration, and harmonious completion across all four elements.',
  },
};

const SUIT_VISUAL_METADATA: Record<
  string,
  {
    palette: string;
    emblemVisual: string;
    suitSymbolism: string;
  }
> = {
  wands: {
    palette: 'Ember-gold and warm burnt-sienna tones on deep obsidian ground',
    emblemVisual: 'budding wooden staves crowned with radiant solar flame',
    suitSymbolism: 'vital willpower, creative spark, ambition, and primal Fire',
  },
  cups: {
    palette: 'Moonlit sapphire and sea-celadon highlights on nocturnal indigo',
    emblemVisual: 'curved ceremonial chalices with lotus-petal rims',
    suitSymbolism: 'emotional resonance, empathy, devotion, and receptive Water',
  },
  swords: {
    palette: 'Silver-steel and slate-ice accents on crisp twilight navy',
    emblemVisual: 'double-edged upright blades with crescent crossguards',
    suitSymbolism: 'mental clarity, decisive truth, discernment, and swift Air',
  },
  pentacles: {
    palette: 'Verdant emerald and gilded brass tones on deep forest stone',
    emblemVisual: 'coined five-pointed talismans set inside protective rings',
    suitSymbolism: 'tangible craft, stewardship, health, and grounded Earth',
  },
};

const MINOR_RANK_ARCHETYPE: Record<number, { title: string; symbolism: string }> = {
  1: {
    title: 'Ace · Crowned Root Seed',
    symbolism: 'Pure undistilled gift of the element appearing as a fresh doorway.',
  },
  2: {
    title: 'Two · Polarity & Choice',
    symbolism: 'Dynamic tension or partnership balancing two emerging possibilities.',
  },
  3: {
    title: 'Three · Initial Synthesis',
    symbolism: 'First visible fruit, collaboration, or expansion beyond duality.',
  },
  4: {
    title: 'Four · Structural Stability',
    symbolism: 'Grounded consolidation, rest, or protective boundaries.',
  },
  5: {
    title: 'Five · Catalyst & Friction',
    symbolism: 'Constructive disruption testing resilience and prompting growth.',
  },
  6: {
    title: 'Six · Harmonized Exchange',
    symbolism: 'Restored flow, reciprocity, victory, or bridging past and future.',
  },
  7: {
    title: 'Seven · Threshold Assessment',
    symbolism: 'Courageous discernment, inner testing, or strategic patience.',
  },
  8: {
    title: 'Eight · Focused Momentum',
    symbolism: 'Dedicated rhythm, rapid movement, or disciplined mastery.',
  },
  9: {
    title: 'Nine · Solitary Culmination',
    symbolism: 'Ripened individual experience standing near the close of a cycle.',
  },
  10: {
    title: 'Ten · Full Cycle Fulfillment',
    symbolism: 'Complete saturation of the suit’s energy before renewal.',
  },
  11: {
    title: 'Page · Heraldic Student',
    symbolism: 'Fresh curiosity, receptive study, and unguarded elemental news.',
  },
  12: {
    title: 'Knight · Winged Messenger',
    symbolism: 'Active pursuit and motion carrying the element into the world.',
  },
  13: {
    title: 'Queen · Receptive Sovereign',
    symbolism: 'Embodied inner mastery nurturing the element with intuitive grace.',
  },
  14: {
    title: 'King · Solar Steward',
    symbolism: 'Authoritative maturity directing the element with steady vision.',
  },
};

export function getCardImageryAndSymbolism(card: TarotCard): CardImagerySymbolismProfile {
  const element = resolveCardElement(card);

  if (card.arcana === 'major') {
    const major = MAJOR_IMAGERY_SYMBOLISM[card.number] || {
      motif: 'Sacred Celestial Arcana Frame',
      imagery:
        'A gilded filigree border frames an archetypal central emblem rendered in luminous violet-obsidian contrast.',
      symbolism: `Channels Major Arcana ${card.name} through ${element}, signaling a pivotal soul archetype.`,
    };

    return {
      visualMotifTitle: major.motif,
      imageryDescription: major.imagery,
      symbolismDescription: card.symbolism || major.symbolism,
      paletteNote: 'Twilight violet, obsidian ground, and gilt solar gold',
      numerologyArchetype: `Major Arcana · Key ${card.number} (${element})`,
    };
  }

  const suitKey = card.suit || 'pentacles';
  const suitMeta = SUIT_VISUAL_METADATA[suitKey] || SUIT_VISUAL_METADATA.pentacles;
  const rankMeta = MINOR_RANK_ARCHETYPE[card.number] || {
    title: `Rank ${card.number}`,
    symbolism: 'Active stage within the elemental journey.',
  };

  let imageryDescription = '';
  let visualMotifTitle = rankMeta.title;

  if (card.number === 1) {
    visualMotifTitle = `Crowned ${suitKey.charAt(0).toUpperCase() + suitKey.slice(1)} Aureole`;
    imageryDescription = `A 16-ray solar aureole and celestial crown frame a single magnified emblem of ${suitMeta.emblemVisual}.`;
  } else if (card.number >= 11) {
    const crownName =
      card.number === 11
        ? 'twin heraldic feather plume'
        : card.number === 12
        ? 'winged shield crest'
        : card.number === 13
        ? 'floral crescent diadem'
        : 'sovereign solar crown';
    imageryDescription = `A double-ringed royal medallion crowned by a ${crownName} encloses one central ${suitKey} emblem.`;
  } else {
    imageryDescription = `${card.number} balanced ${suitMeta.emblemVisual} arranged symmetrically over a luminous elemental mandala.`;
  }

  return {
    visualMotifTitle,
    imageryDescription,
    symbolismDescription:
      card.symbolism ||
      `${rankMeta.symbolism} Expresses ${suitMeta.suitSymbolism} through ${card.keywords
        .slice(0, 3)
        .join(', ')
        .toLowerCase()}.`,
    paletteNote: suitMeta.palette,
    numerologyArchetype: `${rankMeta.title} · ${element}`,
  };
}

