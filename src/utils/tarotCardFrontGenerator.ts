import { ArcanaType, SuitType } from '../types';

export interface TarotCardFrontSpec {
  id?: string;
  name: string;
  number?: number;
  arcana?: ArcanaType;
  suit?: SuitType;
  element?: string;
}

interface FrontPalette {
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  accent: string;
  accentSoft: string;
  secondary: string;
  border: string;
  bannerBg: string;
  text: string;
}

const MAJOR_PALETTE: FrontPalette = {
  bgTop: '#13101d',
  bgMid: '#1f182e',
  bgBottom: '#0d0b14',
  accent: '#f5c451',
  accentSoft: 'rgba(245, 196, 81, 0.2)',
  secondary: '#e9d5ff',
  border: '#d97706',
  bannerBg: '#181224',
  text: '#fef3c7',
};

const SUIT_PALETTES: Record<SuitType, FrontPalette> = {
  wands: {
    bgTop: '#1f100b',
    bgMid: '#2e1810',
    bgBottom: '#120906',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 146, 60, 0.22)',
    secondary: '#fb923c',
    border: '#d97706',
    bannerBg: '#23120c',
    text: '#ffedd5',
  },
  cups: {
    bgTop: '#0a1821',
    bgMid: '#112a38',
    bgBottom: '#060f15',
    accent: '#7dd3fc',
    accentSoft: 'rgba(56, 189, 248, 0.2)',
    secondary: '#f5c451',
    border: '#0284c7',
    bannerBg: '#0c1f2b',
    text: '#e0f2fe',
  },
  swords: {
    bgTop: '#111622',
    bgMid: '#1c2538',
    bgBottom: '#0a0e16',
    accent: '#e2e8f0',
    accentSoft: 'rgba(148, 163, 184, 0.22)',
    secondary: '#93c5fd',
    border: '#64748b',
    bannerBg: '#141c2b',
    text: '#f1f5f9',
  },
  pentacles: {
    bgTop: '#0b1913',
    bgMid: '#132b20',
    bgBottom: '#060f0b',
    accent: '#eab308',
    accentSoft: 'rgba(52, 211, 153, 0.2)',
    secondary: '#34d399',
    border: '#059669',
    bannerBg: '#0e2018',
    text: '#dcfce7',
  },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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
  let rem = Math.max(0, Math.floor(num));
  let out = '';
  for (const [val, sym] of numerals) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

function starPolygon(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  rotDeg = -90
): string {
  const total = points * 2;
  const coords: string[] = [];
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = ((rotDeg + (360 / total) * i) * Math.PI) / 180;
    coords.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return coords.join(' ');
}

function stripLeadingNumeral(name: string): string {
  return name.replace(/^(0|[IVX]+)\.\s+/i, '').trim();
}

function inferNumberFromName(name: string, fallback = 1): number {
  const lower = name.toLowerCase();
  const wordMap: Record<string, number> = {
    ace: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    page: 11,
    knight: 12,
    queen: 13,
    king: 14,
  };
  for (const [word, num] of Object.entries(wordMap)) {
    if (lower.startsWith(`${word} of `)) return num;
  }
  return fallback;
}

