import { jsPDF } from 'jspdf';
import { ReadingHistoryEntry, ReadingHistoryInsights, User } from '../types';
import { resolveCardSuitCategory } from '../components/ReadingAnalyticsDashboard';
import { formatTagLabel, normalizeReadingTags } from './readingTags';

export interface ExportReadingHistoryPdfOptions {
  entries: ReadingHistoryEntry[];
  totalHistoryCount: number;
  isFiltered: boolean;
  user: User | null;
  insights?: ReadingHistoryInsights | null;
}

export interface ExportReadingHistoryPdfResult {
  filename: string;
  pageCount: number;
  exportedCount: number;
}

const sanitizePdfText = (raw: string): string =>
  raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00B7/g, ' | ')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();

const formatReadableDate = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export function exportReadingHistoryToPdf({
  entries,
  totalHistoryCount,
  isFiltered,
  user,
  insights,
}: ExportReadingHistoryPdfOptions): ExportReadingHistoryPdfResult {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 46;
  const contentWidth = pageWidth - marginX * 2;
  const topMargin = 54;
  const bottomLimit = pageHeight - 52;

  let cursorY = topMargin;

  const ensureSpace = (neededPt: number) => {
    if (cursorY + neededPt > bottomLimit) {
      doc.addPage();
      cursorY = topMargin;
    }
  };

  const drawWrappedLines = (
    text: string,
    x: number,
    maxWidth: number,
    lineHeight: number,
    font: 'helvetica' | 'times',
    style: 'normal' | 'bold' | 'italic',
    fontSize: number,
    rgb: [number, number, number]
  ) => {
    const cleaned = sanitizePdfText(text);
    if (!cleaned) return;
    doc.setFont(font, style);
    doc.setFontSize(fontSize);
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);

    const lines = doc.splitTextToSize(cleaned, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      doc.text(line, x, cursorY);
      cursorY += lineHeight;
    }
  };

  // Document Masthead
  doc.setFillColor(250, 247, 240); // Warm Celestial cream header block
  doc.setDrawColor(180, 130, 60);
  doc.roundedRect(marginX, cursorY - 18, contentWidth, 82, 8, 8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(146, 64, 14);
  doc.text('ANKITA SWAMI TAROT  |  PERSONAL READING ARCHIVE', marginX + 16, cursorY);

  cursorY += 20;
  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(28, 25, 23);
  doc.text('Tarot Reading History Summary', marginX + 16, cursorY);

  cursorY += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  const seekerLabel = user?.name
    ? `${sanitizePdfText(user.name)}${user.email ? ` (${sanitizePdfText(user.email)})` : ''}`
    : 'Guest Seeker';
  const generatedLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const scopeLabel = isFiltered
    ? `Filtered Export (${entries.length} of ${totalHistoryCount} readings)`
    : `${entries.length} ${entries.length === 1 ? 'Reading' : 'Readings'} Recorded`;
  doc.text(
    `Seeker: ${seekerLabel}   |   Exported: ${generatedLabel}   |   ${scopeLabel}`,
    marginX + 16,
    cursorY
  );

  cursorY += 36;

  // Compute Summary Statistics
  let totalCards = 0;
  let uprightCount = 0;
  const cardFreq = new Map<string, number>();
  const moodFreq = new Map<string, number>();
  const suitFreq = new Map<string, number>();

  for (const entry of entries) {
    if (entry.mood && entry.mood.trim()) {
      const m = entry.mood.trim();
      moodFreq.set(m, (moodFreq.get(m) || 0) + 1);
    }
    for (const card of entry.drawnCards) {
      totalCards += 1;
      if (!card.isReversed) uprightCount += 1;
      cardFreq.set(card.cardName, (cardFreq.get(card.cardName) || 0) + 1);
      const suitCat = resolveCardSuitCategory(card.cardId, card.arcana, card.suit);
      const suitName = suitCat === 'major' ? 'Major Arcana' : suitCat.charAt(0).toUpperCase() + suitCat.slice(1);
      suitFreq.set(suitName, (suitFreq.get(suitName) || 0) + 1);
    }
  }

  const uprightPct = totalCards > 0 ? Math.round((uprightCount / totalCards) * 100) : 100;
  const topCards = Array.from(cardFreq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([name, count]) => `${name} (${count}x)`);
  const topMoods = Array.from(moodFreq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([name, count]) => `${name} (${count})`);
  const topSuit = Array.from(suitFreq.entries()).sort((a, b) => b[1] - a[1])[0];

  // Executive Summary Card
  ensureSpace(92);
  doc.setFillColor(244, 239, 228);
  doc.setDrawColor(214, 198, 172);
  doc.roundedRect(marginX, cursorY - 12, contentWidth, 74, 6, 6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(146, 64, 14);
  doc.text('ARCHIVE OVERVIEW', marginX + 14, cursorY + 2);

  cursorY += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(41, 37, 36);
  doc.text(
    `Sessions: ${entries.length}    |    Cards Drawn: ${totalCards} (${uprightPct}% Upright, ${100 - uprightPct}% Reversed)    |    Dominant Suit: ${topSuit ? `${topSuit[0]} (${topSuit[1]})` : 'N/A'}`,
    marginX + 14,
    cursorY
  );

  cursorY += 15;
  doc.text(
    sanitizePdfText(`Most Drawn Cards: ${topCards.length > 0 ? topCards.join(', ') : 'None yet'}`),
    marginX + 14,
    cursorY
  );

  cursorY += 15;
  doc.text(
    sanitizePdfText(`Frequent Moods: ${topMoods.length > 0 ? topMoods.join(', ') : 'No moods logged'}`),
    marginX + 14,
    cursorY
  );

  cursorY += 30;

  // Include Gemini Journey Insights if already loaded
  if (insights && insights.journeySummary) {
    ensureSpace(56);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(146, 64, 14);
    doc.text('SPIRITUAL JOURNEY SYNTHESIS', marginX, cursorY);
    cursorY += 14;

    drawWrappedLines(
      insights.journeySummary,
      marginX,
      contentWidth,
      13.5,
      'helvetica',
      'normal',
      9.5,
      [41, 37, 36]
    );

    if (insights.nextChapterGuidance) {
      cursorY += 4;
      drawWrappedLines(
        `Next Chapter Guidance: ${insights.nextChapterGuidance}`,
        marginX,
        contentWidth,
        13.5,
        'times',
        'italic',
        10,
        [120, 53, 15]
      );
    }

    cursorY += 10;
    doc.setDrawColor(214, 198, 172);
    doc.line(marginX, cursorY, marginX + contentWidth, cursorY);
    cursorY += 20;
  }

  // Chronological Reading Entries
  ensureSpace(32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(146, 64, 14);
  doc.text('CHRONOLOGICAL READINGS LOG', marginX, cursorY);
  cursorY += 16;

  entries.forEach((entry, index) => {
    ensureSpace(88);

    // Subtle entry divider line
    if (index > 0) {
      doc.setDrawColor(229, 224, 214);
      doc.line(marginX, cursorY - 6, marginX + contentWidth, cursorY - 6);
      cursorY += 8;
    }

    // Metadata line
    const tags = normalizeReadingTags(entry.tags).map(formatTagLabel);
    const metaParts = [
      `#${index + 1}`,
      formatReadableDate(entry.timestamp),
      `${entry.drawnCards.length} ${entry.drawnCards.length === 1 ? 'Card' : 'Cards'}`,
      entry.mood ? `Mood: ${entry.mood}` : '',
      tags.length > 0 ? `Tags: ${tags.join(' ')}` : '',
    ].filter(Boolean);

    drawWrappedLines(
      metaParts.join('  |  '),
      marginX,
      contentWidth,
      12,
      'helvetica',
      'bold',
      8.5,
      [146, 64, 14]
    );

    // Spread Heading
    drawWrappedLines(
      entry.spreadName || 'Tarot Reading',
      marginX,
      contentWidth,
      16,
      'times',
      'bold',
      13.5,
      [28, 25, 23]
    );

    if (entry.question && entry.question.trim()) {
      drawWrappedLines(
        `Intention: "${entry.question}"`,
        marginX,
        contentWidth,
        13,
        'times',
        'italic',
        10,
        [68, 64, 60]
      );
    }

    // Drawn Cards
    if (entry.drawnCards.length > 0) {
      const cardsSummary = entry.drawnCards
        .map(
          (c) =>
            `${c.positionTitle}: ${c.cardName} (${c.isReversed ? 'Reversed' : 'Upright'})`
        )
        .join('  |  ');
      drawWrappedLines(
        `Cards: ${cardsSummary}`,
        marginX,
        contentWidth,
        13,
        'helvetica',
        'normal',
        9,
        [87, 83, 78]
      );
    }

    // Reading Interpretation
    if (entry.readingResponse) {
      cursorY += 3;
      if ((entry.readingResponse.keyThemes || []).length > 0) {
        drawWrappedLines(
          `Key Themes: ${entry.readingResponse.keyThemes.join(' | ')}`,
          marginX,
          contentWidth,
          13,
          'helvetica',
          'bold',
          9,
          [120, 53, 15]
        );
      }

      if (entry.readingResponse.reading) {
        drawWrappedLines(
          entry.readingResponse.reading,
          marginX + 8,
          contentWidth - 8,
          13.5,
          'helvetica',
          'normal',
          9.5,
          [41, 37, 36]
        );
      }

      if (entry.readingResponse.ankitaBlessing) {
        cursorY += 2;
        drawWrappedLines(
          `Ankita Swami's Blessing: "${entry.readingResponse.ankitaBlessing}"`,
          marginX + 8,
          contentWidth - 8,
          13,
          'times',
          'italic',
          10,
          [120, 53, 15]
        );
      }
    } else if (entry.dailyInterpretation) {
      cursorY += 3;
      drawWrappedLines(
        `Daily Guidance: ${entry.dailyInterpretation}`,
        marginX + 8,
        contentWidth - 8,
        13.5,
        'helvetica',
        'normal',
        9.5,
        [41, 37, 36]
      );
    }

    cursorY += 12;
  });

  // Add Print-Ready Footers with Page Numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(229, 224, 214);
    doc.line(marginX, pageHeight - 36, marginX + contentWidth, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(120, 113, 108);
    doc.text('Ankita Swami Tarot Sanctuary  |  Personal Printable Archive', marginX, pageHeight - 22);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 22, {
      align: 'right',
    });
  }

  const todaySlug = new Date().toISOString().slice(0, 10);
  const filename = `ankita-swami-reading-history-${todaySlug}.pdf`;
  doc.save(filename);

  return {
    filename,
    pageCount: totalPages,
    exportedCount: entries.length,
  };
}
