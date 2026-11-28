import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  BarChart3,
  Calendar,
  Compass,
  Flame,
  Droplets,
  Wind,
  Mountain,
  Sparkles,
  PieChart,
  X,
} from 'lucide-react';
import { ReadingHistoryEntry, UiThemeMode } from '../types';
import { TAROT_CARDS } from '../data/tarotCards';

export type TarotSuitCategory = 'major' | 'wands' | 'cups' | 'swords' | 'pentacles';
type TimeGranularity = 'day' | 'week' | 'month';
type SuitChartView = 'donut' | 'bars';

interface FrequencyBucket {
  date: Date;
  label: string;
  rangeLabel: string;
  total: number;
  spreads: number;
  daily: number;
  cardsDrawn: number;
}

interface SuitDatum {
  key: TarotSuitCategory;
  label: string;
  element: string;
  count: number;
  uprightCount: number;
  reversedCount: number;
  percentage: number;
  topCard: string | null;
  color: string;
}

interface ReadingAnalyticsDashboardProps {
  readingHistory: ReadingHistoryEntry[];
  uiTheme: UiThemeMode;
  selectedSuitFilter: TarotSuitCategory | null;
  onSelectSuitFilter: (suit: TarotSuitCategory | null) => void;
  onNavigateReading: () => void;
}

const CARD_LOOKUP = new Map(TAROT_CARDS.map((card) => [card.id, card]));

export function resolveCardSuitCategory(
  cardId: string,
  arcana?: string,
  suit?: string
): TarotSuitCategory {
  if (suit === 'wands' || suit === 'cups' || suit === 'swords' || suit === 'pentacles') {
    return suit;
  }
  if (arcana === 'major') return 'major';
  const catalogCard = CARD_LOOKUP.get(cardId);
  if (catalogCard?.suit) return catalogCard.suit;
  if (catalogCard?.arcana === 'major') return 'major';

  const lower = cardId.toLowerCase();
  if (lower.includes('wands')) return 'wands';
  if (lower.includes('cups')) return 'cups';
  if (lower.includes('swords')) return 'swords';
  if (lower.includes('pentacles')) return 'pentacles';
  return 'major';
}

const SUIT_META: Record<
  TarotSuitCategory,
  {
    label: string;
    element: string;
    stoneColor: string;
    celestialColor: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  major: {
    label: 'Major Arcana',
    element: 'Archetypes & Spirit',
    stoneColor: '#fbbf24',
    celestialColor: '#b45309',
    Icon: Sparkles,
  },
  wands: {
    label: 'Wands',
    element: 'Fire · Will & Passion',
    stoneColor: '#fb7185',
    celestialColor: '#be123c',
    Icon: Flame,
  },
  cups: {
    label: 'Cups',
    element: 'Water · Heart & Intuition',
    stoneColor: '#38bdf8',
    celestialColor: '#0369a1',
    Icon: Droplets,
  },
  swords: {
    label: 'Swords',
    element: 'Air · Clarity & Truth',
    stoneColor: '#a78bfa',
    celestialColor: '#6d28d9',
    Icon: Wind,
  },
  pentacles: {
    label: 'Pentacles',
    element: 'Earth · Craft & Abundance',
    stoneColor: '#34d399',
    celestialColor: '#047857',
    Icon: Mountain,
  },
};

