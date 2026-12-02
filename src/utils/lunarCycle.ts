export type LunarPhaseId =
  | 'new-moon'
  | 'waxing-crescent'
  | 'first-quarter'
  | 'waxing-gibbous'
  | 'full-moon'
  | 'waning-gibbous'
  | 'last-quarter'
  | 'waning-crescent';

export interface LunarCycleSnapshot {
  phaseId: LunarPhaseId;
  phaseIndex: number; // 0..7
  phaseName: string;
  phaseDirection: 'New Dark' | 'Waxing' | 'Full Peak' | 'Waning';
  phaseProgress: number; // 0..1 across synodic month (0 = new moon, 0.5 = full moon)
  illuminationPercent: number; // 0..100 integer
  lunarAgeDays: number; // 0..29.53
  daysToNextFullMoon: number;
  daysToNextNewMoon: number;
  elementAffinity: string;
  tarotArchetype: string;
  practitionerGuidance: string;
  recommendedSpreadTip: string;
  suggestedIntention: string;
}

export interface LunarPhaseDescriptor {
  id: LunarPhaseId;
  name: string;
  direction: LunarCycleSnapshot['phaseDirection'];
  elementAffinity: string;
  tarotArchetype: string;
  practitionerGuidance: string;
  recommendedSpreadTip: string;
  suggestedIntention: string;
}

// Jean Meeus synodic epoch: 2000-01-06 18:14 UTC
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
export const SYNODIC_MONTH_DAYS = 29.530588853;
const MS_PER_DAY = 86_400_000;

export const LUNAR_PHASES: readonly LunarPhaseDescriptor[] = [
  {
    id: 'new-moon',
    name: 'New Moon',
    direction: 'New Dark',
    elementAffinity: 'Spirit & Earth',
    tarotArchetype: 'The Fool · Blank Threshold',
    practitionerGuidance:
      'Dark sky energy favors quiet seed-setting, honest intentions, and open-ended inquiry before momentum builds.',
    recommendedSpreadTip: 'One-Card Pull or Three-Card Seed Spread',
    suggestedIntention:
      'What quiet seed or new direction is asking for my commitment in this lunar cycle?',
  },
  {
    id: 'waxing-crescent',
    name: 'Waxing Crescent',
    direction: 'Waxing',
    elementAffinity: 'Air · First Spark',
    tarotArchetype: 'The Magician · Gathering Focus',
    practitionerGuidance:
      'Early light supports clarifying priorities, naming resources at hand, and taking deliberate first steps.',
    recommendedSpreadTip: 'Three-Card Mind / Body / Next Step',
    suggestedIntention:
      'Which resource or skill should I focus on first to bring my current intention into motion?',
  },
  {
    id: 'first-quarter',
    name: 'First Quarter',
    direction: 'Waxing',
    elementAffinity: 'Fire · Decisive Action',
    tarotArchetype: 'The Chariot · Turning Point',
    practitionerGuidance:
      'Half-lit tension highlights obstacles and choices; readings work best when framed around action and courage.',
    recommendedSpreadTip: 'Crossroads or Five-Card Action Spread',
    suggestedIntention:
      'What tension or decision point requires decisive action from me right now?',
  },
  {
    id: 'waxing-gibbous',
    name: 'Waxing Gibbous',
    direction: 'Waxing',
    elementAffinity: 'Fire & Earth · Refinement',
    tarotArchetype: 'Strength · Steady Craft',
    practitionerGuidance:
      'Building illumination favors refining strategy, adjusting course, and noticing what needs patience before culmination.',
    recommendedSpreadTip: 'Five-Card Alignment & Adjustment',
    suggestedIntention:
      'What subtle adjustment will strengthen my trajectory before this cycle reaches its peak?',
  },
  {
    id: 'full-moon',
    name: 'Full Moon',
    direction: 'Full Peak',
    elementAffinity: 'Water & Light · Culmination',
    tarotArchetype: 'The Moon · Clear Mirror',
    practitionerGuidance:
      'Peak illumination brings hidden patterns, emotional truths, and ripening outcomes cleanly into view.',
    recommendedSpreadTip: 'Celtic Cross or Full Illumination Spread',
    suggestedIntention:
      'What truth or emotional pattern is fully illuminated for me to recognize and honor now?',
  },
  {
    id: 'waning-gibbous',
    name: 'Waning Gibbous',
    direction: 'Waning',
    elementAffinity: 'Water · Integration',
    tarotArchetype: 'Temperance · Measured Harvest',
    practitionerGuidance:
      'Receding light invites gratitude, sharing insight, and integrating recent lessons without rushing forward.',
    recommendedSpreadTip: 'Three-Card Lesson / Gratitude / Share',
    suggestedIntention:
      'What wisdom from recent experiences am I ready to integrate and share clearly?',
  },
  {
    id: 'last-quarter',
    name: 'Last Quarter',
    direction: 'Waning',
    elementAffinity: 'Air · Release',
    tarotArchetype: 'Justice · Honest Clearing',
    practitionerGuidance:
      'Balanced shadow supports pruning commitments, forgiving friction, and releasing what no longer serves.',
    recommendedSpreadTip: 'Three-Card Keep / Release / Restore',
    suggestedIntention:
      'What habit, obligation, or assumption is ready to be released with clarity?',
  },
  {
    id: 'waning-crescent',
    name: 'Waning Crescent',
    direction: 'Waning',
    elementAffinity: 'Water & Spirit · Rest',
    tarotArchetype: 'The Hermit · Quiet Lantern',
    practitionerGuidance:
      'Soft waning sliver favors rest, dreamwork, shadow reflection, and gentle closure ahead of the New Moon.',
    recommendedSpreadTip: 'One-Card Reflection or Shadow Sanctuary',
    suggestedIntention:
      'Where do I need stillness and restorative rest before the next lunar cycle begins?',
  },
] as const;

