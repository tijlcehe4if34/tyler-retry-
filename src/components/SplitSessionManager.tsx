import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatMinutes, formatSecondsToHMS } from '../lib/dateUtils';
import { sound } from '../lib/sound';
import { DynamicIcon } from './DynamicIcon';
import {
  Timer,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Zap,
  CheckCircle2,
  Clock,
  Layers,
  ArrowRight,
  RotateCcw,
  Play,
  Pause,
  Sliders,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const SplitSessionManager: React.FC = () => {
  const {
    state,
    studyTimer,
    setSessionMode,
    addStudyBlock,
    updateStudyBlock,
    removeStudyBlock,
    setCurrentBlockIndex,
    skipToNextBlock,
    setAutoAdvanceBlocks,
    applySplitPreset,
    startStudyTimer,
    pauseStudyTimer,
    resetStudyTimer,
  } = useApp();

  const [isCustomTotalOpen, setIsCustomTotalOpen] = useState(false);
  const [customHoursInput, setCustomHoursInput] = useState<number>(6);

  const blocks = studyTimer.blocks || [];
  const activeIndex = studyTimer.currentBlockIndex || 0;
  const activeBlock = blocks[activeIndex] || blocks[0];
  const activeSubject = state.subjects.find((s) => s.id === activeBlock?.subjectId);

  // Total session duration in minutes
  const totalMinutes = blocks.reduce((acc, b) => acc + (b.durationMinutes || 0), 0);
  const totalSeconds = totalMinutes * 60;

  // Calculate XP estimation
  const xpPer25 = state.settings?.xpRules?.xpPer25MinStudy || 10;
  const totalEstimatedXp = Math.max(10, Math.round((totalMinutes / 25) * xpPer25));

  const handleApplyEvenSplit = () => {
    sound.playClick();
    const hours = Math.max(1, Math.min(12, Number(customHoursInput) || 6));
    applySplitPreset('even_split', hours);
    setIsCustomTotalOpen(false);
  };

  return (
    <div className="bg-zinc-900/90 border border-zinc-800/90 rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-6 shadow-xl">
      {/* Header with Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                Session Mode: Multi-Block Split Marathon
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase tracking-wider">
                Pro
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Customize long sessions (e.g. 6 Hours) split into tailored subject blocks with auto-advancement.
            </p>
          </div>
        </div>

        {/* Mode Toggle Buttons */}
        <div className="flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-2xl self-start md:self-auto">
          <button
            onClick={() => setSessionMode('single')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              studyTimer.sessionMode === 'single'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Single Focus
          </button>
          <button
            onClick={() => setSessionMode('split')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              studyTimer.sessionMode === 'split'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Split Session ({formatMinutes(totalMinutes)})</span>
          </button>
        </div>
      </div>

      {studyTimer.sessionMode === 'split' && (
        <div className="space-y-6">
          {/* Quick Preset Buttons */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Quick Marathon Templates</span>
              </span>
              <span className="text-[11px] font-mono text-zinc-500">
                +{totalEstimatedXp} Total XP Expected
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Tyler's 6h Marathon (User Explicit Request) */}
              <button
                onClick={() => applySplitPreset('tyler_6h')}
                className="group relative p-3 rounded-2xl bg-indigo-950/40 hover:bg-indigo-900/50 border border-indigo-500/40 hover:border-indigo-400 text-left transition-all shadow-md cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-black text-indigo-300 group-hover:text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>6h Marathon Split</span>
                  </span>
                  <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                    6h 00m
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-tight">
                  <strong className="text-purple-300">3h Design</strong> + <strong className="text-indigo-300">2h Math AI</strong> + <strong className="text-blue-300">1h English</strong>
                </p>
              </button>

              {/* 4h Focus Split */}
              <button
                onClick={() => applySplitPreset('marathon_4h')}
                className="group relative p-3 rounded-2xl bg-zinc-950 hover:bg-zinc-800/80 border border-zinc-800 hover:border-zinc-700 text-left transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-zinc-200 group-hover:text-white">
                    4h Duo Split
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                    4h 00m
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-tight">
                  2h Design Technology + 2h Mathematics AI
                </p>
              </button>

              {/* 3h Power Split */}
              <button
                onClick={() => applySplitPreset('power_3h')}
                className="group relative p-3 rounded-2xl bg-zinc-950 hover:bg-zinc-800/80 border border-zinc-800 hover:border-zinc-700 text-left transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-zinc-200 group-hover:text-white">
                    3h Deep Focus
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                    3h 00m
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-tight">
                  1.5h Math AI + 1.5h German B
                </p>
              </button>

              {/* Custom Total Even Split */}
              <button
                onClick={() => setIsCustomTotalOpen(!isCustomTotalOpen)}
                className="group relative p-3 rounded-2xl bg-zinc-950 hover:bg-zinc-800/80 border border-zinc-800 hover:border-indigo-500/50 text-left transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-zinc-200 group-hover:text-white flex items-center gap-1">
                    <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Custom Total Hours</span>
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
                    Calculate
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-tight">
                  Set any duration (e.g. 5h, 8h) & split evenly
                </p>
              </button>
            </div>

            {/* Expandable Custom Hours Stepper */}
            {isCustomTotalOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-3 bg-zinc-950 border border-indigo-500/30 rounded-2xl flex items-center gap-3 flex-wrap"
              >
                <span className="text-xs text-zinc-300 font-bold">Total Target Hours:</span>
                <input
                  type="number"
                  min="1"
                  max="14"
                  value={customHoursInput}
                  onChange={(e) => setCustomHoursInput(Number(e.target.value) || 6)}
                  className="w-16 px-2.5 py-1.5 bg-zinc-900 border border-zinc-700 rounded-xl text-xs font-mono text-center text-white focus:outline-hidden focus:border-indigo-500"
                />
                <button
                  onClick={handleApplyEvenSplit}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-colors cursor-pointer"
                >
                  Generate {customHoursInput}h Split
                </button>
                <button
                  onClick={() => setIsCustomTotalOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </motion.div>
            )}
          </div>

          {/* Visual Marathon Proportional Bar */}
          <div className="p-4 bg-zinc-950/70 border border-zinc-800 rounded-2xl space-y-3">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-zinc-300">
                  Total Session: <span className="text-white font-black">{formatMinutes(totalMinutes)}</span>
                </span>
                <span className="text-zinc-600">•</span>
                <span className="text-zinc-400 font-medium">
                  {blocks.length} {blocks.length === 1 ? 'Block' : 'Blocks'}
                </span>
              </div>

              {studyTimer.isActive && (
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span className="text-zinc-400">Total Remaining:</span>
                  <span className="text-emerald-400 font-bold">
                    {formatSecondsToHMS(studyTimer.totalSessionSecondsRemaining)}
                  </span>
                </div>
              )}
            </div>

            {/* Proportional Color-Coded Bar */}
            <div className="w-full h-3.5 bg-zinc-900 rounded-full overflow-hidden flex gap-1 p-0.5 border border-zinc-800">
              {blocks.map((block, idx) => {
                const sub = state.subjects.find((s) => s.id === block.subjectId);
                const color = sub?.color || '#6366f1';
                const percent = totalMinutes > 0 ? (block.durationMinutes / totalMinutes) * 100 : 0;
                const isCurrent = idx === activeIndex && studyTimer.isActive;

                return (
                  <div
                    key={block.id || idx}
                    style={{
                      width: `${Math.max(4, percent)}%`,
                      backgroundColor: color,
                    }}
                    className={`h-full rounded-full transition-all duration-300 relative group ${
                      isCurrent ? 'ring-2 ring-white animate-pulse' : 'opacity-85 hover:opacity-100'
                    }`}
                    title={`${sub?.name || 'Subject'}: ${formatMinutes(block.durationMinutes)} (${Math.round(percent)}%)`}
                  />
                );
              })}
            </div>

            {/* Legend / Timeline Markers */}
            <div className="flex items-center gap-3 flex-wrap pt-1">
              {blocks.map((block, idx) => {
                const sub = state.subjects.find((s) => s.id === block.subjectId);
                const isCurrent = idx === activeIndex;
                const isCompleted = idx < activeIndex;

                return (
                  <button
                    key={block.id || idx}
                    onClick={() => setCurrentBlockIndex(idx)}
                    className={`flex items-center gap-2 px-2.5 py-1 rounded-xl text-xs transition-all cursor-pointer border ${
                      isCurrent
                        ? 'bg-zinc-800 border-zinc-600 text-white font-bold shadow-sm'
                        : isCompleted
                        ? 'bg-zinc-900/50 border-zinc-800/80 text-zinc-400 hover:text-zinc-300 line-through opacity-70'
                        : 'bg-zinc-900/30 border-zinc-800/50 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: sub?.color || '#6366f1' }}
                    />
                    <span>
                      #{idx + 1} {sub?.name || 'Subject'}: {formatMinutes(block.durationMinutes)}
                    </span>
                    {isCompleted && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                    {isCurrent && studyTimer.isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Block Live Banner (When Active or Ready) */}
          <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-zinc-950 border border-zinc-800/80 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4 w-full md:w-auto">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg"
                style={{ backgroundColor: activeSubject?.color || '#6366f1' }}
              >
                <DynamicIcon name={activeSubject?.icon || 'BookOpen'} className="w-6 h-6" />
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-indigo-400 font-mono">
                    ACTIVE BLOCK {activeIndex + 1} OF {blocks.length}
                  </span>
                  {studyTimer.isActive && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold font-mono">
                      LIVE
                    </span>
                  )}
                </div>
                <h4 className="text-base sm:text-lg font-black text-white">
                  {activeSubject?.name || 'Study Block'}
                </h4>
                {activeBlock?.notes && (
                  <p className="text-xs text-zinc-400 italic max-w-md truncate">
                    "{activeBlock.notes}"
                  </p>
                )}
              </div>
            </div>

            {/* Big Countdown & Next Block Skip */}
            <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
              <div className="text-right">
                <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-white">
                  {formatSecondsToHMS(studyTimer.secondsRemaining)}
                </div>
                <div className="text-[10px] uppercase font-bold text-zinc-500 font-mono">
                  Block Remaining
                </div>
              </div>

              {/* Main Play / Pause */}
              <button
                onClick={() => {
                  if (studyTimer.isActive) {
                    pauseStudyTimer();
                  } else {
                    startStudyTimer();
                  }
                }}
                className={`px-5 py-3 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer ${
                  studyTimer.isActive
                    ? 'bg-amber-500 text-zinc-950 shadow-amber-500/20'
                    : 'bg-indigo-600 text-white shadow-indigo-600/30 hover:bg-indigo-500'
                }`}
              >
                {studyTimer.isActive ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start Block</span>
                  </>
                )}
              </button>

              {/* Skip / Finish Block Early */}
              {studyTimer.isActive && (
                <button
                  onClick={skipToNextBlock}
                  className="px-3.5 py-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Claim block XP and advance to next block immediately"
                >
                  <span>Next Block</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                onClick={resetStudyTimer}
                className="p-3 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Reset session to start"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Configurable Blocks List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                <span>Configure Study Blocks</span>
                <span className="text-[11px] font-normal text-zinc-500">
                  (Drag or edit subject and minutes)
                </span>
              </h4>

              {/* Auto-Advance Toggle */}
              <label className="flex items-center gap-2 text-xs text-zinc-300 font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={studyTimer.autoAdvanceBlocks ?? true}
                  onChange={(e) => setAutoAdvanceBlocks(e.target.checked)}
                  className="w-4 h-4 rounded-sm bg-zinc-800 border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Auto-advance to next block</span>
              </label>
            </div>

            <div className="space-y-2.5">
              {blocks.map((block, index) => {
                const sub = state.subjects.find((s) => s.id === block.subjectId);
                const isCurrent = index === activeIndex;
                const hours = Math.floor(block.durationMinutes / 60);
                const minutes = block.durationMinutes % 60;

                return (
                  <div
                    key={block.id}
                    className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                      isCurrent
                        ? 'bg-zinc-900 border-indigo-500/60 shadow-lg shadow-indigo-950/20'
                        : 'bg-zinc-950/70 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Left: Index badge + Subject dropdown */}
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                            isCurrent
                              ? 'bg-indigo-600 text-white shadow-md'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {index + 1}
                        </span>

                        <div className="flex items-center gap-2">
                          <select
                            value={block.subjectId}
                            onChange={(e) => updateStudyBlock(block.id, { subjectId: e.target.value })}
                            className="px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded-xl text-xs font-bold text-white focus:outline-hidden focus:border-indigo-500 cursor-pointer"
                          >
                            {state.subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.code || s.level})
                              </option>
                            ))}
                          </select>

                          {sub && (
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: sub.color }}
                              title={sub.name}
                            />
                          )}
                        </div>
                      </div>

                      {/* Right: Duration Steppers & Quick Chips */}
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-between sm:justify-end">
                        {/* Hours & Minutes inputs */}
                        <div className="flex items-center gap-1.5 bg-zinc-900 px-2.5 py-1 rounded-xl border border-zinc-800">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              max="10"
                              value={hours}
                              onChange={(e) => {
                                const newH = Math.max(0, parseInt(e.target.value) || 0);
                                const newTotal = newH * 60 + minutes;
                                updateStudyBlock(block.id, { durationMinutes: Math.max(5, newTotal) });
                              }}
                              className="w-9 px-1 py-0.5 bg-zinc-950 rounded-lg text-xs font-mono text-center text-white focus:outline-hidden focus:border-indigo-500 font-bold"
                            />
                            <span className="text-[10px] font-bold text-zinc-500 font-mono">h</span>
                          </div>

                          <span className="text-zinc-600">:</span>

                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              max="59"
                              step="5"
                              value={minutes}
                              onChange={(e) => {
                                const newM = Math.max(0, Math.min(59, parseInt(e.target.value) || 0));
                                const newTotal = hours * 60 + newM;
                                updateStudyBlock(block.id, { durationMinutes: Math.max(5, newTotal) });
                              }}
                              className="w-9 px-1 py-0.5 bg-zinc-950 rounded-lg text-xs font-mono text-center text-white focus:outline-hidden focus:border-indigo-500 font-bold"
                            />
                            <span className="text-[10px] font-bold text-zinc-500 font-mono">m</span>
                          </div>
                        </div>

                        {/* Quick Presets for this block */}
                        <div className="hidden lg:flex items-center gap-1">
                          {[
                            { label: '1h', mins: 60 },
                            { label: '1.5h', mins: 90 },
                            { label: '2h', mins: 120 },
                            { label: '3h', mins: 180 },
                          ].map((chip) => (
                            <button
                              key={chip.mins}
                              onClick={() => updateStudyBlock(block.id, { durationMinutes: chip.mins })}
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                                block.durationMinutes === chip.mins
                                  ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40'
                                  : 'bg-zinc-900 text-zinc-500 hover:text-zinc-300'
                              }`}
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>

                        {/* Block delete button */}
                        {blocks.length > 1 && (
                          <button
                            onClick={() => removeStudyBlock(block.id)}
                            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-950/40 text-zinc-500 hover:text-rose-400 border border-transparent hover:border-rose-500/30 transition-colors cursor-pointer"
                            title="Remove this block"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Block Topic / Notes input */}
                    <div className="mt-2.5 pt-2 border-t border-zinc-900 flex items-center gap-2">
                      <input
                        type="text"
                        value={block.notes || ''}
                        onChange={(e) => updateStudyBlock(block.id, { notes: e.target.value })}
                        placeholder={`Specific topics for Block #${index + 1}: e.g., CAD design prototyping, Calculus exercises...`}
                        className="w-full px-3 py-1 bg-zinc-900/60 border border-zinc-800/80 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-hidden focus:border-indigo-500/60"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add Subject Block Button */}
            <button
              onClick={() => addStudyBlock()}
              className="w-full py-3 rounded-2xl border-2 border-dashed border-zinc-800 hover:border-indigo-500/50 hover:bg-indigo-950/20 text-zinc-400 hover:text-indigo-300 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Another Study Block</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
