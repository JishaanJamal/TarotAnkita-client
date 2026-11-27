import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3, Compass, PieChart, X } from 'lucide-react';
import { READING_MOODS, ReadingHistoryEntry, UiThemeMode } from '../types';

interface MoodDatum {
  mood: string;
  count: number;
  percentage: number;
  latestTimestamp: string;
  color: string;
}

interface MoodDistributionChartProps {
  readingHistory: ReadingHistoryEntry[];
  uiTheme: UiThemeMode;
  selectedMoodFilter: string | null;
  onSelectMoodFilter: (mood: string | null) => void;
  onNavigateReading: () => void;
}

const STONE_MOOD_PALETTE = [
  '#f59e0b', // amber-500
  '#fbbf24', // amber-400
  '#34d399', // emerald-400
  '#38bdf8', // sky-400
  '#a78bfa', // violet-400
  '#fb7185', // rose-400
  '#2dd4bf', // teal-400
  '#e879f9', // fuchsia-400
  '#94a3b8', // slate-400
];

const CELESTIAL_MOOD_PALETTE = [
  '#b45309', // amber-700
  '#d97706', // amber-600
  '#047857', // emerald-700
  '#0369a1', // sky-700
  '#6d28d9', // violet-700
  '#be123c', // rose-700
  '#0f766e', // teal-700
  '#a21caf', // fuchsia-700
  '#475569', // slate-600
];

