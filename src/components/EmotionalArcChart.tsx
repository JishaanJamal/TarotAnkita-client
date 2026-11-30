import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, BarChart3, Compass, Heart, TrendingUp, X } from 'lucide-react';
import { READING_MOODS, ReadingHistoryEntry, UiThemeMode } from '../types';

type TimeGranularity = 'day' | 'week' | 'month';
type ArcViewMode = 'arc' | 'stream';

interface EmotionalArcChartProps {
  readingHistory: ReadingHistoryEntry[];
  uiTheme: UiThemeMode;
  selectedMoodFilter: string | null;
  onSelectMoodFilter: (mood: string | null) => void;
  onNavigateReading: () => void;
}

const UNTAGGED_KEY = 'Untagged / Daily';

const STONE_SERIES_COLORS: Record<string, string> = {
  Grateful: '#34d399',
  Hopeful: '#fbbf24',
  Grounded: '#2dd4bf',
  Curious: '#38bdf8',
  'Seeking Clarity': '#f59e0b',
  Reflective: '#a78bfa',
  Anxious: '#fb7185',
  Overwhelmed: '#e879f9',
  [UNTAGGED_KEY]: '#78716c',
};

const CELESTIAL_SERIES_COLORS: Record<string, string> = {
  Grateful: '#047857',
  Hopeful: '#d97706',
  Grounded: '#0f766e',
  Curious: '#0369a1',
  'Seeking Clarity': '#b45309',
  Reflective: '#6d28d9',
  Anxious: '#be123c',
  Overwhelmed: '#a21caf',
  [UNTAGGED_KEY]: '#a8a29e',
};

const FALLBACK_STONE_COLORS = ['#fbbf24', '#38bdf8', '#34d399', '#a78bfa', '#fb7185', '#2dd4bf'];
const FALLBACK_CELESTIAL_COLORS = ['#b45309', '#0369a1', '#047857', '#6d28d9', '#be123c', '#0f766e'];

// Serenity / Emotional Groundedness index (1.0 turbulent -> 5.0 grounded/grateful)
const MOOD_RESONANCE_SCORE: Record<string, number> = {
  Overwhelmed: 1.4,
  Anxious: 2.0,
  'Seeking Clarity': 3.0,
  Reflective: 3.6,
  Curious: 3.9,
  Grounded: 4.5,
  Hopeful: 4.7,
  Grateful: 5.0,
};

function getMoodResonance(mood: string): number {
  if (MOOD_RESONANCE_SCORE[mood] !== undefined) {
    return MOOD_RESONANCE_SCORE[mood];
  }
  return 3.4;
}

function getMoodColor(mood: string, index: number, isDark: boolean): string {
  const table = isDark ? STONE_SERIES_COLORS : CELESTIAL_SERIES_COLORS;
  if (table[mood]) return table[mood];
  const fallback = isDark ? FALLBACK_STONE_COLORS : FALLBACK_CELESTIAL_COLORS;
  return fallback[index % fallback.length];
}

function describeResonanceBand(score: number): string {
  if (score >= 4.4) return 'Grounded & Expansive';
  if (score >= 3.7) return 'Curious & Receptive';
  if (score >= 3.0) return 'Seeking & Reflective';
  if (score >= 2.2) return 'Tender / Unsettled';
  return 'Heavy / Overwhelmed';
}

interface TimelineRow {
  label: string;
  rangeLabel: string;
  totalReadings: number;
  taggedReadings: number;
  resonanceScore: number | null;
  [moodOrUntagged: string]: string | number | null;
}