function renderSuitGlyph(
  suit: SuitType,
  cx: number,
  cy: number,
  scale: number,
  p: FrontPalette
): string {
  switch (suit) {
    case 'wands':
      return `<g transform="translate(${cx},${cy}) scale(${scale})">
        <line x1="0" y1="-26" x2="0" y2="26" stroke="${p.accent}" stroke-width="4" stroke-linecap="round" />
        <path d="M0 -34 C9 -22, 8 -10, 0 -2 C-8 -10, -9 -22, 0 -34 Z" fill="${p.secondary}" fill-opacity="0.7" stroke="${p.accent}" stroke-width="1.6" />
        <path d="M0 -8 C10 -12, 13 -5, 6 2" fill="none" stroke="${p.secondary}" stroke-width="2" stroke-linecap="round" />
        <path d="M0 6 C-10 2, -13 9, -6 16" fill="none" stroke="${p.secondary}" stroke-width="2" stroke-linecap="round" />
        <circle cx="0" cy="26" r="3.5" fill="${p.accent}" />
      </g>`;
    case 'cups':
      return `<g transform="translate(${cx},${cy}) scale(${scale})">
        <path d="M-18 -18 H18 C18 4, 10 12, 0 12 C-10 12, -18 4, -18 -18 Z" fill="${p.accent}" fill-opacity="0.24" stroke="${p.accent}" stroke-width="2.2" />
        <path d="M-12 -18 Q0 -11 12 -18" fill="none" stroke="${p.secondary}" stroke-width="1.6" />
        <line x1="0" y1="12" x2="0" y2="26" stroke="${p.accent}" stroke-width="2.6" />
        <ellipse cx="0" cy="27" rx="13" ry="3.5" fill="${p.accent}" fill-opacity="0.35" stroke="${p.accent}" stroke-width="1.8" />
        <path d="M-7 -27 Q0 -34 7 -27 Q0 -21 -7 -27 Z" fill="${p.secondary}" fill-opacity="0.8" />
      </g>`;
    case 'swords':
      return `<g transform="translate(${cx},${cy}) scale(${scale})">
        <polygon points="0,-34 5,-20 4,14 -4,14 -5,-20" fill="${p.accent}" fill-opacity="0.28" stroke="${p.accent}" stroke-width="1.8" />
        <line x1="0" y1="-31" x2="0" y2="14" stroke="${p.secondary}" stroke-width="1.2" />
        <path d="M-17 15 Q0 9 17 15" fill="none" stroke="${p.secondary}" stroke-width="3" stroke-linecap="round" />
        <line x1="0" y1="15" x2="0" y2="28" stroke="${p.accent}" stroke-width="2.6" />
        <circle cx="0" cy="31" r="4" fill="${p.secondary}" stroke="${p.accent}" stroke-width="1.4" />
      </g>`;
    case 'pentacles':
    default:
      return `<g transform="translate(${cx},${cy}) scale(${scale})">
        <circle cx="0" cy="0" r="24" fill="${p.accent}" fill-opacity="0.16" stroke="${p.accent}" stroke-width="2.2" />
        <circle cx="0" cy="0" r="19" fill="none" stroke="${p.secondary}" stroke-width="1.1" stroke-opacity="0.75" />
        <polygon points="${starPolygon(0, 0, 17, 7, 5, -90)}" fill="${p.secondary}" fill-opacity="0.25" stroke="${p.accent}" stroke-width="1.6" />
      </g>`;
  }
}

const PIP_COORDINATES: Record<number, [number, number][]> = {
  1: [[180, 295]],
  2: [
    [180, 222],
    [180, 368],
  ],
  3: [
    [180, 205],
    [130, 358],
    [230, 358],
  ],
  4: [
    [132, 222],
    [228, 222],
    [132, 365],
    [228, 365],
  ],
  5: [
    [126, 212],
    [234, 212],
    [180, 295],
    [126, 378],
    [234, 378],
  ],
  6: [
    [132, 204],
    [228, 204],
    [132, 295],
    [228, 295],
    [132, 386],
    [228, 386],
  ],
  7: [
    [126, 222],
    [234, 222],
    [180, 192],
    [126, 304],
    [234, 304],
    [126, 388],
    [234, 388],
  ],
  8: [
    [132, 188],
    [228, 188],
    [132, 258],
    [228, 258],
    [132, 328],
    [228, 328],
    [132, 398],
    [228, 398],
  ],
  9: [
    [118, 204],
    [242, 204],
    [118, 270],
    [242, 270],
    [180, 295],
    [118, 336],
    [242, 336],
    [118, 402],
    [242, 402],
  ],
  10: [
    [116, 194],
    [244, 194],
    [180, 232],
    [116, 274],
    [244, 274],
    [116, 344],
    [244, 344],
    [180, 376],
    [116, 412],
    [244, 412],
  ],
};