export const MoodDistributionChart: React.FC<MoodDistributionChartProps> = ({
  readingHistory,
  uiTheme,
  selectedMoodFilter,
  onSelectMoodFilter,
  onNavigateReading,
}) => {
  const [chartView, setChartView] = useState<'donut' | 'bar'>('donut');
  const [hoveredMood, setHoveredMood] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const isDark = uiTheme === 'stone';

  const { moodData, totalTaggedReadings, untaggedReadings } = useMemo(() => {
    const taggedEntries = readingHistory.filter(
      (entry) => typeof entry.mood === 'string' && entry.mood.trim().length > 0
    );
    const untagged = readingHistory.length - taggedEntries.length;

    const grouped = d3.rollup(
      taggedEntries,
      (entries: ReadingHistoryEntry[]) => {
        const latest = entries.reduce((acc: string, item: ReadingHistoryEntry) => {
          return new Date(item.timestamp).getTime() > new Date(acc).getTime() ? item.timestamp : acc;
        }, entries[0].timestamp);
        return {
          count: entries.length,
          latestTimestamp: latest,
        };
      },
      (entry: ReadingHistoryEntry) => entry.mood!.trim()
    );

    const palette = isDark ? STONE_MOOD_PALETTE : CELESTIAL_MOOD_PALETTE;
    const knownMoodsOrder: string[] = [...READING_MOODS];
    const discoveredMoods = Array.from(grouped.keys());
    const allMoodKeys = Array.from(new Set([...knownMoodsOrder, ...discoveredMoods]));
    const colorScale = d3.scaleOrdinal<string, string>().domain(allMoodKeys).range(palette);

    const total = taggedEntries.length;
    const data: MoodDatum[] = Array.from(grouped.entries())
      .map(([mood, stats]) => ({
        mood,
        count: stats.count,
        percentage: total > 0 ? Math.round((stats.count / total) * 100) : 0,
        latestTimestamp: stats.latestTimestamp,
        color: colorScale(mood),
      }))
      .sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood));

    return {
      moodData: data,
      totalTaggedReadings: total,
      untaggedReadings: untagged,
    };
  }, [readingHistory, isDark]);

  const activeMood = hoveredMood || selectedMoodFilter;
  const activeDatum = useMemo(
    () => (activeMood ? moodData.find((d) => d.mood === activeMood) || null : null),
    [activeMood, moodData]
  );

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || moodData.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const primaryTextColor = isDark ? '#fef3c7' : '#1c1917';
    const mutedTextColor = isDark ? '#a8a29e' : '#57534e';
    const gridColor = isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(146, 64, 14, 0.14)';
    const sliceStrokeColor = isDark ? '#1c1917' : '#faf7f0';

    if (chartView === 'donut') {
      const width = 320;
      const height = 320;
      const outerRadius = 128;
      const innerRadius = 78;

      svg.attr('viewBox', `0 0 ${width} ${height}`);

      const g = svg
        .append('g')
        .attr('transform', `translate(${width / 2}, ${height / 2})`);

      const pie = d3
        .pie<MoodDatum>()
        .value((d) => d.count)
        .sort(null)
        .padAngle(0.025);

      const arc = d3
        .arc<d3.PieArcDatum<MoodDatum>>()
        .innerRadius(innerRadius)
        .outerRadius(outerRadius)
        .cornerRadius(6);

      const arcExpanded = d3
        .arc<d3.PieArcDatum<MoodDatum>>()
        .innerRadius(innerRadius - 2)
        .outerRadius(outerRadius + 9)
        .cornerRadius(6);

      const arcs = g
        .selectAll<SVGPathElement, d3.PieArcDatum<MoodDatum>>('path.mood-arc')
        .data(pie(moodData))
        .enter()
        .append('path')
        .attr('class', 'mood-arc')
        .attr('d', (d) => (d.data.mood === activeMood ? arcExpanded(d) : arc(d)) || '')
        .attr('fill', (d) => d.data.color)
        .attr('stroke', sliceStrokeColor)
        .attr('stroke-width', 2)
        .attr('opacity', (d) => (!activeMood || d.data.mood === activeMood ? 1 : 0.4))
        .style('cursor', 'pointer')
        .style('transition', prefersReducedMotion ? 'none' : 'opacity 160ms ease');

      arcs
        .on('mouseenter', function (_event, d) {
          setHoveredMood(d.data.mood);
          d3.select(this)
            .transition()
            .duration(prefersReducedMotion ? 0 : 150)
            .attr('d', arcExpanded(d) || '');
        })
        .on('mouseleave', function (_event, d) {
          setHoveredMood((prev) => (prev === d.data.mood ? null : prev));
          d3.select(this)
            .transition()
            .duration(prefersReducedMotion ? 0 : 150)
            .attr(
              'd',
              (selectedMoodFilter === d.data.mood ? arcExpanded(d) : arc(d)) || ''
            );
        })
        .on('click', (_event, d) => {
          onSelectMoodFilter(selectedMoodFilter === d.data.mood ? null : d.data.mood);
        });

      arcs
        .append('title')
        .text(
          (d) =>
            `${d.data.mood}: ${d.data.count} ${
              d.data.count === 1 ? 'reading' : 'readings'
            } (${d.data.percentage}%)`
        );

      // Center Donut Readout
      const centerHeadline = activeDatum
        ? `${activeDatum.percentage}%`
        : `${totalTaggedReadings}`;
      const centerTitle = activeDatum ? activeDatum.mood : 'Mood Readings';
      const centerSub = activeDatum
        ? `${activeDatum.count} ${activeDatum.count === 1 ? 'session' : 'sessions'}`
        : `${moodData.length} ${moodData.length === 1 ? 'mood' : 'moods'} logged`;

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', -6)
        .attr('fill', primaryTextColor)
        .style('font-family', 'Georgia, serif')
        .style('font-size', '30px')
        .style('font-weight', '500')
        .style('font-variant-numeric', 'tabular-nums')
        .text(centerHeadline);

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 18)
        .attr('fill', isDark ? '#fbbf24' : '#92400e')
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '11px')
        .style('font-weight', '600')
        .text(centerTitle.length > 18 ? `${centerTitle.slice(0, 17)}…` : centerTitle);

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 36)
        .attr('fill', mutedTextColor)
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '10px')
        .text(centerSub);
    } else {
      // Horizontal Bar Chart with D3 Band & Linear Scales
      const rowHeight = 38;
      const margin = { top: 14, right: 72, bottom: 32, left: 130 };
      const innerWidth = 340;
      const innerHeight = Math.max(160, moodData.length * rowHeight);
      const width = margin.left + innerWidth + margin.right;
      const height = margin.top + innerHeight + margin.bottom;

      svg.attr('viewBox', `0 0 ${width} ${height}`);

      const g = svg
        .append('g')
        .attr('transform', `translate(${margin.left}, ${margin.top})`);

      const maxCount: number = d3.max<MoodDatum, number>(moodData, (d) => d.count) || 1;

      const xScale = d3
        .scaleLinear()
        .domain([0, maxCount])
        .nice()
        .range([0, innerWidth]);

      const yScale = d3
        .scaleBand<string>()
        .domain(moodData.map((d) => d.mood))
        .range([0, innerHeight])
        .padding(0.28);

      const xAxisTicks = Math.min(maxCount, 5);
      const xAxis = d3
        .axisBottom(xScale)
        .ticks(xAxisTicks)
        .tickFormat((val) => (Number.isInteger(Number(val)) ? `${val}` : ''));

      // Subtle vertical gridlines
      g.append('g')
        .attr('transform', `translate(0, ${innerHeight})`)
        .call(
          d3
            .axisBottom(xScale)
            .ticks(xAxisTicks)
            .tickSize(-innerHeight)
            .tickFormat(() => '')
        )
        .call((axisG) => axisG.select('.domain').remove())
        .call((axisG) =>
          axisG.selectAll('.tick line').attr('stroke', gridColor).attr('stroke-dasharray', '3,3')
        );

      // X axis labels
      g.append('g')
        .attr('transform', `translate(0, ${innerHeight})`)
        .call(xAxis)
        .call((axisG) => axisG.select('.domain').attr('stroke', gridColor))
        .call((axisG) => axisG.selectAll('.tick line').attr('stroke', gridColor))
        .call((axisG) =>
          axisG
            .selectAll('text')
            .attr('fill', mutedTextColor)
            .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
            .style('font-size', '10px')
            .style('font-variant-numeric', 'tabular-nums')
        );

      // Y axis labels
      g.append('g')
        .call(d3.axisLeft(yScale).tickSize(0))
        .call((axisG) => axisG.select('.domain').remove())
        .call((axisG) =>
          axisG
            .selectAll('text')
            .attr('dx', '-8')
            .attr('fill', primaryTextColor)
            .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
            .style('font-size', '11px')
        );

      // Bars
      const bars = g
        .selectAll<SVGRectElement, MoodDatum>('rect.mood-bar')
        .data<MoodDatum>(moodData)
        .enter()
        .append('rect')
        .attr('class', 'mood-bar')
        .attr('x', 0)
        .attr('y', (d) => yScale(d.mood) ?? 0)
        .attr('height', yScale.bandwidth())
        .attr('rx', 6)
        .attr('fill', (d) => d.color)
        .attr('opacity', (d) => (!activeMood || d.mood === activeMood ? 1 : 0.4))
        .style('cursor', 'pointer')
        .attr('width', 0);

      if (prefersReducedMotion) {
        bars.attr('width', (d) => Math.max(4, xScale(d.count)));
      } else {
        bars
          .transition()
          .duration(350)
          .ease(d3.easeCubicOut)
          .attr('width', (d) => Math.max(4, xScale(d.count)));
      }

      bars
        .on('mouseenter', (_event, d: MoodDatum) => setHoveredMood(d.mood))
        .on('mouseleave', (_event, d: MoodDatum) =>
          setHoveredMood((prev) => (prev === d.mood ? null : prev))
        )
        .on('click', (_event, d: MoodDatum) => {
          onSelectMoodFilter(selectedMoodFilter === d.mood ? null : d.mood);
        });

      bars
        .append('title')
        .text(
          (d: MoodDatum) =>
            `${d.mood}: ${d.count} ${d.count === 1 ? 'reading' : 'readings'} (${d.percentage}%)`
        );

      // Value labels at end of bars
      g.selectAll<SVGTextElement, MoodDatum>('text.mood-value')
        .data<MoodDatum>(moodData)
        .enter()
        .append('text')
        .attr('class', 'mood-value')
        .attr('x', (d) => Math.max(4, xScale(d.count)) + 8)
        .attr('y', (d) => (yScale(d.mood) ?? 0) + yScale.bandwidth() / 2 + 4)
        .attr('fill', primaryTextColor)
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '11px')
        .style('font-variant-numeric', 'tabular-nums')
        .text((d) => `${d.count} (${d.percentage}%)`);
    }
  }, [moodData, chartView, isDark, activeMood, activeDatum, totalTaggedReadings, selectedMoodFilter, onSelectMoodFilter]);

  return (
    <section
      aria-labelledby="mood-distribution-heading"
      className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-8 space-y-6 shadow-xl shadow-stone-900/5 dark:shadow-none"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Emotional Reflection Analytics</span>
          </div>
          <h2
            id="mood-distribution-heading"
            className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100"
          >
            Mood Distribution Across Readings
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-light">
            {totalTaggedReadings > 0
              ? `Visualizing ${totalTaggedReadings} mood-tagged ${
                  totalTaggedReadings === 1 ? 'reading' : 'readings'
                }${
                  untaggedReadings > 0
                    ? ` (${untaggedReadings} daily or untagged ${
                        untaggedReadings === 1 ? 'entry' : 'entries'
                      } excluded)`
                    : ''
                }. Select any mood to filter your journal below.`
              : 'Track your emotional state before each tarot spread in the Reading Room to see patterns emerge here.'}
          </p>
        </div>

        {moodData.length > 0 && (
          <div
            role="group"
            aria-label="Chart layout toggle"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              onClick={() => setChartView('donut')}
              aria-pressed={chartView === 'donut'}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                chartView === 'donut'
                  ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                  : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
              }`}
            >
              <PieChart className="w-3.5 h-3.5" />
              <span>Donut</span>
            </button>

            <button
              type="button"
              onClick={() => setChartView('bar')}
              aria-pressed={chartView === 'bar'}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                chartView === 'bar'
                  ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                  : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Bars</span>
            </button>
          </div>
        )}
      </div>

      {moodData.length === 0 ? (
        <div className="rounded-2xl bg-[#f4efe4]/75 dark:bg-stone-950/70 border border-amber-800/15 dark:border-amber-500/20 p-8 sm:p-10 text-center space-y-4">
          <p className="text-sm text-stone-700 dark:text-stone-300 font-light max-w-lg mx-auto leading-relaxed">
            No mood metadata has been recorded yet. Choose your state of mind (such as Seeking Clarity, Reflective, or Grounded) when drawing a spread in the Reading Room to build your mood chart.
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* D3 SVG Canvas */}
          <div className="lg:col-span-6 flex flex-col items-center justify-center rounded-2xl bg-[#f4efe4]/70 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 p-4 sm:p-6">
            <svg
              ref={svgRef}
              role="img"
              aria-label={`D3 ${chartView} chart showing mood distribution across ${totalTaggedReadings} readings`}
              className={`w-full h-auto ${
                chartView === 'donut' ? 'max-w-[300px]' : 'max-w-[540px]'
              }`}
            />
          </div>

          {/* Synchronized Interactive Breakdown List */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono text-stone-600 dark:text-stone-400 pb-1 border-b border-amber-800/15 dark:border-amber-500/15">
              <span>Mood Breakdown</span>
              <span>Sessions · Share</span>
            </div>

            <div className="space-y-2">
              {moodData.map((item) => {
                const isSelected = selectedMoodFilter === item.mood;
                const isHovered = hoveredMood === item.mood;
                return (
                  <button
                    key={item.mood}
                    type="button"
                    onClick={() => onSelectMoodFilter(isSelected ? null : item.mood)}
                    onMouseEnter={() => setHoveredMood(item.mood)}
                    onMouseLeave={() => setHoveredMood((prev) => (prev === item.mood ? null : prev))}
                    aria-pressed={isSelected}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-700/45 dark:border-amber-400 text-stone-900 dark:text-amber-100'
                        : isHovered
                        ? 'bg-[#f4efe4] dark:bg-stone-800/80 border-amber-800/25 dark:border-amber-500/35 text-stone-900 dark:text-amber-100'
                        : 'bg-[#f4efe4]/55 dark:bg-stone-950/60 border-amber-800/10 dark:border-amber-500/15 text-stone-800 dark:text-stone-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-serif text-sm sm:text-base font-medium truncate">
                        {item.mood}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
                      <span className="text-stone-600 dark:text-stone-400">
                        {item.count} {item.count === 1 ? 'reading' : 'readings'}
                      </span>
                      <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
                        ·
                      </span>
                      <span className="font-semibold text-amber-800 dark:text-amber-300 w-9 text-right">
                        {item.percentage}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedMoodFilter && (
              <div className="pt-2 flex items-center justify-between gap-3 text-xs font-mono text-amber-800 dark:text-amber-300">
                <span>
                  Filtering Reading History by: <strong>{selectedMoodFilter}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onSelectMoodFilter(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:bg-amber-100/70 dark:hover:bg-stone-800"
                >
                  <X className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
