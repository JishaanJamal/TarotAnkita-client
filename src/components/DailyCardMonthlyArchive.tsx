import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Moon,
  Quote,
  Sparkles,
  Sun,
  ArrowUpRight,
  Compass,
  Heart,
  X,
} from 'lucide-react';
import { TAROT_CARDS } from '../data/tarotCards';
import { DailyCardDraw, READING_MOODS, ReadingHistoryEntry, TarotCard, UiThemeMode } from '../types';
import {
  ArchivedDailyAffirmation,
  formatReadableDate,
  getLocalDateKey,
} from '../utils/tarotStorage';
import { getMoodColor, getShortMoodLabel } from '../utils/moodColors';
import { TarotCardArtwork } from './TarotCardArtwork';

interface DailyCardMonthlyArchiveProps {
  dailyDraws: DailyCardDraw[];
  affirmationsByDate?: Record<string, ArchivedDailyAffirmation>;
  readingHistory: ReadingHistoryEntry[];
  uiTheme?: UiThemeMode;
  onUpdateDailyMood?: (date: string, mood?: string) => void;
  onOpenReadingInHistory?: (readingId: string, dateKey: string) => void;
  onNavigateOverview?: () => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

type ArcanaFilter = 'all' | 'major' | 'minor';

interface CalendarDayCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function parseDateKeyParts(
  dateKey: string
): { year: number; monthIndex: number; day: number } | null {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return { year: parts[0], monthIndex: parts[1] - 1, day: parts[2] };
}

function buildMonthGrid(year: number, monthIndex: number): CalendarDayCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay();
  const gridStart = new Date(year, monthIndex, 1 - startWeekday);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const current = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      dateKey: getLocalDateKey(current),
      dayNumber: current.getDate(),
      inCurrentMonth:
        current.getFullYear() === year && current.getMonth() === monthIndex,
    });
  }
  return cells;
}

function computeStreakDays(sortedDatesDesc: string[], todayKey: string): number {
  if (sortedDatesDesc.length === 0) return 0;
  const dateSet = new Set(sortedDatesDesc);

  let cursorDate: Date;
  if (dateSet.has(todayKey)) {
    const parsed = parseDateKeyParts(todayKey);
    if (!parsed) return 0;
    cursorDate = new Date(parsed.year, parsed.monthIndex, parsed.day);
  } else {
    const latest = parseDateKeyParts(sortedDatesDesc[0]);
    if (!latest) return 0;
    const todayParts = parseDateKeyParts(todayKey);
    if (todayParts) {
      const todayDate = new Date(todayParts.year, todayParts.monthIndex, todayParts.day);
      const latestDate = new Date(latest.year, latest.monthIndex, latest.day);
      const diffDays = Math.round(
        (todayDate.getTime() - latestDate.getTime()) / (24 * 60 * 60 * 1000)
      );
      if (diffDays > 1) return 0;
    }
    cursorDate = new Date(latest.year, latest.monthIndex, latest.day);
  }

  let streak = 0;
  while (dateSet.has(getLocalDateKey(cursorDate))) {
    streak += 1;
    cursorDate = new Date(
      cursorDate.getFullYear(),
      cursorDate.getMonth(),
      cursorDate.getDate() - 1
    );
  }
  return streak;
}

