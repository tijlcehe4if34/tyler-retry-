import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  formatMinutes,
  formatNiceDate,
  getAllDaysOfYear,
  getDayOfYear,
  getDaysInYear,
  getTodayString,
  parseISODate,
} from '../lib/dateUtils';
import { Calendar, Check, Flame, ShieldAlert, Trophy } from 'lucide-react';

interface YearStreakTrackerProps {
  compact?: boolean;
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const YearStreakTracker: React.FC<YearStreakTrackerProps> = ({ compact = false }) => {
  const { state, maintainStreak, breakStreak } = useApp();
  const [confirmingBreak, setConfirmingBreak] = useState(false);

  const today = getTodayString();
  const currentYear = parseISODate(today).getFullYear();
  const totalDaysInYear = getDaysInYear(currentYear);
  const currentDayOfYear = getDayOfYear(today);
  const yearProgressPct = Math.round((currentDayOfYear / totalDaysInYear) * 100);

  const [hoveredDate, setHoveredDate] = useState<string>(today);

  const { dayStatsMap, activeDaysInYear, weeks, monthColumns } = useMemo(() => {
    const studyByDate: Record<string, number> = {};
    for (const s of state.studySessions) {
      if (s.date.startsWith(String(currentYear))) {
        studyByDate[s.date] = (studyByDate[s.date] || 0) + (s.durationMinutes || 0);
      }
    }

    const tasksByDate: Record<string, number> = {};
    for (const t of state.tasks) {
      if (t.completedDates && t.completedDates.length > 0) {
        for (const d of t.completedDates) {
          if (d.startsWith(String(currentYear))) {
            tasksByDate[d] = (tasksByDate[d] || 0) + 1;
          }
        }
      } else if (t.completed && t.dueDate && t.dueDate.startsWith(String(currentYear))) {
        tasksByDate[t.dueDate] = (tasksByDate[t.dueDate] || 0) + 1;
      }
    }

    const habitsByDate: Record<string, number> = {};
    for (const h of state.microHabits || []) {
      for (const d of h.completedDates || []) {
        if (d.startsWith(String(currentYear))) {
          habitsByDate[d] = (habitsByDate[d] || 0) + 1;
        }
      }
    }

    const discordByDate = state.discordBreak?.checkIns || {};
    const gtecByDate = state.discordBreak?.gtecDates || {};
    const brokenSet = new Set(state.brokenStreakDates || []);
    const allDays = getAllDaysOfYear(currentYear);

    const statsMap: Record<
      string,
      {
        date: string;
        dayOfYear: number;
        studyMinutes: number;
        tasksCompleted: number;
        discordCheckIn: boolean;
        isBroken: boolean;
        isActive: boolean;
        isFuture: boolean;
        isToday: boolean;
      }
    > = {};

    let activeCount = 0;
    for (let i = 0; i < allDays.length; i++) {
      const dateStr = allDays[i];
      const studyMinutes = studyByDate[dateStr] || 0;
      const tasksCompleted = tasksByDate[dateStr] || 0;
      const habitsCompleted = habitsByDate[dateStr] || 0;
      const discordCheckIn = Boolean(discordByDate[dateStr]) || Boolean(gtecByDate[dateStr]);
      const isLastActiveToday = dateStr === state.lastActiveDate && state.streakCount > 0;
      const isActive =
        studyMinutes > 0 ||
        tasksCompleted > 0 ||
        habitsCompleted > 0 ||
        discordCheckIn ||
        isLastActiveToday;
      const isBroken = brokenSet.has(dateStr) && !isActive;

      if (isActive && dateStr <= today) {
        activeCount += 1;
      }

      statsMap[dateStr] = {
        date: dateStr,
        dayOfYear: i + 1,
        studyMinutes,
        tasksCompleted,
        discordCheckIn,
        isBroken,
        isActive,
        isFuture: dateStr > today,
        isToday: dateStr === today,
      };
    }

    // Build Sunday-start week columns across the full year (365/366 days)
    const jan1Weekday = parseISODate(allDays[0]).getDay(); // 0 = Sun ... 6 = Sat
    const paddedCells: (string | null)[] = Array.from({ length: jan1Weekday }, () => null);
    for (const d of allDays) {
      paddedCells.push(d);
    }
    while (paddedCells.length % 7 !== 0) {
      paddedCells.push(null);
    }

    const weekCols: (string | null)[][] = [];
    for (let i = 0; i < paddedCells.length; i += 7) {
      weekCols.push(paddedCells.slice(i, i + 7));
    }

    // Map each month index (0-11) to the first week column containing the 1st of that month
    const monthCols: { monthIndex: number; colIndex: number }[] = [];
    for (let m = 0; m < 12; m++) {
      const firstOfMonth = `${currentYear}-${String(m + 1).padStart(2, '0')}-01`;
      const colIdx = weekCols.findIndex((col) => col.includes(firstOfMonth));
      if (colIdx !== -1) {
        monthCols.push({ monthIndex: m, colIndex: colIdx });
      }
    }

    return {
      dayStatsMap: statsMap,
      activeDaysInYear: activeCount,
      weeks: weekCols,
      monthColumns: monthCols,
    };
  }, [state.studySessions, state.tasks, state.microHabits, state.discordBreak, state.brokenStreakDates, state.lastActiveDate, state.streakCount, currentYear, today]);

  const isLockedInToday = state.lastActiveDate === today && state.streakCount > 0;
  const bestStreak = Math.max(state.streakCount, state.bestStreak || 0);
  const inspectedDay = dayStatsMap[hoveredDate] || dayStatsMap[today];

  const getCellColorClass = (dateStr: string | null) => {
    if (!dateStr) return 'bg-transparent border-transparent pointer-events-none';
    const info = dayStatsMap[dateStr];
    if (!info) return 'bg-zinc-950 border-zinc-800/40';

    const todayRing = info.isToday
      ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-zinc-900 z-10'
      : '';

    if (info.isFuture) {
      return `bg-zinc-950/70 border border-zinc-800/40 opacity-55 ${todayRing}`;
    }
    if (info.isBroken) {
      return `bg-rose-500/85 border border-rose-400/70 ${todayRing}`;
    }
    if (info.isActive) {
      if (info.studyMinutes >= 90 || info.tasksCompleted >= 3) {
        return `bg-emerald-400 border border-emerald-300/60 ${todayRing}`;
      }
      if (info.studyMinutes >= 30 || info.tasksCompleted >= 1) {
        return `bg-emerald-500/80 border border-emerald-400/50 ${todayRing}`;
      }
      return `bg-emerald-700/85 border border-emerald-600/50 ${todayRing}`;
    }
    return `bg-zinc-800/75 border border-zinc-700/40 ${todayRing}`;
  };

  return (
    <div className="p-5 sm:p-6 bg-zinc-900/90 border border-zinc-800 rounded-3xl space-y-5">
      {/* Header & Streak Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-orange-400 shrink-0" />
            <h3 className="text-sm font-extrabold text-white uppercase tracking-wider">
              {currentYear} Year Streak Tracker
            </h3>
          </div>
          <p className="text-xs text-zinc-400 font-mono tabular-nums">
            Day {currentDayOfYear} of {totalDaysInYear} · {yearProgressPct}% through {currentYear}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLockedInToday && (
            <button
              type="button"
              onClick={() => maintainStreak(state.streakCount === 0 ? 'Fresh Start Day 1' : 'Daily Lock-In')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{state.streakCount === 0 ? 'Start Day 1 Today' : 'Lock In Today'}</span>
            </button>
          )}

          {state.streakCount > 0 ? (
            confirmingBreak ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    breakStreak('Streak broken manually');
                    setConfirmingBreak(false);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Confirm Reset to 0
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingBreak(false)}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingBreak(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-950 hover:bg-rose-950/60 text-rose-400 border border-zinc-800 hover:border-rose-500/40 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                title="Break your current streak and reset count to 0"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Break Streak</span>
              </button>
            )
          ) : (
            <span className="px-3 py-2 rounded-xl text-xs font-bold font-mono bg-rose-950/40 text-rose-300 border border-rose-500/30 whitespace-nowrap shrink-0">
              Streak Broken · 0d
            </span>
          )}
        </div>
      </div>

      {/* Key Metrics */}
      <div className={`grid ${compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'} gap-3`}>
        <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Flame className={`w-3.5 h-3.5 ${state.streakCount > 0 ? 'text-orange-500' : 'text-rose-400'}`} />
            Current Streak
          </span>
          <p className={`text-xl font-black font-mono tabular-nums mt-1 ${state.streakCount > 0 ? 'text-white' : 'text-rose-400'}`}>
            {state.streakCount} <span className="text-xs font-semibold text-zinc-400">days</span>
          </p>
          <p className="text-[10px] text-zinc-500 font-mono mt-0.5">
            {isLockedInToday
              ? 'Locked in today'
              : state.streakCount === 0
              ? 'Broken · Start Day 1'
              : 'Not locked in yet today'}
          </p>
        </div>

        <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            Best Streak
          </span>
          <p className="text-xl font-black text-white font-mono tabular-nums mt-1">
            {bestStreak} <span className="text-xs font-semibold text-zinc-400">days</span>
          </p>
          <p className="text-[10px] text-zinc-500 font-mono mt-0.5">All-time record</p>
        </div>

        <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            Calendar Day
          </span>
          <p className="text-xl font-black text-white font-mono tabular-nums mt-1">
            #{currentDayOfYear} <span className="text-xs font-semibold text-zinc-500">/ {totalDaysInYear}</span>
          </p>
          <p className="text-[10px] text-zinc-500 font-mono mt-0.5">
            {totalDaysInYear - currentDayOfYear} days left in {currentYear}
          </p>
        </div>

        <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            Active Days
          </span>
          <p className="text-xl font-black text-emerald-400 font-mono tabular-nums mt-1">
            {activeDaysInYear} <span className="text-xs font-semibold text-zinc-500">days</span>
          </p>
          <p className="text-[10px] text-zinc-500 font-mono mt-0.5">
            {(state.brokenStreakDates || []).filter((d) => d.startsWith(String(currentYear))).length} broken logged
          </p>
        </div>
      </div>

      {/* 365/366-Day Calendar Matrix */}
      <div className="space-y-2.5">
        <div className="overflow-x-auto pb-2">
          <div className="inline-flex flex-col gap-1.5 min-w-[680px]">
            {/* Month Header Row */}
            <div className="flex items-center pl-7 relative h-4 text-[10px] font-mono text-zinc-400">
              {weeks.map((_, colIdx) => {
                const monthMarker = monthColumns.find((m) => m.colIndex === colIdx);
                return (
                  <div key={colIdx} className="w-3 mr-1 shrink-0 relative">
                    {monthMarker && (
                      <span className="absolute left-0 top-0 whitespace-nowrap">
                        {MONTH_LABELS[monthMarker.monthIndex]}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Matrix Grid */}
            <div className="flex gap-1">
              {/* Weekday Labels */}
              <div className="flex flex-col justify-between py-0.5 pr-1.5 text-[9px] font-mono text-zinc-500 w-6 shrink-0">
                <span></span>
                <span>M</span>
                <span></span>
                <span>W</span>
                <span></span>
                <span>F</span>
                <span></span>
              </div>

              {/* Week Columns */}
              {weeks.map((weekCol, colIdx) => (
                <div key={colIdx} className="flex flex-col gap-1 shrink-0">
                  {weekCol.map((dateStr, rowIdx) => (
                    <button
                      key={dateStr || `empty-${colIdx}-${rowIdx}`}
                      type="button"
                      disabled={!dateStr}
                      onMouseEnter={() => dateStr && setHoveredDate(dateStr)}
                      onFocus={() => dateStr && setHoveredDate(dateStr)}
                      onClick={() => dateStr && setHoveredDate(dateStr)}
                      aria-label={
                        dateStr && dayStatsMap[dateStr]
                          ? `${formatNiceDate(dateStr, true)}, Day ${dayStatsMap[dateStr].dayOfYear}`
                          : undefined
                      }
                      className={`w-3 h-3 rounded-[3px] transition-transform hover:scale-125 focus:outline-none ${getCellColorClass(
                        dateStr
                      )}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Day Inspector & Legend */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-zinc-800/80 text-[11px] font-mono">
          {inspectedDay ? (
            <div className="text-zinc-300 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
              <span className="font-bold text-white">
                {formatNiceDate(inspectedDay.date, true)}
              </span>
              <span className="text-zinc-500">·</span>
              <span className="text-indigo-400">
                Day {inspectedDay.dayOfYear} of {totalDaysInYear}
              </span>
              <span className="text-zinc-500">·</span>
              <span>{formatMinutes(inspectedDay.studyMinutes)} studied</span>
              <span className="text-zinc-500">·</span>
              <span>{inspectedDay.tasksCompleted} tasks</span>
              <span className="text-zinc-500">·</span>
              <span
                className={
                  inspectedDay.isBroken
                    ? 'text-rose-400 font-bold'
                    : inspectedDay.isActive
                    ? 'text-emerald-400 font-bold'
                    : inspectedDay.isFuture
                    ? 'text-zinc-500'
                    : 'text-zinc-400'
                }
              >
                {inspectedDay.isBroken
                  ? 'Streak Broken'
                  : inspectedDay.isActive
                  ? 'Active Day'
                  : inspectedDay.isFuture
                  ? 'Upcoming'
                  : 'No Activity'}
              </span>
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5 text-[10px] text-zinc-400 shrink-0">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-zinc-800/75 border border-zinc-700/40 inline-block" />
              Inactive
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-rose-500/85 inline-block" />
              Broken
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-700/85 inline-block" />
              Low
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500/80 inline-block" />
              Med
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-400 inline-block" />
              Deep
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
