import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { useApp } from '../context/AppContext';
import { addDays, formatMinutes, formatNiceDate, getTodayString, parseISODate } from '../lib/dateUtils';
import {
  BookOpen,
  Calendar,
  Download,
  Flame,
  Plus,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';

interface WeeklyStudyAnalyticsProps {
  onOpenLogStudy: () => void;
}

interface SubjectMeta {
  id: string;
  name: string;
  code: string;
  level: string;
  color: string;
}

interface DayAnalytics {
  dateStr: string;
  dayShort: string;
  shortDate: string;
  fullLabel: string;
  bySubject: Record<string, number>;
  subjectList: { subject: SubjectMeta; minutes: number }[];
  totalMinutes: number;
  filteredMinutes: number;
  timerMinutes: number;
  manualMinutes: number;
  tasksCompleted: number;
  xpEarned: number;
  sessionCount: number;
  isSpike: boolean;
  spikeReason: string;
  deltaFromPrevMins: number;
  isToday: boolean;
}

interface TimeBucketCell {
  dateStr: string;
  dayShort: string;
  shortDate: string;
  bucketId: string;
  bucketLabel: string;
  minutes: number;
  sessionCount: number;
  subjects: string[];
}

const TIME_BUCKETS = [
  { id: 'morning', label: 'Morning', range: '06–12', minHour: 6, maxHour: 11 },
  { id: 'midday', label: 'Midday', range: '12–15', minHour: 12, maxHour: 14 },
  { id: 'afternoon', label: 'Afternoon', range: '15–18', minHour: 15, maxHour: 17 },
  { id: 'evening', label: 'Evening', range: '18–22', minHour: 18, maxHour: 21 },
  { id: 'night', label: 'Late Night', range: '22–06', minHour: 22, maxHour: 5 },
] as const;

function getBucketForTimestamp(timestamp: number): (typeof TIME_BUCKETS)[number]['id'] {
  const hour = new Date(timestamp).getHours();
  if (hour >= 6 && hour <= 11) return 'morning';
  if (hour >= 12 && hour <= 14) return 'midday';
  if (hour >= 15 && hour <= 17) return 'afternoon';
  if (hour >= 18 && hour <= 21) return 'evening';
  return 'night';
}

export const WeeklyStudyAnalytics: React.FC<WeeklyStudyAnalyticsProps> = ({ onOpenLogStudy }) => {
  const { state } = useApp();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const [showGoalLine, setShowGoalLine] = useState<boolean>(true);
  const [showTrendCurve, setShowTrendCurve] = useState<boolean>(true);

  // Hovered tooltip state for D3 charts
  const [hoveredDay, setHoveredDay] = useState<{
    day: DayAnalytics;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredSubjectId, setHoveredSubjectId] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{
    cell: TimeBucketCell;
    x: number;
    y: number;
  } | null>(null);

  // Container refs & measured widths for responsive D3 SVGs
  const trendContainerRef = useRef<HTMLDivElement>(null);
  const trendSvgRef = useRef<SVGSVGElement>(null);
  const [trendWidth, setTrendWidth] = useState<number>(640);

  const donutSvgRef = useRef<SVGSVGElement>(null);

  const heatmapContainerRef = useRef<HTMLDivElement>(null);
  const heatmapSvgRef = useRef<SVGSVGElement>(null);
  const [heatmapWidth, setHeatmapWidth] = useState<number>(520);

  // Observe container widths for crisp responsive D3 rendering
  useEffect(() => {
    const observers: ResizeObserver[] = [];

    if (trendContainerRef.current) {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (entry.contentRect.width > 0) {
            setTrendWidth(Math.floor(entry.contentRect.width));
          }
        }
      });
      ro.observe(trendContainerRef.current);
      observers.push(ro);
    }

    if (heatmapContainerRef.current) {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (entry.contentRect.width > 0) {
            setHeatmapWidth(Math.floor(entry.contentRect.width));
          }
        }
      });
      ro.observe(heatmapContainerRef.current);
      observers.push(ro);
    }

    return () => {
      observers.forEach((o) => o.disconnect());
    };
  }, []);

  const todayStr = getTodayString();
  const dailyTargetMinutes = state.settings.studyGoals?.dailyTargetMinutes || 150;

  // Build lookup of subjects including fallback for archived/unlisted subject IDs
  const subjectLookup = useMemo(() => {
    const map = new Map<string, SubjectMeta>();
    for (const s of state.subjects) {
      map.set(s.id, {
        id: s.id,
        name: s.name,
        code: s.code || '',
        level: s.level || '',
        color: s.color || '#6366f1',
      });
    }
    return map;
  }, [state.subjects]);

  // Compute 7-day analytics + prior 7-day baseline + spike detection + time-of-day matrix
  const analytics = useMemo(() => {
    const last7Dates: string[] = [];
    for (let i = 6; i >= 0; i--) {
      last7Dates.push(addDays(todayStr, -i));
    }

    const prev7Dates: string[] = [];
    for (let i = 13; i >= 7; i--) {
      prev7Dates.push(addDays(todayStr, -i));
    }

    const prev7Set = new Set(prev7Dates);
    const prev7TotalMinutes = state.studySessions
      .filter((s) => prev7Set.has(s.date) && (!selectedSubjectId || s.subjectId === selectedSubjectId))
      .reduce((acc, s) => acc + s.durationMinutes, 0);

    // Collect all subjects appearing in last 7 days
    const activeSubjectIdsSet = new Set<string>();
    const subjectTotalsMap = new Map<
      string,
      { subject: SubjectMeta; minutes: number; timerMinutes: number; manualMinutes: number; sessions: number }
    >();

    const rawDays: Omit<DayAnalytics, 'isSpike' | 'spikeReason' | 'deltaFromPrevMins'>[] = last7Dates.map(
      (dateStr) => {
        const d = parseISODate(dateStr);
        const dayShort = d.toLocaleDateString('en-US', { weekday: 'short' });
        const shortDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const fullLabel = d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });

        const daySessions = state.studySessions.filter((s) => s.date === dateStr);
        const bySubject: Record<string, number> = {};

        for (const sess of daySessions) {
          const subId = subjectLookup.has(sess.subjectId) ? sess.subjectId : 'sub_general';
          activeSubjectIdsSet.add(subId);
          bySubject[subId] = (bySubject[subId] || 0) + sess.durationMinutes;

          const subMeta: SubjectMeta = subjectLookup.get(subId) || {
            id: 'sub_general',
            name: 'General Study',
            code: 'GEN',
            level: '',
            color: '#64748b',
          };

          const existing = subjectTotalsMap.get(subId) || {
            subject: subMeta,
            minutes: 0,
            timerMinutes: 0,
            manualMinutes: 0,
            sessions: 0,
          };
          existing.minutes += sess.durationMinutes;
          if (sess.method === 'manual' || sess.loggedWithoutTimer) {
            existing.manualMinutes += sess.durationMinutes;
          } else {
            existing.timerMinutes += sess.durationMinutes;
          }
          existing.sessions += 1;
          subjectTotalsMap.set(subId, existing);
        }

        const relevantSessions = selectedSubjectId
          ? daySessions.filter((s) => s.subjectId === selectedSubjectId)
          : daySessions;

        const timerMinutes = relevantSessions
          .filter((s) => s.method !== 'manual' && !s.loggedWithoutTimer)
          .reduce((acc, s) => acc + s.durationMinutes, 0);

        const manualMinutes = relevantSessions
          .filter((s) => s.method === 'manual' || !!s.loggedWithoutTimer)
          .reduce((acc, s) => acc + s.durationMinutes, 0);

        const totalMinutes = daySessions.reduce((acc, s) => acc + s.durationMinutes, 0);
        const filteredMinutes = timerMinutes + manualMinutes;

        const tasksCompleted = state.tasks.filter((t) => {
          if (selectedSubjectId && t.subjectId !== selectedSubjectId) return false;
          if (t.completedDates && t.completedDates.includes(dateStr)) return true;
          if (t.completed && t.dueDate === dateStr) return true;
          return false;
        }).length;

        const studyXp = relevantSessions.reduce((acc, s) => acc + s.xpEarned, 0);
        const taskXp = state.tasks
          .filter((t) => {
            if (selectedSubjectId && t.subjectId !== selectedSubjectId) return false;
            return t.completed && t.completedDates && t.completedDates.includes(dateStr);
          })
          .reduce((acc, t) => acc + t.xpReward, 0);

        const subjectList = Object.entries(bySubject)
          .map(([subId, mins]) => ({
            subject: subjectLookup.get(subId) || {
              id: subId,
              name: 'General Study',
              code: 'GEN',
              level: '',
              color: '#64748b',
            },
            minutes: mins,
          }))
          .sort((a, b) => b.minutes - a.minutes);

        return {
          dateStr,
          dayShort,
          shortDate,
          fullLabel,
          bySubject,
          subjectList,
          totalMinutes,
          filteredMinutes,
          timerMinutes,
          manualMinutes,
          tasksCompleted,
          xpEarned: studyXp + taskXp,
          sessionCount: relevantSessions.length,
          isToday: dateStr === todayStr,
        };
      }
    );

    // Compute mean & stdDev on filteredMinutes to flag productivity spikes accurately
    const values = rawDays.map((d) => d.filteredMinutes);
    const totalWeekMins = values.reduce((acc, v) => acc + v, 0);
    const meanMins = totalWeekMins / 7;
    const variance = values.reduce((acc, v) => acc + Math.pow(v - meanMins, 2), 0) / 7;
    const stdDev = Math.sqrt(variance);
    const maxMinutes = Math.max(...values, 0);

    const days: DayAnalytics[] = rawDays.map((day, idx) => {
      const prevMins = idx > 0 ? rawDays[idx - 1].filteredMinutes : 0;
      const deltaFromPrevMins = day.filteredMinutes - prevMins;

      const isPeakDay = maxMinutes >= 20 && day.filteredMinutes === maxMinutes;
      const exceedsStatisticalThreshold =
        day.filteredMinutes > 0 &&
        day.filteredMinutes >= Math.max(meanMins + 0.65 * stdDev, selectedSubjectId ? 45 : dailyTargetMinutes * 0.9);
      const isSharpSurge =
        idx > 0 &&
        prevMins > 0 &&
        deltaFromPrevMins >= 30 &&
        deltaFromPrevMins / prevMins >= 0.45 &&
        day.filteredMinutes >= 45;

      const isSpike = isPeakDay || exceedsStatisticalThreshold || isSharpSurge;

      let spikeReason = '';
      if (isPeakDay && day.filteredMinutes > 0) {
        const pctAboveAvg = meanMins > 0 ? Math.round(((day.filteredMinutes - meanMins) / meanMins) * 100) : 0;
        spikeReason = pctAboveAvg > 0 ? `Weekly peak · +${pctAboveAvg}% vs avg` : 'Weekly peak session';
      } else if (isSharpSurge) {
        spikeReason = `Surge · +${formatMinutes(deltaFromPrevMins)} vs prior day`;
      } else if (exceedsStatisticalThreshold) {
        spikeReason = `High output · ${day.tasksCompleted} tasks completed`;
      }

      return {
        ...day,
        isSpike,
        spikeReason,
        deltaFromPrevMins,
      };
    });

    // Build subject shares sorted descending
    const subjectShares = Array.from(subjectTotalsMap.values()).sort((a, b) => b.minutes - a.minutes);
    const activeSubjectIds = subjectShares.map((s) => s.subject.id);

    // Ensure every day has keys for activeSubjectIds so d3.stack never hits undefined
    for (const day of days) {
      for (const id of activeSubjectIds) {
        if (day.bySubject[id] === undefined) {
          day.bySubject[id] = 0;
        }
      }
    }

    // Build 7 x 5 Time-of-Day Heatmap cells
    const heatmapCells: TimeBucketCell[] = [];
    for (const day of days) {
      const daySessions = state.studySessions.filter(
        (s) => s.date === day.dateStr && (!selectedSubjectId || s.subjectId === selectedSubjectId)
      );

      for (const bucket of TIME_BUCKETS) {
        const bucketSessions = daySessions.filter(
          (s) => getBucketForTimestamp(s.timestamp) === bucket.id
        );
        const mins = bucketSessions.reduce((acc, s) => acc + s.durationMinutes, 0);
        const subjects = Array.from(
          new Set(
            bucketSessions
              .map((s) => subjectLookup.get(s.subjectId)?.name || 'General Study')
              .filter(Boolean)
          )
        );
        heatmapCells.push({
          dateStr: day.dateStr,
          dayShort: day.dayShort,
          shortDate: day.shortDate,
          bucketId: bucket.id,
          bucketLabel: `${bucket.label} (${bucket.range})`,
          minutes: mins,
          sessionCount: bucketSessions.length,
          subjects,
        });
      }
    }

    const daysMeetingGoal = days.filter((d) => d.totalMinutes >= dailyTargetMinutes).length;
    const spikeDays = days.filter((d) => d.isSpike);
    const peakDay = days.reduce(
      (best, cur) => (cur.filteredMinutes > best.filteredMinutes ? cur : best),
      days[0]
    );
    const totalTasks7d = days.reduce((acc, d) => acc + d.tasksCompleted, 0);
    const totalXp7d = days.reduce((acc, d) => acc + d.xpEarned, 0);

    const weekDeltaMins = totalWeekMins - prev7TotalMinutes;
    const weekDeltaPct =
      prev7TotalMinutes > 0
        ? Math.round(((totalWeekMins - prev7TotalMinutes) / prev7TotalMinutes) * 100)
        : totalWeekMins > 0
        ? 100
        : 0;

    return {
      days,
      dateRangeLabel: `${days[0].shortDate} – ${days[days.length - 1].shortDate}`,
      totalWeekMins,
      prev7TotalMinutes,
      weekDeltaMins,
      weekDeltaPct,
      avgDailyMins: Math.round(totalWeekMins / 7),
      daysMeetingGoal,
      subjectShares,
      activeSubjectIds,
      spikeDays,
      peakDay,
      heatmapCells,
      totalTasks7d,
      totalXp7d,
      allWeekMinutesUnfiltered: subjectShares.reduce((acc, s) => acc + s.minutes, 0),
    };
  }, [state.studySessions, state.tasks, subjectLookup, todayStr, dailyTargetMinutes, selectedSubjectId]);

  // Selected day details (defaults to null until user clicks a day bar)
  const selectedDay = useMemo(() => {
    if (!selectedDateStr) return null;
    return analytics.days.find((d) => d.dateStr === selectedDateStr) || null;
  }, [analytics.days, selectedDateStr]);

  const selectedDaySessions = useMemo(() => {
    if (!selectedDateStr) return [];
    return state.studySessions
      .filter((s) => s.date === selectedDateStr && (!selectedSubjectId || s.subjectId === selectedSubjectId))
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [state.studySessions, selectedDateStr, selectedSubjectId]);

  // ============================================================================
  // D3 CHART 1: 7-Day Stacked Study Trends + Trend Curve + Spike Annotations
  // ============================================================================
  useEffect(() => {
    const svgEl = trendSvgRef.current;
    if (!svgEl || trendWidth < 180) return;

    const height = 290;
    const margin = { top: 34, right: 20, bottom: 38, left: 46 };
    const innerWidth = Math.max(100, trendWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${trendWidth} ${height}`).attr('width', trendWidth).attr('height', height);

    const defs = svg.append('defs');

    // Subtle area gradient under the trend line
    const trendGrad = defs
      .append('linearGradient')
      .attr('id', 'd3-weekly-trend-grad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    trendGrad.append('stop').attr('offset', '0%').attr('stop-color', '#38bdf8').attr('stop-opacity', 0.22);
    trendGrad.append('stop').attr('offset', '100%').attr('stop-color', '#38bdf8').attr('stop-opacity', 0.0);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const days = analytics.days;
    const keysToStack = selectedSubjectId
      ? [selectedSubjectId]
      : analytics.activeSubjectIds.length > 0
      ? analytics.activeSubjectIds
      : ['sub_none'];

    const maxFiltered = d3.max(days, (d) => d.filteredMinutes) || 0;
    const yMax = Math.max(
      maxFiltered * 1.22,
      showGoalLine && !selectedSubjectId ? dailyTargetMinutes * 1.15 : 60,
      60
    );

    const xScale = d3
      .scaleBand<string>()
      .domain(days.map((d) => d.dateStr))
      .range([0, innerWidth])
      .padding(0.34);

    const yScale = d3.scaleLinear().domain([0, yMax]).nice(5).range([innerHeight, 0]);

    // Horizontal grid lines
    const yTicks = yScale.ticks(5);
    g.append('g')
      .attr('class', 'd3-grid')
      .selectAll('line')
      .data(yTicks)
      .join('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', '#27272a')
      .attr('stroke-dasharray', '3,3')
      .attr('stroke-width', 1);

    // Y Axis
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(5)
      .tickSize(0)
      .tickPadding(10)
      .tickFormat((v) => {
        const num = Number(v);
        if (num === 0) return '0m';
        if (num >= 60) {
          const h = num / 60;
          return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
        }
        return `${num}m`;
      });

    const yAxisG = g.append('g').call(yAxis);
    yAxisG.select('.domain').remove();
    yAxisG
      .selectAll('text')
      .attr('fill', '#71717a')
      .attr('font-size', '11px')
      .attr('font-family', 'JetBrains Mono, monospace');

    // X Axis
    const xAxis = d3
      .axisBottom(xScale)
      .tickSize(0)
      .tickPadding(10)
      .tickFormat((dateStr) => {
        const match = days.find((d) => d.dateStr === dateStr);
        return match ? `${match.dayShort}` : dateStr;
      });

    const xAxisG = g.append('g').attr('transform', `translate(0,${innerHeight})`).call(xAxis);
    xAxisG.select('.domain').attr('stroke', '#27272a');
    xAxisG
      .selectAll('text')
      .attr('fill', (dateStr) => {
        const match = days.find((d) => d.dateStr === dateStr);
        if (match?.isToday) return '#e4e4e7';
        return '#a1a1aa';
      })
      .attr('font-weight', (dateStr) => {
        const match = days.find((d) => d.dateStr === dateStr);
        return match?.isToday ? '700' : '500';
      })
      .attr('font-size', '11px');

    // Secondary date sub-labels below weekday name (e.g. "Nov 30")
    g.selectAll('.x-sublabel')
      .data(days)
      .join('text')
      .attr('class', 'x-sublabel')
      .attr('x', (d) => (xScale(d.dateStr) || 0) + xScale.bandwidth() / 2)
      .attr('y', innerHeight + 30)
      .attr('text-anchor', 'middle')
      .attr('fill', (d) => (d.isToday ? '#38bdf8' : '#71717a'))
      .attr('font-size', '10px')
      .attr('font-family', 'JetBrains Mono, monospace')
      .text((d) => (d.isToday ? 'Today' : d.shortDate));

    // Selected day highlight column background
    if (selectedDateStr) {
      const selX = xScale(selectedDateStr);
      if (selX !== undefined) {
        g.append('rect')
          .attr('x', selX - 4)
          .attr('y', -8)
          .attr('width', xScale.bandwidth() + 8)
          .attr('height', innerHeight + 8)
          .attr('rx', 8)
          .attr('fill', '#6366f1')
          .attr('fill-opacity', 0.08)
          .attr('stroke', '#6366f1')
          .attr('stroke-opacity', 0.35)
          .attr('stroke-width', 1);
      }
    }

    // Stacked Subject Bars
    if (analytics.allWeekMinutesUnfiltered > 0) {
      const stackGenerator = d3
        .stack<DayAnalytics>()
        .keys(keysToStack)
        .value((d, key) => d.bySubject[key] || 0);

      const stackedSeries = stackGenerator(days);

      const barGroups = g
        .selectAll('.subject-stack-layer')
        .data(stackedSeries)
        .join('g')
        .attr('class', 'subject-stack-layer')
        .attr('fill', (series) => {
          const sub = subjectLookup.get(series.key);
          return sub?.color || '#64748b';
        });

      barGroups
        .selectAll('rect')
        .data((series) =>
          series.map((segment) => ({
            key: series.key,
            y0: segment[0],
            y1: segment[1],
            day: segment.data,
          }))
        )
        .join('rect')
        .attr('x', (d) => xScale(d.day.dateStr) || 0)
        .attr('width', xScale.bandwidth())
        .attr('y', (d) => yScale(d.y1))
        .attr('height', (d) => Math.max(0, yScale(d.y0) - yScale(d.y1)))
        .attr('rx', 3)
        .attr('stroke', '#09090b')
        .attr('stroke-width', 1.2)
        .attr('opacity', (d) => {
          if (hoveredSubjectId && hoveredSubjectId !== d.key) return 0.25;
          if (selectedDateStr && selectedDateStr !== d.day.dateStr) return 0.55;
          return 0.92;
        });
    }

    // Daily Goal Reference Line
    if (showGoalLine && !selectedSubjectId && dailyTargetMinutes <= yMax) {
      const goalY = yScale(dailyTargetMinutes);
      g.append('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', goalY)
        .attr('y2', goalY)
        .attr('stroke', '#f59e0b')
        .attr('stroke-dasharray', '5,4')
        .attr('stroke-width', 1.5)
        .attr('opacity', 0.85);

      g.append('text')
        .attr('x', innerWidth - 4)
        .attr('y', goalY - 6)
        .attr('text-anchor', 'end')
        .attr('fill', '#fbbf24')
        .attr('font-size', '10px')
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('font-weight', '600')
        .text(`Goal · ${formatMinutes(dailyTargetMinutes)}`);
    }

    // Smoothed 7-Day Trend Curve + Area
    if (showTrendCurve && maxFiltered > 0) {
      const areaGen = d3
        .area<DayAnalytics>()
        .x((d) => (xScale(d.dateStr) || 0) + xScale.bandwidth() / 2)
        .y0(innerHeight)
        .y1((d) => yScale(d.filteredMinutes))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(days)
        .attr('fill', 'url(#d3-weekly-trend-grad)')
        .attr('d', areaGen)
        .attr('pointer-events', 'none');

      const lineGen = d3
        .line<DayAnalytics>()
        .x((d) => (xScale(d.dateStr) || 0) + xScale.bandwidth() / 2)
        .y((d) => yScale(d.filteredMinutes))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(days)
        .attr('fill', 'none')
        .attr('stroke', '#38bdf8')
        .attr('stroke-width', 2)
        .attr('d', lineGen)
        .attr('pointer-events', 'none');

      // Data points on trend curve
      g.selectAll('.trend-point')
        .data(days)
        .join('circle')
        .attr('class', 'trend-point')
        .attr('cx', (d) => (xScale(d.dateStr) || 0) + xScale.bandwidth() / 2)
        .attr('cy', (d) => yScale(d.filteredMinutes))
        .attr('r', (d) => (d.isSpike ? 4.5 : 3))
        .attr('fill', (d) => (d.isSpike ? '#fbbf24' : '#38bdf8'))
        .attr('stroke', '#09090b')
        .attr('stroke-width', 1.5)
        .attr('pointer-events', 'none');
    }

    // Productivity Spike D3 Annotations (diamonds + peak duration callouts)
    const spikeDays = days.filter((d) => d.isSpike && d.filteredMinutes > 0);
    const diamondGen = d3.symbol().type(d3.symbolDiamond).size(68);

    const spikeGroups = g
      .selectAll('.spike-annotation')
      .data(spikeDays)
      .join('g')
      .attr('class', 'spike-annotation')
      .attr('transform', (d) => {
        const cx = (xScale(d.dateStr) || 0) + xScale.bandwidth() / 2;
        const cy = yScale(d.filteredMinutes);
        return `translate(${cx},${cy})`;
      })
      .attr('pointer-events', 'none');

    // Vertical stem from bar top to diamond marker
    spikeGroups
      .append('line')
      .attr('x1', 0)
      .attr('x2', 0)
      .attr('y1', -3)
      .attr('y2', -14)
      .attr('stroke', '#fbbf24')
      .attr('stroke-width', 1.25);

    // Diamond marker
    spikeGroups
      .append('path')
      .attr('d', diamondGen)
      .attr('transform', 'translate(0,-17)')
      .attr('fill', '#fbbf24')
      .attr('stroke', '#09090b')
      .attr('stroke-width', 1.2);

    // Compact spike label above diamond
    spikeGroups
      .append('text')
      .attr('x', 0)
      .attr('y', -24)
      .attr('text-anchor', 'middle')
      .attr('fill', '#fde68a')
      .attr('font-size', '10px')
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-weight', '700')
      .text((d) => `${formatMinutes(d.filteredMinutes)}`);

    // Interactive invisible hit-target overlays per day column
    g.selectAll('.day-hitbox')
      .data(days)
      .join('rect')
      .attr('class', 'day-hitbox')
      .attr('x', (d) => (xScale(d.dateStr) || 0) - 4)
      .attr('y', -margin.top)
      .attr('width', xScale.bandwidth() + 8)
      .attr('height', innerHeight + margin.top + 10)
      .attr('fill', 'transparent')
      .style('cursor', 'pointer')
      .on('mouseenter', function (_event, d) {
        const cx = margin.left + (xScale(d.dateStr) || 0) + xScale.bandwidth() / 2;
        const cy = margin.top + yScale(d.filteredMinutes);
        setHoveredDay({ day: d, x: cx, y: cy });
      })
      .on('mouseleave', () => {
        setHoveredDay(null);
      })
      .on('click', (_event, d) => {
        setSelectedDateStr((prev) => (prev === d.dateStr ? null : d.dateStr));
      });
  }, [
    analytics,
    trendWidth,
    selectedSubjectId,
    selectedDateStr,
    hoveredSubjectId,
    showGoalLine,
    showTrendCurve,
    dailyTargetMinutes,
    subjectLookup,
  ]);

  // ============================================================================
  // D3 CHART 2: Subjects Focused On (7-Day Interactive D3 Donut)
  // ============================================================================
  useEffect(() => {
    const svgEl = donutSvgRef.current;
    if (!svgEl) return;

    const size = 200;
    const radius = size / 2;
    const innerR = 54;
    const outerR = 82;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${size} ${size}`).attr('width', size).attr('height', size);

    const g = svg.append('g').attr('transform', `translate(${radius},${radius})`);

    const shares = analytics.subjectShares;

    if (shares.length === 0) {
      g.append('circle')
        .attr('r', (innerR + outerR) / 2)
        .attr('fill', 'none')
        .attr('stroke', '#27272a')
        .attr('stroke-width', outerR - innerR);
      return;
    }

    const pie = d3
      .pie<(typeof shares)[number]>()
      .sort(null)
      .padAngle(0.03)
      .value((d) => d.minutes);

    const arc = d3
      .arc<d3.PieArcDatum<(typeof shares)[number]>>()
      .innerRadius(innerR)
      .outerRadius(outerR)
      .cornerRadius(4);

    const arcHover = d3
      .arc<d3.PieArcDatum<(typeof shares)[number]>>()
      .innerRadius(innerR - 2)
      .outerRadius(outerR + 6)
      .cornerRadius(4);

    g.selectAll('.donut-slice')
      .data(pie(shares))
      .join('path')
      .attr('class', 'donut-slice')
      .attr('d', (d) =>
        selectedSubjectId === d.data.subject.id || hoveredSubjectId === d.data.subject.id
          ? arcHover(d)
          : arc(d)
      )
      .attr('fill', (d) => d.data.subject.color)
      .attr('opacity', (d) => {
        if (selectedSubjectId && selectedSubjectId !== d.data.subject.id) return 0.35;
        if (hoveredSubjectId && hoveredSubjectId !== d.data.subject.id) return 0.45;
        return 0.95;
      })
      .style('cursor', 'pointer')
      .on('mouseenter', function (_event, d) {
        d3.select(this).transition().duration(150).attr('d', arcHover(d) || '');
        setHoveredSubjectId(d.data.subject.id);
      })
      .on('mouseleave', function (_event, d) {
        const isSelected = selectedSubjectId === d.data.subject.id;
        d3.select(this)
          .transition()
          .duration(150)
          .attr('d', (isSelected ? arcHover(d) : arc(d)) || '');
        setHoveredSubjectId(null);
      })
      .on('click', (_event, d) => {
        setSelectedSubjectId((prev) =>
          prev === d.data.subject.id ? null : d.data.subject.id
        );
      });
  }, [analytics.subjectShares, selectedSubjectId, hoveredSubjectId]);

  // ============================================================================
  // D3 CHART 3: 7-Day × Time-of-Day Productivity Spike Matrix (D3 Heatmap)
  // ============================================================================
  useEffect(() => {
    const svgEl = heatmapSvgRef.current;
    if (!svgEl || heatmapWidth < 180) return;

    const height = 228;
    const margin = { top: 26, right: 12, bottom: 18, left: 78 };
    const innerWidth = Math.max(100, heatmapWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${heatmapWidth} ${height}`).attr('width', heatmapWidth).attr('height', height);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const days = analytics.days;
    const cells = analytics.heatmapCells;
    const maxCellMins = d3.max(cells, (c) => c.minutes) || 0;

    const xScale = d3
      .scaleBand<string>()
      .domain(days.map((d) => d.dateStr))
      .range([0, innerWidth])
      .padding(0.12);

    const yScale = d3
      .scaleBand<string>()
      .domain(TIME_BUCKETS.map((b) => b.id))
      .range([0, innerHeight])
      .padding(0.14);

    // Top X axis (Days)
    const xAxis = d3
      .axisTop(xScale)
      .tickSize(0)
      .tickPadding(8)
      .tickFormat((dateStr) => {
        const d = days.find((item) => item.dateStr === dateStr);
        return d ? (d.isToday ? 'Today' : d.dayShort) : dateStr;
      });

    const xAxisG = g.append('g').call(xAxis);
    xAxisG.select('.domain').remove();
    xAxisG
      .selectAll('text')
      .attr('fill', (dateStr) => {
        const d = days.find((item) => item.dateStr === dateStr);
        return d?.isToday ? '#38bdf8' : '#a1a1aa';
      })
      .attr('font-size', '11px')
      .attr('font-weight', (dateStr) => {
        const d = days.find((item) => item.dateStr === dateStr);
        return d?.isToday ? '700' : '500';
      });

    // Left Y axis (Time Buckets)
    const yAxis = d3
      .axisLeft(yScale)
      .tickSize(0)
      .tickPadding(8)
      .tickFormat((bucketId) => {
        const b = TIME_BUCKETS.find((item) => item.id === bucketId);
        return b ? b.label : bucketId;
      });

    const yAxisG = g.append('g').call(yAxis);
    yAxisG.select('.domain').remove();
    yAxisG.selectAll('text').attr('fill', '#a1a1aa').attr('font-size', '11px');

    const activeSubjectColor = selectedSubjectId
      ? subjectLookup.get(selectedSubjectId)?.color || '#10b981'
      : '#10b981';

    const colorScale = d3
      .scaleLinear<string>()
      .domain([0, Math.max(15, maxCellMins * 0.45), Math.max(30, maxCellMins)])
      .range(['#18181b', '#0f766e', activeSubjectColor]);

    // Draw Heatmap Cells
    g.selectAll('.heatmap-cell')
      .data(cells)
      .join('rect')
      .attr('class', 'heatmap-cell')
      .attr('x', (c) => xScale(c.dateStr) || 0)
      .attr('y', (c) => yScale(c.bucketId) || 0)
      .attr('width', xScale.bandwidth())
      .attr('height', yScale.bandwidth())
      .attr('rx', 6)
      .attr('fill', (c) => (c.minutes === 0 ? '#121215' : colorScale(c.minutes)))
      .attr('stroke', (c) => (c.minutes > 0 && c.minutes === maxCellMins ? '#fbbf24' : '#27272a'))
      .attr('stroke-width', (c) => (c.minutes > 0 && c.minutes === maxCellMins ? 1.5 : 1))
      .style('cursor', 'pointer')
      .on('mouseenter', function (_event, c) {
        d3.select(this).attr('stroke', '#e4e4e7').attr('stroke-width', 1.5);
        const cx = margin.left + (xScale(c.dateStr) || 0) + xScale.bandwidth() / 2;
        const cy = margin.top + (yScale(c.bucketId) || 0);
        setHoveredCell({ cell: c, x: cx, y: cy });
      })
      .on('mouseleave', function (_event, c) {
        d3.select(this)
          .attr('stroke', c.minutes > 0 && c.minutes === maxCellMins ? '#fbbf24' : '#27272a')
          .attr('stroke-width', c.minutes > 0 && c.minutes === maxCellMins ? 1.5 : 1);
        setHoveredCell(null);
      })
      .on('click', (_event, c) => {
        if (c.minutes > 0) {
          setSelectedDateStr((prev) => (prev === c.dateStr ? null : c.dateStr));
        }
      });

    // Cell minute labels inside active blocks
    g.selectAll('.heatmap-label')
      .data(cells.filter((c) => c.minutes > 0))
      .join('text')
      .attr('class', 'heatmap-label')
      .attr('x', (c) => (xScale(c.dateStr) || 0) + xScale.bandwidth() / 2)
      .attr('y', (c) => (yScale(c.bucketId) || 0) + yScale.bandwidth() / 2 + 3.5)
      .attr('text-anchor', 'middle')
      .attr('fill', '#f4f4f5')
      .attr('font-size', '10px')
      .attr('font-family', 'JetBrains Mono, monospace')
      .attr('font-weight', '600')
      .attr('pointer-events', 'none')
      .text((c) => formatMinutes(c.minutes));
  }, [analytics, heatmapWidth, selectedSubjectId, subjectLookup]);

  // CSV Export handler for the 7-day report
  const handleExportWeeklyCsv = () => {
    const header = [
      'Date',
      'Day',
      'Total Study (min)',
      'Timer Study (min)',
      'Offline Study (min)',
      'Subjects Focused',
      'Tasks Completed',
      'XP Earned',
      'Productivity Spike',
      'Spike Reason',
    ].join(',');

    const rows = analytics.days.map((d) => {
      const subjectsJoined = d.subjectList.map((s) => `${s.subject.name} (${s.minutes}m)`).join('; ');
      return [
        d.dateStr,
        d.dayShort,
        d.filteredMinutes,
        d.timerMinutes,
        d.manualMinutes,
        `"${subjectsJoined.replace(/"/g, '""')}"`,
        d.tasksCompleted,
        d.xpEarned,
        d.isSpike ? 'Yes' : 'No',
        `"${d.spikeReason.replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `weekly_study_analytics_${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  // Active center readout for D3 Donut
  const focusedSubjectInfo = useMemo(() => {
    const targetId = hoveredSubjectId || selectedSubjectId;
    if (!targetId) return null;
    const item = analytics.subjectShares.find((s) => s.subject.id === targetId);
    if (!item) return null;
    const pct =
      analytics.allWeekMinutesUnfiltered > 0
        ? Math.round((item.minutes / analytics.allWeekMinutesUnfiltered) * 100)
        : 0;
    return { ...item, pct };
  }, [hoveredSubjectId, selectedSubjectId, analytics.subjectShares, analytics.allWeekMinutesUnfiltered]);

  const activeSubjectFilterMeta = selectedSubjectId ? subjectLookup.get(selectedSubjectId) : null;

  return (
    <section
      aria-label="Weekly Study Analytics"
      className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-6 space-y-6"
    >
      {/* Report Header & Interactive Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-zinc-800">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span>Weekly Study Analytics</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-zinc-300">{analytics.dateRangeLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Last 7 Days</span>
            {activeSubjectFilterMeta && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedSubjectId(null)}
                  className="inline-flex items-center gap-1 text-zinc-200 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  <span>Filtered: {activeSubjectFilterMeta.name}</span>
                  <X className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight mt-1">
            7-Day Study Trends, Subject Focus &amp; Productivity Spikes
          </h3>
        </div>

        {/* Interactive Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl">
            <button
              type="button"
              onClick={() => setShowGoalLine((v) => !v)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showGoalLine
                  ? 'bg-zinc-800 text-amber-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Goal Line
            </button>
            <button
              type="button"
              onClick={() => setShowTrendCurve((v) => !v)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showTrendCurve
                  ? 'bg-zinc-800 text-sky-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Trend Curve
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportWeeklyCsv}
            className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-400" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* 4-Column Tabular KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-5 border-b border-zinc-800">
        <div className="space-y-1">
          <p className="text-xs text-zinc-400">7-Day Focus Volume</p>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-bold text-white font-mono tabular-nums">
              {formatMinutes(analytics.totalWeekMins)}
            </p>
            {analytics.prev7TotalMinutes > 0 && (
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-mono tabular-nums ${
                  analytics.weekDeltaMins >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {analytics.weekDeltaMins >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                {analytics.weekDeltaPct >= 0 ? '+' : ''}
                {analytics.weekDeltaPct}%
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 font-mono tabular-nums">
            Prior 7d: {formatMinutes(analytics.prev7TotalMinutes)} · {analytics.totalTasks7d} tasks done
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-zinc-400">Daily Pace &amp; Target</p>
          <p className="text-2xl font-bold text-white font-mono tabular-nums">
            {formatMinutes(analytics.avgDailyMins)}
            <span className="text-xs font-normal text-zinc-500"> / day</span>
          </p>
          <p className="text-xs text-zinc-500 font-mono tabular-nums">
            {analytics.daysMeetingGoal}/7 days met {formatMinutes(dailyTargetMinutes)} goal
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-zinc-400">Top Subject Focused</p>
          {analytics.subjectShares.length > 0 ? (
            <>
              <p className="text-2xl font-bold text-white truncate">
                {analytics.subjectShares[0].subject.name}
              </p>
              <p className="text-xs text-zinc-500 font-mono tabular-nums">
                {formatMinutes(analytics.subjectShares[0].minutes)} ·{' '}
                {Math.round(
                  (analytics.subjectShares[0].minutes / (analytics.allWeekMinutesUnfiltered || 1)) * 100
                )}
                % of week
              </p>
            </>
          ) : (
            <>
              <p className="text-2xl font-bold text-zinc-500">—</p>
              <p className="text-xs text-zinc-500">No sessions logged in last 7 days</p>
            </>
          )}
        </div>

        <div className="space-y-1">
          <p className="text-xs text-zinc-400">Peak Productivity Spike</p>
          {analytics.peakDay && analytics.peakDay.filteredMinutes > 0 ? (
            <>
              <p className="text-2xl font-bold text-amber-400 font-mono tabular-nums">
                {formatMinutes(analytics.peakDay.filteredMinutes)}
              </p>
              <p className="text-xs text-zinc-500 font-mono tabular-nums">
                {analytics.peakDay.fullLabel} · {analytics.spikeDays.length}{' '}
                {analytics.spikeDays.length === 1 ? 'spike' : 'spikes'} detected
              </p>
            </>
          ) : (
            <>
              <p className="text-2xl font-bold text-zinc-500 font-mono tabular-nums">0m</p>
              <p className="text-xs text-zinc-500">Log a session to detect spikes</p>
            </>
          )}
        </div>
      </div>

      {/* Main D3 Visualization Row: 7-Day Trend Chart + Subjects Focused Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: D3 Stacked Subject Trends + Trend Curve + Spike Markers */}
        <div className="xl:col-span-8 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-white">
                Daily Study Time Trends &amp; Productivity Spikes
              </h4>
              <p className="text-xs text-zinc-400">
                Stacked by subject focused · Gold diamonds mark statistical productivity spikes · Click a day to inspect
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs text-zinc-400 font-mono shrink-0">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-sky-400 inline-block" />
                Trend
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rotate-45 bg-amber-400 inline-block" />
                Spike
              </span>
            </div>
          </div>

          <div ref={trendContainerRef} className="relative w-full min-h-[290px]">
            <svg ref={trendSvgRef} className="w-full h-[290px] block select-none" />

            {/* Empty State Overlay when no data in last 7 days */}
            {analytics.totalWeekMins === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/65 rounded-2xl border border-zinc-800/80 p-6 text-center">
                <BookOpen className="w-7 h-7 text-zinc-500 mb-2" />
                <p className="text-sm font-semibold text-zinc-200">
                  No study sessions recorded in the last 7 days
                </p>
                <p className="text-xs text-zinc-400 mt-1 max-w-sm">
                  Start the study timer or log an offline session to generate your 7-day trend curve and spike report.
                </p>
                <button
                  type="button"
                  onClick={onOpenLogStudy}
                  className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log First Entry
                </button>
              </div>
            )}

            {/* Floating Interactive Tooltip for Chart 1 */}
            {hoveredDay && analytics.totalWeekMins > 0 && (
              <div
                className="pointer-events-none absolute z-20 w-60 p-3 bg-zinc-950/95 border border-zinc-700 rounded-xl shadow-xl text-xs space-y-2"
                style={{
                  left: Math.min(Math.max(8, hoveredDay.x - 120), Math.max(8, trendWidth - 248)),
                  top: Math.max(4, hoveredDay.y - 12),
                  transform: 'translateY(-100%)',
                }}
              >
                <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
                  <span className="font-semibold text-white">{hoveredDay.day.fullLabel}</span>
                  <span className="font-mono tabular-nums font-bold text-sky-400">
                    {formatMinutes(hoveredDay.day.filteredMinutes)}
                  </span>
                </div>

                {hoveredDay.day.isSpike && hoveredDay.day.spikeReason && (
                  <div className="text-[11px] font-mono text-amber-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{hoveredDay.day.spikeReason}</span>
                  </div>
                )}

                {hoveredDay.day.subjectList.length > 0 ? (
                  <div className="space-y-1">
                    {hoveredDay.day.subjectList.map((entry) => (
                      <div
                        key={entry.subject.id}
                        className="flex items-center justify-between text-[11px]"
                      >
                        <span className="flex items-center gap-1.5 text-zinc-300 truncate pr-2">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: entry.subject.color }}
                          />
                          <span className="truncate">{entry.subject.name}</span>
                        </span>
                        <span className="font-mono tabular-nums text-zinc-200 shrink-0">
                          {formatMinutes(entry.minutes)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-500">No study logged on this day</p>
                )}

                <div className="pt-1.5 border-t border-zinc-800 flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                  <span>{hoveredDay.day.tasksCompleted} tasks done</span>
                  <span className="text-amber-400">+{hoveredDay.day.xpEarned} XP</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right 4 cols: D3 Donut & Interactive Subject Focus Breakdown */}
        <div className="xl:col-span-4 space-y-4 xl:border-l xl:border-zinc-800 xl:pl-6">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-white">Subjects Focused On</h4>
              <p className="text-xs text-zinc-400">Click a subject to isolate its 7-day trend</p>
            </div>
            {selectedSubjectId && (
              <button
                type="button"
                onClick={() => setSelectedSubjectId(null)}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row xl:flex-col items-center gap-4">
            {/* D3 Donut Container */}
            <div className="relative w-[200px] h-[200px] shrink-0 flex items-center justify-center">
              <svg ref={donutSvgRef} className="w-[200px] h-[200px] block" />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                {focusedSubjectInfo ? (
                  <>
                    <span className="text-[11px] text-zinc-400 truncate max-w-[100px]">
                      {focusedSubjectInfo.subject.name}
                    </span>
                    <span className="text-base font-bold text-white font-mono tabular-nums">
                      {formatMinutes(focusedSubjectInfo.minutes)}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                      {focusedSubjectInfo.pct}% share
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[11px] text-zinc-400">7-Day Total</span>
                    <span className="text-base font-bold text-white font-mono tabular-nums">
                      {formatMinutes(analytics.allWeekMinutesUnfiltered)}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                      {analytics.subjectShares.length}{' '}
                      {analytics.subjectShares.length === 1 ? 'subject' : 'subjects'}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Clean Hairline Subject Breakdown List */}
            <div className="w-full divide-y divide-zinc-800/80">
              {analytics.subjectShares.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">
                  No subjects studied in the past 7 days.
                </p>
              ) : (
                analytics.subjectShares.map((item) => {
                  const pct = Math.round(
                    (item.minutes / (analytics.allWeekMinutesUnfiltered || 1)) * 100
                  );
                  const isSelected = selectedSubjectId === item.subject.id;
                  return (
                    <button
                      key={item.subject.id}
                      type="button"
                      onClick={() =>
                        setSelectedSubjectId((prev) =>
                          prev === item.subject.id ? null : item.subject.id
                        )
                      }
                      onMouseEnter={() => setHoveredSubjectId(item.subject.id)}
                      onMouseLeave={() => setHoveredSubjectId(null)}
                      className={`w-full py-2.5 px-2 flex items-center justify-between text-left transition-colors rounded-lg cursor-pointer ${
                        isSelected ? 'bg-zinc-800/80' : 'hover:bg-zinc-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: item.subject.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            {item.subject.name}
                          </p>
                          <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                            {item.sessions} {item.sessions === 1 ? 'session' : 'sessions'} ·{' '}
                            {item.timerMinutes}m timer / {item.manualMinutes}m offline
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0 pl-2">
                        <p className="text-xs font-bold text-zinc-200">
                          {formatMinutes(item.minutes)}
                        </p>
                        <p className="text-[11px] text-zinc-500">{pct}%</p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: D3 Time-of-Day Productivity Spike Matrix + Spike Insights */}
      <div className="pt-5 border-t border-zinc-800 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* D3 Heatmap (7 cols) */}
        <div className="xl:col-span-7 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-white">
                Time-of-Day Focus Intensity Matrix
              </h4>
              <p className="text-xs text-zinc-400">
                Pinpoints when productivity spikes occurred across the last 7 days
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
              <span>Low</span>
              <span className="w-3 h-3 rounded-xs bg-zinc-900 border border-zinc-800 inline-block" />
              <span className="w-3 h-3 rounded-xs bg-teal-800 inline-block" />
              <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" />
              <span>Peak</span>
            </div>
          </div>

          <div ref={heatmapContainerRef} className="relative w-full min-h-[228px]">
            <svg ref={heatmapSvgRef} className="w-full h-[228px] block select-none" />

            {hoveredCell && (
              <div
                className="pointer-events-none absolute z-20 p-2.5 bg-zinc-950/95 border border-zinc-700 rounded-xl shadow-xl text-xs min-w-[170px]"
                style={{
                  left: Math.min(Math.max(8, hoveredCell.x - 85), Math.max(8, heatmapWidth - 185)),
                  top: Math.max(4, hoveredCell.y - 6),
                  transform: 'translateY(-100%)',
                }}
              >
                <p className="font-semibold text-white">
                  {hoveredCell.cell.dayShort}, {hoveredCell.cell.shortDate}
                </p>
                <p className="text-[11px] text-zinc-400">{hoveredCell.cell.bucketLabel}</p>
                <div className="mt-1.5 pt-1.5 border-t border-zinc-800 font-mono tabular-nums text-[11px]">
                  <span className="text-emerald-400 font-bold">
                    {formatMinutes(hoveredCell.cell.minutes)}
                  </span>
                  <span className="text-zinc-500">
                    {' '}
                    · {hoveredCell.cell.sessionCount}{' '}
                    {hoveredCell.cell.sessionCount === 1 ? 'session' : 'sessions'}
                  </span>
                </div>
                {hoveredCell.cell.subjects.length > 0 && (
                  <p className="text-[11px] text-zinc-300 mt-1 truncate max-w-[180px]">
                    {hoveredCell.cell.subjects.join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Detected Productivity Spikes Log (5 cols) */}
        <div className="xl:col-span-5 space-y-3 xl:border-l xl:border-zinc-800 xl:pl-6">
          <div>
            <h4 className="text-sm font-semibold text-white">Detected Productivity Spikes</h4>
            <p className="text-xs text-zinc-400">
              Days exceeding your weekly baseline or showing a ≥45% study surge
            </p>
          </div>

          {analytics.spikeDays.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-zinc-800 rounded-2xl px-4">
              <Zap className="w-5 h-5 text-zinc-500 mx-auto mb-2" />
              <p className="text-xs text-zinc-400">
                No productivity spikes detected in the past 7 days yet. Complete a focused block above{' '}
                {formatMinutes(Math.round(dailyTargetMinutes * 0.9))} to trigger a spike.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {analytics.spikeDays.map((spike) => {
                const isSelected = selectedDateStr === spike.dateStr;
                return (
                  <button
                    key={spike.dateStr}
                    type="button"
                    onClick={() =>
                      setSelectedDateStr((prev) => (prev === spike.dateStr ? null : spike.dateStr))
                    }
                    className={`w-full py-3 px-2.5 flex items-center justify-between text-left rounded-xl transition-colors cursor-pointer ${
                      isSelected ? 'bg-zinc-800/80' : 'hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0 pr-3">
                      <div className="flex items-center gap-2 text-xs">
                        <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="font-semibold text-white">{spike.fullLabel}</span>
                      </div>
                      <p className="text-xs text-zinc-400 truncate">{spike.spikeReason}</p>
                      <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                        {spike.subjectList.map((s) => s.subject.name).join(' · ') || 'General Study'}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <p className="text-sm font-bold text-amber-400">
                        {formatMinutes(spike.filteredMinutes)}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {spike.tasksCompleted} tasks · +{spike.xpEarned} XP
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Selected-Day Drilldown Strip */}
      {selectedDay && (
        <div className="pt-5 border-t border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Calendar className="w-4 h-4 text-indigo-400" />
              <span className="text-sm font-semibold text-white">{selectedDay.fullLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-zinc-300">
                {formatMinutes(selectedDay.filteredMinutes)} studied
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{selectedDay.tasksCompleted} tasks completed</span>
              {selectedDay.isSpike && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400 font-medium">{selectedDay.spikeReason}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedDateStr(null)}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Close Day View
            </button>
          </div>

          {selectedDaySessions.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No study sessions logged on {formatNiceDate(selectedDay.dateStr)}.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {selectedDaySessions.map((sess) => {
                const sub = subjectLookup.get(sess.subjectId);
                return (
                  <div
                    key={sess.id}
                    className="py-2.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: sub?.color || '#64748b' }}
                      />
                      <span className="font-semibold text-white shrink-0">
                        {sub?.name || 'General Study'}
                      </span>
                      <span className="text-zinc-500">·</span>
                      <span className="text-zinc-400 truncate">
                        {sess.notes || (sess.loggedWithoutTimer ? 'Offline study' : 'Timer session')}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                      <span className="text-zinc-200 font-semibold">
                        {formatMinutes(sess.durationMinutes)}
                      </span>
                      <span className="text-amber-400">+{sess.xpEarned} XP</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
