import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { getTodayString, formatNiceDate, getDayOfWeekName, parseISODate } from '../lib/dateUtils';
import { YearStreakTracker } from './YearStreakTracker';
import {
  ShieldBan,
  Sparkles,
  Award,
  MessageSquare,
  Lock,
  Trophy,
  Calendar,
  Check,
  Send,
  Headphones,
  Trash2,
} from 'lucide-react';

const WEEKDAYS = [
  { index: 0, short: 'Sun', full: 'Sunday' },
  { index: 1, short: 'Mon', full: 'Monday' },
  { index: 2, short: 'Tue', full: 'Tuesday' },
  { index: 3, short: 'Wed', full: 'Wednesday' },
  { index: 4, short: 'Thu', full: 'Thursday' },
  { index: 5, short: 'Fri', full: 'Friday' },
  { index: 6, short: 'Sat', full: 'Saturday' },
];

export const DiscordBreakView: React.FC = () => {
  const {
    state,
    discordFreeDaysCount,
    isDiscordFreeToday,
    isGtecDiscordDayToday,
    gtecDiscordDatesCount,
    toggleDiscordCheckIn,
    addDiscordReflection,
    toggleGtecWeekday,
    toggleGtecDate,
  } = useApp();

  const [reflectionInput, setReflectionInput] = useState('');
  const [gtecDateInput, setGtecDateInput] = useState(getTodayString());
  const [gtecNoteInput, setGtecNoteInput] = useState('');
  const today = getTodayString();

  const totalGoalDays = state.discordBreak.targetDays || 30;
  const daysCompleted = discordFreeDaysCount;
  const daysRemaining = Math.max(0, totalGoalDays - daysCompleted);
  const progressPercent = Math.min(100, Math.round((daysCompleted / totalGoalDays) * 100));

  const gtecWeekdays = state.discordBreak.gtecWeekdays || [];
  const gtecDatesMap = state.discordBreak.gtecDates || {};
  const gtecLogs = state.discordBreak.gtecLogs || [];

  // Combine logged dates and gtecDatesMap sorted newest first
  const loggedGtecDates = Array.from(
    new Set([
      ...Object.keys(gtecDatesMap).filter((d) => gtecDatesMap[d]),
      ...gtecLogs.map((l) => l.date),
    ])
  ).sort((a, b) => b.localeCompare(a));

  const handleLogGtecDate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gtecDateInput) return;
    toggleGtecDate(gtecDateInput, gtecNoteInput.trim() || 'Used Discord for GTEC');
    setGtecNoteInput('');
  };

  const handleSendReflection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reflectionInput.trim()) return;
    addDiscordReflection(reflectionInput.trim());
    setReflectionInput('');
  };

  // Milestone definition
  const milestones = [
    { day: 7, label: '1 Week Clear', xp: 50, reward: 'Bronze Focus Badge' },
    { day: 14, label: 'Halfway Mark', xp: 100, reward: 'Silver Discipline Crest' },
    { day: 21, label: '3 Weeks Strong', xp: 150, reward: 'Gold Mental Fortitude' },
    { day: 30, label: '30-Day Master', xp: 250, reward: '👑 Diamond Discord Break Trophy' },
  ];

  // Motivational quote based on progress
  const getMotivation = () => {
    if (daysCompleted >= 30) return "👑 Incredble achievement! You mastered the 30-Day Discord break.";
    if (daysCompleted >= 21) return "🔥 Almost there! The mental clarity and study momentum are at peak levels.";
    if (daysCompleted >= 14) return "⚡ Past the halfway mark! Your focus habits are solidified.";
    if (daysCompleted >= 7) return "🌟 One full week down. Real habit transformation is happening.";
    return "🚀 Every day without distractions is an investment in your IB Grade 11 success.";
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 lg:px-8 py-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-gradient-to-r from-zinc-900 via-violet-950/40 to-zinc-900 border border-violet-800/40 rounded-3xl shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-violet-500/20 text-violet-400 border border-violet-500/30 flex items-center justify-center font-extrabold text-2xl shrink-0">
            <ShieldBan className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                One-Month Discord Break
              </h2>
              <span className="px-2.5 py-0.5 text-xs font-bold text-violet-300 bg-violet-500/20 border border-violet-500/30 rounded-lg">
                Focus Lock-In
              </span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-300 mt-1 max-w-xl">
              {getMotivation()}
            </p>
          </div>
        </div>

        {/* Check in Action Button */}
        <button
          onClick={() => toggleDiscordCheckIn(today)}
          className={`px-6 py-3.5 rounded-2xl font-black text-sm flex items-center gap-2.5 transition-all shadow-xl ${
            isDiscordFreeToday
              ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30'
              : 'bg-violet-600 hover:bg-violet-500 text-white shadow-violet-600/30 hover:scale-[1.02] active:scale-[0.98]'
          }`}
        >
          {isDiscordFreeToday ? (
            <>
              <Check className="w-5 h-5 text-emerald-400 stroke-[3]" />
              <span>Checked in Today! (+25 XP Earned)</span>
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5" />
              <span>Check In For Today (+25 XP)</span>
            </>
          )}
        </button>
      </div>

      {/* Progress Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 bg-zinc-900/90 border border-zinc-800 rounded-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">Completed Days</span>
          <p className="text-3xl font-black text-white font-mono mt-1">
            {daysCompleted} <span className="text-sm font-semibold text-violet-400">/ {totalGoalDays} days</span>
          </p>
          <div className="w-full h-2 bg-zinc-950 rounded-full mt-3 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-violet-600 to-indigo-400 rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="p-5 bg-zinc-900/90 border border-zinc-800 rounded-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">Days Remaining</span>
          <p className="text-3xl font-black text-white font-mono mt-1">
            {daysRemaining} <span className="text-sm font-semibold text-zinc-500">days left</span>
          </p>
          <p className="text-xs text-zinc-400 mt-2 font-mono">Completion: {progressPercent}% done</p>
        </div>

        <div className="p-5 bg-zinc-900/90 border border-zinc-800 rounded-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">XP Earned from Break</span>
          <p className="text-3xl font-black text-amber-400 font-mono mt-1">
            +{(daysCompleted * 25).toLocaleString()} <span className="text-xs text-zinc-400">XP</span>
          </p>
          <p className="text-xs text-zinc-400 mt-2 font-mono">
            +250 XP bonus on Day 30 completion!
          </p>
        </div>
      </div>

      {/* GTEC Discord Days Tracker */}
      <div className="p-6 bg-zinc-900/90 border border-zinc-800 rounded-3xl space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <span>Days Using Discord for GTEC</span>
                {isGtecDiscordDayToday && (
                  <span className="text-[10px] font-mono font-bold uppercase text-cyan-300 bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                    GTEC Day Today
                  </span>
                )}
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Pick your recurring GTEC Discord weekdays or log specific dates — GTEC sessions are exempt from your Discord break.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleGtecDate(today, gtecDatesMap[today] ? undefined : 'Used Discord for GTEC')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              gtecDatesMap[today]
                ? 'bg-cyan-600/25 border border-cyan-500/50 text-cyan-200 hover:bg-cyan-600/35'
                : 'bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-200'
            }`}
          >
            <Check className={`w-3.5 h-3.5 ${gtecDatesMap[today] ? 'text-cyan-300' : 'text-zinc-500'}`} />
            <span>{gtecDatesMap[today] ? 'Used for GTEC Today' : 'Mark Today as GTEC Discord Day'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Weekly GTEC Schedule */}
          <div className="lg:col-span-6 space-y-3 p-4 bg-zinc-950 border border-zinc-800 rounded-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                Weekly GTEC Discord Days
              </span>
              <span className="text-[11px] font-mono text-cyan-400 tabular-nums">
                {gtecWeekdays.length > 0
                  ? gtecWeekdays.map((d) => WEEKDAYS[d]?.short).join(', ')
                  : 'None selected'}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = gtecWeekdays.includes(day.index);
                const isTodayWeekday = parseISODate(today).getDay() === day.index;
                return (
                  <button
                    key={day.index}
                    type="button"
                    onClick={() => toggleGtecWeekday(day.index)}
                    className={`py-2.5 rounded-xl border text-xs font-bold font-mono transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                      active
                        ? 'bg-cyan-600/25 border-cyan-500/60 text-cyan-200'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700'
                    } ${isTodayWeekday ? 'ring-1 ring-amber-400/50' : ''}`}
                    title={`Toggle ${day.full} as a GTEC Discord day`}
                  >
                    <span>{day.short}</span>
                    {isTodayWeekday && (
                      <span className="text-[8px] uppercase text-amber-400">Today</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Log Specific GTEC Date */}
          <div className="lg:col-span-6 space-y-3 p-4 bg-zinc-950 border border-zinc-800 rounded-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                Log Specific GTEC Date ({gtecDiscordDatesCount} logged)
              </span>
            </div>

            <form onSubmit={handleLogGtecDate} className="flex flex-col sm:flex-row gap-2">
              <input
                type="date"
                value={gtecDateInput}
                onChange={(e) => setGtecDateInput(e.target.value)}
                className="px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                required
              />
              <input
                type="text"
                value={gtecNoteInput}
                onChange={(e) => setGtecNoteInput(e.target.value)}
                placeholder="Note (e.g. GTEC group call, workshop)..."
                className="flex-1 px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save Day
              </button>
            </form>

            {loggedGtecDates.length > 0 ? (
              <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto pt-1">
                {loggedGtecDates.map((d) => {
                  const logEntry = gtecLogs.find((l) => l.date === d);
                  return (
                    <div
                      key={d}
                      className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-200"
                    >
                      <span className="text-cyan-400 font-bold">
                        {getDayOfWeekName(d, true)} · {formatNiceDate(d)}
                      </span>
                      {logEntry?.note && (
                        <span className="text-zinc-400 truncate max-w-[140px]">
                          — {logEntry.note}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleGtecDate(d)}
                        className="text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer"
                        title="Remove GTEC date"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-500">
                No individual GTEC Discord dates logged yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Year-Long Streak & Daily Calendar */}
      <YearStreakTracker />

      {/* 30-Day Grid Visual Matrix */}
      <div className="p-6 bg-zinc-900/90 border border-zinc-800 rounded-3xl space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-violet-400" />
              30-Day Journey Matrix
            </h3>
            <p className="text-xs text-zinc-400">Each block represents one day of focus and discipline</p>
          </div>
          <span className="text-xs font-mono font-bold text-violet-400 bg-violet-500/10 px-3 py-1 rounded-xl border border-violet-500/20">
            {daysCompleted} / 30 Checked
          </span>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 gap-2.5 pt-2">
          {Array.from({ length: totalGoalDays }).map((_, idx) => {
            const dayNum = idx + 1;
            const isCompleted = dayNum <= daysCompleted;
            const isCurrent = dayNum === daysCompleted + 1 && !isDiscordFreeToday;

            return (
              <div
                key={dayNum}
                className={`p-3 rounded-2xl border text-center flex flex-col items-center justify-between min-h-[75px] transition-all ${
                  isCompleted
                    ? 'bg-violet-950/40 border-violet-600/50 text-white shadow-xs'
                    : isCurrent
                    ? 'bg-zinc-950 border-violet-500/60 ring-2 ring-violet-500/30'
                    : 'bg-zinc-950/60 border-zinc-800/80 text-zinc-600'
                }`}
              >
                <span className="text-[10px] font-mono font-bold uppercase text-zinc-400">
                  Day {dayNum}
                </span>

                <div className="my-1">
                  {isCompleted ? (
                    <div className="w-6 h-6 rounded-full bg-violet-500 text-white flex items-center justify-center shadow-xs">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-600">
                      <Lock className="w-3 h-3" />
                    </div>
                  )}
                </div>

                <span className="text-[9px] font-mono font-bold text-amber-400/80">
                  {isCompleted ? '+25 XP' : '25 XP'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Milestones & Reflection Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Milestones (5 cols) */}
        <div className="lg:col-span-5 p-6 bg-zinc-900/90 border border-zinc-800 rounded-3xl space-y-4">
          <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            Milestone Rewards
          </h3>

          <div className="space-y-3">
            {milestones.map((m) => {
              const reached = daysCompleted >= m.day;
              return (
                <div
                  key={m.day}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                    reached
                      ? 'bg-amber-950/20 border-amber-500/40 text-white'
                      : 'bg-zinc-950 border-zinc-800 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-xl ${
                        reached ? 'bg-amber-500/20 text-amber-400' : 'bg-zinc-900 text-zinc-600'
                      }`}
                    >
                      <Award className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-white">{m.label}</p>
                      <p className="text-[11px] text-zinc-400 font-mono">{m.reward}</p>
                    </div>
                  </div>

                  <span className="text-xs font-mono font-bold text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20">
                    +{m.xp} XP
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Reflection Journal Area (7 cols) */}
        <div className="lg:col-span-7 p-6 bg-zinc-900/90 border border-zinc-800 rounded-3xl space-y-4">
          <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-violet-400" />
            Focus & Mental Clarity Journal
          </h3>

          {/* New reflection input */}
          <form onSubmit={handleSendReflection} className="flex gap-2">
            <input
              type="text"
              value={reflectionInput}
              onChange={(e) => setReflectionInput(e.target.value)}
              placeholder="How do you feel today without Discord notifications? e.g. Finished German revision with no interruptions..."
              className="flex-1 px-4 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-white placeholder-zinc-500 text-xs sm:text-sm focus:outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              className="px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Log</span>
            </button>
          </form>

          {/* Journal Entries List */}
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {(!state.discordBreak.reflections || state.discordBreak.reflections.length === 0) ? (
              <p className="text-xs text-zinc-500 italic py-4 text-center">No reflections logged yet. Share your thoughts on focus!</p>
            ) : (
              state.discordBreak.reflections.map((ref) => (
                <div
                  key={ref.id}
                  className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono">
                    <span className="text-violet-400 font-bold">Day {ref.dayNumber || 1} Reflection</span>
                    <span>{formatNiceDate(ref.date)}</span>
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed">{ref.text || ref.note || ''}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