function renderMinorCenterArtwork(suit: SuitType, num: number, p: FrontPalette): string {
  if (num === 1) {
    // Ace: radiant crowned celestial aura
    const rays = Array.from({ length: 16 }, (_, idx) => {
      const a = (idx * 22.5 * Math.PI) / 180;
      const x1 = (180 + Math.cos(a) * 62).toFixed(1);
      const y1 = (295 + Math.sin(a) * 62).toFixed(1);
      const x2 = (180 + Math.cos(a) * 112).toFixed(1);
      const y2 = (295 + Math.sin(a) * 112).toFixed(1);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${p.accent}" stroke-opacity="0.45" stroke-width="1.3" />`;
    }).join('');
    return `
      ${rays}
      <circle cx="180" cy="295" r="76" fill="${p.accentSoft}" stroke="${p.accent}" stroke-width="1.5" stroke-opacity="0.7" />
      <circle cx="180" cy="295" r="62" fill="none" stroke="${p.secondary}" stroke-width="1" stroke-dasharray="4 4" />
      <polygon points="154,196 164,174 180,188 196,174 206,196" fill="none" stroke="${p.accent}" stroke-width="1.8" />
      ${renderSuitGlyph(suit, 180, 295, 1.85, p)}
    `;
  }

  if (num >= 11) {
    // Court Card (11=Page, 12=Knight, 13=Queen, 14=King)
    let crown = '';
    if (num === 11) {
      // Page: heraldic twin feather plume
      crown = `<path d="M180 176 Q198 194 180 214 Q162 194 180 176 Z" fill="${p.secondary}" fill-opacity="0.35" stroke="${p.accent}" stroke-width="1.6" />
               <path d="M150 206 Q180 194 210 206" fill="none" stroke="${p.accent}" stroke-width="1.6" />`;
    } else if (num === 12) {
      // Knight: winged shield crest
      crown = `<path d="M132 196 Q156 174 180 192 Q204 174 228 196 Q204 208 180 204 Q156 208 132 196 Z" fill="${p.secondary}" fill-opacity="0.28" stroke="${p.accent}" stroke-width="1.6" />`;
    } else if (num === 13) {
      // Queen: floral crescent diadem
      crown = `<path d="M144 208 Q180 172 216 208" fill="none" stroke="${p.accent}" stroke-width="2" />
               <circle cx="180" cy="184" r="6" fill="${p.secondary}" stroke="${p.accent}" stroke-width="1.5" />
               <circle cx="156" cy="196" r="3.5" fill="${p.accent}" />
               <circle cx="204" cy="196" r="3.5" fill="${p.accent}" />`;
    } else {
      // King: sovereign solar crown
      crown = `<polygon points="142,208 148,178 164,194 180,170 196,194 212,178 218,208" fill="${p.accent}" fill-opacity="0.25" stroke="${p.accent}" stroke-width="2" />
               <line x1="142" y1="212" x2="218" y2="212" stroke="${p.secondary}" stroke-width="2" />`;
    }

    return `
      <rect x="92" y="218" width="176" height="176" rx="88" fill="${p.accentSoft}" stroke="${p.accent}" stroke-width="1.5" />
      <rect x="104" y="230" width="152" height="152" rx="76" fill="none" stroke="${p.secondary}" stroke-width="1" stroke-dasharray="3 4" />
      ${crown}
      ${renderSuitGlyph(suit, 180, 306, 1.65, p)}
      <path d="M126 410 Q180 426 234 410" fill="none" stroke="${p.accent}" stroke-width="1.3" stroke-opacity="0.7" />
    `;
  }

  // Pip cards 2..10
  const coords = PIP_COORDINATES[num] || PIP_COORDINATES[2];
  const scale = num <= 4 ? 1.02 : num <= 7 ? 0.8 : 0.68;
  const pips = coords.map(([x, y]) => renderSuitGlyph(suit, x, y, scale, p)).join('');

  return `
    <circle cx="180" cy="295" r="108" fill="${p.accentSoft}" fill-opacity="0.45" stroke="${p.accent}" stroke-width="0.9" stroke-opacity="0.35" />
    ${pips}
  `;
}