export const EmotionalArcChart: React.FC<EmotionalArcChartProps> = ({
  readingHistory,
  uiTheme,
  selectedMoodFilter,
  onSelectMoodFilter,
  onNavigateReading,
}) => {
  const [granularity, setGranularity] = useState<TimeGranularity>('week');
  const [viewMode, setViewMode] = useState<ArcViewMode>('arc');
  const [hoveredMood, setHoveredMood] = useState<string | null>(null);

  const isDark = uiTheme === 'stone';

  const {
    chartRows,
    activeSeriesKeys,
    hasUntagged,
    totalReadings,
    taggedCount,
    dominantMood,
    arcTrendLabel,
    arcTrendSub,
    latestResonanceLabel,
  } = useMemo(() => {
    const validEntries = readingHistory
      .map((entry) => ({
        entry,
        parsedDate: new Date(entry.timestamp),
        mood: typeof entry.mood === 'string' && entry.mood.trim() ? entry.mood.trim() : null,
      }))
      .filter(({ parsedDate }) => !Number.isNaN(parsedDate.getTime()))
      .sort((a, b) => a.parsedDate.getTime() - b.parsedDate.getTime());

    if (validEntries.length === 0) {
      return {
        chartRows: [] as TimelineRow[],
        activeSeriesKeys: [] as string[],
        hasUntagged: false,
        totalReadings: 0,
        taggedCount: 0,
        dominantMood: null as { mood: string; count: number } | null,
        arcTrendLabel: 'No readings yet',
        arcTrendSub: 'Log readings with moods to map your emotional arc',
        latestResonanceLabel: '—',
      };
    }

    const moodCounts = new Map<string, number>();
    let untaggedTotal = 0;
    const taggedChronological: { time: number; mood: string; score: number }[] = [];

    for (const item of validEntries) {
      if (item.mood) {
        moodCounts.set(item.mood, (moodCounts.get(item.mood) || 0) + 1);
        taggedChronological.push({
          time: item.parsedDate.getTime(),
          mood: item.mood,
          score: getMoodResonance(item.mood),
        });
      } else {
        untaggedTotal += 1;
      }
    }

    const knownOrder: string[] = [...READING_MOODS];
    const discoveredMoods = Array.from(moodCounts.keys()).sort((a, b) => {
      const idxA = knownOrder.indexOf(a);
      const idxB = knownOrder.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    const interval =
      granularity === 'day'
        ? d3.timeDay
        : granularity === 'week'
        ? d3.timeWeek
        : d3.timeMonth;

    const formatShort =
      granularity === 'day'
        ? d3.timeFormat('%b %d')
        : granularity === 'week'
        ? d3.timeFormat('%b %d')
        : d3.timeFormat('%b %Y');

    const formatRange =
      granularity === 'day'
        ? d3.timeFormat('%b %d, %Y')
        : granularity === 'week'
        ? (d: Date) => {
            const end = d3.timeDay.offset(d, 6);
            return `${d3.timeFormat('%b %d')(d)} – ${d3.timeFormat('%b %d, %Y')(end)}`;
          }
        : d3.timeFormat('%B %Y');

    const minDate = validEntries[0].parsedDate;
    const maxDate = validEntries[validEntries.length - 1].parsedDate;
    const endFloor = interval.floor(maxDate);
    const minFloor = interval.floor(minDate);

    const minSpanPeriods = granularity === 'day' ? 6 : granularity === 'week' ? 5 : 5;
    const paddedStart = interval.offset(endFloor, -minSpanPeriods);
    const startFloor = minFloor < paddedStart ? minFloor : paddedStart;

    const maxBuckets = granularity === 'day' ? 28 : granularity === 'week' ? 18 : 12;
    let ticks = interval.range(startFloor, interval.offset(endFloor, 1));
    if (ticks.length > maxBuckets) {
      ticks = ticks.slice(ticks.length - maxBuckets);
    }

    const bucketMap = new Map<
      number,
      {
        totalReadings: number;
        taggedReadings: number;
        resonanceSum: number;
        counts: Map<string, number>;
      }
    >();

    for (const item of validEntries) {
      const key = interval.floor(item.parsedDate).getTime();
      const bucket = bucketMap.get(key) || {
        totalReadings: 0,
        taggedReadings: 0,
        resonanceSum: 0,
        counts: new Map<string, number>(),
      };
      bucket.totalReadings += 1;
      const seriesKey = item.mood || UNTAGGED_KEY;
      bucket.counts.set(seriesKey, (bucket.counts.get(seriesKey) || 0) + 1);
      if (item.mood) {
        bucket.taggedReadings += 1;
        bucket.resonanceSum += getMoodResonance(item.mood);
      }
      bucketMap.set(key, bucket);
    }

    const includeUntagged = untaggedTotal > 0;
    const seriesKeys = includeUntagged ? [...discoveredMoods, UNTAGGED_KEY] : discoveredMoods;

    const rows: TimelineRow[] = ticks.map((dateObj) => {
      const bucket = bucketMap.get(dateObj.getTime());
      const row: TimelineRow = {
        label: formatShort(dateObj),
        rangeLabel: formatRange(dateObj),
        totalReadings: bucket?.totalReadings || 0,
        taggedReadings: bucket?.taggedReadings || 0,
        resonanceScore:
          bucket && bucket.taggedReadings > 0
            ? Number((bucket.resonanceSum / bucket.taggedReadings).toFixed(2))
            : null,
      };
      for (const key of seriesKeys) {
        row[key] = bucket?.counts.get(key) || 0;
      }
      return row;
    });

    const sortedMoodEntries = Array.from(moodCounts.entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    );
    const topMood = sortedMoodEntries[0]
      ? { mood: sortedMoodEntries[0][0], count: sortedMoodEntries[0][1] }
      : null;

    // Calculate Emotional Arc trend from earliest half vs recent half of mood-tagged sessions
    let trendLabel = 'Awaiting Mood Tags';
    let trendSub = 'Assign moods in the Reading Room to trace your arc';
    let latestLabel = '—';

    if (taggedChronological.length >= 2) {
      const splitIdx = Math.ceil(taggedChronological.length / 2);
      const earlySlice = taggedChronological.slice(0, splitIdx);
      const recentSlice = taggedChronological.slice(splitIdx);
      const avg = (arr: { score: number }[]) =>
        arr.reduce((sum, item) => sum + item.score, 0) / arr.length;
      const earlyAvg = avg(earlySlice);
      const recentAvg = avg(recentSlice);
      const delta = recentAvg - earlyAvg;
      const latestItem = taggedChronological[taggedChronological.length - 1];
      latestLabel = `${latestItem.mood} (${latestItem.score.toFixed(1)}/5)`;

      if (delta >= 0.35) {
        trendLabel = `Steadying (+${delta.toFixed(1)})`;
        trendSub = `Shifted from ${describeResonanceBand(earlyAvg).toLowerCase()} toward ${describeResonanceBand(recentAvg).toLowerCase()}`;
      } else if (delta <= -0.35) {
        trendLabel = `Seeking Support (${delta.toFixed(1)})`;
        trendSub = `Recent readings reflect deeper questioning or heightened sensitivity`;
      } else {
        trendLabel = 'Steady Equilibrium';
        trendSub = `Consistent emotional tone (${describeResonanceBand(recentAvg).toLowerCase()})`;
      }
    } else if (taggedChronological.length === 1) {
      const only = taggedChronological[0];
      trendLabel = only.mood;
      trendSub = `${describeResonanceBand(only.score)} · baseline established`;
      latestLabel = `${only.mood} (${only.score.toFixed(1)}/5)`;
    }

    return {
      chartRows: rows,
      activeSeriesKeys: seriesKeys,
      hasUntagged: includeUntagged,
      totalReadings: validEntries.length,
      taggedCount: taggedChronological.length,
      dominantMood: topMood,
      arcTrendLabel: trendLabel,
      arcTrendSub: trendSub,
      latestResonanceLabel: latestLabel,
    };
  }, [readingHistory, granularity]);

  const activeHighlightMood = hoveredMood || selectedMoodFilter;

  const axisTickColor = isDark ? '#a8a29e' : '#57534e';
  const gridColor = isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(146, 64, 14, 0.14)';
  const arcLineColor = isDark ? '#fef3c7' : '#78350f';

  const renderTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: TimelineRow }>;
  }) => {
    if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
      return null;
    }

    const row = payload[0].payload;
    const moodBreakdown = activeSeriesKeys
      .map((key, idx) => ({
        key,
        value: Number(row[key] || 0),
        color: getMoodColor(key, idx, isDark),
      }))
      .filter((item) => item.value > 0);

    return (
      <div className="rounded-xl bg-white dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/35 shadow-xl px-3.5 py-3 text-xs space-y-2 min-w-[210px]">
        <div className="border-b border-amber-800/10 dark:border-amber-500/15 pb-1.5">
          <p className="font-mono font-semibold text-amber-900 dark:text-amber-200">
            {row.rangeLabel}
          </p>
          <p className="font-mono text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
            {row.totalReadings} {row.totalReadings === 1 ? 'reading' : 'readings'} total
          </p>
        </div>

        {moodBreakdown.length > 0 ? (
          <div className="space-y-1">
            {moodBreakdown.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 font-mono text-[11px]"
              >
                <span className="inline-flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.key}</span>
                </span>
                <span className="font-semibold text-stone-900 dark:text-amber-100 tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
            No readings recorded in this period
          </p>
        )}

        {row.resonanceScore !== null && (
          <div className="pt-1.5 border-t border-amber-800/10 dark:border-amber-500/15 flex items-center justify-between gap-3 font-mono text-[11px]">
            <span className="text-stone-600 dark:text-stone-400">Emotional Arc:</span>
            <span className="font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
              {row.resonanceScore.toFixed(1)}/5 · {describeResonanceBand(row.resonanceScore)}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      aria-labelledby="emotional-arc-heading"
      className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-8 space-y-6 shadow-xl shadow-stone-900/5 dark:shadow-none"
    >
      {/* Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Emotional Arc Over Time · Recharts</span>
          </div>
          <h2
            id="emotional-arc-heading"
            className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100"
          >
            Reading Frequency vs. Emotional Moods
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-light max-w-3xl">
            Traces how often you consulted the cards alongside the emotional moods assigned to each session, revealing your inner arc across time.
          </p>
        </div>

        {readingHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 self-start xl:self-auto shrink-0">
            {/* Granularity Selector */}
            <div
              role="group"
              aria-label="Timeframe granularity"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25"
            >
              {(
                [
                  { id: 'day', label: 'Daily' },
                  { id: 'week', label: 'Weekly' },
                  { id: 'month', label: 'Monthly' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setGranularity(option.id)}
                  aria-pressed={granularity === option.id}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                    granularity === option.id
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                      : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {/* Chart Layout Toggle */}
            <div
              role="group"
              aria-label="Emotional arc chart view"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25"
            >
              <button
                type="button"
                onClick={() => setViewMode('arc')}
                aria-pressed={viewMode === 'arc'}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'arc'
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                    : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Frequency + Arc</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('stream')}
                aria-pressed={viewMode === 'stream'}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'stream'
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                    : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Mood Area</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {readingHistory.length === 0 ? (
        <div className="rounded-2xl bg-[#f4efe4]/75 dark:bg-stone-950/70 border border-amber-800/15 dark:border-amber-500/20 p-8 sm:p-10 text-center space-y-4">
          <p className="text-sm text-stone-700 dark:text-stone-300 font-light max-w-lg mx-auto leading-relaxed">
            Draw a spread in the Reading Room and select your current emotional state to begin charting your reading frequency and emotional arc over time.
          </p>
          <button
            type="button"
            onClick={onNavigateReading}
            className="px-5 py-2.5 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 transition-all inline-flex items-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Open Reading Room</span>
          </button>
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[#f4efe4]/75 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 block">
                Mood-Tagged Coverage
              </span>
              <p className="font-serif text-xl sm:text-2xl text-stone-900 dark:text-amber-100 tabular-nums">
                {taggedCount} / {totalReadings}{' '}
                <span className="text-xs font-mono text-amber-800 dark:text-amber-300">
                  ({totalReadings > 0 ? Math.round((taggedCount / totalReadings) * 100) : 0}%)
                </span>
              </p>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
                {hasUntagged
                  ? 'Untagged / daily sessions plotted alongside tagged moods'
                  : 'All saved sessions include emotional mood metadata'}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#f4efe4]/75 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 block">
                Most Frequent Mood
              </span>
              <p className="font-serif text-xl sm:text-2xl text-stone-900 dark:text-amber-100">
                {dominantMood ? dominantMood.mood : 'None Logged'}
              </p>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-light tabular-nums">
                {dominantMood
                  ? `Recorded across ${dominantMood.count} ${
                      dominantMood.count === 1 ? 'session' : 'sessions'
                    }`
                  : 'Select a mood before your next spread'}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#f4efe4]/75 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 block">
                Emotional Arc Trajectory
              </span>
              <p className="font-serif text-xl sm:text-2xl text-stone-900 dark:text-amber-100 tabular-nums">
                {arcTrendLabel}
              </p>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
                {arcTrendSub} · Latest: {latestResonanceLabel}
              </p>
            </div>
          </div>

          {/* Recharts Visualization Canvas */}
          <div className="rounded-2xl bg-[#f4efe4]/70 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-stone-600 dark:text-stone-400">
              <span>
                {viewMode === 'arc'
                  ? 'Bars: Reading Frequency by Mood · Line: Emotional Resonance Index (1–5)'
                  : 'Stacked Areas: Reading Frequency per Mood Over Time'}
              </span>
              {selectedMoodFilter && (
                <button
                  type="button"
                  onClick={() => onSelectMoodFilter(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-stone-800"
                >
                  <X className="w-3 h-3" />
                  <span>Clear Filter: {selectedMoodFilter}</span>
                </button>
              )}
            </div>

            <div className="w-full h-72 sm:h-80">
              <ResponsiveContainer width="100%" height="100%">
                {viewMode === 'arc' ? (
                  <ComposedChart
                    data={chartRows}
                    margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'ui-monospace, monospace' }}
                      axisLine={{ stroke: gridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="freq"
                      allowDecimals={false}
                      tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'ui-monospace, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      label={{
                        value: 'Readings',
                        angle: -90,
                        position: 'insideLeft',
                        offset: 20,
                        fill: axisTickColor,
                        fontSize: 10,
                        fontFamily: 'ui-monospace, monospace',
                      }}
                    />
                    <YAxis
                      yAxisId="resonance"
                      orientation="right"
                      domain={[1, 5]}
                      ticks={[1, 2, 3, 4, 5]}
                      tick={{ fill: axisTickColor, fontSize: 10, fontFamily: 'ui-monospace, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      label={{
                        value: 'Resonance (1–5)',
                        angle: 90,
                        position: 'insideRight',
                        offset: 12,
                        fill: axisTickColor,
                        fontSize: 10,
                        fontFamily: 'ui-monospace, monospace',
                      }}
                    />
                    <Tooltip content={renderTooltip} />

                    {activeSeriesKeys.map((seriesKey, idx) => {
                      const color = getMoodColor(seriesKey, idx, isDark);
                      const isDimmed =
                        Boolean(activeHighlightMood) && activeHighlightMood !== seriesKey;
                      const isTop = idx === activeSeriesKeys.length - 1;
                      return (
                        <Bar
                          key={seriesKey}
                          yAxisId="freq"
                          dataKey={seriesKey}
                          stackId="readings"
                          fill={color}
                          fillOpacity={isDimmed ? 0.25 : 0.9}
                          radius={isTop ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                          maxBarSize={42}
                          onClick={() => {
                            if (seriesKey !== UNTAGGED_KEY) {
                              onSelectMoodFilter(
                                selectedMoodFilter === seriesKey ? null : seriesKey
                              );
                            }
                          }}
                          style={{ cursor: seriesKey === UNTAGGED_KEY ? 'default' : 'pointer' }}
                        />
                      );
                    })}

                    <Line
                      yAxisId="resonance"
                      type="monotone"
                      dataKey="resonanceScore"
                      name="Emotional Arc"
                      stroke={arcLineColor}
                      strokeWidth={2.5}
                      connectNulls
                      dot={{
                        r: 4,
                        fill: isDark ? '#f59e0b' : '#b45309',
                        stroke: arcLineColor,
                        strokeWidth: 1.5,
                      }}
                      activeDot={{
                        r: 6,
                        fill: isDark ? '#fbbf24' : '#d97706',
                        stroke: arcLineColor,
                        strokeWidth: 2,
                      }}
                    />
                  </ComposedChart>
                ) : (
                  <AreaChart
                    data={chartRows}
                    margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'ui-monospace, monospace' }}
                      axisLine={{ stroke: gridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: axisTickColor, fontSize: 11, fontFamily: 'ui-monospace, monospace' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={renderTooltip} />

                    {activeSeriesKeys.map((seriesKey, idx) => {
                      const color = getMoodColor(seriesKey, idx, isDark);
                      const isDimmed =
                        Boolean(activeHighlightMood) && activeHighlightMood !== seriesKey;
                      return (
                        <Area
                          key={seriesKey}
                          type="monotone"
                          dataKey={seriesKey}
                          stackId="moodStream"
                          stroke={color}
                          strokeWidth={isDimmed ? 1 : 2}
                          fill={color}
                          fillOpacity={isDimmed ? 0.18 : 0.55}
                        />
                      );
                    })}
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Interactive Mood & Arc Legend */}
            <div className="pt-3 border-t border-amber-800/15 dark:border-amber-500/15 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {activeSeriesKeys.map((key, idx) => {
                  const color = getMoodColor(key, idx, isDark);
                  const isUntagged = key === UNTAGGED_KEY;
                  const isSelected = !isUntagged && selectedMoodFilter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={isUntagged}
                      onMouseEnter={() => setHoveredMood(key)}
                      onMouseLeave={() => setHoveredMood((prev) => (prev === key ? null : prev))}
                      onClick={() => {
                        if (!isUntagged) {
                          onSelectMoodFilter(isSelected ? null : key);
                        }
                      }}
                      aria-pressed={isSelected}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                          : isUntagged
                          ? 'bg-white/60 dark:bg-stone-900/60 border-amber-800/10 dark:border-amber-500/15 text-stone-600 dark:text-stone-400 cursor-default'
                          : 'bg-white dark:bg-stone-900 border-amber-800/15 dark:border-amber-500/20 text-stone-800 dark:text-amber-100 hover:border-amber-600 dark:hover:border-amber-400'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span>{key}</span>
                    </button>
                  );
                })}
              </div>

              {viewMode === 'arc' && (
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-stone-600 dark:text-stone-400">
                  <Heart className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>Arc Line: 1 Heavy → 3 Seeking → 5 Grounded</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
};
