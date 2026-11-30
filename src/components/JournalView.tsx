import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { JournalEntry, JournalMood } from '../types';
import { formatMinutes, formatNiceDate, getDayOfWeekName, getTodayString } from '../lib/dateUtils';
import {
  BookOpen,
  Calendar,
  Check,
  ListChecks,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

const JOURNAL_DRAFT_STORAGE_KEY = 'tyler_journal_draft_v1';

const MOOD_OPTIONS: { id: JournalMood; label: string; toneClass: string }[] = [
  { id: 'great', label: 'Great', toneClass: 'text-emerald-400 border-emerald-500/50 bg-emerald-500/15' },
  { id: 'good', label: 'Good', toneClass: 'text-indigo-300 border-indigo-500/50 bg-indigo-500/15' },
  { id: 'okay', label: 'Okay', toneClass: 'text-amber-300 border-amber-500/50 bg-amber-500/15' },
  { id: 'rough', label: 'Rough', toneClass: 'text-rose-300 border-rose-500/50 bg-rose-500/15' },
  { id: 'tired', label: 'Tired', toneClass: 'text-zinc-300 border-zinc-600 bg-zinc-800/80' },
];

const MOOD_LABEL_MAP: Record<JournalMood, string> = {
  great: 'Great day',
  good: 'Good day',
  okay: 'Okay day',
  rough: 'Rough day',
  tired: 'Tired',
};

interface DraftState {
  date: string;
  title: string;
  content: string;
  mood: JournalMood;
  highlights: string[];
}

export const JournalView: React.FC = () => {
  const { state, addJournalEntry, updateJournalEntry, deleteJournalEntry } = useApp();
  const today = getTodayString();
  const entries = state.journalEntries || [];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(JOURNAL_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DraftState;
        return parsed.date || getTodayString();
      }
    } catch {}
    return getTodayString();
  });
  const [title, setTitle] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(JOURNAL_DRAFT_STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as DraftState).title || '';
    } catch {}
    return '';
  });
  const [content, setContent] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(JOURNAL_DRAFT_STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as DraftState).content || '';
    } catch {}
    return '';
  });
  const [mood, setMood] = useState<JournalMood>(() => {
    try {
      const raw = localStorage.getItem(JOURNAL_DRAFT_STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as DraftState).mood || 'good';
    } catch {}
    return 'good';
  });
  const [highlights, setHighlights] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(JOURNAL_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DraftState;
        return Array.isArray(parsed.highlights) ? parsed.highlights : [];
      }
    } catch {}
    return [];
  });

  const [highlightInput, setHighlightInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<'all' | JournalMood>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  // Persist unsaved new-entry draft automatically on computer
  useEffect(() => {
    if (editingId) return;
    try {
      const draft: DraftState = { date, title, content, mood, highlights };
      localStorage.setItem(JOURNAL_DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {}
  }, [editingId, date, title, content, mood, highlights]);

  const sortedEntries = useMemo(() => {
    return [...entries].sort(
      (a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || 0) - (a.updatedAt || 0)
    );
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedEntries.filter((entry) => {
      if (moodFilter !== 'all' && entry.mood !== moodFilter) return false;
      if (!q) return true;
      const inTitle = (entry.title || '').toLowerCase().includes(q);
      const inContent = (entry.content || '').toLowerCase().includes(q);
      const inHighlights = (entry.highlights || []).some((h) => h.toLowerCase().includes(q));
      const inDate = (entry.date || '').includes(q);
      return inTitle || inContent || inHighlights || inDate;
    });
  }, [sortedEntries, searchQuery, moodFilter]);

  const wordCount = useMemo(() => {
    const trimmed = content.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [content]);

  const todayEntryCount = useMemo(
    () => entries.filter((e) => e.date === today).length,
    [entries, today]
  );

  const resetToNewEntry = () => {
    setEditingId(null);
    setDate(today);
    setTitle('');
    setContent('');
    setMood('good');
    setHighlights([]);
    setHighlightInput('');
    setFormNotice(null);
    try {
      localStorage.removeItem(JOURNAL_DRAFT_STORAGE_KEY);
    } catch {}
  };

  const handleSelectEntry = (entry: JournalEntry) => {
    setEditingId(entry.id);
    setDate(entry.date || today);
    setTitle(entry.title || '');
    setContent(entry.content || '');
    setMood(entry.mood || 'good');
    setHighlights(entry.highlights || []);
    setFormNotice(null);
    setConfirmDeleteId(null);
  };

  const handleAddHighlight = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = highlightInput.trim();
    if (!cleaned) return;
    setHighlights((prev) => [...prev, cleaned]);
    setHighlightInput('');
  };

  const handleRemoveHighlight = (index: number) => {
    setHighlights((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handlePullDayActivity = () => {
    const completedForDay = state.tasks
      .filter((t) => {
        if (t.completedDates && t.completedDates.includes(date)) return true;
        return t.completed && t.dueDate === date;
      })
      .map((t) => `Finished task: ${t.title}`);

    const studyForDay = state.studySessions
      .filter((s) => s.date === date)
      .map((s) => {
        const subName =
          s.subjectId === 'sub_general'
            ? 'General Study'
            : state.subjects.find((sub) => sub.id === s.subjectId)?.name || 'Study';
        return `Studied ${subName} (${formatMinutes(s.durationMinutes)})`;
      });

    const combined = [...completedForDay, ...studyForDay];
    if (combined.length === 0) {
      setFormNotice(`No completed tasks or study sessions logged on ${formatNiceDate(date)} yet.`);
      return;
    }

    setHighlights((prev) => {
      const existingSet = new Set(prev.map((item) => item.toLowerCase()));
      const additions = combined.filter((item) => !existingSet.has(item.toLowerCase()));
      return [...prev, ...additions];
    });
    setFormNotice(`Added activity from ${formatNiceDate(date)} to "Stuff I Did".`);
  };

  const handleInsertPrompt = (heading: string) => {
    setContent((prev) => {
      const prefix = prev.trim().length > 0 ? `${prev.trimEnd()}\n\n` : '';
      return `${prefix}${heading}\n`;
    });
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && highlights.length === 0 && !title.trim()) {
      setFormNotice('Write a few words or add something you did before saving.');
      return;
    }

    const finalTitle =
      title.trim() || `${getDayOfWeekName(date)} Journal · ${formatNiceDate(date)}`;

    if (editingId) {
      updateJournalEntry(editingId, {
        date,
        title: finalTitle,
        content: content.trim(),
        mood,
        highlights,
      });
      setFormNotice('Entry updated and autosaved.');
    } else {
      const created = addJournalEntry({
        date,
        title: finalTitle,
        content: content.trim(),
        mood,
        highlights,
      });
      try {
        localStorage.removeItem(JOURNAL_DRAFT_STORAGE_KEY);
      } catch {}
      setEditingId(created.id);
      setTitle(created.title);
      setFormNotice('Saved to your journal.');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 lg:px-8 py-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-zinc-900 border border-zinc-800 rounded-3xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-indigo-400 shrink-0" />
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Daily Journal
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400">
            Write about how your day went, track stuff you did, and keep a free space for thoughts.
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right hidden sm:block font-mono tabular-nums">
            <p className="text-sm font-bold text-white">{entries.length} entries</p>
            <p className="text-xs text-zinc-500">{todayEntryCount} written today</p>
          </div>
          <button
            type="button"
            onClick={resetToNewEntry}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Entry</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Past Entries & Search */}
        <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Saved Entries
            </h3>
            <span className="text-xs font-mono text-zinc-400 tabular-nums">
              {filteredEntries.length} shown
            </span>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search entries or stuff you did..."
              className="w-full pl-10 pr-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Mood Filter Bar */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMoodFilter('all')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                moodFilter === 'all'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              All
            </button>
            {MOOD_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMoodFilter(m.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  moodFilter === m.id
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Entries List */}
          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {filteredEntries.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-3 border border-dashed border-zinc-800 rounded-2xl bg-zinc-950/60">
                <p className="text-sm font-semibold text-zinc-300">
                  {entries.length === 0 ? 'No journal entries yet' : 'No matching entries'}
                </p>
                <p className="text-xs text-zinc-500">
                  {entries.length === 0
                    ? 'Write about how your day went or list stuff you got done on the right.'
                    : 'Try clearing your search filter to see all saved days.'}
                </p>
                {entries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setMoodFilter('all');
                    }}
                    className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isSelected = editingId === entry.id;
                const highlightCount = entry.highlights?.length || 0;
                const isConfirmingDelete = confirmDeleteId === entry.id;

                return (
                  <div
                    key={entry.id}
                    className={`p-4 rounded-2xl border transition-colors ${
                      isSelected
                        ? 'bg-zinc-950 border-indigo-500/70'
                        : 'bg-zinc-950/70 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectEntry(entry)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-mono tabular-nums flex-wrap">
                          <span>{formatNiceDate(entry.date, true)}</span>
                          {entry.mood && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-indigo-300">{MOOD_LABEL_MAP[entry.mood]}</span>
                            </>
                          )}
                          {highlightCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{highlightCount} things done</span>
                            </>
                          )}
                        </div>
                        <p className="text-sm font-bold text-white truncate mt-1">
                          {entry.title || 'Untitled Entry'}
                        </p>
                        {entry.content ? (
                          <p className="text-xs text-zinc-400 line-clamp-2 mt-1 leading-relaxed">
                            {entry.content}
                          </p>
                        ) : highlightCount > 0 ? (
                          <p className="text-xs text-zinc-500 truncate mt-1">
                            {entry.highlights?.[0]}
                          </p>
                        ) : null}
                      </button>

                      <div className="shrink-0 flex items-center gap-1">
                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteJournalEntry(entry.id);
                                if (editingId === entry.id) resetToNewEntry();
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-900 transition-colors cursor-pointer"
                            title="Delete entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Writing Studio */}
        <form
          onSubmit={handleSaveEntry}
          className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-2">
              <PenLine className="w-4 h-4 text-indigo-400" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                {editingId ? 'Editing Journal Entry' : 'Write About Your Day'}
              </h3>
            </div>
            <div className="text-xs font-mono text-zinc-400 tabular-nums">
              {editingId ? 'Saved entry' : 'Draft autosaves locally'}
            </div>
          </div>

          {/* Date + Title Row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4 space-y-1.5">
              <label className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                <span>Date</span>
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs sm:text-sm font-mono text-white focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            <div className="sm:col-span-8 space-y-1.5">
              <label className="text-xs font-semibold text-zinc-400 block">
                Title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Solid study day & finished math..."
                className="w-full px-3.5 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* How My Day Went Selector */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-zinc-400 block">
              How did your day go?
            </span>
            <div className="flex flex-wrap gap-2">
              {MOOD_OPTIONS.map((option) => {
                const isActive = mood === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMood(option.id)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? option.toneClass
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stuff I Did Today */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                <ListChecks className="w-4 h-4 text-emerald-400" />
                <span>Stuff I did ({highlights.length})</span>
              </span>

              <button
                type="button"
                onClick={handlePullDayActivity}
                className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-indigo-300 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Pull Tasks & Study From {formatNiceDate(date)}</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={highlightInput}
                onChange={(e) => setHighlightInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddHighlight();
                  }
                }}
                placeholder="Add something you did (e.g. Studied German, played basketball)..."
                className="flex-1 px-3.5 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => handleAddHighlight()}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Add
              </button>
            </div>

            {highlights.length > 0 && (
              <ul className="space-y-1.5">
                {highlights.map((item, idx) => (
                  <li
                    key={`${idx}-${item}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs sm:text-sm text-zinc-200"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{item}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveHighlight(idx)}
                      className="p-1 text-zinc-500 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                      title="Remove item"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Freeform Writing Area */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-zinc-300">
                Write anything you want
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleInsertPrompt('How my day went:')}
                  className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-medium text-zinc-300 cursor-pointer"
                >
                  + How my day went
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertPrompt('What I learned or noticed:')}
                  className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-medium text-zinc-300 cursor-pointer"
                >
                  + What I noticed
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertPrompt('Plan for tomorrow:')}
                  className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-medium text-zinc-300 cursor-pointer"
                >
                  + Tomorrow
                </button>
              </div>
            </div>

            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={10}
              placeholder="Write about how your day went, random thoughts, wins, frustrations, or anything else on your mind..."
              className="w-full px-4 py-3 bg-zinc-950 border border-zinc-800 rounded-2xl text-sm text-zinc-100 placeholder-zinc-500 leading-relaxed focus:outline-none focus:border-indigo-500 resize-y min-h-[240px]"
            />

            <div className="flex items-center justify-between text-xs text-zinc-500 font-mono tabular-nums">
              <span>{wordCount} words · {content.length} chars</span>
              <span>{getDayOfWeekName(date)} · {formatNiceDate(date, true)}</span>
            </div>
          </div>

          {formNotice && (
            <p className="text-xs text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 rounded-xl px-3.5 py-2">
              {formNotice}
            </p>
          )}

          {/* Save & Reset Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={resetToNewEntry}
              className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 transition-colors cursor-pointer"
            >
              {editingId ? 'Cancel Edit / New Entry' : 'Clear'}
            </button>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{editingId ? 'Save Changes' : 'Save Entry'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
