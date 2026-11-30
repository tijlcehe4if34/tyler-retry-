import React, { useCallback, useEffect, useState } from 'react';
import { formatNiceDate, getTodayString } from '../lib/dateUtils';
import { Quote, RefreshCw } from 'lucide-react';

type WisdomCategory = 'all' | 'football' | 'wwe' | 'anime';

interface DailyWisdomResponse {
  date: string;
  id: string;
  quote: string;
  author: string;
  category: 'football' | 'wwe' | 'anime';
  sourceLabel: string;
  takeaway: string;
}

const DAILY_WISDOM_CACHE_KEY = 'tyler_daily_wisdom_cache_v1';

const CATEGORY_TABS: { id: WisdomCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'football', label: 'Football' },
  { id: 'wwe', label: 'WWE' },
  { id: 'anime', label: 'Anime' },
];

export const DailyWisdomWidget: React.FC = () => {
  const today = getTodayString();

  const [category, setCategory] = useState<WisdomCategory>('all');
  const [offset, setOffset] = useState<number>(0);
  const [wisdom, setWisdom] = useState<DailyWisdomResponse | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(DAILY_WISDOM_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          date: string;
          category: WisdomCategory;
          offset: number;
          data: DailyWisdomResponse;
        };
        if (parsed.date === today && parsed.category === 'all' && parsed.offset === 0) {
          return parsed.data;
        }
      }
    } catch {}
    return null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(!wisdom);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchDailyWisdom = useCallback(
    async (targetCategory: WisdomCategory, targetOffset: number, skipCache = false) => {
      if (!skipCache && typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem(DAILY_WISDOM_CACHE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as {
              date: string;
              category: WisdomCategory;
              offset: number;
              data: DailyWisdomResponse;
            };
            if (
              parsed.date === today &&
              parsed.category === targetCategory &&
              parsed.offset === targetOffset
            ) {
              setWisdom(parsed.data);
              setIsLoading(false);
              setErrorMsg(null);
              return;
            }
          }
        } catch {}
      }

      setIsLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({
          date: today,
          category: targetCategory,
          offset: String(targetOffset),
        });
        const res = await fetch(`/api/daily-wisdom?${params.toString()}`);
        if (!res.ok) {
          throw new Error('Could not load today’s quote.');
        }
        const data = (await res.json()) as DailyWisdomResponse;
        setWisdom(data);
        try {
          localStorage.setItem(
            DAILY_WISDOM_CACHE_KEY,
            JSON.stringify({
              date: today,
              category: targetCategory,
              offset: targetOffset,
              data,
            })
          );
        } catch {}
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch daily quote.');
      } finally {
        setIsLoading(false);
      }
    },
    [today]
  );

  useEffect(() => {
    fetchDailyWisdom(category, offset);
  }, [category, offset, fetchDailyWisdom]);

  const handleCategoryChange = (nextCategory: WisdomCategory) => {
    setCategory(nextCategory);
    setOffset(0);
  };

  const handleNextQuote = () => {
    setOffset((prev) => prev + 1);
  };

  return (
    <section
      aria-label="Daily Wisdom"
      className="p-5 sm:p-6 bg-zinc-900 border border-zinc-800 rounded-3xl space-y-4"
    >
      {/* Top Row: Title & Metadata + Category Filter & Next Quote */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <Quote className="w-4 h-4 text-amber-400 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-widest text-white whitespace-nowrap shrink-0">
            Daily Wisdom
          </h3>
          <span className="text-xs text-zinc-500 font-mono tabular-nums truncate">
            {wisdom ? `${wisdom.sourceLabel} · ${formatNiceDate(today, true)}` : formatNiceDate(today, true)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleCategoryChange(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleNextQuote}
            disabled={isLoading}
            className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            title="Fetch another quote"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Next Quote</span>
          </button>
        </div>
      </div>

      {/* Quote Body */}
      {isLoading && !wisdom ? (
        <div className="space-y-2.5 py-1 animate-pulse">
          <div className="h-5 bg-zinc-800 rounded-lg w-5/6" />
          <div className="h-4 bg-zinc-800/70 rounded-lg w-1/3" />
        </div>
      ) : errorMsg ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
          <p className="text-xs text-rose-400">{errorMsg}</p>
          <button
            type="button"
            onClick={() => fetchDailyWisdom(category, offset, true)}
            className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : wisdom ? (
        <div className="space-y-2">
          <blockquote className="text-base sm:text-lg font-semibold text-zinc-100 leading-relaxed max-w-4xl">
            “{wisdom.quote}”
          </blockquote>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
            <span className="font-bold text-amber-400">— {wisdom.author}</span>
            <span aria-hidden="true">·</span>
            <span>{wisdom.sourceLabel}</span>
            {wisdom.takeaway && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-zinc-400">{wisdom.takeaway}</span>
              </>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
};
