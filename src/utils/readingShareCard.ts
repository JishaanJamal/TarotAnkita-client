import { ReadingHistoryEntry } from '../types';
import { generateTarotCardFrontDataUri } from './tarotCardFrontGenerator';

export type SocialCardAspect = 'portrait' | 'story' | 'landscape';
export type SocialCardTheme =
  | 'celestial-gold'
  | 'midnight-indigo'
  | 'rose-quartz'
  | 'botanical-sage';
export type SocialCardTone = 'poetic' | 'reflective' | 'bold';

export interface GeminiSocialCardContent {
  headline: string;
  pullQuote: string;
  whisperLine: string;
  caption: string;
  hashtags: string[];
  suggestedTheme: SocialCardTheme;
  generatedAt?: string;
}

interface ThemePalette {
  id: SocialCardTheme;
  label: string;
  bgInner: string;
  bgMid: string;
  bgOuter: string;
  accent: string;
  accentSoft: string;
  borderOuter: string;
  borderInner: string;
  headlineColor: string;
  bodyColor: string;
  mutedColor: string;
}

export const SOCIAL_CARD_THEMES: Record<SocialCardTheme, ThemePalette> = {
  'celestial-gold': {
    id: 'celestial-gold',
    label: 'Celestial Gold',
    bgInner: '#2a2216',
    bgMid: '#171412',
    bgOuter: '#0c0a09',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.24)',
    borderOuter: 'rgba(245, 158, 11, 0.5)',
    borderInner: 'rgba(251, 191, 36, 0.2)',
    headlineColor: '#fef3c7',
    bodyColor: '#f5f5f4',
    mutedColor: '#d6d3d1',
  },
  'midnight-indigo': {
    id: 'midnight-indigo',
    label: 'Midnight Indigo',
    bgInner: '#1e1b3a',
    bgMid: '#111328',
    bgOuter: '#080a16',
    accent: '#93c5fd',
    accentSoft: 'rgba(147, 197, 253, 0.22)',
    borderOuter: 'rgba(147, 197, 253, 0.45)',
    borderInner: 'rgba(191, 219, 254, 0.18)',
    headlineColor: '#eff6ff',
    bodyColor: '#e2e8f0',
    mutedColor: '#cbd5e1',
  },
  'rose-quartz': {
    id: 'rose-quartz',
    label: 'Rose Dusk',
    bgInner: '#311a24',
    bgMid: '#1c1118',
    bgOuter: '#0e090c',
    accent: '#fda4af',
    accentSoft: 'rgba(253, 164, 175, 0.22)',
    borderOuter: 'rgba(251, 113, 133, 0.44)',
    borderInner: 'rgba(254, 205, 211, 0.18)',
    headlineColor: '#fff1f2',
    bodyColor: '#f5e8eb',
    mutedColor: '#e7cbd2',
  },
  'botanical-sage': {
    id: 'botanical-sage',
    label: 'Botanical Sage',
    bgInner: '#172921',
    bgMid: '#0e1914',
    bgOuter: '#070d0a',
    accent: '#6ee7b7',
    accentSoft: 'rgba(110, 231, 183, 0.22)',
    borderOuter: 'rgba(52, 211, 153, 0.44)',
    borderInner: 'rgba(167, 243, 208, 0.18)',
    headlineColor: '#ecfdf5',
    bodyColor: '#e5efe9',
    mutedColor: '#b7d4c6',
  },
};

const ASPECT_DIMENSIONS: Record<SocialCardAspect, { width: number; height: number; label: string }> = {
  portrait: { width: 1080, height: 1350, label: 'Post (4:5)' },
  story: { width: 1080, height: 1920, label: 'Story (9:16)' },
  landscape: { width: 1200, height: 675, label: 'Landscape (16:9)' },
};

