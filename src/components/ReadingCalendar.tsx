import React, { useMemo, useState, useEffect } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  Sparkles,
  Sun,
  Moon,
  ArrowDownRight,
  X,
} from 'lucide-react';
import { ReadingHistoryEntry } from '../types';
import { formatReadableDate, getLocalDateKey } from '../utils/tarotStorage';

interface ReadingCalendarProps {
  readingHistory: ReadingHistoryEntry[];
  selectedDateKey: string | null;
  onSelectDateKey: (dateKey: string | null) => void;
  onJumpToReading: (entryId: string, dateKey: string) => void;
  onNavigateReading: () => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

interface CalendarCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function parseDateKeyParts(dateKey: string): { year: number; monthIndex: number; day: number } | null {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return { year: parts[0], monthIndex: parts[1] - 1, day: parts[2] };
}

function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay();
  const gridStart = new Date(year, monthIndex, 1 - startWeekday);

  const cells: CalendarCell[] = [];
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

export const ReadingCalendar: React.FC<ReadingCalendarProps> = ({
  readingHistory,
  selectedDateKey,
  onSelectDateKey,
  onJumpToReading,
  onNavigateReading,
}) => {
  const todayKey = useMemo(() => getLocalDateKey(new Date()), []);

  const readingsByDate = useMemo<Map<string, ReadingHistoryEntry[]>>(() => {
    const map = new Map<string, ReadingHistoryEntry[]>();
    const sorted = [...readingHistory].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    for (const entry of sorted) {
      const parsedDate = new Date(entry.timestamp);
      if (Number.isNaN(parsedDate.getTime())) continue;
      const key = getLocalDateKey(parsedDate);
      const list = map.get(key) || [];
      list.push(entry);
      map.set(key, list);
    }
    return map;
  }, [readingHistory]);

  const sortedActiveDates = useMemo<string[]>(() => {
    const keys: string[] = Array.from(readingsByDate.keys());
    return keys.sort((a, b) => b.localeCompare(a));
  }, [readingsByDate]);

  const latestReadingDateKey = sortedActiveDates[0] || null;

  const [visibleMonth, setVisibleMonth] = useState<{ year: number; monthIndex: number }>(() => {
    if (latestReadingDateKey) {
      const parsed = parseDateKeyParts(latestReadingDateKey);
      if (parsed) return { year: parsed.year, monthIndex: parsed.monthIndex };
    }
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });
  const [hasUserNavigatedMonth, setHasUserNavigatedMonth] = useState(false);

  // Center on the latest reading month when readingHistory finishes hydrating
  useEffect(() => {
    if (selectedDateKey || hasUserNavigatedMonth || !latestReadingDateKey) return;
    const parsed = parseDateKeyParts(latestReadingDateKey);
    if (!parsed) return;
    setVisibleMonth((prev) =>
      prev.year === parsed.year && prev.monthIndex === parsed.monthIndex
        ? prev
        : { year: parsed.year, monthIndex: parsed.monthIndex }
    );
  }, [latestReadingDateKey, selectedDateKey, hasUserNavigatedMonth]);

  // Keep visible month synced if user clears or selects a date in a different month externally
  useEffect(() => {
    if (!selectedDateKey) return;
    const parsed = parseDateKeyParts(selectedDateKey);
    if (!parsed) return;
    setVisibleMonth((prev) =>
      prev.year === parsed.year && prev.monthIndex === parsed.monthIndex
        ? prev
        : { year: parsed.year, monthIndex: parsed.monthIndex }
    );
  }, [selectedDateKey]);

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

  const monthStats = useMemo(() => {
    let activeDays = 0;
    let totalReadings = 0;
    for (const cell of monthCells) {
      if (!cell.inCurrentMonth) continue;
      const dayReadings = readingsByDate.get(cell.dateKey);
      if (dayReadings && dayReadings.length > 0) {
        activeDays += 1;
        totalReadings += dayReadings.length;
      }
    }
    return { activeDays, totalReadings };
  }, [monthCells, readingsByDate]);

  const activeInspectorDateKey = selectedDateKey || latestReadingDateKey || todayKey;
  const inspectorReadings = readingsByDate.get(activeInspectorDateKey) || [];

  const handlePrevMonth = () => {
    setHasUserNavigatedMonth(true);
    setVisibleMonth((prev) => {
      const d = new Date(prev.year, prev.monthIndex - 1, 1);
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    });
  };

  const handleNextMonth = () => {
    setHasUserNavigatedMonth(true);
    setVisibleMonth((prev) => {
      const d = new Date(prev.year, prev.monthIndex + 1, 1);
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    });
  };

  const handleJumpToday = () => {
    setHasUserNavigatedMonth(true);
    const now = new Date();
    setVisibleMonth({ year: now.getFullYear(), monthIndex: now.getMonth() });
    if (readingsByDate.has(todayKey)) {
      onSelectDateKey(todayKey);
    } else {
      onSelectDateKey(null);
    }
  };

  const handleJumpLatestReading = () => {
    if (!latestReadingDateKey) return;
    setHasUserNavigatedMonth(true);
    const parsed = parseDateKeyParts(latestReadingDateKey);
    if (parsed) {
      setVisibleMonth({ year: parsed.year, monthIndex: parsed.monthIndex });
    }
    onSelectDateKey(latestReadingDateKey);
  };

  const formatShortTime = (iso: string) => {
    return new Date(iso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  return (
    <div
      aria-label="Reading Calendar"
      className="rounded-3xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 p-5 sm:p-7 shadow-sm dark:shadow-none space-y-6"
    >
      {/* Calendar Header & Month Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-amber-800/15 dark:border-amber-500/15">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
            <span>Reading Calendar</span>
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
            <span className="normal-case tracking-normal text-stone-600 dark:text-stone-400 tabular-nums">
              {monthStats.activeDays} active {monthStats.activeDays === 1 ? 'day' : 'days'} ·{' '}
              {monthStats.totalReadings}{' '}
              {monthStats.totalReadings === 1 ? 'reading' : 'readings'} in {monthLabel}
            </span>
          </div>
          <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
            Navigate Readings by Date
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            onClick={handleJumpToday}
            className="px-3.5 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            Today
          </button>

          {latestReadingDateKey && (
            <button
              type="button"
              onClick={handleJumpLatestReading}
              className="px-3.5 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Latest Reading
            </button>
          )}

          {selectedDateKey && (
            <button
              type="button"
              onClick={() => onSelectDateKey(null)}
              className="px-3.5 py-2 rounded-xl bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono font-semibold text-xs inline-flex items-center gap-1.5 hover:brightness-110 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <X className="w-3.5 h-3.5" />
              <span>All Dates</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Monthly Grid (Left) + Selected Day Readings Navigator (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Monthly Calendar Grid */}
        <div className="lg:col-span-7 space-y-2">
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
            aria-label={`Readings calendar for ${monthLabel}`}
            className="grid grid-cols-7 gap-1.5"
          >
            {monthCells.map((cell) => {
              const dayReadings = readingsByDate.get(cell.dateKey) || [];
              const hasReadings = dayReadings.length > 0;
              const isSelected = selectedDateKey === cell.dateKey;
              const isToday = cell.dateKey === todayKey;
              const readableDate = formatReadableDate(cell.dateKey);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => {
                    if (!cell.inCurrentMonth) {
                      const parsed = parseDateKeyParts(cell.dateKey);
                      if (parsed) {
                        setVisibleMonth({ year: parsed.year, monthIndex: parsed.monthIndex });
                      }
                    }
                    onSelectDateKey(isSelected ? null : cell.dateKey);
                  }}
                  aria-pressed={isSelected}
                  aria-label={`${readableDate}${
                    hasReadings
                      ? `, ${dayReadings.length} ${
                          dayReadings.length === 1 ? 'reading' : 'readings'
                        } recorded`
                      : ', no readings recorded'
                  }`}
                  className={`relative min-h-[52px] sm:min-h-[58px] p-1.5 sm:p-2 rounded-xl border text-left transition-all flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isSelected
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-300 shadow-sm'
                      : hasReadings
                      ? cell.inCurrentMonth
                        ? 'bg-amber-500/15 dark:bg-amber-500/15 border-amber-700/40 dark:border-amber-400/50 text-stone-900 dark:text-amber-100 hover:bg-amber-500/25 dark:hover:bg-amber-500/25'
                        : 'bg-amber-500/10 border-amber-700/25 dark:border-amber-500/30 text-stone-700 dark:text-amber-200/80 hover:bg-amber-500/20'
                      : cell.inCurrentMonth
                      ? 'bg-[#f4efe4]/55 dark:bg-stone-950/60 border-amber-800/10 dark:border-amber-500/15 text-stone-700 dark:text-stone-300 hover:border-amber-700/35 dark:hover:border-amber-400/35'
                      : 'bg-transparent border-transparent text-stone-400 dark:text-stone-600 hover:border-amber-800/15 dark:hover:border-amber-500/20'
                  } ${isToday && !isSelected ? 'ring-1 ring-amber-600/70 dark:ring-amber-400/70' : ''}`}
                >
                  <div className="flex items-start justify-between gap-1 w-full">
                    <span
                      className={`text-xs font-mono tabular-nums leading-none ${
                        isSelected
                          ? 'font-bold'
                          : hasReadings
                          ? 'font-semibold text-amber-950 dark:text-amber-100'
                          : ''
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {isToday && (
                      <span
                        className={`text-[9px] font-mono uppercase tracking-tight leading-none ${
                          isSelected
                            ? 'text-white/90 dark:text-stone-950/85'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        Today
                      </span>
                    )}
                  </div>

                  {hasReadings ? (
                    <div className="w-full space-y-1 pt-1">
                      <span
                        className={`block text-[10px] font-mono tabular-nums leading-none truncate ${
                          isSelected
                            ? 'text-white/95 dark:text-stone-950 font-semibold'
                            : 'text-amber-800 dark:text-amber-300 font-medium'
                        }`}
                      >
                        {dayReadings.length} {dayReadings.length === 1 ? 'log' : 'logs'}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`block h-0.5 w-full rounded-full ${
                          isSelected
                            ? 'bg-white/80 dark:bg-stone-950/75'
                            : 'bg-amber-600 dark:bg-amber-400'
                        }`}
                      />
                    </div>
                  ) : (
                    <span className="sr-only">Empty</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-stone-600 dark:text-stone-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-amber-500/20 border border-amber-700/45 dark:border-amber-400/55" />
              <span>Day with readings</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-amber-600 dark:bg-amber-500" />
              <span>Selected date filter</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded ring-1 ring-amber-600/70 dark:ring-amber-400/70" />
              <span>Today</span>
            </span>
          </div>
        </div>

        {/* Selected Date Reading Navigator */}
        <div className="lg:col-span-5 lg:border-l lg:border-amber-800/15 lg:dark:border-amber-500/15 lg:pl-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-amber-800/10 dark:border-amber-500/15">
            <div className="space-y-0.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                {selectedDateKey
                  ? 'Filtered Date'
                  : latestReadingDateKey
                  ? 'Most Recent Active Date'
                  : 'Daily Overview'}
              </span>
              <h4 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100">
                {formatReadableDate(activeInspectorDateKey)}
              </h4>
            </div>
            <span className="text-xs font-mono text-stone-600 dark:text-stone-400 tabular-nums">
              {inspectorReadings.length}{' '}
              {inspectorReadings.length === 1 ? 'reading' : 'readings'}
            </span>
          </div>

          {inspectorReadings.length > 0 ? (
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {inspectorReadings.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onJumpToReading(entry.id, activeInspectorDateKey)}
                  className="w-full text-left py-3 px-3.5 rounded-xl bg-[#f4efe4]/75 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 hover:border-amber-700 dark:hover:border-amber-400 transition-colors space-y-1.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-sm font-medium text-stone-900 dark:text-amber-100 truncate">
                      {entry.spreadName}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-800 dark:text-amber-300 shrink-0 tabular-nums">
                      <span>{formatShortTime(entry.timestamp)}</span>
                      <ArrowDownRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
                    </span>
                  </div>

                  <p className="text-xs font-mono text-stone-600 dark:text-stone-400 truncate">
                    {entry.drawnCards
                      .map((c) => `${c.cardName}${c.isReversed ? ' (R)' : ''}`)
                      .join(' · ')}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-stone-500 dark:text-stone-400">
                    <span className="inline-flex items-center gap-1">
                      {entry.spreadType === 'daily' ? (
                        <Sun className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                      ) : (
                        <Moon className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                      )}
                      <span>{entry.spreadType === 'daily' ? 'Daily Draw' : 'Full Spread'}</span>
                    </span>
                    {entry.mood && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{entry.mood}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-800 dark:text-amber-300">Open in History</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="py-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono text-stone-600 dark:text-stone-400">
                <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>
                  {readingHistory.length === 0
                    ? 'Your tarot calendar fills automatically as you draw daily cards and spreads.'
                    : 'No readings recorded on this date.'}
                </span>
              </div>

              {sortedActiveDates.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-amber-800/10 dark:border-amber-500/15">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-stone-400 block">
                    Recent Active Dates
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {sortedActiveDates.slice(0, 5).map((dateKey) => (
                      <button
                        key={dateKey}
                        type="button"
                        onClick={() => onSelectDateKey(dateKey)}
                        className="px-2.5 py-1 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 text-[11px] font-mono text-amber-900 dark:text-amber-200 tabular-nums whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        {dateKey} ({readingsByDate.get(dateKey)?.length || 0})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onNavigateReading}
                  className="px-4 py-2 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Draw a Reading</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