export const DailyCardMonthlyArchive: React.FC<DailyCardMonthlyArchiveProps> = ({
  dailyDraws,
  affirmationsByDate = {},
  readingHistory,
  uiTheme = 'stone' as UiThemeMode,
  onUpdateDailyMood,
  onOpenReadingInHistory,
  onNavigateOverview,
}) => {
  const todayKey = useMemo(() => getLocalDateKey(new Date()), []);

  const cardsById = useMemo(() => {
    const map = new Map<string, TarotCard>();
    for (const card of TAROT_CARDS) {
      map.set(card.id, card);
    }
    return map;
  }, []);

  const enrichedDraws = useMemo(() => {
    return [...dailyDraws]
      .map((draw) => ({
        draw,
        card: cardsById.get(draw.cardId) || null,
      }))
      .filter((item): item is { draw: DailyCardDraw; card: TarotCard } => Boolean(item.card))
      .sort((a, b) => b.draw.date.localeCompare(a.draw.date));
  }, [dailyDraws, cardsById]);

  const drawsByDate = useMemo(() => {
    const map = new Map<string, { draw: DailyCardDraw; card: TarotCard }>();
    for (const item of enrichedDraws) {
      map.set(item.draw.date, item);
    }
    return map;
  }, [enrichedDraws]);

  const latestDrawDateKey = enrichedDraws[0]?.draw.date || null;

  const [arcanaFilter, setArcanaFilter] = useState<ArcanaFilter>('all');
  const [moodFilter, setMoodFilter] = useState<string | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(
    () => latestDrawDateKey || todayKey
  );
  const hasUserPickedDateRef = useRef(false);
  const [visibleMonth, setVisibleMonth] = useState<{ year: number; monthIndex: number }>(() => {
    const seed = latestDrawDateKey || todayKey;
    const parsed = parseDateKeyParts(seed);
    if (parsed) return { year: parsed.year, monthIndex: parsed.monthIndex };
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });

  useEffect(() => {
    if (hasUserPickedDateRef.current || !latestDrawDateKey) return;
    if (!drawsByDate.has(selectedDateKey)) {
      setSelectedDateKey(latestDrawDateKey);
      const parsed = parseDateKeyParts(latestDrawDateKey);
      if (parsed) {
        setVisibleMonth({ year: parsed.year, monthIndex: parsed.monthIndex });
      }
    }
  }, [latestDrawDateKey, drawsByDate, selectedDateKey]);

  const monthCells = useMemo(
    () => buildMonthGrid(visibleMonth.year, visibleMonth.monthIndex),
    [visibleMonth.year, visibleMonth.monthIndex]
  );

  const monthLabel = useMemo(() => {
    return new Date(visibleMonth.year, visibleMonth.monthIndex, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }, [visibleMonth.year, visibleMonth.monthIndex]);

  const monthDraws = useMemo(() => {
    return monthCells
      .filter((cell) => cell.inCurrentMonth)
      .map((cell) => drawsByDate.get(cell.dateKey))
      .filter((item): item is { draw: DailyCardDraw; card: TarotCard } => Boolean(item))
      .filter((item) => arcanaFilter === 'all' || item.card.arcana === arcanaFilter);
  }, [monthCells, drawsByDate, arcanaFilter]);

  const monthMoodBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    let taggedTotal = 0;

    for (const item of monthDraws) {
      const mood = item.draw.mood?.trim();
      if (!mood) continue;
      taggedTotal += 1;
      counts.set(mood, (counts.get(mood) || 0) + 1);
    }

    const items = Array.from(counts.entries())
      .map(([mood, count]) => ({
        mood,
        count,
        percentage: taggedTotal > 0 ? Math.round((count / taggedTotal) * 100) : 0,
        color: getMoodColor(mood, uiTheme),
      }))
      .sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood));

    return {
      items,
      taggedTotal,
      untaggedTotal: Math.max(0, monthDraws.length - taggedTotal),
    };
  }, [monthDraws, uiTheme]);

  useEffect(() => {
    if (
      moodFilter &&
      !monthMoodBreakdown.items.some((item) => item.mood === moodFilter)
    ) {
      setMoodFilter(null);
    }
  }, [moodFilter, monthMoodBreakdown.items]);

  const streakDays = useMemo(
    () =>
      computeStreakDays(
        enrichedDraws.map((item) => item.draw.date),
        todayKey
      ),
    [enrichedDraws, todayKey]
  );

  const selectedEntry = drawsByDate.get(selectedDateKey) || null;
  const selectedIndex = selectedEntry
    ? enrichedDraws.findIndex((item) => item.draw.date === selectedEntry.draw.date)
    : -1;

  const matchingHistoryEntry = useMemo(() => {
    if (!selectedEntry) return null;
    const targetId = `daily_${selectedEntry.draw.date}`;
    return (
      readingHistory.find((entry) => entry.id === targetId) ||
      readingHistory.find(
        (entry) =>
          entry.spreadType === 'daily' &&
          getLocalDateKey(new Date(entry.timestamp)) === selectedEntry.draw.date
      ) ||
      null
    );
  }, [readingHistory, selectedEntry]);

  const savedAffirmation = useMemo(() => {
    if (!selectedEntry) return null;
    const record = affirmationsByDate[selectedEntry.draw.date];
    if (!record) return null;
    if (
      record.cardId === selectedEntry.draw.cardId &&
      Boolean(record.isReversed) === Boolean(selectedEntry.draw.isReversed)
    ) {
      return record;
    }
    return null;
  }, [affirmationsByDate, selectedEntry]);

  const handleSelectDate = (dateKey: string, shiftMonthIfOutside = true) => {
    hasUserPickedDateRef.current = true;
    setSelectedDateKey(dateKey);
    if (shiftMonthIfOutside) {
      const parsed = parseDateKeyParts(dateKey);
      if (parsed) {
        setVisibleMonth((prev) =>
          prev.year === parsed.year && prev.monthIndex === parsed.monthIndex
            ? prev
            : { year: parsed.year, monthIndex: parsed.monthIndex }
        );
      }
    }
  };

  const handlePrevMonth = () => {
    setVisibleMonth((prev) => {
      const d = new Date(prev.year, prev.monthIndex - 1, 1);
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    });
  };

  const handleNextMonth = () => {
    setVisibleMonth((prev) => {
      const d = new Date(prev.year, prev.monthIndex + 1, 1);
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    });
  };

  const handleStepDraw = (direction: 'older' | 'newer') => {
    if (enrichedDraws.length === 0) return;
    if (selectedIndex === -1) {
      handleSelectDate(enrichedDraws[0].draw.date);
      return;
    }
    // enrichedDraws is sorted newest -> oldest
    const nextIdx = direction === 'older' ? selectedIndex + 1 : selectedIndex - 1;
    if (nextIdx >= 0 && nextIdx < enrichedDraws.length) {
      handleSelectDate(enrichedDraws[nextIdx].draw.date);
    }
  };

  return (
    <section
      aria-label="Daily Card Monthly Archive"
      className="rounded-3xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 p-5 sm:p-8 shadow-sm dark:shadow-none space-y-6"
    >
      {/* Header & Month Navigation */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-amber-800/15 dark:border-amber-500/15">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
            <span>Daily Card Monthly Archive</span>
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
              ·
            </span>
            <span className="normal-case tracking-normal text-stone-600 dark:text-stone-400 tabular-nums">
              {monthDraws.length} {monthDraws.length === 1 ? 'draw' : 'draws'} in {monthLabel} ·{' '}
              {enrichedDraws.length} total archived
              {streakDays > 0 ? ` · ${streakDays}-day streak` : ''}
            </span>
          </div>

          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100">
            Monthly Daily Card Calendar
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 font-light max-w-2xl">
            Browse your daily draws across the month and select any recorded day to revisit the card, its orientation, and daily guidance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Arcana filter segmented control */}
          <div
            role="group"
            aria-label="Filter archived daily cards by arcana"
            className="inline-flex items-center p-1 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'major', label: 'Major' },
                { id: 'minor', label: 'Minor' },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setArcanaFilter(option.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  arcanaFilter === option.id
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                    : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {/* Month Stepper */}
          <div className="inline-flex items-center rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 p-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-2 rounded-lg text-amber-900 dark:text-amber-200 hover:bg-white dark:hover:bg-stone-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-3 text-xs font-mono font-semibold text-stone-900 dark:text-amber-100 min-w-[132px] text-center tabular-nums whitespace-nowrap">
              {monthLabel}
            </span>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-2 rounded-lg text-amber-900 dark:text-amber-200 hover:bg-white dark:hover:bg-stone-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleSelectDate(todayKey)}
            className="px-3.5 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            Today
          </button>

          {latestDrawDateKey && latestDrawDateKey !== selectedDateKey && (
            <button
              type="button"
              onClick={() => handleSelectDate(latestDrawDateKey)}
              className="px-3.5 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Latest Draw
            </button>
          )}
        </div>
      </div>

      {/* Monthly Mood Summary & Filter Bar */}
      <div className="rounded-2xl bg-[#f4efe4]/75 dark:bg-stone-950/70 border border-amber-800/15 dark:border-amber-500/20 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
            <Heart className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Monthly Mood Landscape</span>
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
              ·
            </span>
            <span className="normal-case tracking-normal text-stone-600 dark:text-stone-400 tabular-nums">
              {monthMoodBreakdown.taggedTotal} of {monthDraws.length}{' '}
              {monthDraws.length === 1 ? 'draw' : 'draws'} mood-tagged in {monthLabel}
            </span>
          </div>

          {moodFilter && (
            <button
              type="button"
              onClick={() => setMoodFilter(null)}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-[11px] font-mono text-amber-900 dark:text-amber-200 hover:border-amber-700 dark:hover:border-amber-400 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <X className="w-3 h-3" />
              <span>Clear Mood Filter</span>
            </button>
          )}
        </div>

        {monthMoodBreakdown.taggedTotal > 0 ? (
          <div className="space-y-3">
            {/* Proportional Monthly Mood Bar */}
            <div
              role="img"
              aria-label={`Monthly mood proportions for ${monthLabel}: ${monthMoodBreakdown.items
                .map((m) => `${m.mood} ${m.count} (${m.percentage}%)`)
                .join(', ')}`}
              className="h-3 w-full rounded-full overflow-hidden flex gap-0.5 bg-white/80 dark:bg-stone-900 p-0.5 border border-amber-800/15 dark:border-amber-500/20"
            >
              {monthMoodBreakdown.items.map((item) => {
                const isDimmed = moodFilter !== null && moodFilter !== item.mood;
                const widthPct = (item.count / monthMoodBreakdown.taggedTotal) * 100;
                return (
                  <button
                    key={item.mood}
                    type="button"
                    onClick={() =>
                      setMoodFilter((prev) => (prev === item.mood ? null : item.mood))
                    }
                    title={`${item.mood}: ${item.count} ${
                      item.count === 1 ? 'day' : 'days'
                    } (${item.percentage}%)`}
                    aria-label={`Filter ${monthLabel} calendar by ${item.mood} (${item.count} ${
                      item.count === 1 ? 'day' : 'days'
                    })`}
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: item.color,
                    }}
                    className={`h-full first:rounded-l-full last:rounded-r-full transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      isDimmed ? 'opacity-30' : 'opacity-100 hover:brightness-110'
                    }`}
                  />
                );
              })}
            </div>

            {/* Interactive Mood Breakdown Buttons */}
            <div
              role="group"
              aria-label={`Filter ${monthLabel} daily cards by logged mood`}
              className="flex flex-wrap items-center gap-1.5"
            >
              {monthMoodBreakdown.items.map((item) => {
                const isSelectedMood = moodFilter === item.mood;
                return (
                  <button
                    key={item.mood}
                    type="button"
                    aria-pressed={isSelectedMood}
                    onClick={() =>
                      setMoodFilter((prev) => (prev === item.mood ? null : item.mood))
                    }
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-mono inline-flex items-center gap-1.5 transition-all tabular-nums whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      isSelectedMood
                        ? 'bg-amber-600/15 dark:bg-amber-500/20 border-amber-700 dark:border-amber-400 text-stone-900 dark:text-amber-100 font-semibold'
                        : 'bg-white/85 dark:bg-stone-900/90 border-amber-800/15 dark:border-amber-500/20 text-stone-800 dark:text-stone-200 hover:border-amber-700/45 dark:hover:border-amber-400/50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.mood}</span>
                    <span className="text-stone-500 dark:text-stone-400">
                      {item.count} ({item.percentage}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
            No moods logged for {monthLabel} yet. Log your state of mind alongside today&apos;s Daily Card or tag any archived day in the spotlight panel.
          </p>
        )}
      </div>

      {/* Main Split: Calendar Matrix (Left) + Day Spotlight (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Monthly Calendar Grid */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_LABELS.map((day) => (
              <div
                key={day}
                className="py-1 text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400"
              >
                {day}
              </div>
            ))}
          </div>

          <div
            role="grid"
            aria-label={`Daily card archive for ${monthLabel}`}
            className="grid grid-cols-7 gap-1.5"
          >
            {monthCells.map((cell) => {
              const record = drawsByDate.get(cell.dateKey);
              const passesArcana =
                record && (arcanaFilter === 'all' || record.card.arcana === arcanaFilter);
              const matchesMoodFilter =
                !moodFilter || (record?.draw.mood && record.draw.mood === moodFilter);
              const isDimmedByMood = Boolean(passesArcana && moodFilter && !matchesMoodFilter);
              const isHighlightedMood = Boolean(passesArcana && moodFilter && matchesMoodFilter);
              const isSelected = selectedDateKey === cell.dateKey;
              const isToday = cell.dateKey === todayKey;
              const moodColor = record?.draw.mood ? getMoodColor(record.draw.mood, uiTheme) : null;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => handleSelectDate(cell.dateKey, !cell.inCurrentMonth)}
                  aria-pressed={isSelected}
                  aria-label={`${formatReadableDate(cell.dateKey)}${
                    record
                      ? `, ${record.card.name} (${record.draw.isReversed ? 'Reversed' : 'Upright'})${
                          record.draw.mood ? `, mood: ${record.draw.mood}` : ''
                        }`
                      : ', no daily card recorded'
                  }`}
                  className={`relative min-h-[84px] sm:min-h-[108px] p-1.5 rounded-xl border text-left transition-all flex flex-col justify-between overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isSelected
                      ? 'bg-amber-500/20 dark:bg-amber-500/20 border-amber-700 dark:border-amber-400 shadow-sm'
                      : isHighlightedMood
                      ? 'bg-amber-500/10 dark:bg-amber-500/15 border-amber-700/70 dark:border-amber-400/75 shadow-sm'
                      : passesArcana
                      ? cell.inCurrentMonth
                        ? 'bg-[#f4efe4]/85 dark:bg-stone-950/85 border-amber-700/35 dark:border-amber-500/40 hover:border-amber-600 dark:hover:border-amber-400'
                        : 'bg-[#f4efe4]/40 dark:bg-stone-950/45 border-amber-800/20 dark:border-amber-500/25 opacity-75 hover:opacity-100'
                      : cell.inCurrentMonth
                      ? 'bg-[#f4efe4]/35 dark:bg-stone-950/40 border-amber-800/10 dark:border-amber-500/10 text-stone-500 dark:text-stone-400 hover:border-amber-700/30 dark:hover:border-amber-500/30'
                      : 'bg-transparent border-transparent text-stone-400 dark:text-stone-600 hover:border-amber-800/15'
                  } ${isToday && !isSelected ? 'ring-1 ring-amber-600/75 dark:ring-amber-400/75' : ''} ${
                    isDimmedByMood ? 'opacity-40 hover:opacity-85' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`text-[11px] font-mono tabular-nums leading-none ${
                        isSelected || passesArcana
                          ? 'font-semibold text-stone-900 dark:text-amber-100'
                          : ''
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {passesArcana && record ? (
                      <span
                        title={record.draw.isReversed ? 'Reversed' : 'Upright'}
                        className="text-[9px] font-mono text-amber-800 dark:text-amber-300 leading-none"
                      >
                        {record.draw.isReversed ? 'R' : 'U'}
                      </span>
                    ) : isToday ? (
                      <span className="text-[9px] font-mono text-amber-700 dark:text-amber-400 leading-none">
                        Today
                      </span>
                    ) : null}
                  </div>

                  {passesArcana && record ? (
                    <div className="flex flex-col items-center gap-1 pt-1 w-full">
                      <div
                        className={`w-7 sm:w-8 aspect-[3/5] rounded overflow-hidden border border-amber-700/40 dark:border-amber-400/40 shrink-0 ${
                          record.draw.isReversed ? 'rotate-180' : ''
                        }`}
                      >
                        <TarotCardArtwork card={record.card} compact className="w-full h-full" />
                      </div>
                      <span className="hidden sm:block text-[9px] font-serif text-stone-800 dark:text-amber-100 truncate w-full text-center leading-tight">
                        {record.card.name}
                      </span>
                      {record.draw.mood && moodColor && (
                        <div
                          title={`Mood: ${record.draw.mood}`}
                          className="w-full flex items-center justify-center gap-1 pt-0.5 border-t border-amber-800/10 dark:border-amber-500/15"
                        >
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-sm shrink-0"
                            style={{ backgroundColor: moodColor }}
                          />
                          <span className="hidden sm:inline text-[9px] font-mono text-stone-700 dark:text-stone-300 truncate leading-none">
                            {getShortMoodLabel(record.draw.mood)}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="sr-only">No daily card</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-stone-600 dark:text-stone-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-[#f4efe4] dark:bg-stone-950 border border-amber-700/45 dark:border-amber-400/55" />
              <span>Archived daily draw</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-amber-500/25 border border-amber-700 dark:border-amber-400" />
              <span>Selected date</span>
            </span>
            <span>Color + Label · Logged Mood</span>
            <span>U · Upright / R · Reversed</span>
          </div>
        </div>

        {/* Selected Date Daily Card Spotlight */}
        <div className="lg:col-span-5 lg:border-l lg:border-amber-800/15 lg:dark:border-amber-500/15 lg:pl-7 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-amber-800/10 dark:border-amber-500/15">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                {selectedDateKey === todayKey ? "Today's Draw" : 'Archived Daily Draw'}
              </span>
              <h3 className="font-serif text-lg sm:text-xl font-medium text-stone-900 dark:text-amber-100 truncate">
                {formatReadableDate(selectedDateKey)}
              </h3>
            </div>

            {enrichedDraws.length > 1 && (
              <div className="inline-flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStepDraw('older')}
                  disabled={selectedIndex !== -1 && selectedIndex >= enrichedDraws.length - 1}
                  aria-label="Older archived daily draw"
                  title="Older draw"
                  className="p-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepDraw('newer')}
                  disabled={selectedIndex <= 0}
                  aria-label="Newer archived daily draw"
                  title="Newer draw"
                  className="p-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {selectedEntry ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-4 items-center sm:items-start lg:items-center xl:items-start">
                <div
                  className={`w-28 sm:w-32 aspect-[3/5] rounded-xl overflow-hidden border-2 border-amber-600/70 dark:border-amber-400/70 shadow-lg shrink-0 ${
                    selectedEntry.draw.isReversed ? 'rotate-180' : ''
                  }`}
                >
                  <TarotCardArtwork card={selectedEntry.card} className="w-full h-full" />
                </div>

                <div className="space-y-2 text-center sm:text-left lg:text-center xl:text-left min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-800 dark:text-amber-300">
                    {selectedEntry.draw.isReversed ? (
                      <Moon className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    )}
                    <span>
                      {selectedEntry.draw.isReversed ? 'Reversed' : 'Upright'}
                    </span>
                  </div>

                  <h4 className="font-serif text-2xl font-medium text-stone-900 dark:text-amber-100">
                    {selectedEntry.card.name}
                  </h4>

                  <p className="text-xs font-mono text-stone-600 dark:text-stone-400">
                    {selectedEntry.card.arcana === 'major'
                      ? 'Major Arcana'
                      : `Minor Arcana · ${selectedEntry.card.suit || ''}`}
                    {selectedEntry.card.element ? ` · ${selectedEntry.card.element}` : ''}
                  </p>

                  <p className="text-xs font-mono text-amber-800/90 dark:text-amber-300/80">
                    {selectedEntry.card.keywords.join(' · ')}
                  </p>

                  {selectedEntry.draw.mood && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs font-mono text-stone-900 dark:text-amber-100">
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{
                          backgroundColor: getMoodColor(selectedEntry.draw.mood, uiTheme),
                        }}
                      />
                      <span>Mood: {selectedEntry.draw.mood}</span>
                    </div>
                  )}
                </div>
              </div>

              {(selectedEntry.draw.mood || onUpdateDailyMood) && (
                <div className="p-4 rounded-2xl bg-[#f4efe4]/80 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Logged Emotional Mood</span>
                    </span>
                    {selectedEntry.draw.mood && onUpdateDailyMood && (
                      <button
                        type="button"
                        onClick={() => onUpdateDailyMood(selectedEntry.draw.date, undefined)}
                        className="text-[11px] font-mono text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-100 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded px-1.5 py-0.5"
                      >
                        <X className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>

                  {onUpdateDailyMood ? (
                    <div
                      role="group"
                      aria-label={`Set or update mood for ${formatReadableDate(selectedEntry.draw.date)}`}
                      className="flex flex-wrap gap-1.5"
                    >
                      {READING_MOODS.map((moodOption) => {
                        const isSelectedMood = selectedEntry.draw.mood === moodOption;
                        const moodSwatch = getMoodColor(moodOption, uiTheme);
                        return (
                          <button
                            key={moodOption}
                            type="button"
                            aria-pressed={isSelectedMood}
                            onClick={() =>
                              onUpdateDailyMood(
                                selectedEntry.draw.date,
                                isSelectedMood ? undefined : moodOption
                              )
                            }
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-mono inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                              isSelectedMood
                                ? 'bg-amber-600/15 dark:bg-amber-500/20 border-amber-700 dark:border-amber-400 text-stone-900 dark:text-amber-100 font-semibold'
                                : 'bg-white/80 dark:bg-stone-900/90 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:border-amber-700/45 dark:hover:border-amber-400/50'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="w-2 h-2 rounded-sm shrink-0"
                              style={{ backgroundColor: moodSwatch }}
                            />
                            <span>{moodOption}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : selectedEntry.draw.mood ? (
                    <p className="text-xs font-mono text-stone-800 dark:text-stone-200 inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{
                          backgroundColor: getMoodColor(selectedEntry.draw.mood, uiTheme),
                        }}
                      />
                      <span>{selectedEntry.draw.mood}</span>
                    </p>
                  ) : null}
                </div>
              )}

              <div className="p-4 rounded-2xl bg-[#f4efe4]/80 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5">
                <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Daily Card Guidance</span>
                </span>
                <p className="text-xs sm:text-sm text-stone-800 dark:text-stone-200 font-light leading-relaxed">
                  {selectedEntry.draw.interpretation ||
                    (selectedEntry.draw.isReversed
                      ? selectedEntry.card.reversedMeaning
                      : selectedEntry.card.uprightMeaning)}
                </p>
              </div>

              {savedAffirmation && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-700/20 dark:border-amber-500/25 space-y-1.5">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Quote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Daily Tarot Affirmation</span>
                  </span>
                  <blockquote className="font-serif italic text-base text-stone-900 dark:text-amber-100 leading-snug">
                    &ldquo;{savedAffirmation.affirmation}&rdquo;
                  </blockquote>
                  {savedAffirmation.cardContext && (
                    <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
                      {savedAffirmation.cardContext}
                    </p>
                  )}
                </div>
              )}

              {matchingHistoryEntry && onOpenReadingInHistory && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenReadingInHistory(matchingHistoryEntry.id, selectedEntry.draw.date)
                  }
                  className="w-full py-2.5 px-4 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 hover:border-amber-700 dark:hover:border-amber-400 text-xs font-mono text-amber-900 dark:text-amber-200 inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <span>Inspect Full Entry in History</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="py-6 space-y-4">
              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 font-light leading-relaxed">
                {enrichedDraws.length === 0
                  ? 'No daily card draws are archived yet. Visit today’s Daily Card widget to draw your first card.'
                  : 'No daily card draw was recorded on this date. Select a highlighted calendar day or step to a recorded draw.'}
              </p>

              {enrichedDraws.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-amber-800/10 dark:border-amber-500/15">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 block">
                    Recorded Daily Draws
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {enrichedDraws.slice(0, 6).map(({ draw, card }) => (
                      <button
                        key={draw.date}
                        type="button"
                        onClick={() => handleSelectDate(draw.date)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-[11px] font-mono text-amber-900 dark:text-amber-200 tabular-nums whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        {draw.date} · {card.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {onNavigateOverview && (
                <button
                  type="button"
                  onClick={onNavigateOverview}
                  className="px-4 py-2 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Go to Daily Card</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
