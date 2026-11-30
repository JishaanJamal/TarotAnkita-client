import { TAROT_CARDS } from '../data/tarotCards';
import {
  DailyCardDraw,
  JournalPromptSuggestion,
  ReadingHistoryEntry,
  TarotCard,
} from '../types';
import { getLocalDateKey } from './tarotStorage';

export interface TodaysDrawnCardContext {
  cardId: string;
  cardName: string;
  isReversed: boolean;
  positionTitle: string;
  spreadName: string;
  mood?: string;
  question?: string;
  image: string;
  cardMeta?: TarotCard;
}

function getElementalEmotionalCue(card?: TarotCard, isReversed?: boolean): {
  focusLabel: string;
  cue: string;
} {
  const suit = card?.suit;
  const element = (card?.element || '').toLowerCase();

  if (card?.arcana === 'major') {
    return {
      focusLabel: isReversed ? 'Inner Threshold' : 'Soul Resonance',
      cue: isReversed
        ? 'Notice any subtle hesitation or quiet resistance beneath the surface today.'
        : 'Explore what larger emotional chapter this archetype is spotlighting in your life.',
    };
  }

  if (suit === 'cups' || element.includes('water')) {
    return {
      focusLabel: 'Emotional Tides',
      cue: isReversed
        ? 'Give yourself permission to name feelings you have been holding back or soothing privately.'
        : 'Trace what your heart is craving, forgiving, or ready to feel openly today.',
    };
  }

  if (suit === 'wands' || element.includes('fire')) {
    return {
      focusLabel: 'Vitality & Desire',
      cue: isReversed
        ? 'Check in with your energy reserves and notice where frustration or fatigue needs care.'
        : 'Reflect on what sparks genuine warmth, courage, and aliveness in you right now.',
    };
  }

  if (suit === 'swords' || element.includes('air')) {
    return {
      focusLabel: 'Inner Narrative',
      cue: isReversed
        ? 'Examine an unspoken worry or self-critical story with gentler, honest curiosity.'
        : 'Put words to a truth you are ready to see clearly without judgment.',
    };
  }

  return {
    focusLabel: 'Grounded Presence',
    cue: isReversed
      ? 'Notice where instability or overexertion is asking you to slow down and simplify.'
      : 'Anchor your reflections in what feels steady, supportive, and tangible in your body today.',
  };
}

