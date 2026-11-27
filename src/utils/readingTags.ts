export const MAX_TAGS_PER_READING = 8;
export const MAX_TAG_LENGTH = 32;

export const SUGGESTED_READING_TAGS = [
  'career',
  'relationships',
  'growth',
  'clarity',
  'healing',
  'abundance',
  'creativity',
  'intuition',
] as const;

export function normalizeTagValue(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, MAX_TAG_LENGTH);
}

export function normalizeReadingTags(rawTags?: unknown): string[] {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of rawTags) {
    if (typeof item !== 'string') continue;
    const tag = normalizeTagValue(item);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    normalized.push(tag);
    if (normalized.length >= MAX_TAGS_PER_READING) break;
  }

  return normalized;
}

export function formatTagLabel(tag: string): string {
  const clean = normalizeTagValue(tag);
  return clean ? `#${clean}` : '';
}
