import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { MicroHabitCategory } from '../types';
import { addDays, formatNiceDate, getTodayString } from '../lib/dateUtils';
import { Check, Flame, Link2, Plus, Sparkles, Trash2 } from 'lucide-react';

const CATEGORY_OPTIONS: MicroHabitCategory[] = ['Focus', 'Study', 'Health', 'Mindset', 'Personal'];

function calculateHabitStreak(completedDates: string[], todayStr: string): number {
  const dateSet = new Set(completedDates || []);
  let cursor = dateSet.has(todayStr) ? todayStr : addDays(todayStr, -1);
  let streak = 0;
  while (dateSet.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export const MicroHabitsCard: React.FC = () => {
  const {
    state,
    todayTasks,
    addMicroHabit,
    updateMicroHabit,
    deleteMicroHabit,
    toggleMicroHabit,
  } = useApp();

  const today = getTodayString();
  const habits = state.microHabits || [];

  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newCategory, setNewCategory] = useState<MicroHabitCategory>('Focus');
  const [newAutoSyncTask, setNewAutoSyncTask] = useState(false);

  const last7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  }, [today]);

  const completedHabitsToday = useMemo(() => {
    return habits.filter((h) => (h.completedDates || []).includes(today)).length;
  }, [habits, today]);

  const completedTasksToday = useMemo(() => {
    const todayDone = new Set<string>();
    for (const t of todayTasks) {
      if (t.completed || t.completedDates?.includes(today)) {
        todayDone.add(t.id);
      }
    }
    for (const t of state.tasks) {
      if (t.completedDates?.includes(today)) {
        todayDone.add(t.id);
      }
    }
    return todayDone.size;
  }, [todayTasks, state.tasks, today]);

  // Combined momentum score for today so users immediately see the counter tick up on every task or habit completed
  const todayMomentumActions = completedHabitsToday + completedTasksToday;
  const habitCompletionPct =
    habits.length > 0 ? Math.round((completedHabitsToday / habits.length) * 100) : 0;

  // Compute consecutive days streak across habits OR completed tasks
  const combinedHabitTaskStreak = useMemo(() => {
    const activeDates = new Set<string>();
    for (const h of habits) {
      for (const d of h.completedDates || []) {
        activeDates.add(d);
      }
    }
    for (const t of state.tasks) {
      for (const d of t.completedDates || []) {
        activeDates.add(d);
      }
      if (t.completed && t.dueDate) {
        activeDates.add(t.dueDate);
      }
    }
    let cursor = activeDates.has(today) ? today : addDays(today, -1);
    let count = 0;
    while (activeDates.has(cursor)) {
      count += 1;
      cursor = addDays(cursor, -1);
    }
    return Math.max(count, state.streakCount);
  }, [habits, state.tasks, state.streakCount, today]);

  const handleCreateHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTitle.trim();
    if (!cleaned) return;
    addMicroHabit({
      title: cleaned,
      targetLabel: newTarget.trim() || undefined,
      category: newCategory,
      autoCompleteOnTask: newAutoSyncTask,
    });
    setNewTitle('');
    setNewTarget('');
    setNewAutoSyncTask(false);
    setIsAdding(false);
  };

  return (
    <div className="p-6 bg-zinc-900 border border-zinc-800 rounded-3xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Daily Micro-Habits
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Small daily wins synced with your task streak
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAdding((prev) => !prev)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAdding ? 'Close' : 'Add Habit'}</span>
        </button>
      </div>

      {/* Live Streak & Task Momentum Counter */}
      <div className="p-3.5 bg-zinc-950 border border-zinc-800 rounded-2xl space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 shrink-0">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-black text-white font-mono tabular-nums">
                {combinedHabitTaskStreak} Day Streak
              </p>
              <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {completedHabitsToday}/{habits.length} habits · {completedTasksToday} tasks today
              </p>
            </div>
          </div>

          <div className="text-right font-mono tabular-nums shrink-0">
            <p className="text-sm font-black text-emerald-400">
              {todayMomentumActions}
            </p>
            <p className="text-[10px] text-zinc-500 uppercase tracking-wider">
              Done Today
            </p>
          </div>
        </div>

        <div className="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${habitCompletionPct}%` }}
          />
        </div>
      </div>

      {/* Add Micro-Habit Inline Form */}
      {isAdding && (
        <form
          onSubmit={handleCreateHabit}
          className="p-4 bg-zinc-950 border border-zinc-800 rounded-2xl space-y-3"
        >
          <div className="space-y-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="New micro-habit (e.g. Read 5 pages, 10 pushups)..."
              className="w-full px-3.5 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                placeholder="Target (e.g. 2 mins)"
                className="px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as MicroHabitCategory)}
                className="px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-emerald-500"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={newAutoSyncTask}
              onChange={(e) => setNewAutoSyncTask(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900 text-emerald-500 focus:ring-emerald-500"
            />
            <span>Auto-complete when a daily task is finished</span>
          </label>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-zinc-400 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Save Habit
            </button>
          </div>
        </form>
      )}

      {/* Micro-Habits List */}
      {habits.length === 0 ? (
        <div className="py-6 px-4 text-center border border-dashed border-zinc-800 rounded-2xl bg-zinc-950/60 space-y-2.5">
          <p className="text-xs font-semibold text-zinc-300">No daily micro-habits set yet</p>
          <p className="text-[11px] text-zinc-500">
            Add tiny 1–5 minute habits you want to stack every day.
          </p>
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Add First Micro-Habit
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {habits.map((habit) => {
            const isDoneToday = (habit.completedDates || []).includes(today);
            const habitStreak = calculateHabitStreak(habit.completedDates || [], today);

            return (
              <div
                key={habit.id}
                className={`group p-3.5 rounded-2xl border transition-colors ${
                  isDoneToday
                    ? 'bg-zinc-950/50 border-emerald-500/30'
                    : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleMicroHabit(habit.id, today)}
                      aria-label={`Toggle ${habit.title}`}
                      className={`mt-0.5 w-5 h-5 rounded-lg border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                        isDoneToday
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'border-zinc-700 hover:border-emerald-500 bg-zinc-900'
                      }`}
                    >
                      {isDoneToday && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-xs sm:text-sm font-semibold truncate ${
                          isDoneToday ? 'line-through text-zinc-400' : 'text-zinc-100'
                        }`}
                      >
                        {habit.title}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5 flex-wrap">
                        <span className={habitStreak > 0 ? 'text-orange-400 font-bold' : 'text-zinc-500'}>
                          {habitStreak}d streak
                        </span>
                        {habit.targetLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{habit.targetLabel}</span>
                          </>
                        )}
                        {habit.category && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{habit.category}</span>
                          </>
                        )}
                        {habit.autoCompleteOnTask && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-indigo-300">Task-linked</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 7-day chain + Task-link toggle + Delete */}
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="hidden sm:flex items-center gap-1" title="Last 7 days">
                      {last7Days.map((d) => {
                        const done = (habit.completedDates || []).includes(d);
                        const isTodayCell = d === today;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => toggleMicroHabit(habit.id, d)}
                            title={`${formatNiceDate(d)}: ${done ? 'Completed' : 'Not completed'}`}
                            className={`w-2.5 h-2.5 rounded-[3px] transition-transform hover:scale-125 cursor-pointer ${
                              done
                                ? 'bg-emerald-500'
                                : isTodayCell
                                ? 'bg-zinc-700 ring-1 ring-amber-400/60'
                                : 'bg-zinc-800'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateMicroHabit(habit.id, {
                          autoCompleteOnTask: !habit.autoCompleteOnTask,
                        })
                      }
                      title={
                        habit.autoCompleteOnTask
                          ? 'Linked to task completions (click to unlink)'
                          : 'Link habit to auto-complete when a task is finished'
                      }
                      className={`p-1 rounded-lg transition-colors cursor-pointer ${
                        habit.autoCompleteOnTask
                          ? 'text-indigo-400 bg-indigo-500/10'
                          : 'text-zinc-600 hover:text-zinc-300 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteMicroHabit(habit.id)}
                      title="Delete micro-habit"
                      className="p-1 text-zinc-600 hover:text-rose-400 rounded-lg transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