export function collectTodaysCardsContext(
  readingHistory: ReadingHistoryEntry[],
  dailyDraw?: DailyCardDraw | null,
  dailyCard?: TarotCard | null,
  todayKey: string = getLocalDateKey()
): {
  todaysReadings: ReadingHistoryEntry[];
  todaysCards: TodaysDrawnCardContext[];
} {
  const todaysReadings = readingHistory.filter((entry) => {
    if (!entry.timestamp) return false;
    const parsed = new Date(entry.timestamp);
    if (Number.isNaN(parsed.getTime())) return false;
    return getLocalDateKey(parsed) === todayKey;
  });

  const seen = new Set<string>();
  const todaysCards: TodaysDrawnCardContext[] = [];

  for (const entry of todaysReadings) {
    for (const c of entry.drawnCards) {
      const dedupeKey = `${c.cardId}::${c.isReversed ? 'rev' : 'up'}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const cardMeta = TAROT_CARDS.find((card) => card.id === c.cardId);
      todaysCards.push({
        cardId: c.cardId,
        cardName: c.cardName || cardMeta?.name || 'Tarot Card',
        isReversed: Boolean(c.isReversed),
        positionTitle: c.positionTitle || 'Drawn Card',
        spreadName: entry.spreadName || 'Tarot Reading',
        mood: entry.mood,
        question: entry.question,
        image: c.image || cardMeta?.image || '',
        cardMeta,
      });
    }
  }

  if (dailyDraw && dailyDraw.date === todayKey && dailyCard) {
    const dedupeKey = `${dailyCard.id}::${dailyDraw.isReversed ? 'rev' : 'up'}`;
    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      todaysCards.unshift({
        cardId: dailyCard.id,
        cardName: dailyCard.name,
        isReversed: dailyDraw.isReversed,
        positionTitle: 'Card of the Day',
        spreadName: 'Daily Card Guidance',
        image: dailyCard.image,
        cardMeta: dailyCard,
      });
    }
  }

  return { todaysReadings, todaysCards };
}

export function buildDailyJournalPrompts(
  todaysCards: TodaysDrawnCardContext[],
  todaysReadings: ReadingHistoryEntry[]
): JournalPromptSuggestion[] {
  if (todaysCards.length === 0) {
    return [
      {
        id: 'baseline-emotional-checkin',
        focusLabel: 'Emotional Check-In',
        title: 'Naming What Is Present Today',
        question:
          'Before drawing a card today, what emotion feels loudest in your body right now, and what does it quietly need from you?',
        emotionalCue: 'Draw your Daily Card or a spread to unlock card-specific reflective prompts.',
        source: 'curated',
      },
      {
        id: 'baseline-release',
        focusLabel: 'Gentle Release',
        title: 'Setting Down Heavy Expectations',
        question:
          'Where have you been carrying tension or trying to force an answer this week, and how would it feel to soften around it today?',
        emotionalCue: 'Write freely without editing—let honesty lead rather than perfection.',
        source: 'curated',
      },
    ];
  }

  const prompts: JournalPromptSuggestion[] = [];

  todaysCards.slice(0, 6).forEach((item, index) => {
    const keywords = item.cardMeta?.keywords?.slice(0, 3) || [];
    const keywordPhrase =
      keywords.length > 0 ? keywords.join(', ').toLowerCase() : 'inner awareness';
    const { focusLabel, cue } = getElementalEmotionalCue(item.cardMeta, item.isReversed);
    const orientationLabel = item.isReversed ? 'Reversed' : 'Upright';
    const moodClause = item.mood
      ? ` Given that you entered your reading feeling ${item.mood.toLowerCase()},`
      : '';
    const positionClause =
      item.positionTitle && item.positionTitle !== 'Card of the Day'
        ? ` in the "${item.positionTitle}" position`
        : '';

    const question = item.isReversed
      ? `${item.cardName} appeared Reversed${positionClause}, touching themes of ${keywordPhrase}.${moodClause} where in your daily life are you resisting or feeling drained around this theme, and what gentle boundary or self-compassion would ease that tension today?`
      : `${item.cardName} (${orientationLabel}) appeared${positionClause}, illuminating ${keywordPhrase}.${moodClause} what specific moment, relationship, or decision today mirrors this card's energy—and what honest feeling rises when you sit with it?`;

    prompts.push({
      id: `card_${item.cardId}_${item.isReversed ? 'rev' : 'up'}_${index}`,
      focusLabel,
      title: `${item.cardName}${item.isReversed ? ' (Reversed)' : ''} · ${focusLabel}`,
      question,
      emotionalCue: cue,
      cardId: item.cardId,
      cardName: item.cardName,
      isReversed: item.isReversed,
      source: 'curated',
    });
  });

  if (todaysCards.length >= 2) {
    const names = todaysCards.slice(0, 4).map((c) => c.cardName);
    const uniqueMoods = Array.from(
      new Set(
        todaysReadings
          .map((r) => (r.mood || '').trim())
          .filter(Boolean)
      )
    );
    const moodPart =
      uniqueMoods.length > 0
        ? ` alongside your recorded mood (${uniqueMoods.join(', ')})`
        : '';

    prompts.unshift({
      id: 'daily_emotional_synthesis',
      focusLabel: 'Daily Emotional Thread',
      title: `Weaving Today's Cards (${names.join(' + ')})`,
      question: `Looking at ${names.join(', ')} together today${moodPart}, what recurring emotional need or unspoken truth connects these cards right now, and what is one small, kind action you can take for yourself before tonight?`,
      emotionalCue:
        'Connect the dots between your heart, body, and daily choices rather than analyzing each card in isolation.',
      cardId: todaysCards[0].cardId,
      cardName: names.join(' · '),
      source: 'curated',
    });
  } else {
    const solo = todaysCards[0];
    prompts.push({
      id: `compassion_${solo.cardId}`,
      focusLabel: 'Compassionate Action',
      title: `Carrying ${solo.cardName} Into Tonight`,
      question: `If ${solo.cardName}${solo.isReversed ? ' (Reversed)' : ''} were a supportive friend sitting beside you today, what reassurance would it offer your current emotional state—and how can you honor that advice before sleep?`,
      emotionalCue: 'End with one grounded sentence of self-trust or gratitude.',
      cardId: solo.cardId,
      cardName: solo.cardName,
      isReversed: solo.isReversed,
      source: 'curated',
    });
  }

  return prompts;
}