export function getLunarCycleSnapshot(date: Date = new Date()): LunarCycleSnapshot {
  const daysSinceEpoch = (date.getTime() - KNOWN_NEW_MOON_MS) / MS_PER_DAY;
  const rawCycles = daysSinceEpoch / SYNODIC_MONTH_DAYS;
  const phaseProgress = ((rawCycles % 1) + 1) % 1; // 0..1
  const lunarAgeDays = phaseProgress * SYNODIC_MONTH_DAYS;

  // Illumination fraction: 0 at new moon (0), 1 at full moon (0.5)
  const illuminationFraction = 0.5 * (1 - Math.cos(2 * Math.PI * phaseProgress));
  const illuminationPercent = Math.round(illuminationFraction * 100);

  // Map 0..1 into 8 symmetric sectors centered on 0, 1/8, 2/8, ..., 7/8
  const phaseIndex = Math.floor(phaseProgress * 8 + 0.5) % 8;
  const descriptor = LUNAR_PHASES[phaseIndex];

  const halfCycleDays = SYNODIC_MONTH_DAYS / 2;
  const daysToNextFullMoon =
    lunarAgeDays <= halfCycleDays
      ? halfCycleDays - lunarAgeDays
      : SYNODIC_MONTH_DAYS - lunarAgeDays + halfCycleDays;

  const daysToNextNewMoon =
    lunarAgeDays === 0 ? SYNODIC_MONTH_DAYS : SYNODIC_MONTH_DAYS - lunarAgeDays;

  return {
    phaseId: descriptor.id,
    phaseIndex,
    phaseName: descriptor.name,
    phaseDirection: descriptor.direction,
    phaseProgress,
    illuminationPercent,
    lunarAgeDays,
    daysToNextFullMoon,
    daysToNextNewMoon,
    elementAffinity: descriptor.elementAffinity,
    tarotArchetype: descriptor.tarotArchetype,
    practitionerGuidance: descriptor.practitionerGuidance,
    recommendedSpreadTip: descriptor.recommendedSpreadTip,
    suggestedIntention: descriptor.suggestedIntention,
  };
}