function renderMajorArcanaArtwork(num: number, p: FrontPalette): string {
  const c = p.accent;
  const s = p.secondary;
  const soft = p.accentSoft;

  switch (num) {
    case 0: // The Fool
      return `
        <circle cx="242" cy="196" r="24" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <polygon points="${starPolygon(242, 196, 36, 24, 12, 0)}" fill="none" stroke="${c}" stroke-width="1.2" stroke-opacity="0.7" />
        <path d="M74 405 L168 318 L204 344 L178 405 Z" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <circle cx="152" cy="264" r="10" fill="${s}" fill-opacity="0.8" />
        <path d="M108 326 Q148 258 212 246" fill="none" stroke="${s}" stroke-width="1.6" stroke-dasharray="4 4" />
        <polygon points="${starPolygon(214, 246, 10, 4, 5, -90)}" fill="${c}" />
      `;
    case 1: // The Magician
      return `
        <path d="M138 192 C138 174, 166 174, 180 192 C194 210, 222 210, 222 192 C222 174, 194 174, 180 192 C166 210, 138 210, 138 192 Z" fill="none" stroke="${c}" stroke-width="2.4" />
        <rect x="92" y="328" width="176" height="16" rx="4" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <line x1="116" y1="344" x2="116" y2="404" stroke="${c}" stroke-width="2.4" />
        <line x1="244" y1="344" x2="244" y2="404" stroke="${c}" stroke-width="2.4" />
        ${renderSuitGlyph('wands', 120, 286, 0.55, p)}
        ${renderSuitGlyph('cups', 160, 290, 0.55, p)}
        ${renderSuitGlyph('swords', 200, 286, 0.55, p)}
        ${renderSuitGlyph('pentacles', 240, 290, 0.55, p)}
      `;
    case 2: // High Priestess
      return `
        <rect x="88" y="182" width="28" height="218" rx="4" fill="#09080f" stroke="${c}" stroke-width="1.8" />
        <rect x="244" y="182" width="28" height="218" rx="4" fill="${s}" fill-opacity="0.22" stroke="${c}" stroke-width="1.8" />
        <text x="102" y="300" font-family="Georgia,serif" font-size="18" fill="${c}" text-anchor="middle">B</text>
        <text x="258" y="300" font-family="Georgia,serif" font-size="18" fill="${c}" text-anchor="middle">J</text>
        <circle cx="180" cy="240" r="24" fill="${soft}" stroke="${c}" stroke-width="2" />
        <path d="M136 226 A20 20 0 0 1 154 256" fill="none" stroke="${c}" stroke-width="2" />
        <path d="M224 226 A20 20 0 0 0 206 256" fill="none" stroke="${c}" stroke-width="2" />
        <path d="M150 356 A34 34 0 0 0 210 356 A26 26 0 0 1 150 356 Z" fill="${c}" fill-opacity="0.75" />
      `;
    case 3: // The Empress
      return `
        <circle cx="180" cy="186" r="46" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="4 5" />
        <circle cx="180" cy="264" r="38" fill="${soft}" stroke="${c}" stroke-width="2.4" />
        <line x1="180" y1="302" x2="180" y2="366" stroke="${c}" stroke-width="2.6" />
        <line x1="154" y1="334" x2="206" y2="334" stroke="${c}" stroke-width="2.6" />
        <path d="M116 392 Q140 340 128 292" fill="none" stroke="${s}" stroke-width="2" />
        <path d="M244 392 Q220 340 232 292" fill="none" stroke="${s}" stroke-width="2" />
        <polygon points="${starPolygon(180, 142, 10, 4, 6, 0)}" fill="${c}" />
      `;
    case 4: // The Emperor
      return `
        <path d="M116 404 V238 L142 212 H218 L244 238 V404 Z" fill="${soft}" stroke="${c}" stroke-width="2" />
        <path d="M132 216 C106 184, 140 164, 158 192" fill="none" stroke="${s}" stroke-width="2.4" />
        <path d="M228 216 C254 184, 220 164, 202 192" fill="none" stroke="${s}" stroke-width="2.4" />
        <circle cx="180" cy="272" r="24" fill="none" stroke="${c}" stroke-width="2.2" />
        <line x1="180" y1="296" x2="180" y2="366" stroke="${c}" stroke-width="2.4" />
        <line x1="162" y1="322" x2="198" y2="322" stroke="${c}" stroke-width="2.4" />
      `;
    case 5: // The Hierophant
      return `
        <line x1="180" y1="166" x2="180" y2="306" stroke="${c}" stroke-width="2.8" />
        <line x1="160" y1="194" x2="200" y2="194" stroke="${c}" stroke-width="2.2" />
        <line x1="150" y1="220" x2="210" y2="220" stroke="${c}" stroke-width="2.2" />
        <line x1="140" y1="248" x2="220" y2="248" stroke="${c}" stroke-width="2.2" />
        <line x1="138" y1="378" x2="222" y2="314" stroke="${s}" stroke-width="2.4" />
        <line x1="222" y1="378" x2="138" y2="314" stroke="${c}" stroke-width="2.4" />
        <circle cx="136" cy="380" r="12" fill="none" stroke="${s}" stroke-width="2" />
        <circle cx="224" cy="380" r="12" fill="none" stroke="${c}" stroke-width="2" />
      `;
    case 6: // The Lovers
      return `
        <circle cx="180" cy="204" r="28" fill="${soft}" stroke="${c}" stroke-width="2" />
        <polygon points="${starPolygon(180, 204, 48, 30, 12, 0)}" fill="none" stroke="${c}" stroke-width="1.2" />
        <circle cx="148" cy="322" r="44" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <circle cx="212" cy="322" r="44" fill="${soft}" stroke="${s}" stroke-width="1.8" />
        <path d="M180 288 C192 310, 192 336, 180 356 C168 336, 168 310, 180 288 Z" fill="${c}" fill-opacity="0.7" />
      `;
    case 7: // The Chariot
      return `
        <path d="M108 192 Q180 166 252 192 V224 H108 Z" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <rect x="122" y="224" width="116" height="128" fill="none" stroke="${c}" stroke-width="2" />
        <circle cx="116" cy="358" r="28" fill="none" stroke="${c}" stroke-width="2.2" />
        <circle cx="244" cy="358" r="28" fill="none" stroke="${c}" stroke-width="2.2" />
        <polygon points="${starPolygon(180, 276, 20, 8, 8, 0)}" fill="${s}" fill-opacity="0.4" stroke="${c}" stroke-width="1.4" />
      `;
    case 8: // Strength
      return `
        <path d="M140 190 C140 172, 166 172, 180 190 C194 208, 220 208, 220 190 C220 172, 194 172, 180 190 C166 208, 140 208, 140 190 Z" fill="none" stroke="${c}" stroke-width="2.4" />
        <polygon points="${starPolygon(180, 308, 66, 50, 12, 0)}" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <circle cx="180" cy="308" r="40" fill="#181224" stroke="${s}" stroke-width="1.8" />
        <path d="M162 300 Q180 286 198 300 Q180 330 162 300 Z" fill="${c}" fill-opacity="0.65" />
      `;
    case 9: // The Hermit
      return `
        <path d="M74 406 L154 274 L194 316 L236 256 L286 406 Z" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <line x1="180" y1="182" x2="180" y2="212" stroke="${c}" stroke-width="2" />
        <polygon points="154,212 206,212 214,274 146,274" fill="#181224" stroke="${c}" stroke-width="2" />
        <polygon points="${starPolygon(180, 243, 18, 7, 6, 0)}" fill="${c}" fill-opacity="0.85" />
      `;
    case 10: // Wheel of Fortune
      return `
        <circle cx="180" cy="294" r="88" fill="${soft}" stroke="${c}" stroke-width="2.4" />
        <circle cx="180" cy="294" r="64" fill="none" stroke="${s}" stroke-width="1.4" />
        <circle cx="180" cy="294" r="18" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="2" />
        ${Array.from({ length: 8 }, (_, i) => {
          const a = (i * 45 * Math.PI) / 180;
          return `<line x1="${(180 + Math.cos(a) * 18).toFixed(1)}" y1="${(294 + Math.sin(a) * 18).toFixed(1)}" x2="${(180 + Math.cos(a) * 88).toFixed(1)}" y2="${(294 + Math.sin(a) * 88).toFixed(1)}" stroke="${c}" stroke-width="1.6" />`;
        }).join('')}
      `;
    case 11: // Justice
      return `
        <line x1="180" y1="168" x2="180" y2="394" stroke="${c}" stroke-width="3" />
        <polygon points="180,156 187,174 173,174" fill="${c}" />
        <line x1="110" y1="242" x2="250" y2="242" stroke="${s}" stroke-width="2.4" />
        <path d="M96 312 H144 L120 242 Z" fill="none" stroke="${c}" stroke-width="1.6" />
        <path d="M216 312 H264 L240 242 Z" fill="none" stroke="${c}" stroke-width="1.6" />
        <path d="M96 312 A24 14 0 0 0 144 312 Z" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <path d="M216 312 A24 14 0 0 0 264 312 Z" fill="${soft}" stroke="${c}" stroke-width="1.8" />
      `;
    case 12: // The Hanged Man
      return `
        <line x1="94" y1="194" x2="266" y2="194" stroke="${c}" stroke-width="4" stroke-linecap="round" />
        <line x1="180" y1="194" x2="180" y2="334" stroke="${c}" stroke-width="2.6" />
        <circle cx="180" cy="364" r="36" fill="${soft}" stroke="${s}" stroke-width="1.6" stroke-dasharray="3 3" />
        <circle cx="180" cy="364" r="18" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="2" />
      `;
    case 13: // Death
      return `
        <path d="M92 384 V280 H126 V384 M234 384 V280 H268 V384" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <path d="M138 384 A42 42 0 0 1 222 384" fill="${c}" fill-opacity="0.45" stroke="${c}" stroke-width="2" />
        <circle cx="180" cy="236" r="36" fill="none" stroke="${s}" stroke-width="1.6" />
        <polygon points="${starPolygon(180, 236, 32, 16, 5, -90)}" fill="${s}" fill-opacity="0.32" stroke="${c}" stroke-width="1.6" />
      `;
    case 14: // Temperance
      return `
        <path d="M108 214 H152 C152 240, 140 248, 130 248 C120 248, 108 240, 108 214 Z" fill="${soft}" stroke="${c}" stroke-width="2" />
        <path d="M208 332 H252 C252 358, 240 366, 230 366 C220 366, 208 358, 208 332 Z" fill="${soft}" stroke="${c}" stroke-width="2" />
        <path d="M138 248 C156 290, 204 290, 224 332" fill="none" stroke="${s}" stroke-width="3" />
        <path d="M130 250 C148 298, 198 298, 218 334" fill="none" stroke="${c}" stroke-width="1.6" stroke-dasharray="4 3" />
        <polygon points="180,180 206,224 154,224" fill="none" stroke="${c}" stroke-width="1.6" />
      `;
    case 15: // The Devil
      return `
        <circle cx="180" cy="264" r="64" fill="none" stroke="${c}" stroke-width="1.6" />
        <polygon points="${starPolygon(180, 264, 58, 24, 5, 90)}" fill="${soft}" stroke="${c}" stroke-width="2" />
        <ellipse cx="148" cy="370" rx="22" ry="12" fill="none" stroke="${s}" stroke-width="2.2" />
        <ellipse cx="212" cy="370" rx="22" ry="12" fill="none" stroke="${s}" stroke-width="2.2" />
        <line x1="166" y1="370" x2="194" y2="370" stroke="${c}" stroke-width="2" stroke-dasharray="3 4" />
      `;
    case 16: // The Tower
      return `
        <polygon points="134,404 146,232 214,232 226,404" fill="${soft}" stroke="${c}" stroke-width="2" />
        <polygon points="138,214 152,190 166,208 180,186 194,208 208,190 222,214" fill="none" stroke="${c}" stroke-width="2" transform="rotate(14 180 202)" />
        <polyline points="256,162 204,218 228,224 166,292" fill="none" stroke="${s}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
      `;
    case 17: // The Star
      return `
        <polygon points="${starPolygon(180, 248, 56, 16, 8, -90)}" fill="${soft}" stroke="${c}" stroke-width="2" />
        <polygon points="${starPolygon(110, 200, 14, 5, 8, -90)}" fill="${s}" />
        <polygon points="${starPolygon(250, 200, 14, 5, 8, -90)}" fill="${s}" />
        <polygon points="${starPolygon(96, 268, 11, 4, 8, -90)}" fill="${c}" />
        <polygon points="${starPolygon(264, 268, 11, 4, 8, -90)}" fill="${c}" />
        <path d="M88 366 Q134 348 180 366 T272 366" fill="none" stroke="${s}" stroke-width="2" />
        <path d="M104 388 Q142 372 180 388 T256 388" fill="none" stroke="${c}" stroke-width="1.6" />
      `;
    case 18: // The Moon
      return `
        <circle cx="180" cy="222" r="46" fill="${soft}" stroke="${c}" stroke-width="2.2" />
        <path d="M184 182 A36 36 0 0 0 184 262 A24 36 0 0 1 184 182 Z" fill="${c}" fill-opacity="0.7" />
        <rect x="86" y="294" width="32" height="106" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <rect x="242" y="294" width="32" height="106" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <path d="M180 404 C156 368, 204 340, 180 296" fill="none" stroke="${s}" stroke-width="2.4" />
      `;
    case 19: // The Sun
      return `
        <polygon points="${starPolygon(180, 274, 88, 52, 16, 0)}" fill="${soft}" stroke="${c}" stroke-width="1.8" />
        <circle cx="180" cy="274" r="44" fill="${c}" fill-opacity="0.28" stroke="${c}" stroke-width="2.4" />
        <circle cx="180" cy="274" r="14" fill="${s}" />
        <line x1="88" y1="392" x2="272" y2="392" stroke="${c}" stroke-width="2" />
      `;
    case 20: // Judgement
      return `
        <polygon points="180,174 198,256 162,256" fill="${soft}" stroke="${c}" stroke-width="2" />
        <rect x="150" y="264" width="60" height="58" fill="${soft}" stroke="${s}" stroke-width="1.8" />
        <line x1="180" y1="274" x2="180" y2="312" stroke="${c}" stroke-width="2.4" />
        <line x1="162" y1="293" x2="198" y2="293" stroke="${c}" stroke-width="2.4" />
        <path d="M96 366 Q138 330 180 358 Q222 330 264 366" fill="none" stroke="${c}" stroke-width="2.2" />
      `;
    case 21: // The World
    default:
      return `
        <ellipse cx="180" cy="294" rx="74" ry="104" fill="none" stroke="${c}" stroke-width="4" stroke-dasharray="8 4" />
        <ellipse cx="180" cy="294" rx="60" ry="90" fill="${soft}" stroke="${s}" stroke-width="1.4" />
        <polygon points="${starPolygon(180, 294, 34, 14, 8, -90)}" fill="${c}" fill-opacity="0.45" stroke="${c}" stroke-width="1.8" />
        <circle cx="96" cy="192" r="10" fill="none" stroke="${s}" stroke-width="1.5" />
        <circle cx="264" cy="192" r="10" fill="none" stroke="${s}" stroke-width="1.5" />
        <circle cx="96" cy="396" r="10" fill="none" stroke="${s}" stroke-width="1.5" />
        <circle cx="264" cy="396" r="10" fill="none" stroke="${s}" stroke-width="1.5" />
      `;
  }
}

