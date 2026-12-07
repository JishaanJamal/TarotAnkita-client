import { READING_MOODS, UiThemeMode } from '../types';

const STONE_MOOD_COLOR_MAP: Record<string, string> = {
  Grateful: '#34d399',
  Hopeful: '#fbbf24',
  Grounded: '#2dd4bf',
  Curious: '#38bdf8',
  'Seeking Clarity': '#f59e0b',
  Reflective: '#a78bfa',
  Anxious: '#fb7185',
  Overwhelmed: '#e879f9',
};

const CELESTIAL_MOOD_COLOR_MAP: Record<string, string> = {
  Grateful: '#047857',
  Hopeful: '#d97706',
  Grounded: '#0f766e',
  Curious: '#0369a1',
  'Seeking Clarity': '#b45309',
  Reflective: '#6d28d9',
  Anxious: '#be123c',
  Overwhelmed: '#a21caf',
};

const FALLBACK_STONE_COLORS = [
  '#fbbf24',
  '#38bdf8',
  '#34d399',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
];

const FALLBACK_CELESTIAL_COLORS = [
  '#b45309',
  '#0369a1',
  '#047857',
  '#6d28d9',
  '#be123c',
  '#0f766e',
];

export const MOOD_SHORT_LABELS: Record<string, string> = {
  'Seeking Clarity': 'Clarity',
  Reflective: 'Reflect',
  Anxious: 'Anxious',
  Hopeful: 'Hopeful',
  Overwhelmed: 'Overwh.',
  Grateful: 'Grateful',
  Grounded: 'Grounded',
  Curious: 'Curious',
};

export function getMoodColor(mood: string, uiTheme: UiThemeMode = 'stone'): string {
  const cleaned = mood.trim();
  const isDark = uiTheme === 'stone';
  const map = isDark ? STONE_MOOD_COLOR_MAP : CELESTIAL_MOOD_COLOR_MAP;
  if (map[cleaned]) {
    return map[cleaned];
  }

  let hash = 0;
  for (let i = 0; i < cleaned.length; i += 1) {
    hash = (hash * 31 + cleaned.charCodeAt(i)) >>> 0;
  }
  const fallbacks = isDark ? FALLBACK_STONE_COLORS : FALLBACK_CELESTIAL_COLORS;
  return fallbacks[hash % fallbacks.length];
}

export function getShortMoodLabel(mood: string): string {
  const cleaned = mood.trim();
  if (MOOD_SHORT_LABELS[cleaned]) {
    return MOOD_SHORT_LABELS[cleaned];
  }
  return cleaned.length > 9 ? `${cleaned.slice(0, 8)}…` : cleaned;
}

export function sortMoodKeysCanonical(moods: string[]): string[] {
  const orderIndex = new Map<string, number>();
  READING_MOODS.forEach((m, idx) => orderIndex.set(m, idx));

  return [...moods].sort((a, b) => {
    const idxA = orderIndex.get(a);
    const idxB = orderIndex.get(b);
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return a.localeCompare(b);
  });
}
