import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  formatMinutes,
  formatStopwatchHMS,
  getDayOfYear,
  getDaysInYear,
  getTodayString,
  parseISODate,
} from '../lib/dateUtils';
import { sound } from '../lib/sound';
import { SubjectModal } from './modals/SubjectModal';
import { SpotifyPlayer } from './SpotifyPlayer';
import {
  Timer,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  BookOpen,
  Plus,
  BarChart2,
  Clock,
  Flame,
  Edit2,
  Zap,
  X,
  Calendar,
  Star,
  Check,
  ShieldAlert,
} from 'lucide-react';
import { DynamicIcon } from './DynamicIcon';
import { Subject } from '../types';
import { SplitSessionManager } from './SplitSessionManager';

const GENERAL_SUBJECT: Subject = {
  id: 'sub_general',
  name: 'Any / General',
  code: 'OPEN',
  color: '#10b981',
  icon: 'Clock',
};

export const StudyTimerView: React.FC = () => {
  const {
    state,
    studyTimer,
    startStudyTimer,
    pauseStudyTimer,
    resetStudyTimer,
    setStudyTimerDuration,
    setStudySubjectId,
    setStudySessionNotes,
    setCustomMinutesInput,
    finishStudySessionEarly,
    toggleFocusMode,
    addStudySession,
    setSessionMode,
    toggleStarSubject,
    applySplitPreset,
    breakStreak,
    maintainStreak,
  } = useApp();

  const [confirmingBreak, setConfirmingBreak] = useState(false);

  const [customInput, setCustomInput] = useState<number>(studyTimer.customMinutesInput || 45);

  // Offline study logging without timer
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualSubjectId, setManualSubjectId] = useState<string>(
    state.subjects[0]?.id || 'sub_design'
  );
  const [manualMinutes, setManualMinutes] = useState<number>(45);
  const [manualDate, setManualDate] = useState<string>(getTodayString());
  const [manualNotes, setManualNotes] = useState<string>('');

  // Subject management modal
  const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);

  const allSelectableSubjects: Subject[] = [GENERAL_SUBJECT, ...state.subjects];

  const selectedSubject =
    studyTimer.selectedSubjectId === 'sub_general'
      ? GENERAL_SUBJECT
      : state.subjects.find((s) => s.id === studyTimer.selectedSubjectId) ||
        state.subjects[0] ||
        GENERAL_SUBJECT;

  const starredSubjects = allSelectableSubjects.filter((s) =>
    (studyTimer.starredSubjectIds || []).includes(s.id)
  );

  // Set preset timer
  const handleSelectPreset = (mins: number) => {
    sound.playClick();
    setStudyTimerDuration(mins, false);
  };

  const handleApplyCustom = () => {
    const mins = Math.max(1, Math.min(1440, Number(customInput) || 25));
    sound.playClick();
    setCustomMinutesInput(mins);
    setStudyTimerDuration(mins, true);
  };

  // Format MM:SS
  const displayMinutes = Math.floor(studyTimer.secondsRemaining / 60);
  const displaySeconds = studyTimer.secondsRemaining % 60;
  const timeFormatted = `${String(displayMinutes).padStart(2, '0')}:${String(
    displaySeconds
  ).padStart(2, '0')}`;

  // Progress percentage
  const progressPercent =
    studyTimer.initialDurationSeconds > 0
      ? Math.round(
          ((studyTimer.initialDurationSeconds - studyTimer.secondsRemaining) /
            studyTimer.initialDurationSeconds) *
            100
        )
      : 0;

  const today = getTodayString();
  const currentYear = parseISODate(today).getFullYear();
  const dayOfYear = getDayOfYear(today);
  const daysInYear = getDaysInYear(currentYear);

  const todayMinutes = state.studySessions
    .filter((s) => s.date === today)
    .reduce((acc, s) => acc + s.durationMinutes, 0);

  // Past 7 days (weekly)
  const nowMs = Date.now();
  const weeklyMinutes = state.studySessions
    .filter((s) => nowMs - s.timestamp <= 7 * 86400000)
    .reduce((acc, s) => acc + s.durationMinutes, 0);

  const totalAllTimeMinutes = state.studySessions.reduce(
    (acc, s) => acc + s.durationMinutes,
    0
  );

  // Subject breakdown
  const subjectTimeMap: Record<string, number> = {};
  state.studySessions.forEach((s) => {
    subjectTimeMap[s.subjectId] =
      (subjectTimeMap[s.subjectId] || 0) + s.durationMinutes;
  });

  const xpPer25 = state.settings.xpRules.xpPer25MinStudy || 10;
  const estimatedXp = Math.max(
    5,
    Math.round((studyTimer.initialDurationSeconds / (25 * 60)) * xpPer25)
  );
  const stopwatchElapsedSeconds = studyTimer.stopwatchElapsedSeconds || 0;
  const stopwatchFormatted = formatStopwatchHMS(stopwatchElapsedSeconds);
  const stopwatchMinutesToSave = Math.max(1, Math.round(stopwatchElapsedSeconds / 60));
  const stopwatchXp =
    stopwatchElapsedSeconds >= 5
      ? Math.max(5, Math.round((stopwatchMinutesToSave / 25) * xpPer25))
      : 0;

  return (
    <div className="space-y-4 sm:space-y-6 max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
      {/* Top Banner & Header with Focus Mode Call-to-Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 bg-zinc-900/90 border border-zinc-800 rounded-2xl sm:rounded-3xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
            <Timer className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
              <span>IB Study Timer & Focus Tracker</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Focused study blocks earn XP and build your academic streak
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Action: Log Study Without Timer */}
          <button
            onClick={() => setIsManualModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md shadow-emerald-950/40 border border-emerald-500/40 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <BookOpen className="w-4 h-4" />
            <span>Log Study (No Timer)</span>
          </button>

          {/* Focus Mode Trigger Pill */}
          <button
            onClick={() => toggleFocusMode(true)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer"
          >
            <Zap className="w-4 h-4 fill-zinc-950" />
            <span>Launch Focus Theater</span>
          </button>

          {/* Quick subject add */}
          <button
            onClick={() => {
              setEditingSubject(null);
              setIsSubjectModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-xs font-bold text-zinc-300 hover:text-white transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Subject</span>
          </button>
        </div>
      </div>

      {/* Main Study Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 cols: Timer Display & Controls OR Split Session Manager */}
        <div className="lg:col-span-7 space-y-6">
          {/* Mode Switcher Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 bg-zinc-900/90 border border-zinc-800 rounded-2xl">
            <div className="flex items-center gap-2 px-2">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-400">Mode:</span>
              <span className="text-xs text-white font-bold">
                {studyTimer.sessionMode === 'split'
                  ? 'Multi-Block Marathon Split'
                  : studyTimer.sessionMode === 'stopwatch'
                  ? 'Open Stopwatch (Any Subject)'
                  : 'Single Subject Timer'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => setSessionMode('single')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  studyTimer.sessionMode === 'single'
                    ? 'bg-zinc-800 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Countdown
              </button>
              <button
                onClick={() => setSessionMode('stopwatch')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  studyTimer.sessionMode === 'stopwatch'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-emerald-400 hover:text-white bg-emerald-950/40 border border-emerald-500/30'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Open Stopwatch</span>
              </button>
              <button
                onClick={() => {
                  setSessionMode('split');
                  if (!studyTimer.blocks || studyTimer.blocks.length === 0) {
                    applySplitPreset('tyler_6h');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  studyTimer.sessionMode === 'split'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-indigo-400 hover:text-white bg-indigo-950/40 border border-indigo-500/30'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Split Marathon</span>
              </button>
            </div>
          </div>

          {studyTimer.sessionMode === 'split' ? (
            <SplitSessionManager />
          ) : studyTimer.sessionMode === 'stopwatch' ? (
            <div className="p-6 sm:p-8 bg-zinc-900/90 border border-zinc-800 rounded-3xl flex flex-col items-center justify-center space-y-6 text-center shadow-xl relative overflow-hidden">
              {/* Starred Quick-Start Timers Bar */}
              <div className="w-full p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    Starred Quick-Start Timers
                  </span>
                  <span className="text-[11px] text-zinc-500 font-mono">
                    Click to select & start
                  </span>
                </div>

                {starredSubjects.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Click the star on any subject below to pin it for one-tap start.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {starredSubjects.map((sub) => {
                      const isActiveStar = studyTimer.selectedSubjectId === sub.id && studyTimer.isActive;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setStudySubjectId(sub.id);
                            if (!studyTimer.isActive) {
                              startStudyTimer();
                            }
                          }}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                            isActiveStar
                              ? 'bg-emerald-600 border-emerald-400 text-white'
                              : studyTimer.selectedSubjectId === sub.id
                              ? 'bg-zinc-800 border-amber-400/50 text-white'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                          }`}
                        >
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: sub.color }}
                          />
                          <span>{sub.name}</span>
                          {isActiveStar && (
                            <span className="text-[10px] font-mono tabular-nums text-emerald-100">
                              {stopwatchFormatted}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Subject Selector with Star Toggle */}
              <div className="w-full space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 text-left">
                  Choose Any Subject or Activity (Click ★ to Star)
                </p>
                <div className="w-full flex items-center justify-center gap-2 flex-wrap">
                  {allSelectableSubjects.map((sub) => {
                    const isSelected = sub.id === selectedSubject.id;
                    const isStarred = (studyTimer.starredSubjectIds || []).includes(sub.id);
                    return (
                      <div
                        key={sub.id}
                        className={`flex items-center rounded-xl border transition-all ${
                          isSelected
                            ? 'text-white shadow-md'
                            : 'bg-zinc-950/80 text-zinc-400 hover:text-white border-zinc-800'
                        }`}
                        style={{
                          backgroundColor: isSelected ? sub.color : undefined,
                          borderColor: isSelected ? sub.color : undefined,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setStudySubjectId(sub.id);
                          }}
                          className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          <DynamicIcon
                            name={sub.icon || 'BookOpen'}
                            className="w-3.5 h-3.5"
                          />
                          <span>{sub.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleStarSubject(sub.id);
                          }}
                          title={isStarred ? `Unstar ${sub.name}` : `Star ${sub.name} for quick start`}
                          className={`pr-2.5 pl-1 py-1.5 transition-colors cursor-pointer ${
                            isStarred
                              ? 'text-amber-300 hover:text-amber-200'
                              : isSelected
                              ? 'text-white/70 hover:text-amber-300'
                              : 'text-zinc-500 hover:text-amber-400'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Count-Up Stopwatch Clock */}
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    className="stroke-zinc-800"
                    strokeWidth="5"
                    fill="transparent"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    stroke={selectedSubject?.color || '#10b981'}
                    strokeWidth="5"
                    strokeDasharray={276.46}
                    strokeDashoffset={
                      studyTimer.isActive
                        ? 276.46 - (276.46 * ((stopwatchElapsedSeconds % 60) / 60))
                        : stopwatchElapsedSeconds > 0
                        ? 0
                        : 276.46
                    }
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-300"
                  />
                </svg>

                <div className="absolute flex flex-col items-center justify-center space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 font-mono">
                    {studyTimer.isActive ? 'Tracking Elapsed' : stopwatchElapsedSeconds > 0 ? 'Paused' : 'Open Stopwatch'}
                  </span>
                  <span className="text-4xl sm:text-5xl font-black text-white font-mono tabular-nums tracking-tight">
                    {stopwatchFormatted}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-300 font-mono">
                    {selectedSubject?.name || 'Any / General'}
                  </span>
                  <span className="text-[11px] font-bold text-amber-400 font-mono tabular-nums">
                    {stopwatchElapsedSeconds >= 5
                      ? `+${stopwatchXp} XP (${stopwatchMinutesToSave}m)`
                      : 'Counts up as you study'}
                  </span>
                </div>
              </div>

              {/* Activity / Notes Input */}
              <input
                type="text"
                value={studyTimer.sessionNotes}
                onChange={(e) => setStudySessionNotes(e.target.value)}
                placeholder="What are you working on? e.g. Past paper practice, reading, coding..."
                className="w-full max-w-md px-4 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-hidden focus:border-emerald-500 text-center"
              />

              {/* Stopwatch Control Buttons */}
              <div className="flex items-center justify-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={resetStudyTimer}
                  className="p-3 text-zinc-400 hover:text-white rounded-2xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 transition-colors cursor-pointer"
                  title="Reset Stopwatch"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (studyTimer.isActive) {
                      pauseStudyTimer();
                    } else {
                      startStudyTimer();
                    }
                  }}
                  className={`px-8 py-3.5 rounded-2xl font-black text-sm flex items-center gap-2 shadow-xl transition-all hover:scale-105 active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                    studyTimer.isActive
                      ? 'bg-amber-500 text-zinc-950 shadow-amber-500/30'
                      : 'bg-emerald-600 text-white shadow-emerald-600/30 hover:bg-emerald-500'
                  }`}
                >
                  {studyTimer.isActive ? (
                    <>
                      <Pause className="w-5 h-5 fill-current" />
                      <span>PAUSE TIMER</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5 fill-current" />
                      <span>{stopwatchElapsedSeconds > 0 ? 'RESUME TIMER' : 'START TIMER'}</span>
                    </>
                  )}
                </button>

                {stopwatchElapsedSeconds >= 5 && (
                  <button
                    type="button"
                    onClick={finishStudySessionEarly}
                    className="px-4 py-3.5 text-xs font-bold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 rounded-2xl transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    title="Save elapsed study time and earn XP"
                  >
                    <Check className="w-4 h-4" />
                    <span>Finish & Save ({stopwatchMinutesToSave}m)</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-6 sm:p-8 bg-zinc-900/90 border border-zinc-800 rounded-3xl flex flex-col items-center justify-center space-y-6 text-center shadow-xl relative overflow-hidden">
              {/* Quick Split Teaser Banner */}
              <div
                onClick={() => {
                  setSessionMode('split');
                  applySplitPreset('tyler_6h');
                }}
                className="w-full p-2.5 rounded-2xl bg-indigo-950/40 hover:bg-indigo-900/50 border border-indigo-500/30 text-xs text-indigo-300 flex items-center justify-between cursor-pointer transition-all hover:scale-[1.01]"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="font-bold">Looking to split a 6h session? (3h Design + 2h Math AI)</span>
                </div>
                <span className="font-black text-white hover:underline text-[11px] font-mono">
                  Launch 6h Split →
                </span>
              </div>

              {/* Subject Selector with Star Toggle */}
              <div className="w-full flex items-center justify-center gap-2 flex-wrap">
                {allSelectableSubjects.map((sub) => {
                  const isSelected = sub.id === selectedSubject.id;
                  const isStarred = (studyTimer.starredSubjectIds || []).includes(sub.id);
                  return (
                    <div
                      key={sub.id}
                      className={`flex items-center rounded-xl border transition-all ${
                        isSelected
                          ? 'text-white shadow-md scale-105'
                          : 'bg-zinc-950/80 text-zinc-400 hover:text-white border-zinc-800'
                      }`}
                      style={{
                        backgroundColor: isSelected ? sub.color : undefined,
                        borderColor: isSelected ? sub.color : undefined,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setStudySubjectId(sub.id);
                        }}
                        className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        <DynamicIcon
                          name={sub.icon || 'BookOpen'}
                          className="w-3.5 h-3.5"
                        />
                        <span>{sub.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleStarSubject(sub.id);
                        }}
                        title={isStarred ? `Unstar ${sub.name}` : `Star ${sub.name}`}
                        className={`pr-2.5 pl-1 py-1.5 transition-colors cursor-pointer ${
                          isStarred
                            ? 'text-amber-300'
                            : isSelected
                            ? 'text-white/70 hover:text-amber-300'
                            : 'text-zinc-500 hover:text-amber-400'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Circular Timer Visual */}
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
                {/* Outer Glow & Track */}
                <svg
                  className="w-full h-full transform -rotate-90"
                  viewBox="0 0 100 100"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    className="stroke-zinc-800"
                    strokeWidth="5"
                    fill="transparent"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    stroke={selectedSubject?.color || '#6366f1'}
                    strokeWidth="5"
                    strokeDasharray={276.46}
                    strokeDashoffset={276.46 - (276.46 * progressPercent) / 100}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-300 drop-shadow-md"
                  />
                </svg>

                {/* Time in Center */}
                <div className="absolute flex flex-col items-center justify-center space-y-1">
                  <span className="text-4xl sm:text-5xl font-black text-white font-mono tracking-tight">
                    {timeFormatted}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 font-mono">
                    {selectedSubject?.name || 'Studying'}
                  </span>
                  <span className="text-[11px] font-bold text-amber-400 font-mono">
                    +{estimatedXp} XP upon finish
                  </span>
                </div>
              </div>

              {/* Preset Buttons */}
              <div className="flex items-center gap-2 flex-wrap justify-center">
                {[
                  { mins: 15, label: '15m Quick Drill' },
                  { mins: 25, label: '25m Pomodoro' },
                  { mins: 50, label: '50m Deep Work' },
                  { mins: 90, label: '90m Exam Block' },
                ].map(({ mins, label }) => (
                  <button
                    key={mins}
                    onClick={() => handleSelectPreset(mins)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                      !studyTimer.isCustomMode && studyTimer.presetMinutes === mins
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-md'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}

                <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={customInput}
                    onChange={(e) => setCustomInput(parseInt(e.target.value) || 25)}
                    className="w-14 px-2 py-1 bg-zinc-900 rounded-lg text-xs font-mono text-center text-white focus:outline-hidden"
                  />
                  <button
                    onClick={handleApplyCustom}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                      studyTimer.isCustomMode
                        ? 'bg-indigo-600 text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Custom
                  </button>
                </div>
              </div>

              {/* Session Notes Input */}
              <input
                type="text"
                value={studyTimer.sessionNotes}
                onChange={(e) => setStudySessionNotes(e.target.value)}
                placeholder="Session notes: e.g. German Konjunktiv II drills, Calculus p.84..."
                className="w-full max-w-md px-4 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-hidden focus:border-indigo-500 text-center"
              />

              {/* Timer Control Buttons */}
              <div className="flex items-center gap-3">
                <button
                  onClick={resetStudyTimer}
                  className="p-3 text-zinc-400 hover:text-white rounded-2xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 transition-colors"
                  title="Reset Timer"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>

                <button
                  onClick={() => {
                    if (studyTimer.isActive) {
                      pauseStudyTimer();
                    } else {
                      startStudyTimer();
                    }
                  }}
                  className={`px-8 py-3.5 rounded-2xl font-black text-sm flex items-center gap-2 shadow-xl transition-all hover:scale-105 active:scale-95 cursor-pointer ${
                    studyTimer.isActive
                      ? 'bg-amber-500 text-zinc-950 shadow-amber-500/30'
                      : 'bg-indigo-600 text-white shadow-indigo-600/30 hover:bg-indigo-500'
                  }`}
                >
                  {studyTimer.isActive ? (
                    <>
                      <Pause className="w-5 h-5 fill-current" />
                      <span>PAUSE FOCUS</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5 fill-current" />
                      <span>START SESSION</span>
                    </>
                  )}
                </button>

                {studyTimer.isActive && (
                  <button
                    onClick={finishStudySessionEarly}
                    className="px-4 py-3 text-xs font-bold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-2xl transition-colors cursor-pointer"
                    title="Finish and log time now"
                  >
                    Log Now
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right 5 cols: Study Stats & Subjects */}
        <div className="lg:col-span-5 space-y-6">
          {/* Summary Stats Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 bg-zinc-900/90 border border-zinc-800 rounded-2xl">
              <span className="text-xs font-bold text-zinc-400 uppercase">
                Today
              </span>
              <p className="text-2xl font-black text-white font-mono tabular-nums mt-1">
                {formatMinutes(todayMinutes)}
              </p>
              <span className="text-[10px] text-indigo-400 font-semibold font-mono tabular-nums">
                Goal: {formatMinutes(state.settings.studyGoals.dailyTargetMinutes)}
              </span>
            </div>

            <div className="p-4 bg-zinc-900/90 border border-zinc-800 rounded-2xl">
              <span className="text-xs font-bold text-zinc-400 uppercase">
                This Week
              </span>
              <p className="text-2xl font-black text-white font-mono tabular-nums mt-1">
                {formatMinutes(weeklyMinutes)}
              </p>
              <span className="text-[10px] text-zinc-500 font-mono tabular-nums">
                Total: {formatMinutes(totalAllTimeMinutes)}
              </span>
            </div>
          </div>

          {/* Compact Year Streak & Break Control */}
          <div className="p-4 bg-zinc-900/90 border border-zinc-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <Flame className={`w-4 h-4 ${state.streakCount > 0 ? 'text-orange-500' : 'text-rose-400'}`} />
                <span className="text-xs font-extrabold text-white uppercase tracking-wider font-mono tabular-nums">
                  {state.streakCount} Day Streak
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5">
                Day {dayOfYear} of {daysInYear} · Best: {Math.max(state.streakCount, state.bestStreak || 0)}d
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {state.lastActiveDate !== today && (
                <button
                  type="button"
                  onClick={() => maintainStreak(state.streakCount === 0 ? 'Fresh Start Day 1' : 'Study Lock-In')}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  {state.streakCount === 0 ? 'Start Day 1' : 'Lock In Today'}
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
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Confirm Break
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingBreak(false)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingBreak(true)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-zinc-950 hover:bg-rose-950/60 text-rose-400 border border-zinc-800 hover:border-rose-500/40 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Break Streak</span>
                  </button>
                )
              ) : (
                <span className="text-[11px] font-mono text-rose-400 font-bold">
                  Streak Broken
                </span>
              )}
            </div>
          </div>

          {/* Time Spent by Subject */}
          <div className="p-5 bg-zinc-900/90 border border-zinc-800 rounded-3xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
              <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-indigo-400" />
                Study Time by Subject
              </h3>
            </div>

            <div className="space-y-3">
              {[...state.subjects, ...(subjectTimeMap['sub_general'] ? [GENERAL_SUBJECT] : [])].map((sub) => {
                const subMins = subjectTimeMap[sub.id] || 0;
                const percent =
                  totalAllTimeMinutes > 0
                    ? Math.round((subMins / totalAllTimeMinutes) * 100)
                    : 0;

                return (
                  <div key={sub.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: sub.color }}
                        />
                        <span className="font-semibold text-white">
                          {sub.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-zinc-300 font-bold">
                          {formatMinutes(subMins)}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          ({percent}%)
                        </span>
                        {sub.id !== 'sub_general' && (
                          <button
                            onClick={() => {
                              setEditingSubject(sub);
                              setIsSubjectModalOpen(true);
                            }}
                            className="p-1 text-zinc-600 hover:text-white transition-colors"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${percent}%`,
                          backgroundColor: sub.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tyler's Study Music Playlist */}
          <SpotifyPlayer variant="inline" />

          {/* Recent Study Sessions History Log */}
          <div className="p-5 bg-zinc-900/90 border border-zinc-800 rounded-3xl space-y-3">
            <h3 className="text-xs font-extrabold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              Recent Study Sessions
            </h3>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {state.studySessions.slice(0, 5).map((sess) => {
                const sub =
                  sess.subjectId === 'sub_general'
                    ? GENERAL_SUBJECT
                    : state.subjects.find((s) => s.id === sess.subjectId);
                const isManual = sess.method === 'manual' || !!sess.loggedWithoutTimer;
                return (
                  <div
                    key={sess.id}
                    className="p-2.5 bg-zinc-950 border border-zinc-800 rounded-xl flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: sub?.color || '#6366f1' }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-white truncate">
                            {sub?.name || 'Any / General'}
                          </p>
                          {isManual ? (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-950 text-emerald-300 border border-emerald-800/60 shrink-0">
                              Offline
                            </span>
                          ) : (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-950 text-indigo-300 border border-indigo-800/60 shrink-0">
                              Timer
                            </span>
                          )}
                        </div>
                        {sess.notes && (
                          <p className="text-[10px] text-zinc-400 truncate">
                            {sess.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                      <span className="text-zinc-300 font-bold">
                        {formatMinutes(sess.durationMinutes)}
                      </span>
                      <span className="text-amber-400 text-[10px]">
                        +{sess.xpEarned} XP
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Manual Study Modal */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl space-y-5 text-zinc-100">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Log Study (Without Timer)</h3>
                  <p className="text-xs text-zinc-400">Record independent offline study or homework</p>
                </div>
              </div>
              <button
                onClick={() => setIsManualModalOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualMinutes <= 0) return;
                const xpPer25 = state.settings.xpRules.xpPer25MinStudy || 10;
                const xpEarned = Math.max(5, Math.round((manualMinutes / 25) * xpPer25));
                addStudySession({
                  date: manualDate || getTodayString(),
                  subjectId: manualSubjectId,
                  durationMinutes: manualMinutes,
                  notes: manualNotes.trim() || undefined,
                  xpEarned,
                  method: 'manual',
                  loggedWithoutTimer: true,
                });
                setIsManualModalOpen(false);
                setManualNotes('');
                setManualMinutes(45);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                  IB Subject
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {state.subjects.map((sub) => (
                    <button
                      type="button"
                      key={sub.id}
                      onClick={() => setManualSubjectId(sub.id)}
                      className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all ${
                        manualSubjectId === sub.id
                          ? 'bg-zinc-800 border-indigo-500 text-white'
                          : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: sub.color }} />
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold truncate leading-tight">{sub.name}</p>
                        <p className="text-[10px] text-zinc-500 font-mono">{sub.code || ''} {sub.level ? `(${sub.level})` : ''}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                    Date Studied
                  </label>
                  <input
                    type="date"
                    value={manualDate}
                    max={getTodayString()}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white text-xs font-mono focus:border-indigo-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="600"
                    step="5"
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white text-xs font-mono focus:border-emerald-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <span className="text-[11px] text-zinc-500 mb-1.5 block">Quick Duration Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {[15, 25, 30, 45, 60, 90, 120].map((mins) => (
                    <button
                      type="button"
                      key={mins}
                      onClick={() => setManualMinutes(mins)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-all ${
                        manualMinutes === mins
                          ? 'bg-emerald-600 text-white font-bold'
                          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-750'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Topics Covered / Study Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="e.g., German B oral presentation practice, Math AI calculus problem set..."
                  className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white text-xs placeholder-zinc-600 focus:border-indigo-500 focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg border border-emerald-500/40 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  Confirm & Log Study
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subject Edit/Create Modal */}
      <SubjectModal
        isOpen={isSubjectModalOpen}
        onClose={() => {
          setIsSubjectModalOpen(false);
          setEditingSubject(null);
        }}
        subjectToEdit={editingSubject}
      />
    </div>
  );
};