const frontDataUriCache = new Map<string, string>();

export function generateTarotCardFrontDataUri(spec: TarotCardFrontSpec): string {
  const isMajor = spec.arcana === 'major' || (!spec.suit && /^(0|[IVX]+)\./i.test(spec.name));
  const resolvedSuit: SuitType =
    spec.suit ||
    (spec.name.toLowerCase().includes('wands')
      ? 'wands'
      : spec.name.toLowerCase().includes('cups')
      ? 'cups'
      : spec.name.toLowerCase().includes('swords')
      ? 'swords'
      : 'pentacles');

  const resolvedNumber =
    typeof spec.number === 'number'
      ? spec.number
      : inferNumberFromName(spec.name, isMajor ? 0 : 1);

  const cacheKey = `${spec.id || spec.name}__${isMajor ? 'major' : resolvedSuit}__${resolvedNumber}`;
  const cached = frontDataUriCache.get(cacheKey);
  if (cached) return cached;

  const p = isMajor ? MAJOR_PALETTE : SUIT_PALETTES[resolvedSuit];
  const uid = cacheKey.replace(/[^a-zA-Z0-9]/g, '_');

  const topPlaqueText = isMajor
    ? toRoman(resolvedNumber)
    : resolvedNumber === 11
    ? 'PAGE'
    : resolvedNumber === 12
    ? 'KNIGHT'
    : resolvedNumber === 13
    ? 'QUEEN'
    : resolvedNumber === 14
    ? 'KING'
    : toRoman(resolvedNumber);

  const displayTitle = stripLeadingNumeral(spec.name).toUpperCase();
  const titleFontSize = displayTitle.length > 18 ? 13 : displayTitle.length > 14 ? 15 : 17;
  const elementLabel = (
    spec.element ||
    (isMajor
      ? 'Major Arcana'
      : resolvedSuit === 'wands'
      ? 'Fire'
      : resolvedSuit === 'cups'
      ? 'Water'
      : resolvedSuit === 'swords'
      ? 'Air'
      : 'Earth')
  ).toUpperCase();

  const artworkSvg = isMajor
    ? renderMajorArcanaArtwork(resolvedNumber, p)
    : renderMinorCenterArtwork(resolvedSuit, resolvedNumber, p);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 600" width="360" height="600">
    <defs>
      <linearGradient id="frontBg_${uid}" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stop-color="${p.bgTop}" />
        <stop offset="52%" stop-color="${p.bgMid}" />
        <stop offset="100%" stop-color="${p.bgBottom}" />
      </linearGradient>
      <radialGradient id="frontGlow_${uid}" cx="50%" cy="48%" r="48%">
        <stop offset="0%" stop-color="${p.accentSoft}" />
        <stop offset="100%" stop-color="transparent" />
      </radialGradient>
    </defs>

    <rect width="360" height="600" rx="22" fill="url(#frontBg_${uid})" />
    <rect width="360" height="600" rx="22" fill="url(#frontGlow_${uid})" />

    <!-- Museum Gold Leaf Borders -->
    <rect x="12" y="12" width="336" height="576" rx="16" fill="none" stroke="${p.accent}" stroke-width="1.6" stroke-opacity="0.78" />
    <rect x="20" y="20" width="320" height="560" rx="12" fill="none" stroke="${p.border}" stroke-width="0.9" stroke-opacity="0.55" />

    <!-- Sanctuary Arch Frame -->
    <path d="M44 470 V170 A136 122 0 0 1 316 170 V470 Z" fill="none" stroke="${p.accent}" stroke-width="1.2" stroke-opacity="0.52" />

    <!-- Corner Celestial Stars -->
    <polygon points="${starPolygon(38, 38, 6, 2.2, 4, 0)}" fill="${p.accent}" fill-opacity="0.7" />
    <polygon points="${starPolygon(322, 38, 6, 2.2, 4, 0)}" fill="${p.accent}" fill-opacity="0.7" />
    <polygon points="${starPolygon(38, 562, 6, 2.2, 4, 0)}" fill="${p.accent}" fill-opacity="0.7" />
    <polygon points="${starPolygon(322, 562, 6, 2.2, 4, 0)}" fill="${p.accent}" fill-opacity="0.7" />

    <!-- Top Numeral / Rank Cartouche -->
    <rect x="112" y="34" width="136" height="32" rx="16" fill="${p.bannerBg}" stroke="${p.accent}" stroke-width="1.2" stroke-opacity="0.8" />
    <text x="180" y="55" font-family="Georgia, serif" font-size="14" letter-spacing="3.5" fill="${p.text}" text-anchor="middle">${escapeXml(topPlaqueText)}</text>

    <!-- Bespoke Card Face Illustration -->
    <g>${artworkSvg}</g>

    <!-- Bottom Nameplate Cartouche -->
    <rect x="34" y="488" width="292" height="72" rx="12" fill="${p.bannerBg}" fill-opacity="0.94" stroke="${p.accent}" stroke-width="1.3" stroke-opacity="0.82" />
    <text x="180" y="521" font-family="Georgia, serif" font-size="${titleFontSize}" letter-spacing="1.8" fill="${p.text}" text-anchor="middle">${escapeXml(displayTitle)}</text>
    <text x="180" y="544" font-family="monospace" font-size="10" letter-spacing="2.8" fill="${p.accent}" fill-opacity="0.85" text-anchor="middle">${escapeXml(elementLabel)}</text>
  </svg>`;

  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  frontDataUriCache.set(cacheKey, uri);
  return uri;
}