export const ReadingAnalyticsDashboard: React.FC<ReadingAnalyticsDashboardProps> = ({
  readingHistory,
  uiTheme,
  selectedSuitFilter,
  onSelectSuitFilter,
  onNavigateReading,
}) => {
  const [granularity, setGranularity] = useState<TimeGranularity>('week');
  const [suitView, setSuitView] = useState<SuitChartView>('donut');
  const [hoveredBucketIndex, setHoveredBucketIndex] = useState<number | null>(null);
  const [hoveredSuit, setHoveredSuit] = useState<TarotSuitCategory | null>(null);

  const frequencySvgRef = useRef<SVGSVGElement | null>(null);
  const suitSvgRef = useRef<SVGSVGElement | null>(null);

  const isDark = uiTheme === 'stone';

  // Aggregate summary metrics, frequency buckets, and suit distribution
  const {
    frequencyBuckets,
    suitData,
    totalReadings,
    totalCardsDrawn,
    uprightPercentage,
    activePeriodsCount,
    peakBucket,
    dominantSuit,
  } = useMemo(() => {
    const validEntries = readingHistory
      .map((entry) => ({
        entry,
        parsedDate: new Date(entry.timestamp),
      }))
      .filter(({ parsedDate }) => !Number.isNaN(parsedDate.getTime()));

    // 1. Suit Distribution across all encountered cards
    const suitStats = new Map<
      TarotSuitCategory,
      { count: number; uprightCount: number; reversedCount: number; cards: Map<string, number> }
    >();
    const suitOrder: TarotSuitCategory[] = ['major', 'wands', 'cups', 'swords', 'pentacles'];
    for (const key of suitOrder) {
      suitStats.set(key, { count: 0, uprightCount: 0, reversedCount: 0, cards: new Map() });
    }

    let cardsTotal = 0;
    let uprightTotal = 0;

    for (const entry of readingHistory) {
      for (const drawn of entry.drawnCards) {
        cardsTotal += 1;
        if (!drawn.isReversed) uprightTotal += 1;
        const category = resolveCardSuitCategory(drawn.cardId, drawn.arcana, drawn.suit);
        const bucket = suitStats.get(category)!;
        bucket.count += 1;
        if (drawn.isReversed) bucket.reversedCount += 1;
        else bucket.uprightCount += 1;
        bucket.cards.set(drawn.cardName, (bucket.cards.get(drawn.cardName) || 0) + 1);
      }
    }

    const suitList: SuitDatum[] = suitOrder.map((key) => {
      const meta = SUIT_META[key];
      const stats = suitStats.get(key)!;
      const topCardEntry = Array.from(stats.cards.entries()).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
      )[0];
      return {
        key,
        label: meta.label,
        element: meta.element,
        count: stats.count,
        uprightCount: stats.uprightCount,
        reversedCount: stats.reversedCount,
        percentage: cardsTotal > 0 ? Math.round((stats.count / cardsTotal) * 100) : 0,
        topCard: topCardEntry ? topCardEntry[0] : null,
        color: isDark ? meta.stoneColor : meta.celestialColor,
      };
    });

    const nonZeroSuits = [...suitList]
      .filter((s) => s.count > 0)
      .sort((a, b) => b.count - a.count);

    // 2. Time-series Frequency Buckets
    let buckets: FrequencyBucket[] = [];
    if (validEntries.length > 0) {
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

      const dateTimes = validEntries.map((v) => v.parsedDate.getTime());
      const minDate = new Date(Math.min(...dateTimes));
      const maxDate = new Date(Math.max(...dateTimes));

      const endFloor = interval.floor(maxDate);
      const minFloor = interval.floor(minDate);

      // Ensure at least a meaningful baseline window so single-session timelines still show context
      const minSpanPeriods = granularity === 'day' ? 6 : granularity === 'week' ? 5 : 5;
      const paddedStart = interval.offset(endFloor, -minSpanPeriods);
      const startFloor = minFloor < paddedStart ? minFloor : paddedStart;

      // Cap total visible buckets to keep the chart scannable
      const maxBuckets = granularity === 'day' ? 30 : granularity === 'week' ? 20 : 14;
      let timelineTicks = interval.range(startFloor, interval.offset(endFloor, 1));
      if (timelineTicks.length > maxBuckets) {
        timelineTicks = timelineTicks.slice(timelineTicks.length - maxBuckets);
      }

      const groupedByBucket = new Map<
        number,
        { total: number; spreads: number; daily: number; cardsDrawn: number }
      >();

      for (const { entry, parsedDate } of validEntries) {
        const keyTime = interval.floor(parsedDate).getTime();
        const curr = groupedByBucket.get(keyTime) || {
          total: 0,
          spreads: 0,
          daily: 0,
          cardsDrawn: 0,
        };
        curr.total += 1;
        if (entry.spreadType === 'daily') curr.daily += 1;
        else curr.spreads += 1;
        curr.cardsDrawn += entry.drawnCards.length;
        groupedByBucket.set(keyTime, curr);
      }

      buckets = timelineTicks.map((tickDate) => {
        const stats = groupedByBucket.get(tickDate.getTime()) || {
          total: 0,
          spreads: 0,
          daily: 0,
          cardsDrawn: 0,
        };
        return {
          date: tickDate,
          label: formatShort(tickDate),
          rangeLabel:
            typeof formatRange === 'function' ? formatRange(tickDate) : String(tickDate),
          ...stats,
        };
      });
    }

    const activePeriods = buckets.filter((b) => b.total > 0).length;
    const peak =
      buckets.length > 0
        ? buckets.reduce((best, curr) => (curr.total > best.total ? curr : best), buckets[0])
        : null;

    return {
      frequencyBuckets: buckets,
      suitData: suitList,
      totalReadings: readingHistory.length,
      totalCardsDrawn: cardsTotal,
      uprightPercentage: cardsTotal > 0 ? Math.round((uprightTotal / cardsTotal) * 100) : 100,
      activePeriodsCount: activePeriods,
      peakBucket: peak && peak.total > 0 ? peak : null,
      dominantSuit: nonZeroSuits[0] || null,
    };
  }, [readingHistory, granularity, isDark]);

  // D3 Chart 1: Reading Frequency Over Time (Stacked Bars + Trend Line/Area)
  useEffect(() => {
    const svgEl = frequencySvgRef.current;
    if (!svgEl || frequencyBuckets.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const width = 620;
    const height = 270;
    const margin = { top: 20, right: 20, bottom: 42, left: 38 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    svg.attr('viewBox', `0 0 ${width} ${height}`);

    const primaryTextColor = isDark ? '#fef3c7' : '#1c1917';
    const mutedTextColor = isDark ? '#a8a29e' : '#57534e';
    const gridColor = isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(146, 64, 14, 0.14)';
    const spreadBarColor = isDark ? '#f59e0b' : '#b45309';
    const dailyBarColor = isDark ? '#38bdf8' : '#0369a1';
    const trendLineColor = isDark ? '#fde68a' : '#78350f';

    const defs = svg.append('defs');
    const areaGradient = defs
      .append('linearGradient')
      .attr('id', 'reading-freq-area-grad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    areaGradient
      .append('stop')
      .attr('offset', '0%')
      .attr('stop-color', spreadBarColor)
      .attr('stop-opacity', isDark ? 0.24 : 0.18);
    areaGradient
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', spreadBarColor)
      .attr('stop-opacity', 0.0);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left}, ${margin.top})`);

    const xScale = d3
      .scaleBand<number>()
      .domain(frequencyBuckets.map((_, i) => i))
      .range([0, innerWidth])
      .padding(0.32);

    const maxTotal = Math.max(2, d3.max<FrequencyBucket, number>(frequencyBuckets, (d) => d.total) || 1);
    const yScale = d3
      .scaleLinear()
      .domain([0, maxTotal])
      .nice()
      .range([innerHeight, 0]);

    const yTicks = Math.min(maxTotal, 5);

    // Horizontal dashed gridlines
    g.append('g')
      .call(
        d3
          .axisLeft(yScale)
          .ticks(yTicks)
          .tickSize(-innerWidth)
          .tickFormat(() => '')
      )
      .call((axisG) => axisG.select('.domain').remove())
      .call((axisG) =>
        axisG.selectAll('.tick line').attr('stroke', gridColor).attr('stroke-dasharray', '3,3')
      );

    // Y axis
    g.append('g')
      .call(
        d3
          .axisLeft(yScale)
          .ticks(yTicks)
          .tickFormat((v) => (Number.isInteger(Number(v)) ? `${v}` : ''))
      )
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

    // X axis with sparse tick labels when many buckets exist
    const labelStride = frequencyBuckets.length > 12 ? Math.ceil(frequencyBuckets.length / 8) : 1;
    const xAxis = d3
      .axisBottom(xScale)
      .tickValues(
        frequencyBuckets.map((_, i) => i).filter((i) => i % labelStride === 0 || i === frequencyBuckets.length - 1)
      )
      .tickFormat((idx) => frequencyBuckets[Number(idx)]?.label || '');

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
      );

    // Soft area fill under total reading trend line
    const areaGen = d3
      .area<FrequencyBucket>()
      .x((_, i) => (xScale(i) ?? 0) + xScale.bandwidth() / 2)
      .y0(innerHeight)
      .y1((d) => yScale(d.total))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(frequencyBuckets)
      .attr('fill', 'url(#reading-freq-area-grad)')
      .attr('d', areaGen);

    // Stacked bars: bottom = Spreads, top = Daily Draws
    const barGroups = g
      .selectAll<SVGGElement, FrequencyBucket>('g.freq-bucket')
      .data<FrequencyBucket>(frequencyBuckets)
      .enter()
      .append('g')
      .attr('class', 'freq-bucket')
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d: FrequencyBucket) => {
        const idx = frequencyBuckets.indexOf(d);
        if (idx !== -1) setHoveredBucketIndex(idx);
      })
      .on('mouseleave', () => setHoveredBucketIndex(null));

    // Invisible full-height hit target for smooth hovering even on 0-count days
    barGroups
      .append('rect')
      .attr('x', (_: FrequencyBucket, i: number) => xScale(i) ?? 0)
      .attr('y', 0)
      .attr('width', xScale.bandwidth())
      .attr('height', innerHeight)
      .attr('fill', 'transparent');

    // Spread bars (amber)
    const spreadRects = barGroups
      .append('rect')
      .attr('x', (_: FrequencyBucket, i: number) => xScale(i) ?? 0)
      .attr('width', xScale.bandwidth())
      .attr('rx', 3)
      .attr('fill', spreadBarColor)
      .attr('opacity', (_: FrequencyBucket, i: number) =>
        hoveredBucketIndex === null || hoveredBucketIndex === i ? 0.92 : 0.45
      )
      .attr('y', innerHeight)
      .attr('height', 0);

    if (prefersReducedMotion) {
      spreadRects
        .attr('y', (d: FrequencyBucket) => yScale(d.spreads))
        .attr('height', (d: FrequencyBucket) => Math.max(0, innerHeight - yScale(d.spreads)));
    } else {
      spreadRects
        .transition()
        .duration(360)
        .ease(d3.easeCubicOut)
        .attr('y', (d: FrequencyBucket) => yScale(d.spreads))
        .attr('height', (d: FrequencyBucket) => Math.max(0, innerHeight - yScale(d.spreads)));
    }

    // Daily draw bars (sky/teal stacked atop spreads)
    const dailyRects = barGroups
      .append('rect')
      .attr('x', (_: FrequencyBucket, i: number) => xScale(i) ?? 0)
      .attr('width', xScale.bandwidth())
      .attr('rx', 3)
      .attr('fill', dailyBarColor)
      .attr('opacity', (_: FrequencyBucket, i: number) =>
        hoveredBucketIndex === null || hoveredBucketIndex === i ? 0.9 : 0.45
      )
      .attr('y', (d: FrequencyBucket) => yScale(d.spreads))
      .attr('height', 0);

    if (prefersReducedMotion) {
      dailyRects
        .attr('y', (d: FrequencyBucket) => yScale(d.total))
        .attr('height', (d: FrequencyBucket) => Math.max(0, yScale(d.spreads) - yScale(d.total)));
    } else {
      dailyRects
        .transition()
        .duration(360)
        .ease(d3.easeCubicOut)
        .attr('y', (d: FrequencyBucket) => yScale(d.total))
        .attr('height', (d: FrequencyBucket) => Math.max(0, yScale(d.spreads) - yScale(d.total)));
    }

    // Trend line over total frequency
    const lineGen = d3
      .line<FrequencyBucket>()
      .x((_, i) => (xScale(i) ?? 0) + xScale.bandwidth() / 2)
      .y((d) => yScale(d.total))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(frequencyBuckets)
      .attr('fill', 'none')
      .attr('stroke', trendLineColor)
      .attr('stroke-width', 1.75)
      .attr('opacity', 0.85)
      .attr('d', lineGen);

    // Trend nodes
    g.selectAll<SVGCircleElement, FrequencyBucket>('circle.freq-dot')
      .data<FrequencyBucket>(frequencyBuckets)
      .enter()
      .append('circle')
      .attr('class', 'freq-dot')
      .attr('cx', (_: FrequencyBucket, i: number) => (xScale(i) ?? 0) + xScale.bandwidth() / 2)
      .attr('cy', (d: FrequencyBucket) => yScale(d.total))
      .attr('r', (d: FrequencyBucket, i: number) => (hoveredBucketIndex === i ? 5 : d.total > 0 ? 3.2 : 0))
      .attr('fill', primaryTextColor)
      .attr('stroke', spreadBarColor)
      .attr('stroke-width', 1.75)
      .style('pointer-events', 'none');

    barGroups
      .append('title')
      .text(
        (d: FrequencyBucket) =>
          `${d.rangeLabel}: ${d.total} ${d.total === 1 ? 'reading' : 'readings'} (${d.spreads} spreads, ${d.daily} daily)`
      );
  }, [frequencyBuckets, isDark, hoveredBucketIndex]);

  // D3 Chart 2: Suit Distribution Across Past Readings (Donut / Horizontal Bar)
  useEffect(() => {
    const svgEl = suitSvgRef.current;
    const activeSuits = suitData.filter((s) => s.count > 0);
    if (!svgEl || activeSuits.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const primaryTextColor = isDark ? '#fef3c7' : '#1c1917';
    const mutedTextColor = isDark ? '#a8a29e' : '#57534e';
    const gridColor = isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(146, 64, 14, 0.14)';
    const sliceStrokeColor = isDark ? '#1c1917' : '#faf7f0';

    const highlightedSuit = hoveredSuit || selectedSuitFilter;
    const highlightedDatum = highlightedSuit
      ? suitData.find((s) => s.key === highlightedSuit) || null
      : null;

    if (suitView === 'donut') {
      const width = 300;
      const height = 300;
      const outerRadius = 118;
      const innerRadius = 72;

      svg.attr('viewBox', `0 0 ${width} ${height}`);

      const g = svg
        .append('g')
        .attr('transform', `translate(${width / 2}, ${height / 2})`);

      const pie = d3
        .pie<SuitDatum>()
        .value((d) => d.count)
        .sort(null)
        .padAngle(0.03);

      const arc = d3
        .arc<d3.PieArcDatum<SuitDatum>>()
        .innerRadius(innerRadius)
        .outerRadius(outerRadius)
        .cornerRadius(6);

      const arcExpanded = d3
        .arc<d3.PieArcDatum<SuitDatum>>()
        .innerRadius(innerRadius - 2)
        .outerRadius(outerRadius + 9)
        .cornerRadius(6);

      const arcs = g
        .selectAll<SVGPathElement, d3.PieArcDatum<SuitDatum>>('path.suit-arc')
        .data(pie(activeSuits))
        .enter()
        .append('path')
        .attr('class', 'suit-arc')
        .attr('d', (d) => (d.data.key === highlightedSuit ? arcExpanded(d) : arc(d)) || '')
        .attr('fill', (d) => d.data.color)
        .attr('stroke', sliceStrokeColor)
        .attr('stroke-width', 2)
        .attr('opacity', (d) => (!highlightedSuit || d.data.key === highlightedSuit ? 1 : 0.38))
        .style('cursor', 'pointer');

      arcs
        .on('mouseenter', function (_event, d) {
          setHoveredSuit(d.data.key);
          d3.select(this)
            .transition()
            .duration(prefersReducedMotion ? 0 : 150)
            .attr('d', arcExpanded(d) || '');
        })
        .on('mouseleave', function (_event, d) {
          setHoveredSuit((prev) => (prev === d.data.key ? null : prev));
          d3.select(this)
            .transition()
            .duration(prefersReducedMotion ? 0 : 150)
            .attr(
              'd',
              (selectedSuitFilter === d.data.key ? arcExpanded(d) : arc(d)) || ''
            );
        })
        .on('click', (_event, d) => {
          onSelectSuitFilter(selectedSuitFilter === d.data.key ? null : d.data.key);
        });

      arcs
        .append('title')
        .text(
          (d) =>
            `${d.data.label}: ${d.data.count} ${d.data.count === 1 ? 'card' : 'cards'} (${d.data.percentage}%)`
        );

      const centerMain = highlightedDatum
        ? `${highlightedDatum.percentage}%`
        : `${totalCardsDrawn}`;
      const centerTitle = highlightedDatum ? highlightedDatum.label : 'Cards Drawn';
      const centerSub = highlightedDatum
        ? `${highlightedDatum.count} drawn · ${highlightedDatum.uprightCount} up`
        : `${activeSuits.length} suits active`;

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', -6)
        .attr('fill', primaryTextColor)
        .style('font-family', 'Georgia, serif')
        .style('font-size', '28px')
        .style('font-weight', '500')
        .style('font-variant-numeric', 'tabular-nums')
        .text(centerMain);

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 16)
        .attr('fill', isDark ? '#fbbf24' : '#92400e')
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '11px')
        .style('font-weight', '600')
        .text(centerTitle);

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 34)
        .attr('fill', mutedTextColor)
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '10px')
        .text(centerSub);
    } else {
      // Horizontal Suit Bar Chart (with upright + reversed breakdown)
      const rowHeight = 42;
      const margin = { top: 12, right: 76, bottom: 28, left: 108 };
      const innerWidth = 280;
      const innerHeight = suitData.length * rowHeight;
      const width = margin.left + innerWidth + margin.right;
      const height = margin.top + innerHeight + margin.bottom;

      svg.attr('viewBox', `0 0 ${width} ${height}`);

      const g = svg
        .append('g')
        .attr('transform', `translate(${margin.left}, ${margin.top})`);

      const maxSuitCount = Math.max(1, d3.max<SuitDatum, number>(suitData, (d) => d.count) || 1);
      const xScale = d3.scaleLinear().domain([0, maxSuitCount]).nice().range([0, innerWidth]);
      const yScale = d3
        .scaleBand<string>()
        .domain(suitData.map((d) => d.label))
        .range([0, innerHeight])
        .padding(0.32);

      g.append('g')
        .attr('transform', `translate(0, ${innerHeight})`)
        .call(
          d3
            .axisBottom(xScale)
            .ticks(Math.min(maxSuitCount, 4))
            .tickSize(-innerHeight)
            .tickFormat(() => '')
        )
        .call((axisG) => axisG.select('.domain').remove())
        .call((axisG) =>
          axisG.selectAll('.tick line').attr('stroke', gridColor).attr('stroke-dasharray', '3,3')
        );

      g.append('g')
        .attr('transform', `translate(0, ${innerHeight})`)
        .call(
          d3
            .axisBottom(xScale)
            .ticks(Math.min(maxSuitCount, 4))
            .tickFormat((v) => (Number.isInteger(Number(v)) ? `${v}` : ''))
        )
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

      const bars = g
        .selectAll<SVGRectElement, SuitDatum>('rect.suit-bar')
        .data<SuitDatum>(suitData)
        .enter()
        .append('rect')
        .attr('class', 'suit-bar')
        .attr('x', 0)
        .attr('y', (d: SuitDatum) => yScale(d.label) ?? 0)
        .attr('height', yScale.bandwidth())
        .attr('rx', 5)
        .attr('fill', (d: SuitDatum) => d.color)
        .attr('opacity', (d: SuitDatum) =>
          d.count === 0 ? 0.2 : !highlightedSuit || d.key === highlightedSuit ? 1 : 0.38
        )
        .style('cursor', (d: SuitDatum) => (d.count > 0 ? 'pointer' : 'default'))
        .attr('width', 0);

      if (prefersReducedMotion) {
        bars.attr('width', (d: SuitDatum) => (d.count > 0 ? Math.max(4, xScale(d.count)) : 2));
      } else {
        bars
          .transition()
          .duration(340)
          .ease(d3.easeCubicOut)
          .attr('width', (d: SuitDatum) => (d.count > 0 ? Math.max(4, xScale(d.count)) : 2));
      }

      bars
        .on('mouseenter', (_event, d: SuitDatum) => {
          if (d.count > 0) setHoveredSuit(d.key);
        })
        .on('mouseleave', (_event, d: SuitDatum) =>
          setHoveredSuit((prev) => (prev === d.key ? null : prev))
        )
        .on('click', (_event, d: SuitDatum) => {
          if (d.count > 0) {
            onSelectSuitFilter(selectedSuitFilter === d.key ? null : d.key);
          }
        });

      g.selectAll<SVGTextElement, SuitDatum>('text.suit-value')
        .data<SuitDatum>(suitData)
        .enter()
        .append('text')
        .attr('class', 'suit-value')
        .attr('x', (d: SuitDatum) => (d.count > 0 ? Math.max(4, xScale(d.count)) + 8 : 10))
        .attr('y', (d: SuitDatum) => (yScale(d.label) ?? 0) + yScale.bandwidth() / 2 + 4)
        .attr('fill', primaryTextColor)
        .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .style('font-size', '11px')
        .style('font-variant-numeric', 'tabular-nums')
        .text((d: SuitDatum) => `${d.count} (${d.percentage}%)`);
    }
  }, [suitData, suitView, isDark, hoveredSuit, selectedSuitFilter, totalCardsDrawn, onSelectSuitFilter]);

  const activeBucket =
    hoveredBucketIndex !== null && frequencyBuckets[hoveredBucketIndex]
      ? frequencyBuckets[hoveredBucketIndex]
      : null;

  return (
    <section
      aria-labelledby="reading-analytics-heading"
      className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-8 space-y-8 shadow-xl shadow-stone-900/5 dark:shadow-none"
    >
      {/* Header & Overview KPI Strip */}
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
              <Activity className="w-3.5 h-3.5" />
              <span>Practice Cadence & Arcana Telemetry</span>
            </div>
            <h2
              id="reading-analytics-heading"
              className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100"
            >
              Reading Frequency & Suit Distribution
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-light max-w-2xl">
              Track how consistently you consult the deck over time and which tarot suits and elemental forces surface most often across your readings.
            </p>
          </div>
        </div>

        {/* Clean 4-column Summary Metrics Strip separated by hairlines */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-y border-amber-800/15 dark:border-amber-500/15">
          <div className="space-y-1">
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 block">
              Total Cards Drawn
            </span>
            <span className="font-serif text-2xl text-stone-900 dark:text-amber-100 tabular-nums block">
              {totalCardsDrawn}
            </span>
            <span className="text-[11px] font-mono text-amber-800 dark:text-amber-300/90 tabular-nums block">
              Across {totalReadings} {totalReadings === 1 ? 'session' : 'sessions'}
            </span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 block">
              Orientation Balance
            </span>
            <span className="font-serif text-2xl text-stone-900 dark:text-amber-100 tabular-nums block">
              {uprightPercentage}% Upright
            </span>
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 tabular-nums block">
              {100 - uprightPercentage}% Reversed
            </span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 block">
              Dominant Suit
            </span>
            <span className="font-serif text-2xl text-stone-900 dark:text-amber-100 block truncate">
              {dominantSuit ? dominantSuit.label : 'None Yet'}
            </span>
            <span className="text-[11px] font-mono text-amber-800 dark:text-amber-300/90 tabular-nums block">
              {dominantSuit
                ? `${dominantSuit.count} drawn (${dominantSuit.percentage}%)`
                : 'Draw cards to reveal'}
            </span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 block">
              Peak {granularity === 'day' ? 'Day' : granularity === 'week' ? 'Week' : 'Month'}
            </span>
            <span className="font-serif text-2xl text-stone-900 dark:text-amber-100 tabular-nums block truncate">
              {peakBucket ? `${peakBucket.total} ${peakBucket.total === 1 ? 'reading' : 'readings'}` : '0 readings'}
            </span>
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 tabular-nums block truncate">
              {peakBucket ? `${peakBucket.label} · ${activePeriodsCount} active` : 'No sessions yet'}
            </span>
          </div>
        </div>
      </div>

      {readingHistory.length === 0 ? (
        <div className="rounded-2xl bg-[#f4efe4]/75 dark:bg-stone-950/70 border border-amber-800/15 dark:border-amber-500/20 p-8 sm:p-10 text-center space-y-4">
          <p className="text-sm text-stone-700 dark:text-stone-300 font-light max-w-lg mx-auto leading-relaxed">
            Your analytics dashboard will populate automatically as soon as you complete a spread in the Reading Room or draw your Card of the Day.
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
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          {/* Left Panel: Reading Frequency Over Time (D3) */}
          <div className="xl:col-span-7 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-amber-800 dark:text-amber-300">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Reading Frequency Over Time</span>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-400 font-light mt-0.5 tabular-nums">
                  {activeBucket
                    ? `${activeBucket.rangeLabel}: ${activeBucket.total} ${
                        activeBucket.total === 1 ? 'session' : 'sessions'
                      } (${activeBucket.spreads} spreads, ${activeBucket.daily} daily · ${activeBucket.cardsDrawn} cards)`
                    : 'Hover any interval to inspect spread sessions and daily draws.'}
                </p>
              </div>

              <div
                role="group"
                aria-label="Time interval granularity"
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 self-start sm:self-auto shrink-0"
              >
                {(['day', 'week', 'month'] as TimeGranularity[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setGranularity(g);
                      setHoveredBucketIndex(null);
                    }}
                    aria-pressed={granularity === g}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono capitalize transition-colors whitespace-nowrap shrink-0 ${
                      granularity === g
                        ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                        : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#f4efe4]/70 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 p-4 sm:p-5 space-y-3">
              <svg
                ref={frequencySvgRef}
                role="img"
                aria-label={`D3 time-series chart showing reading frequency grouped by ${granularity}`}
                className="w-full h-auto"
              />

              {/* Legend */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-amber-800/10 dark:border-amber-500/15 text-[11px] font-mono text-stone-600 dark:text-stone-400">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-700 dark:bg-amber-500" />
                    <span>Spread Sessions</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-700 dark:bg-sky-400" />
                    <span>Daily Card Draws</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-0.5 bg-amber-900 dark:bg-amber-200" />
                    <span>Trend Curve</span>
                  </span>
                </div>
                <span className="tabular-nums">
                  {frequencyBuckets.length} {granularity} intervals shown
                </span>
              </div>
            </div>
          </div>

          {/* Right Panel: Tarot Suit Distribution (D3) */}
          <div className="xl:col-span-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-amber-800 dark:text-amber-300">
                  <PieChart className="w-3.5 h-3.5" />
                  <span>Tarot Suit Distribution</span>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-400 font-light mt-0.5">
                  Click any suit to filter your Reading History below.
                </p>
              </div>

              <div
                role="group"
                aria-label="Suit chart layout"
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 self-start sm:self-auto shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setSuitView('donut')}
                  aria-pressed={suitView === 'donut'}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                    suitView === 'donut'
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                      : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                  }`}
                >
                  <PieChart className="w-3 h-3" />
                  <span>Donut</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSuitView('bars')}
                  aria-pressed={suitView === 'bars'}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                    suitView === 'bars'
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                      : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                  }`}
                >
                  <BarChart3 className="w-3 h-3" />
                  <span>Bars</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#f4efe4]/70 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 p-4 sm:p-5 space-y-4">
              <div className="flex justify-center">
                <svg
                  ref={suitSvgRef}
                  role="img"
                  aria-label={`D3 ${suitView} chart showing tarot card suits encountered across ${totalCardsDrawn} drawn cards`}
                  className={`w-full h-auto ${
                    suitView === 'donut' ? 'max-w-[260px]' : 'max-w-[440px]'
                  }`}
                />
              </div>

              {/* Interactive Suit Breakdown List */}
              <div className="space-y-1.5 pt-2 border-t border-amber-800/10 dark:border-amber-500/15">
                {suitData.map((suit) => {
                  const Icon = SUIT_META[suit.key].Icon;
                  const isSelected = selectedSuitFilter === suit.key;
                  const isHovered = hoveredSuit === suit.key;
                  const disabled = suit.count === 0;
                  return (
                    <button
                      key={suit.key}
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectSuitFilter(isSelected ? null : suit.key)}
                      onMouseEnter={() => !disabled && setHoveredSuit(suit.key)}
                      onMouseLeave={() => setHoveredSuit((prev) => (prev === suit.key ? null : prev))}
                      aria-pressed={isSelected}
                      className={`w-full text-left px-3 py-2 rounded-xl border transition-all flex items-center justify-between gap-2 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-700/45 dark:border-amber-400 text-stone-900 dark:text-amber-100'
                          : isHovered
                          ? 'bg-white dark:bg-stone-900 border-amber-800/25 dark:border-amber-500/35 text-stone-900 dark:text-amber-100'
                          : 'bg-white/60 dark:bg-stone-900/50 border-amber-800/10 dark:border-amber-500/15 text-stone-800 dark:text-stone-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: suit.color }}
                        />
                        <Icon className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400 shrink-0" />
                        <div className="min-w-0">
                          <span className="font-serif text-sm font-medium block truncate">
                            {suit.label}
                          </span>
                          <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400 block truncate">
                            {suit.topCard ? `Top: ${suit.topCard}` : suit.element}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-mono tabular-nums shrink-0">
                        <span className="text-stone-600 dark:text-stone-400">
                          {suit.count} {suit.count === 1 ? 'card' : 'cards'}
                        </span>
                        <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
                          ·
                        </span>
                        <span className="font-semibold text-amber-800 dark:text-amber-300 w-9 text-right">
                          {suit.percentage}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedSuitFilter && (
                <div className="pt-1 flex items-center justify-between gap-2 text-xs font-mono text-amber-800 dark:text-amber-300">
                  <span>
                    Filtering journal by: <strong>{SUIT_META[selectedSuitFilter].label}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectSuitFilter(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 hover:bg-amber-100/70 dark:hover:bg-stone-800"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