function loadCorsImage(src: string, timeoutMs = 2600): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || !src) {
      resolve(null);
      return;
    }

    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    let settled = false;

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img);
      }
    };

    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };

    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -3).trimEnd()}...` : `${last}...`;
  }

  return lines;
}

function extractShareHost(shareUrl: string): string {
  try {
    return new URL(shareUrl).host.toUpperCase();
  } catch {
    return 'ANKITASWAMI.COM';
  }
}

export async function generateReadingSocialCardImage(params: {
  entry: ReadingHistoryEntry;
  cardContent: GeminiSocialCardContent;
  aspect: SocialCardAspect;
  theme: SocialCardTheme;
  shareUrl: string;
}): Promise<File | null> {
  if (typeof document === 'undefined') return null;

  const { entry, cardContent, aspect, theme, shareUrl } = params;
  const dims = ASPECT_DIMENSIONS[aspect];
  const palette = SOCIAL_CARD_THEMES[theme] || SOCIAL_CARD_THEMES['celestial-gold'];

  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const w = dims.width;
  const h = dims.height;

  // Background gradient
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.28, 60, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
  bg.addColorStop(0, palette.bgInner);
  bg.addColorStop(0.5, palette.bgMid);
  bg.addColorStop(1, palette.bgOuter);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle celestial ring behind card visual focal area
  ctx.save();
  ctx.strokeStyle = palette.borderInner;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(aspect === 'landscape' ? w * 0.26 : w * 0.5, aspect === 'landscape' ? h * 0.52 : h * 0.31, aspect === 'landscape' ? 210 : 280, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Outer & inner hairline frames
  const padOuter = aspect === 'landscape' ? 24 : 38;
  const padInner = aspect === 'landscape' ? 36 : 54;
  ctx.strokeStyle = palette.borderOuter;
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, padOuter, padOuter, w - padOuter * 2, h - padOuter * 2, 26);
  ctx.stroke();

  ctx.strokeStyle = palette.borderInner;
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, padInner, padInner, w - padInner * 2, h - padInner * 2, 20);
  ctx.stroke();

  // Subtle ambient stars
  const starPoints = [
    [0.11, 0.1],
    [0.89, 0.11],
    [0.15, 0.5],
    [0.86, 0.48],
    [0.14, 0.88],
    [0.88, 0.86],
  ];
  ctx.fillStyle = palette.accent;
  ctx.globalAlpha = 0.4;
  for (const [rx, ry] of starPoints) {
    ctx.beginPath();
    ctx.arc(w * rx, h * ry, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Preload up to 5 drawn tarot card front graphics
  const visibleCards = entry.drawnCards.slice(0, 5);
  const cardImages = await Promise.all(
    visibleCards.map(async (c) => {
      const svgUri = generateTarotCardFrontDataUri({
        id: c.cardId,
        name: c.cardName,
        arcana: c.arcana,
        suit: c.suit,
        element: c.element,
      });
      const img = (await loadCorsImage(svgUri)) || (await loadCorsImage(c.image));
      return { card: c, img };
    })
  );

  const dateLabel = new Date(entry.timestamp || Date.now()).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const metaLine = [entry.spreadName.toUpperCase(), dateLabel.toUpperCase(), entry.mood ? entry.mood.toUpperCase() : null]
    .filter(Boolean)
    .join('  ·  ');

  const drawCardSlot = (
    item: { card: ReadingHistoryEntry['drawnCards'][number]; img: HTMLImageElement | null },
    cx: number,
    cy: number,
    cw: number,
    ch: number
  ) => {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 26;
    drawRoundedRectPath(ctx, cx, cy, cw, ch, 14);
    ctx.fillStyle = '#0c0a09';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, cx, cy, cw, ch, 14);
    ctx.clip();
    if (item.img) {
      if (item.card.isReversed) {
        ctx.translate(cx + cw / 2, cy + ch / 2);
        ctx.rotate(Math.PI);
        ctx.drawImage(item.img, -cw / 2, -ch / 2, cw, ch);
      } else {
        ctx.drawImage(item.img, cx, cy, cw, ch);
      }
    } else {
      ctx.fillStyle = palette.bgMid;
      ctx.fillRect(cx, cy, cw, ch);
      ctx.fillStyle = palette.headlineColor;
      ctx.font = '600 18px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.card.cardName, cx + cw / 2, cy + ch / 2);
    }
    ctx.restore();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.2;
    drawRoundedRectPath(ctx, cx, cy, cw, ch, 14);
    ctx.stroke();
  };

  if (aspect === 'landscape') {
    // Landscape (1200x675): Left column = Card Visual Fan, Right column = Gemini Editorial Typography
    const count = cardImages.length;
    const cardW = count === 1 ? 210 : count <= 3 ? 156 : 122;
    const cardH = Math.round(cardW * (5 / 3));
    const fanAreaCenterX = 305;
    const fanAreaCenterY = h / 2 - 10;
    const spreadStep = count === 1 ? 0 : count <= 3 ? 96 : 64;
    const totalFanSpan = (count - 1) * spreadStep;

    cardImages.forEach((item, idx) => {
      const offsetFromCenter = idx - (count - 1) / 2;
      const centerX = fanAreaCenterX - totalFanSpan / 2 + idx * spreadStep;
      const archLift = Math.abs(offsetFromCenter) * 10;
      const tilt = count > 1 ? offsetFromCenter * 0.055 : 0;

      ctx.save();
      ctx.translate(centerX, fanAreaCenterY + archLift);
      ctx.rotate(tilt);
      drawCardSlot(item, -cardW / 2, -cardH / 2, cardW, cardH);
      ctx.restore();
    });

    // Drawn card list label below fan
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.mutedColor;
    ctx.font = '500 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    const cardNamesLine = visibleCards.map((c) => c.cardName).join(' · ');
    const wrappedCardNames = wrapCanvasText(ctx, cardNamesLine, 440, 2);
    wrappedCardNames.forEach((line, idx) => {
      ctx.fillText(line, fanAreaCenterX, h - 88 + idx * 20);
    });

    // Right column typography
    const rightX = 560;
    const rightMaxW = w - rightX - 72;
    ctx.textAlign = 'left';

    ctx.fillStyle = palette.accent;
    ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('ANKITA SWAMI TAROT  ·  READING SYNTHESIS', rightX, 92);

    ctx.fillStyle = palette.mutedColor;
    ctx.font = '400 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(metaLine, rightX, 120);

    ctx.fillStyle = palette.headlineColor;
    ctx.font = '600 42px Georgia, Cambria, "Times New Roman", serif';
    const headlineLines = wrapCanvasText(ctx, cardContent.headline, rightMaxW, 2);
    let y = 186;
    for (const line of headlineLines) {
      ctx.fillText(line, rightX, y);
      y += 50;
    }

    ctx.strokeStyle = palette.borderOuter;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rightX, y + 6);
    ctx.lineTo(rightX + 120, y + 6);
    ctx.stroke();

    y += 46;
    ctx.fillStyle = palette.bodyColor;
    ctx.font = 'italic 25px Georgia, Cambria, "Times New Roman", serif';
    const quoteLines = wrapCanvasText(ctx, `"${cardContent.pullQuote}"`, rightMaxW, 4);
    for (const line of quoteLines) {
      ctx.fillText(line, rightX, y);
      y += 35;
    }

    if (cardContent.whisperLine) {
      y += 18;
      ctx.fillStyle = palette.accent;
      ctx.font = '500 18px Georgia, serif';
      const whisperLines = wrapCanvasText(ctx, cardContent.whisperLine, rightMaxW, 2);
      for (const line of whisperLines) {
        ctx.fillText(line, rightX, y);
        y += 26;
      }
    }

    ctx.fillStyle = palette.mutedColor;
    ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`${extractShareHost(shareUrl)}  ·  PUBLIC READING PERMALINK`, rightX, h - 68);
  } else {
    // Portrait (1080x1350) & Story (1080x1920)
    const isStory = aspect === 'story';
    const headerTop = isStory ? 132 : 108;

    ctx.textAlign = 'center';
    ctx.fillStyle = palette.accent;
    ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('ANKITA SWAMI TAROT  ·  READING RESULT', w / 2, headerTop);

    ctx.fillStyle = palette.mutedColor;
    ctx.font = '400 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(metaLine, w / 2, headerTop + 34);

    // Drawn Cards Showcase Row / Fan
    const count = cardImages.length;
    const cardW =
      count === 1 ? (isStory ? 310 : 270) : count === 3 ? (isStory ? 235 : 215) : isStory ? 168 : 158;
    const cardH = Math.round(cardW * (5 / 3));
    const gap = count === 1 ? 0 : count === 3 ? 32 : 18;
    const totalWidth = count * cardW + Math.max(0, count - 1) * gap;
    const startX = (w - totalWidth) / 2;
    const cardTopY = isStory ? 248 : 196;

    cardImages.forEach((item, idx) => {
      const cx = startX + idx * (cardW + gap);
      drawCardSlot(item, cx, cardTopY, cardW, cardH);

      // Position & Card label underneath each card
      const labelCenterX = cx + cardW / 2;
      const labelTopY = cardTopY + cardH + 28;
      ctx.fillStyle = palette.accent;
      ctx.font = `600 ${count > 3 ? 13 : 15}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const posLines = wrapCanvasText(ctx, item.card.positionTitle.toUpperCase(), cardW + 8, 1);
      if (posLines[0]) ctx.fillText(posLines[0], labelCenterX, labelTopY);

      ctx.fillStyle = palette.headlineColor;
      ctx.font = `500 ${count > 3 ? 17 : 20}px Georgia, serif`;
      const nameLines = wrapCanvasText(
        ctx,
        `${item.card.cardName}${item.card.isReversed ? ' (Rev.)' : ''}`,
        cardW + 10,
        2
      );
      nameLines.forEach((nLine, nIdx) => {
        ctx.fillText(nLine, labelCenterX, labelTopY + 24 + nIdx * 22);
      });
    });

    // Divider line
    const contentStartY = cardTopY + cardH + (isStory ? 150 : 122);
    ctx.strokeStyle = palette.borderOuter;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(180, contentStartY);
    ctx.lineTo(w - 180, contentStartY);
    ctx.stroke();

    // Gemini Headline
    let y = contentStartY + (isStory ? 74 : 62);
    ctx.fillStyle = palette.headlineColor;
    ctx.font = `600 ${isStory ? 54 : 48}px Georgia, Cambria, "Times New Roman", serif`;
    const headlineLines = wrapCanvasText(ctx, cardContent.headline, w - 160, 2);
    for (const line of headlineLines) {
      ctx.fillText(line, w / 2, y);
      y += isStory ? 64 : 56;
    }

    // Gemini Distilled Pull Quote
    y += isStory ? 26 : 16;
    ctx.fillStyle = palette.bodyColor;
    ctx.font = `italic ${isStory ? 34 : 30}px Georgia, Cambria, "Times New Roman", serif`;
    const quoteLines = wrapCanvasText(ctx, `"${cardContent.pullQuote}"`, w - 180, isStory ? 5 : 4);
    for (const line of quoteLines) {
      ctx.fillText(line, w / 2, y);
      y += isStory ? 48 : 42;
    }

    // Whisper / Intention Line
    if (cardContent.whisperLine) {
      y += isStory ? 38 : 22;
      ctx.fillStyle = palette.accent;
      ctx.font = `500 ${isStory ? 24 : 21}px Georgia, serif`;
      const whisperLines = wrapCanvasText(ctx, `✦  ${cardContent.whisperLine}`, w - 190, 2);
      for (const line of whisperLines) {
        ctx.fillText(line, w / 2, y);
        y += isStory ? 32 : 28;
      }
    }

    // Hashtags & Public Link Footer
    const footerY = h - (isStory ? 110 : 88);
    if (cardContent.hashtags.length > 0) {
      ctx.fillStyle = palette.mutedColor;
      ctx.font = '400 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(cardContent.hashtags.slice(0, 4).join('  '), w / 2, footerY - 38);
    }

    ctx.fillStyle = palette.accent;
    ctx.font = '600 19px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`${extractShareHost(shareUrl)}  ·  OPEN FULL READING ONLINE`, w / 2, footerY);
  }

  const slug = entry.spreadName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const filename = `ankita-swami-${slug}-${aspect}.png`;

  try {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((res) => resolve(res), 'image/png')
    );
    if (!blob) return null;
    return new File([blob], filename, { type: 'image/png' });
  } catch {
    return null;
  }
}
