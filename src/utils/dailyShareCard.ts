import { DailyCardDraw, TarotCard } from '../types';
import { generateTarotCardFrontDataUri } from './tarotCardFrontGenerator';

export interface DailyDrawShareCopy {
  title: string;
  shortText: string;
  instagramCaption: string;
  twitterHref: string;
  facebookHref: string;
}

export type WebShareOutcome = 'shared' | 'cancelled' | 'unsupported';

export function buildDailyDrawShareCopy(
  dailyDraw: DailyCardDraw,
  card: TarotCard,
  shareUrl: string,
  formattedDate: string,
  affirmation?: string | null
): DailyDrawShareCopy {
  const orientation = dailyDraw.isReversed ? 'Reversed' : 'Upright';
  const title = `Daily Tarot Draw · ${card.name} (${orientation})`;
  const cleanAffirmation = typeof affirmation === 'string' ? affirmation.trim() : '';

  const trimmedInterpretation =
    dailyDraw.interpretation.length > 210
      ? `${dailyDraw.interpretation.slice(0, 207).trimEnd()}...`
      : dailyDraw.interpretation;

  const shortText = cleanAffirmation
    ? `My Daily Tarot Draw (${formattedDate}): ${card.name} (${orientation}) — Affirmation: "${cleanAffirmation}" ✨`
    : `My Daily Tarot Draw (${formattedDate}): ${card.name} (${orientation}) — "${trimmedInterpretation}" ✨`;

  const hashtags = [
    '#AnkitaSwamiTarot',
    '#DailyTarot',
    '#TarotOfTheDay',
    `#${card.name.replace(/[^a-zA-Z0-9]/g, '')}`,
    '#TarotReflection',
  ].join(' ');

  const instagramCaption = [
    `✨ Daily Tarot Draw — ${formattedDate}`,
    `${card.name} (${orientation})`,
    '',
    `"${dailyDraw.interpretation}"`,
    ...(cleanAffirmation ? ['', `Daily Affirmation: "${cleanAffirmation}"`] : []),
    '',
    `Keywords: ${card.keywords.join(' · ')}`,
    `Full insight: ${shareUrl}`,
    '',
    hashtags,
  ].join('\n');

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTwitterText = encodeURIComponent(
    `${shortText}\n\n#AnkitaSwamiTarot #DailyTarot`
  );
  const encodedFacebookQuote = encodeURIComponent(shortText);

  return {
    title,
    shortText,
    instagramCaption,
    twitterHref: `https://twitter.com/intent/tweet?text=${encodedTwitterText}&url=${encodedUrl}`,
    facebookHref: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedFacebookQuote}`,
  };
}

function loadCorsImage(src: string, timeoutMs = 2800): Promise<HTMLImageElement | null> {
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
  const words = text.trim().split(/\s+/);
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

function drawFallbackCardEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  card: TarotCard,
  isReversed: boolean
) {
  const cx = x + w / 2;
  const cy = y + h / 2;

  const bgGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  bgGrad.addColorStop(0, '#1c1917');
  bgGrad.addColorStop(0.5, '#292524');
  bgGrad.addColorStop(1, '#0c0a09');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(x, y, w, h);

  // Subtle celestial rings
  ctx.save();
  ctx.translate(cx, cy);

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 128, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.stroke();

  // Star rays
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 32, Math.sin(angle) * 32);
    ctx.lineTo(Math.cos(angle) * 116, Math.sin(angle) * 116);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
    ctx.lineWidth = i % 2 === 0 ? 2 : 1;
    ctx.stroke();
  }

  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Arcana label on card canvas
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    card.arcana === 'major' ? 'MAJOR ARCANA' : (card.suit || 'MINOR ARCANA').toUpperCase(),
    cx,
    y + h - 42
  );
}

export async function generateDailyDrawShareImage(
  dailyDraw: DailyCardDraw,
  card: TarotCard,
  formattedDate: string,
  affirmation?: string | null
): Promise<File | null> {
  if (typeof document === 'undefined') return null;

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Celestial Stone dark background
  const bg = ctx.createRadialGradient(width / 2, 340, 80, width / 2, height / 2, 900);
  bg.addColorStop(0, '#292218');
  bg.addColorStop(0.45, '#171412');
  bg.addColorStop(1, '#0c0a09');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative stars
  const starCoords = [
    [130, 140], [940, 160], [180, 520], [910, 480],
    [120, 890], [955, 860], [210, 1210], [870, 1185],
    [420, 110], [670, 115],
  ];
  ctx.fillStyle = 'rgba(251, 191, 36, 0.45)';
  for (const [sx, sy] of starCoords) {
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer & inner hairline gold borders
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 40, 40, width - 80, height - 80, 32);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.2)';
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, 56, 56, width - 112, height - 112, 24);
  ctx.stroke();

  // Header metadata
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('ANKITA SWAMI TAROT · DAILY DRAW', width / 2, 118);

  ctx.fillStyle = '#d6d3d1';
  ctx.font = '400 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formattedDate.toUpperCase(), width / 2, 156);

  // Card visual container (3:5 ratio centered)
  const cardW = 340;
  const cardH = 566;
  const cardX = (width - cardW) / 2;
  const cardY = 200;

  ctx.save();
  ctx.shadowColor = 'rgba(245, 158, 11, 0.22)';
  ctx.shadowBlur = 42;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = '#0c0a09';
  ctx.fill();
  ctx.restore();

  const frontSvgUri = generateTarotCardFrontDataUri({
    id: card.id,
    name: card.name,
    number: card.number,
    arcana: card.arcana,
    suit: card.suit,
    element: card.element,
  });
  const img = (await loadCorsImage(frontSvgUri)) || (await loadCorsImage(card.image));

  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.clip();

  if (img) {
    try {
      const scale = Math.max(cardW / img.width, cardH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = cardX + (cardW - drawW) / 2;
      const dy = cardY + (cardH - drawH) / 2;

      ctx.drawImage(img, dx, dy, drawW, drawH);
    } catch {
      drawFallbackCardEmblem(ctx, cardX, cardY, cardW, cardH, card, dailyDraw.isReversed);
    }
  } else {
    drawFallbackCardEmblem(ctx, cardX, cardY, cardW, cardH, card, dailyDraw.isReversed);
  }
  ctx.restore();

  // Gold card frame border
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.stroke();

  // Card Name & Orientation
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef3c7';
  ctx.font = '500 54px Georgia, Cambria, "Times New Roman", serif';
  ctx.fillText(card.name, width / 2, 845);

  const orientationLabel = dailyDraw.isReversed ? 'REVERSED ORIENTATION' : 'UPRIGHT ORIENTATION';
  const arcanaDetail =
    card.arcana === 'major'
      ? 'MAJOR ARCANA'
      : `MINOR ARCANA · ${(card.suit || '').toUpperCase()}`;

  ctx.fillStyle = '#f59e0b';
  ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${orientationLabel}  ·  ${arcanaDetail}`, width / 2, 890);

  // Keywords
  ctx.fillStyle = '#a8a29e';
  ctx.font = '400 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(card.keywords.slice(0, 4).join('  ·  '), width / 2, 934);

  // Divider line
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(160, 968);
  ctx.lineTo(width - 160, 968);
  ctx.stroke();

  // Interpretation quote (or affirmation + interpretation)
  const cleanAffirmation = typeof affirmation === 'string' ? affirmation.trim() : '';
  ctx.fillStyle = '#e7e5e4';
  ctx.font = 'italic 27px Georgia, Cambria, "Times New Roman", serif';
  const quoteLines = wrapCanvasText(
    ctx,
    `"${dailyDraw.interpretation}"`,
    width - 190,
    cleanAffirmation ? 3 : 4
  );
  let quoteY = 1018;
  for (const line of quoteLines) {
    ctx.fillText(line, width / 2, quoteY);
    quoteY += 38;
  }

  if (cleanAffirmation) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('DAILY AFFIRMATION', width / 2, quoteY + 18);

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'italic 26px Georgia, Cambria, "Times New Roman", serif';
    const affLines = wrapCanvasText(ctx, `"${cleanAffirmation}"`, width - 190, 2);
    let affY = quoteY + 52;
    for (const line of affLines) {
      ctx.fillText(line, width / 2, affY);
      affY += 36;
    }
  }

  // Footer
  ctx.fillStyle = '#d97706';
  ctx.font = '600 19px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('ANKITASWAMI.COM  ·  YOUR DAILY TAROT REFLECTION', width / 2, 1272);

  const safeSlug = card.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const filename = `ankita-swami-daily-${safeSlug}-${dailyDraw.date}.png`;

  try {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/png')
    );
    if (!blob) return null;
    return new File([blob], filename, { type: 'image/png' });
  } catch {
    return null;
  }
}

export function downloadShareFile(file: File): void {
  if (typeof document === 'undefined') return;
  const objectUrl = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = file.name;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export async function shareViaWebShareApi(params: {
  title: string;
  text: string;
  url?: string;
  files?: File[];
}): Promise<WebShareOutcome> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }

  const { title, text, url, files } = params;

  if (files && files.length > 0 && typeof navigator.canShare === 'function') {
    let canShareFiles = false;
    try {
      canShareFiles = navigator.canShare({ files });
    } catch {
      canShareFiles = false;
    }

    if (canShareFiles) {
      try {
        await navigator.share({
          title,
          text,
          url,
          files,
        });
        return 'shared';
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return 'cancelled';
        }
        // Fall through to text + URL Web Share attempt if file sharing was rejected
      }
    }
  }

  try {
    await navigator.share({
      title,
      text,
      url,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}
