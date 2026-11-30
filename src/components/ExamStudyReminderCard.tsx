import React from 'react';
import { useApp } from '../context/AppContext';
import { formatMinutes, formatTimeDisplay } from '../lib/dateUtils';
import { Bell, BellOff, Clock, Play, Sparkles, TrendingDown } from 'lucide-react';

export const ExamStudyReminderCard: React.FC = () => {
  const {
    state,
    examStudyAnalysis,
    startStudyForSubject,
    triggerExamStudyReminderNow,
    snoozeExamStudyReminder,
    updateSettings,
  } = useApp();

  const notifSettings = state.settings.notifications;
  const isEnabled = notifSettings?.examStudyRemindersEnabled !== false;
  const reminderTime = notifSettings?.examStudyReminderTime || '16:00';
  const isSnoozed =
    typeof notifSettings?.examStudySnoozedUntil === 'number' &&
    Date.now() < notifSettings.examStudySnoozedUntil;

  const { nextExam, examWindows, rankedSubjects, topPrioritySubject } = examStudyAnalysis;
  const topSubjects = rankedSubjects.slice(0, 4);

  const toggleAutoReminders = () => {
    updateSettings({
      notifications: {
        ...notifSettings,
        examStudyRemindersEnabled: !isEnabled,
        examStudySnoozedUntil: undefined,
      },
    });
  };

  return (
    <div className="p-5 bg-zinc-900/90 border border-zinc-800 rounded-3xl space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Bell className="w-4 h-4 text-rose-400" />
            Exam Study Priority Alerts
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            {nextExam
              ? `${nextExam.label} in ${nextExam.daysUntil}d — sorted by largest study gap`
              : 'Subjects ranked by study time gap'}
          </p>
        </div>

        <button
          type="button"
          onClick={toggleAutoReminders}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors flex items-center gap-1.5 shrink-0 ${
            isEnabled
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
              : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
          }`}
        >
          {isEnabled ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
          {isEnabled ? 'Auto-Alerts On' : 'Alerts Paused'}
        </button>
      </div>

      {/* Stored Exam Windows Strip */}
      <div className="grid grid-cols-2 gap-2">
        {examWindows.slice(0, 2).map((win) => (
          <div
            key={win.id}
            className={`px-3 py-2 rounded-xl border bg-zinc-950/90 ${
              win.isMidterm ? 'border-rose-500/30' : 'border-violet-500/30'
            }`}
          >
            <p
              className={`text-[10px] font-bold uppercase tracking-wider font-mono truncate ${
                win.isMidterm ? 'text-rose-400' : 'text-violet-400'
              }`}
            >
              {win.shortLabel}
            </p>
            <p className="text-xs font-black text-white font-mono tabular-nums mt-0.5">
              {win.daysUntil}d left
            </p>
          </div>
        ))}
      </div>

      {/* Top Priority Recommendation Banner */}
      {topPrioritySubject && (
        <div className="p-3.5 rounded-2xl bg-linear-to-r from-rose-950/35 via-zinc-950 to-zinc-950 border border-rose-500/30 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-300 font-mono">
              <TrendingDown className="w-3 h-3" />
              #1 Priority Study Gap
            </div>
            <p className="text-sm font-extrabold text-white truncate mt-0.5">
              {topPrioritySubject.subject.name}
            </p>
            <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
              {topPrioritySubject.gapMinutes > 0
                ? `${formatMinutes(topPrioritySubject.gapMinutes)} behind target`
                : `${formatMinutes(topPrioritySubject.loggedMinutes)} logged`}
              {' · '}~{topPrioritySubject.dailyPaceNeededMinutes}m/day
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              startStudyForSubject(
                topPrioritySubject.subject.id,
                topPrioritySubject.recommendedSessionMinutes,
                true
              )
            }
            className="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-md shadow-rose-600/20 transition-all hover:scale-[1.02]"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            Start {topPrioritySubject.recommendedSessionMinutes}m
          </button>
        </div>
      )}

      {/* Ranked Subject Gap List */}
      <div className="space-y-2">
        {topSubjects.map((item) => (
          <div
            key={item.subject.id}
            className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800/90 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <span className="text-[11px] font-mono font-bold text-zinc-500 w-4 shrink-0">
                #{item.priorityRank}
              </span>
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: item.subject.color }}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">
                    {item.subject.name}
                  </span>
                  <span className="text-[11px] font-mono text-rose-300 font-bold shrink-0">
                    -{formatMinutes(item.gapMinutes)} gap
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex-1 h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${item.completionPercent}%`,
                        backgroundColor: item.subject.color,
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                    {formatMinutes(item.loggedMinutes)}/{formatMinutes(item.targetMinutes)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                startStudyForSubject(
                  item.subject.id,
                  item.recommendedSessionMinutes,
                  false
                )
              }
              className="px-2.5 py-1 text-[11px] font-bold bg-zinc-900 hover:bg-indigo-600 text-zinc-300 hover:text-white border border-zinc-800 hover:border-indigo-500 rounded-lg transition-colors shrink-0"
            >
              Study
            </button>
          </div>
        ))}
      </div>

      {/* Footer Alert Controls */}
      <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
          <Clock className="w-3.5 h-3.5 text-zinc-500" />
          {isSnoozed ? (
            <span className="text-amber-400">Snoozed temporarily</span>
          ) : (
            <span>Daily alert: {formatTimeDisplay(reminderTime)}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => snoozeExamStudyReminder(60)}
            className="px-2.5 py-1 text-[11px] font-semibold bg-zinc-950 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 rounded-lg transition-colors"
          >
            Snooze 1h
          </button>
          <button
            type="button"
            onClick={triggerExamStudyReminderNow}
            className="px-2.5 py-1 text-[11px] font-bold bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 rounded-lg transition-colors flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3" />
            Remind Now
          </button>
        </div>
      </div>
    </div>
  );
};
