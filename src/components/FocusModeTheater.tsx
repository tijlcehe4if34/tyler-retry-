import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext';
import { sound } from '../lib/sound';
import { DynamicIcon } from './DynamicIcon';
import { SpotifyPlayer } from './SpotifyPlayer';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Minimize2,
  Sparkles,
  Volume2,
  VolumeX,
  Radio,
  BookOpen,
  ChevronDown,
  CloudRain,
  Waves,
  Feather,
  Music,
  ArrowRight,
  Layers,
  Star,
} from 'lucide-react';
import { formatSecondsToHMS, formatStopwatchHMS, formatMinutes } from '../lib/dateUtils';
import { Subject } from '../types';

const GENERAL_SUBJECT: Subject = {
  id: 'sub_general',
  name: 'Any / General',
  code: 'OPEN',
  color: '#10b981',
  icon: 'Clock',
};

export const FocusModeTheater: React.FC = () => {
  const {
    state,
    isFocusMode,
    toggleFocusMode,
    studyTimer,
    startStudyTimer,
    pauseStudyTimer,
    resetStudyTimer,
    setStudyTimerDuration,
    setStudySubjectId,
    setStudySessionNotes,
    setCustomMinutesInput,
    finishStudySessionEarly,
    skipToNextBlock,
    setCurrentBlockIndex,
    setSessionMode,
    toggleStarSubject,
    applySplitPreset,
  } = useApp();

  const [isSubjectDropdownOpen, setIsSubjectDropdownOpen] = useState(false);
  const [ambientType, setAmbientType] = useState<'off' | 'brown' | 'rain' | 'binaural'>('off');
  const [ambientVolume, setAmbientVolume] = useState<number>(0.2);
  const [isAmbientMenuOpen, setIsAmbientMenuOpen] = useState(false);
  const [isSpotifyDockOpen, setIsSpotifyDockOpen] = useState(false);
  const [customTimeInput, setCustomTimeInput] = useState<string>(
    String(studyTimer.customMinutesInput || 45)
  );

  useEffect(() => {
    if (studyTimer.customMinutesInput) {
      setCustomTimeInput(String(studyTimer.customMinutesInput));
    }
  }, [studyTimer.customMinutesInput]);

  const parseCustomMinutes = (raw: string): number | null => {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return null;
    // Support "1:30" (hours:minutes)
    const colonMatch = trimmed.match(/^(\d{1,2}):(\d{1,2})$/);
    if (colonMatch) {
      const h = parseInt(colonMatch[1], 10);
      const m = parseInt(colonMatch[2], 10);
      const total = h * 60 + m;
      return total >= 1 ? Math.min(1440, total) : null;
    }
    // Support "1h 30m", "2h", "45m"
    const hmMatch = trimmed.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m?)?$/);
    if (hmMatch && (hmMatch[1] || hmMatch[2])) {
      if (trimmed.includes('h')) {
        const h = parseInt(hmMatch[1] || '0', 10);
        const m = parseInt(hmMatch[2] || '0', 10);
        const total = h * 60 + m;
        return total >= 1 ? Math.min(1440, total) : null;
      }
    }
    const numeric = parseInt(trimmed, 10);
    if (isNaN(numeric) || numeric < 1) return null;
    return Math.min(1440, numeric);
  };

  const handleApplyCustomTime = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = parseCustomMinutes(customTimeInput);
    if (!mins) return;
    sound.playClick();
    setCustomMinutesInput(mins);
    setStudyTimerDuration(mins, true);
    setCustomTimeInput(String(mins));
  };

  const allSelectableSubjects: Subject[] = [GENERAL_SUBJECT, ...state.subjects];

  const selectedSubject =
    studyTimer.selectedSubjectId === 'sub_general'
      ? GENERAL_SUBJECT
      : state.subjects.find((s) => s.id === studyTimer.selectedSubjectId) ||
        state.subjects[0] ||
        GENERAL_SUBJECT;

  // Keyboard shortcut listeners within theater
  useEffect(() => {
    if (!isFocusMode) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      const isInput =
        activeElement instanceof HTMLInputElement ||
        activeElement instanceof HTMLTextAreaElement;

      if (e.code === 'Space' && !isInput) {
        e.preventDefault();
        if (studyTimer.isActive) {
          pauseStudyTimer();
        } else {
          startStudyTimer();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFocusMode, studyTimer.isActive, startStudyTimer, pauseStudyTimer]);

  // Ambient sound handler
  const handleToggleAmbient = (type: 'off' | 'brown' | 'rain' | 'binaural') => {
    sound.playClick();
    if (type === 'off' || ambientType === type) {
      setAmbientType('off');
      sound.stopAmbientSound();
    } else {
      setAmbientType(type);
      sound.startAmbientSound(type, ambientVolume);
    }
  };

  const handleVolumeChange = (vol: number) => {
    setAmbientVolume(vol);
    sound.setAmbientVolume(vol);
  };

  const isSplitMode = studyTimer.sessionMode === 'split';
  const isStopwatchMode = studyTimer.sessionMode === 'stopwatch';
  const stopwatchElapsed = studyTimer.stopwatchElapsedSeconds || 0;

  // Format Time (Stopwatch HH:MM:SS or Countdown HH:MM:SS / MM:SS)
  const timeFormatted = isStopwatchMode
    ? formatStopwatchHMS(stopwatchElapsed)
    : studyTimer.secondsRemaining >= 3600
    ? formatSecondsToHMS(studyTimer.secondsRemaining)
    : `${String(Math.floor(studyTimer.secondsRemaining / 60)).padStart(2, '0')}:${String(
        studyTimer.secondsRemaining % 60
      ).padStart(2, '0')}`;

  // Active block info if in split session mode
  const blocks = studyTimer.blocks || [];

  // Progress calculations
  const progressPercent = isStopwatchMode
    ? Math.round(((stopwatchElapsed % 60) / 60) * 100)
    : studyTimer.initialDurationSeconds > 0
    ? Math.round(
        ((studyTimer.initialDurationSeconds - studyTimer.secondsRemaining) /
          studyTimer.initialDurationSeconds) *
          100
      )
    : 0;

  const xpPer25 = state.settings.xpRules.xpPer25MinStudy || 10;
  const estimatedXp = isStopwatchMode
    ? stopwatchElapsed >= 5
      ? Math.max(5, Math.round((Math.max(1, Math.round(stopwatchElapsed / 60)) / 25) * xpPer25))
      : 0
    : Math.max(
        5,
        Math.round((studyTimer.initialDurationSeconds / (25 * 60)) * xpPer25)
      );

  if (!isFocusMode) return null;

  return (
    <AnimatePresence>
      <motion.div
        key="focus-theater"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="fixed inset-0 z-50 bg-black/95 backdrop-blur-3xl flex flex-col justify-between p-4 sm:p-8 md:p-10 text-white select-none overflow-y-auto"
      >
        {/* Dynamic Atmospheric Breathing Glow */}
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[35rem] h-[35rem] sm:w-[48rem] sm:h-[48rem] rounded-full blur-[140px] opacity-20 transition-all duration-1000 animate-pulse"
          style={{ backgroundColor: selectedSubject.color || '#6366f1' }}
        />

        {/* TOP BAR: Subject Switcher, Status & Exit Button */}
        <div className="relative z-20 flex items-center justify-between gap-4 max-w-6xl w-full mx-auto">
          {/* Left: Active Subject Selector Pill */}
          <div className="relative">
            <button
              onClick={() => {
                sound.playClick();
                setIsSubjectDropdownOpen(!isSubjectDropdownOpen);
              }}
              className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-800 hover:border-zinc-700 transition-all shadow-lg active:scale-95"
            >
              <div
                className="w-3.5 h-3.5 rounded-full"
                style={{ backgroundColor: selectedSubject.color }}
              />
              <DynamicIcon
                name={selectedSubject.icon || 'BookOpen'}
                className="w-4 h-4 text-zinc-300"
              />
              <span className="text-xs sm:text-sm font-bold text-white tracking-wide">
                {selectedSubject.name}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
            </button>

            {/* Subject Dropdown Menu */}
            {isSubjectDropdownOpen && (
              <div className="absolute top-full mt-2 left-0 w-72 bg-zinc-900 border border-zinc-800 rounded-2xl p-2 shadow-2xl z-50 space-y-1 animate-in fade-in zoom-in-95 duration-150">
                <p className="text-[10px] uppercase font-bold text-zinc-500 px-3 py-1 tracking-wider">
                  Select Subject (★ Star Favorites)
                </p>
                {allSelectableSubjects.map((sub) => {
                  const isStarred = (studyTimer.starredSubjectIds || []).includes(sub.id);
                  return (
                    <div
                      key={sub.id}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-xl transition-all ${
                        sub.id === selectedSubject.id
                          ? 'bg-zinc-800 text-white'
                          : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setStudySubjectId(sub.id);
                          setIsSubjectDropdownOpen(false);
                        }}
                        className="flex items-center gap-2.5 px-1 py-1 text-xs font-bold text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color }}
                        />
                        <span className="truncate">{sub.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStarSubject(sub.id)}
                        className={`p-1 rounded-lg transition-colors cursor-pointer ${
                          isStarred ? 'text-amber-400' : 'text-zinc-600 hover:text-amber-300'
                        }`}
                        title={isStarred ? 'Unstar' : 'Star quick timer'}
                      >
                        <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Center: Live Lock-In Tag */}
          <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-900/60 border border-zinc-800/80 text-zinc-400 text-xs font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            <span className="text-zinc-300 font-semibold tracking-wider">
              {studyTimer.isActive ? 'DEEP FOCUS SESSION ACTIVE' : 'FOCUS MODE READY'}
            </span>
          </div>

          {/* Right: Spotify Music, Ambient Sound & Exit Button */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Spotify Playlist Toggle */}
            <button
              onClick={() => {
                sound.playClick();
                setIsSpotifyDockOpen(!isSpotifyDockOpen);
              }}
              className={`p-2.5 sm:px-3 sm:py-2.5 rounded-2xl border transition-all flex items-center gap-1.5 cursor-pointer ${
                isSpotifyDockOpen
                  ? 'bg-[#1DB954]/20 border-[#1DB954] text-[#1DB954] shadow-md shadow-[#1DB954]/30'
                  : 'bg-zinc-900/90 border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800'
              }`}
              title="Tyler's Study Music (Spotify)"
            >
              <Music className="w-4 h-4 text-[#1DB954]" />
              <span className="text-xs font-bold font-mono hidden sm:inline">SPOTIFY</span>
            </button>

            {/* Ambient Sound Menu */}
            <div className="relative">
              <button
                onClick={() => {
                  sound.playClick();
                  setIsAmbientMenuOpen(!isAmbientMenuOpen);
                }}
                className={`p-2.5 rounded-2xl border transition-all flex items-center gap-1.5 ${
                  ambientType !== 'off'
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 shadow-md shadow-emerald-950/40'
                    : 'bg-zinc-900/90 border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800'
                }`}
                title="Ambient Sound Generator"
              >
                {ambientType !== 'off' ? (
                  <Volume2 className="w-4 h-4 text-emerald-400 animate-pulse" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                <span className="text-xs font-bold hidden sm:inline uppercase">
                  {ambientType === 'off' ? 'Ambient' : ambientType}
                </span>
              </button>

              {/* Ambient Audio Dropdown */}
              {isAmbientMenuOpen && (
                <div className="absolute top-full mt-2 right-0 w-60 bg-zinc-900 border border-zinc-800 rounded-2xl p-3 shadow-2xl z-50 space-y-3 animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] uppercase font-bold text-zinc-400 tracking-wider">
                      Zen Focus Sounds
                    </p>
                    {ambientType !== 'off' && (
                      <button
                        onClick={() => handleToggleAmbient('off')}
                        className="text-[10px] text-rose-400 hover:underline font-bold"
                      >
                        Turn Off
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handleToggleAmbient('brown')}
                      className={`p-2 rounded-xl text-[11px] font-bold flex flex-col items-center gap-1 border transition-all ${
                        ambientType === 'brown'
                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Waves className="w-4 h-4" />
                      <span>Brown</span>
                    </button>
                    <button
                      onClick={() => handleToggleAmbient('rain')}
                      className={`p-2 rounded-xl text-[11px] font-bold flex flex-col items-center gap-1 border transition-all ${
                        ambientType === 'rain'
                          ? 'bg-blue-500/20 border-blue-500/40 text-blue-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <CloudRain className="w-4 h-4" />
                      <span>Rain</span>
                    </button>
                    <button
                      onClick={() => handleToggleAmbient('binaural')}
                      className={`p-2 rounded-xl text-[11px] font-bold flex flex-col items-center gap-1 border transition-all ${
                        ambientType === 'binaural'
                          ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Feather className="w-4 h-4" />
                      <span>Binaural</span>
                    </button>
                  </div>

                  {ambientType !== 'off' && (
                    <div className="space-y-1 pt-1 border-t border-zinc-800">
                      <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
                        <span>Volume</span>
                        <span>{Math.round(ambientVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.05"
                        max="0.8"
                        step="0.05"
                        value={ambientVolume}
                        onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                        className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* EXIT FOCUS MODE BUTTON (Prominent, High tactile feel) */}
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => toggleFocusMode(false)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 hover:border-zinc-500 text-white text-xs sm:text-sm font-bold tracking-wider uppercase transition-all shadow-xl active:bg-zinc-700 cursor-pointer"
              title="Exit Focus Mode (Esc)"
            >
              <Minimize2 className="w-4 h-4 text-amber-400" />
              <span>Exit Focus</span>
              <span className="hidden sm:inline-block text-[10px] px-1.5 py-0.5 rounded-md bg-zinc-800 text-zinc-400 font-mono">
                ESC
              </span>
            </motion.button>
          </div>
        </div>

        {/* Floating Spotify Dock when opened in Focus Theater */}
        {isSpotifyDockOpen && (
          <div className="relative z-30 max-w-md w-full mx-auto my-2">
            <SpotifyPlayer
              variant="focus-dock"
              isOpen={isSpotifyDockOpen}
              onClose={() => setIsSpotifyDockOpen(false)}
            />
          </div>
        )}

        {/* CENTERPIECE FOCUS COCKPIT */}
        <div className="relative z-20 flex flex-col items-center justify-center my-auto py-4 sm:py-6 max-w-xl w-full mx-auto text-center space-y-5 sm:space-y-6">
          {/* Split Session Marathon Indicator (When in Split Mode) */}
          {isSplitMode && (
            <div className="w-full max-w-md bg-zinc-900/90 border border-zinc-800 p-3 rounded-2xl space-y-2 shadow-xl backdrop-blur-md">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Block {studyTimer.currentBlockIndex + 1} of {blocks.length}</span>
                </span>
                <span className="font-mono text-zinc-400 text-[11px]">
                  Total Left: <strong className="text-emerald-400">{formatSecondsToHMS(studyTimer.totalSessionSecondsRemaining)}</strong>
                </span>
              </div>

              {/* Mini Block Progress Bar */}
              <div className="flex items-center gap-1.5">
                {blocks.map((b, idx) => {
                  const sub = state.subjects.find((s) => s.id === b.subjectId);
                  const isCurrent = idx === studyTimer.currentBlockIndex;
                  const isPast = idx < studyTimer.currentBlockIndex;

                  return (
                    <button
                      key={b.id || idx}
                      onClick={() => setCurrentBlockIndex(idx)}
                      className={`flex-1 py-1 px-1.5 rounded-lg text-[10px] font-mono font-bold truncate transition-all cursor-pointer border ${
                        isCurrent
                          ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                          : isPast
                          ? 'bg-zinc-800/60 text-zinc-500 border-zinc-800 line-through'
                          : 'bg-zinc-950/60 text-zinc-400 border-zinc-800/80 hover:text-white'
                      }`}
                      title={`${sub?.name || 'Subject'}: ${formatMinutes(b.durationMinutes)}`}
                    >
                      {sub?.name?.split(' ')[0] || `B${idx + 1}`} ({formatMinutes(b.durationMinutes)})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Circular Countdown Gauge */}
          <div className="relative w-72 h-72 sm:w-80 sm:h-80 md:w-96 md:h-96 flex flex-col items-center justify-center">
            {/* SVG Ring */}
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="44"
                className="stroke-zinc-900/80"
                strokeWidth="4.5"
                fill="transparent"
              />
              <circle
                cx="50"
                cy="50"
                r="44"
                stroke={selectedSubject.color || '#6366f1'}
                strokeWidth="4.5"
                strokeDasharray={276.46}
                strokeDashoffset={276.46 - (276.46 * progressPercent) / 100}
                strokeLinecap="round"
                fill="transparent"
                className="transition-all duration-1000 ease-linear drop-shadow-[0_0_15px_rgba(99,102,241,0.4)]"
              />
            </svg>

            {/* Monospace Countdown / Stopwatch Digits */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <motion.span
                key={timeFormatted}
                initial={{ opacity: 0.9, y: -2 }}
                animate={{ opacity: 1, y: 0 }}
                className={`${
                  isStopwatchMode ? 'text-4xl sm:text-6xl md:text-7xl' : 'text-5xl sm:text-7xl md:text-8xl'
                } font-black font-mono tabular-nums tracking-tighter text-white drop-shadow-[0_0_35px_rgba(255,255,255,0.2)]`}
              >
                {timeFormatted}
              </motion.span>
              <span className="text-xs sm:text-sm font-bold uppercase tracking-widest text-zinc-400 mt-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                {isStopwatchMode
                  ? stopwatchElapsed >= 5
                    ? `Stopwatch Elapsed · +${estimatedXp} XP`
                    : 'Open Stopwatch · Counts Up'
                  : `${progressPercent}% Completed · +${estimatedXp} XP`}
              </span>
            </div>
          </div>

          {/* MAIN TACTILE CONTROLS */}
          <div className="flex items-center justify-center gap-3 sm:gap-5 flex-wrap">
            {/* Reset Button */}
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onClick={resetStudyTimer}
              className="p-3.5 sm:p-4 rounded-3xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition-all shadow-xl cursor-pointer"
              title="Reset Timer"
            >
              <RotateCcw className="w-5 h-5 sm:w-6 sm:h-6" />
            </motion.button>

            {/* Play / Pause Giant Action Button */}
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                if (studyTimer.isActive) {
                  pauseStudyTimer();
                } else {
                  startStudyTimer();
                }
              }}
              className="px-8 sm:px-10 py-4 sm:py-5 rounded-3xl font-black text-base sm:text-lg tracking-wider uppercase flex items-center gap-3 transition-all shadow-2xl cursor-pointer"
              style={{
                backgroundColor: studyTimer.isActive ? '#e11d48' : selectedSubject.color || '#4f46e5',
                boxShadow: `0 0 35px ${
                  studyTimer.isActive ? 'rgba(225, 29, 72, 0.4)' : `${selectedSubject.color}66`
                }`,
              }}
            >
              {studyTimer.isActive ? (
                <>
                  <Pause className="w-6 h-6 sm:w-7 sm:h-7 fill-white" />
                  <span>PAUSE</span>
                </>
              ) : (
                <>
                  <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-white ml-0.5" />
                  <span>START FOCUS</span>
                </>
              )}
            </motion.button>

            {/* Next Block Skip Button (Split Mode) */}
            {isSplitMode && studyTimer.isActive && (
              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={skipToNextBlock}
                className="px-4 py-3.5 sm:py-4 rounded-3xl bg-indigo-950/70 hover:bg-indigo-900/90 border border-indigo-500/50 text-indigo-300 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-all shadow-xl cursor-pointer"
                title="Claim Block XP & Advance to Next Subject"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            )}

            {/* Finish Early Button */}
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onClick={finishStudySessionEarly}
              className="p-3.5 sm:p-4 rounded-3xl bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-400 transition-all shadow-xl cursor-pointer"
              title="Finish Early & Claim XP"
            >
              <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
            </motion.button>
          </div>

          {/* Quick Presets or Mode switcher */}
          {isStopwatchMode ? (
            <div className="flex items-center justify-center gap-2 flex-wrap pt-2">
              <button
                onClick={() => setSessionMode('single')}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition-colors cursor-pointer"
              >
                Switch to Countdown
              </button>
              <button
                onClick={() => setSessionMode('split')}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-600/50 transition-colors cursor-pointer"
              >
                Switch to Split Marathon
              </button>
            </div>
          ) : !isSplitMode ? (
            <div className="flex items-center justify-center gap-2 flex-wrap pt-2">
              {[15, 25, 45, 60, 90].map((mins) => {
                const isCurrentPreset =
                  !studyTimer.isCustomMode && studyTimer.presetMinutes === mins;
                return (
                  <button
                    key={mins}
                    onClick={() => {
                      sound.playClick();
                      setStudyTimerDuration(mins, false);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer ${
                      isCurrentPreset
                        ? 'bg-zinc-100 text-zinc-950 shadow-md font-extrabold'
                        : 'bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800/80'
                    }`}
                  >
                    {mins}m
                  </button>
                );
              })}

              {/* Custom Time Input */}
              <form
                onSubmit={handleApplyCustomTime}
                className={`flex items-center gap-1 p-1 rounded-xl border transition-all ${
                  studyTimer.isCustomMode
                    ? 'bg-zinc-900 border-indigo-400 shadow-md'
                    : 'bg-zinc-900/80 border-zinc-800/80'
                }`}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Custom focus minutes"
                  value={customTimeInput}
                  onChange={(e) => setCustomTimeInput(e.target.value)}
                  placeholder="min"
                  title="Enter minutes (e.g. 35) or hours:minutes (e.g. 1:30)"
                  className="w-16 px-2 py-1 rounded-lg bg-zinc-950 text-xs font-mono font-bold text-center text-white placeholder-zinc-500 focus:outline-hidden"
                />
                <button
                  type="submit"
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    studyTimer.isCustomMode
                      ? 'bg-indigo-600 text-white'
                      : 'text-zinc-300 hover:text-white hover:bg-zinc-800'
                  }`}
                >
                  {studyTimer.isCustomMode ? `Set (${studyTimer.presetMinutes}m)` : 'Custom'}
                </button>
              </form>

              <button
                onClick={() => setSessionMode('stopwatch')}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600/25 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/40 transition-colors cursor-pointer"
              >
                Open Stopwatch
              </button>

              <button
                onClick={() => setSessionMode('split')}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-600/50 transition-colors cursor-pointer"
              >
                Split Marathon
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 flex-wrap pt-2">
              <button
                onClick={() => applySplitPreset('tyler_6h')}
                className="px-3 py-1 rounded-xl text-[11px] font-bold bg-zinc-900 hover:bg-zinc-800 text-indigo-300 border border-indigo-500/30"
              >
                6h Split (3h Design + 2h Math)
              </button>
              <button
                onClick={() => setSessionMode('stopwatch')}
                className="px-3 py-1 rounded-xl text-[11px] font-bold bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-500/30"
              >
                Open Stopwatch
              </button>
              <button
                onClick={() => setSessionMode('single')}
                className="px-3 py-1 rounded-xl text-[11px] font-bold bg-zinc-900 hover:bg-zinc-800 text-zinc-400 border border-zinc-800"
              >
                Back to Single Timer
              </button>
            </div>
          )}
        </div>

        {/* BOTTOM DOCK: Notes Scratchpad & Shortcut Indicators */}
        <div className="relative z-20 max-w-2xl w-full mx-auto space-y-3">
          {/* Focused Notes Input */}
          <div className="relative">
            <input
              type="text"
              value={studyTimer.sessionNotes}
              onChange={(e) => setStudySessionNotes(e.target.value)}
              placeholder="Jot down quick session thoughts or formula notes (e.g. Chapter 4 HL Past Paper #3)..."
              className="w-full bg-zinc-900/80 border border-zinc-800 focus:border-zinc-600 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-hidden transition-all shadow-lg"
            />
          </div>

          {/* Keyboard Helpers Bar */}
          <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono px-2">
            <div className="flex items-center gap-3">
              <span>
                <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded text-zinc-400">
                  SPACE
                </kbd>{' '}
                {studyTimer.isActive ? 'Pause' : 'Start'}
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 rounded text-zinc-400">
                  ESC
                </kbd>{' '}
                Exit Focus
              </span>
            </div>
            <span className="text-zinc-400">IB Diploma G11 Lock-In Session</span>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
