import { TarotCard } from '../types';

interface ThemePalette {
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  primary: string;
  secondary: string;
  glow: string;
  frame: string;
}

const THEME_PALETTES: Record<string, ThemePalette> = {
  'classic-gold': {
    bgStart: '#14110f',
    bgMid: '#1f1810',
    bgEnd: '#0c0a09',
    primary: '#f5c451',
    secondary: '#d97706',
    glow: 'rgba(245, 196, 81, 0.22)',
    frame: '#b45309',
  },
  'lunar-obsidian': {
    bgStart: '#0b1021',
    bgMid: '#17203d',
    bgEnd: '#060913',
    primary: '#f3d999',
    secondary: '#94a3b8',
    glow: 'rgba(148, 163, 184, 0.24)',
    frame: '#64748b',
  },
  'botanical-emerald': {
    bgStart: '#061a14',
    bgMid: '#0d2e24',
    bgEnd: '#040e0b',
    primary: '#eab308',
    secondary: '#34d399',
    glow: 'rgba(52, 211, 153, 0.2)',
    frame: '#10b981',
  },
  'astral-crimson': {
    bgStart: '#230912',
    bgMid: '#3a0e1d',
    bgEnd: '#120409',
    primary: '#fbbf24',
    secondary: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.22)',
    frame: '#be123c',
  },
};

function hashCardKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function toRoman(num: number): string {
  if (num === 0) return '0';
  const numerals: [number, string][] = [
    [20, 'XX'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = num;
  let out = '';
  for (const [val, sym] of numerals) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

function buildPolygonPoints(cx: number, cy: number, r: number, sides: number, rotationDeg: number): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = ((rotationDeg + (360 / sides) * i) * Math.PI) / 180;
    const x = (cx + Math.cos(angle) * r).toFixed(2);
    const y = (cy + Math.sin(angle) * r).toFixed(2);
    pts.push(`${x},${y}`);
  }
  return pts.join(' ');
}

function buildStarBurst(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  rotDeg: number
): string {
  const total = points * 2;
  const coords: string[] = [];
  for (let i = 0; i < total; i++) {
    const radius = i % 2 === 0 ? outerR : innerR;
    const angle = ((rotDeg + (360 / total) * i) * Math.PI) / 180;
    const x = (cx + Math.cos(angle) * radius).toFixed(2);
    const y = (cy + Math.sin(angle) * radius).toFixed(2);
    coords.push(`${x},${y}`);
  }
  return coords.join(' ');
}

function getSuitSigilSvg(card: TarotCard, primary: string, secondary: string): string {
  if (card.arcana === 'major') {
    return `
      <circle cx="180" cy="300" r="24" fill="none" stroke="${primary}" stroke-width="1.6" />
      <polygon points="${buildStarBurst(180, 300, 21, 9, 8, (card.number * 15) % 45)}" fill="${primary}" fill-opacity="0.22" stroke="${primary}" stroke-width="1.2" />
      <circle cx="180" cy="300" r="5" fill="${secondary}" />
    `;
  }
  switch (card.suit) {
    case 'wands':
      return `
        <line x1="180" y1="266" x2="180" y2="334" stroke="${primary}" stroke-width="2.4" stroke-linecap="round" />
        <path d="M180 264 C192 276, 190 292, 180 300 C170 292, 168 276, 180 264 Z" fill="${secondary}" fill-opacity="0.35" stroke="${primary}" stroke-width="1.4" />
        <circle cx="180" cy="316" r="6" fill="none" stroke="${primary}" stroke-width="1.4" />
      `;
    case 'cups':
      return `
        <path d="M160 280 H200 C200 302, 190 310, 180 310 C170 310, 160 302, 160 280 Z" fill="${secondary}" fill-opacity="0.28" stroke="${primary}" stroke-width="1.6" />
        <line x1="180" y1="310" x2="180" y2="328" stroke="${primary}" stroke-width="1.8" />
        <line x1="168" y1="328" x2="192" y2="328" stroke="${primary}" stroke-width="1.8" stroke-linecap="round" />
        <path d="M172 270 A10 10 0 0 0 188 270" fill="none" stroke="${primary}" stroke-width="1.4" />
      `;
    case 'swords':
      return `
        <line x1="180" y1="262" x2="180" y2="334" stroke="${primary}" stroke-width="2.2" />
        <polygon points="180,256 185,268 175,268" fill="${primary}" />
        <path d="M162 316 Q180 310 198 316" fill="none" stroke="${secondary}" stroke-width="2" stroke-linecap="round" />
        <circle cx="180" cy="336" r="4" fill="${primary}" />
      `;
    case 'pentacles':
    default:
      return `
        <circle cx="180" cy="300" r="24" fill="${secondary}" fill-opacity="0.16" stroke="${primary}" stroke-width="1.6" />
        <polygon points="${buildStarBurst(180, 300, 21, 8, 5, -90)}" fill="none" stroke="${primary}" stroke-width="1.4" />
      `;
  }
}

const dataUriCache = new Map<string, string>();

export function generateUniqueCardBackDataUri(card: TarotCard, themeId = 'classic-gold'): string {
  const cacheKey = `${card.id}__${themeId}`;
  const cached = dataUriCache.get(cacheKey);
  if (cached) return cached;

  const palette = THEME_PALETTES[themeId] || THEME_PALETTES['classic-gold'];
  const seed = hashCardKey(card.id);
  const starPoints = 6 + (seed % 7); // 6 to 12 unique points
  const polySides = 3 + ((seed >> 4) % 6); // Triangle to octagon
  const polyRot = (seed >> 7) % 60;
  const starRot = (seed >> 11) % 30;
  const ringCount = 2 + ((seed >> 14) % 3);
  const hueOffset = ((seed >> 17) % 36) - 18;
  const codePrefix = card.arcana === 'major' ? 'ARC' : (card.suit || 'MIN').slice(0, 3).toUpperCase();
  const serialCode = `${codePrefix}-${String(card.number).padStart(2, '0')}-${(seed % 899 + 100).toString(36).toUpperCase()}`;
  const romanLabel = toRoman(card.number);

  // Build unique radial rays
  const rayCount = 8 + (seed % 9) * 2;
  let raysSvg = '';
  for (let i = 0; i < rayCount; i++) {
    const angle = ((i * (360 / rayCount) + (seed % 15)) * Math.PI) / 180;
    const inner = 48 + ((seed + i) % 10);
    const outer = 112 + (((seed >> 3) + i * 7) % 24);
    const x1 = (180 + Math.cos(angle) * inner).toFixed(1);
    const y1 = (300 + Math.sin(angle) * inner).toFixed(1);
    const x2 = (180 + Math.cos(angle) * outer).toFixed(1);
    const y2 = (300 + Math.sin(angle) * outer).toFixed(1);
    raysSvg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${palette.primary}" stroke-opacity="${i % 2 === 0 ? '0.45' : '0.2'}" stroke-width="0.9" />`;
  }

  // Unique orbital dots seeded per card
  let starsSvg = '';
  for (let i = 0; i < 14; i++) {
    const angle = (((seed >> (i % 12)) + i * 25.7) * Math.PI) / 180;
    const dist = 58 + ((seed * (i + 3)) % 95);
    const sx = (180 + Math.cos(angle) * dist).toFixed(1);
    const sy = (300 + Math.sin(angle) * (dist * 1.45)).toFixed(1);
    const sr = (0.9 + ((seed + i) % 3) * 0.6).toFixed(1);
    starsSvg += `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${i % 3 === 0 ? palette.secondary : palette.primary}" fill-opacity="0.7" />`;
  }

  let ringsSvg = '';
  for (let r = 0; r < ringCount; r++) {
    const radius = 56 + r * 22;
    ringsSvg += `<circle cx="180" cy="300" r="${radius}" fill="none" stroke="${r % 2 === 0 ? palette.primary : palette.secondary}" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="${r % 2 === 1 ? '4 4' : ''}" />`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 600" width="360" height="600">
    <defs>
      <linearGradient id="bg_${seed}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${palette.bgStart}" />
        <stop offset="50%" stop-color="${palette.bgMid}" />
        <stop offset="100%" stop-color="${palette.bgEnd}" />
      </linearGradient>
      <radialGradient id="aura_${seed}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="${palette.glow}" />
        <stop offset="100%" stop-color="transparent" />
      </radialGradient>
    </defs>

    <rect width="360" height="600" rx="22" fill="url(#bg_${seed})" />
    <rect width="360" height="600" rx="22" fill="url(#aura_${seed})" style="filter:hue-rotate(${hueOffset}deg)" />

    <!-- Outer Filigree Borders -->
    <rect x="14" y="14" width="332" height="572" rx="16" fill="none" stroke="${palette.primary}" stroke-width="1.5" stroke-opacity="0.7" />
    <rect x="22" y="22" width="316" height="556" rx="12" fill="none" stroke="${palette.frame}" stroke-width="0.9" stroke-opacity="0.55" stroke-dasharray="3 3" />

    <!-- Top & Bottom Sacred Arches -->
    <path d="M40 92 Q180 34 320 92" fill="none" stroke="${palette.primary}" stroke-width="1.2" stroke-opacity="0.55" />
    <path d="M40 508 Q180 566 320 508" fill="none" stroke="${palette.primary}" stroke-width="1.2" stroke-opacity="0.55" />

    <!-- Corner Constellations & Stars -->
    ${starsSvg}

    <!-- Unique Mandala Core -->
    <g>
      ${raysSvg}
      ${ringsSvg}
      <polygon points="${buildPolygonPoints(180, 300, 92, polySides, polyRot)}" fill="none" stroke="${palette.secondary}" stroke-width="1.1" stroke-opacity="0.65" />
      <polygon points="${buildPolygonPoints(180, 300, 92, polySides, polyRot + 180 / polySides)}" fill="none" stroke="${palette.primary}" stroke-width="0.9" stroke-opacity="0.5" />
      <polygon points="${buildStarBurst(180, 300, 68, 36, starPoints, starRot)}" fill="${palette.primary}" fill-opacity="0.08" stroke="${palette.primary}" stroke-width="1.2" stroke-opacity="0.75" />
      ${getSuitSigilSvg(card, palette.primary, palette.secondary)}
    </g>

    <!-- Unique Card Crest Numerals & Seal -->
    <g font-family="Georgia, serif" text-anchor="middle" fill="${palette.primary}">
      <text x="180" y="64" font-size="14" letter-spacing="4" opacity="0.88">${romanLabel}</text>
      <text x="180" y="544" font-size="10" font-family="monospace" letter-spacing="2.5" opacity="0.75">${serialCode}</text>
      <text x="180" y="564" font-size="9" font-family="monospace" letter-spacing="3" opacity="0.5">ANKITA SWAMI DECK</text>
    </g>
  </svg>`;

  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  dataUriCache.set(cacheKey, uri);
  return uri;
}
