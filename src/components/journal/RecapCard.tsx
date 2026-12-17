import { useEffect, useRef } from 'react';
import { NIGHT } from './NightTheme';
import { useGrowthEntries, useJournalRecaps, useMarkRecapSeen } from '@/hooks/useJournal';
import { journalRecap } from '@/lib/journal/api';
import { lastFullMonth, lastFullWeek, pagesIn } from '@/lib/journal/growth';
import { localDate } from '@/lib/journal/time';
import { MOOD_FACES } from '@/lib/journal/content';
import { useQueryClient } from '@tanstack/react-query';
import type { JournalRecap } from '@/lib/journal/types';

const TRIED_KEY = 'lexcore.journal.recapTried.v1';
const short = (d: string) => localDate(d, 12).toLocaleDateString([], { day: 'numeric', month: 'short' });

/**
 * Makes the last full week's and month's recaps when they're missing — at most
 * one attempt per period per day, and only with enough pages (3 a week, 8 a month).
 */
export function useRecapTrigger(today: string) {
  const { data: entries } = useGrowthEntries();
  const { data: recaps } = useJournalRecaps();
  const queryClient = useQueryClient();
  const running = useRef(false);

  useEffect(() => {
    if (!entries || !recaps || running.current) return;
    let tried: Record<string, string> = {};
    try { tried = JSON.parse(localStorage.getItem(TRIED_KEY) ?? '{}'); } catch { /* none */ }
    const due = [
      { kind: 'week' as const, ...lastFullWeek(today), min: 3 },
      { kind: 'month' as const, ...lastFullMonth(today), min: 8 },
    ].filter(p => pagesIn(entries, p.start, p.end) >= p.min
      && !recaps.some(r => r.kind === p.kind && r.period_start === p.start)
      && tried[`${p.kind}:${p.start}`] !== today);
    if (due.length === 0) return;
    running.current = true;
    (async () => {
      for (const p of due) {
        tried[`${p.kind}:${p.start}`] = today;
        try { localStorage.setItem(TRIED_KEY, JSON.stringify(tried)); } catch { /* ignore */ }
        await journalRecap(p.kind, p.start, p.end);
      }
      queryClient.invalidateQueries({ queryKey: ['journal_recaps'] });
      running.current = false;
    })();
  }, [entries, recaps, today, queryClient]);
}

export function RecapCard({ recap }: { recap: JournalRecap }) {
  const { data: entries = [] } = useGrowthEntries();
  const seen = useMarkRecapSeen();
  useEffect(() => {
    if (!recap.seen_at) seen.mutate(recap.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recap.id]);
  const c = recap.content;
  const moods = entries.filter(e => !e.is_private && e.journal_date >= recap.period_start && e.journal_date <= recap.period_end && e.mood);

  return (
    <div className="nj-card p-5 sm:p-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: NIGHT.accent }}>
        {recap.kind === 'week' ? 'Your week' : 'Your month'} · {short(recap.period_start)} – {short(recap.period_end)}
      </p>
      <p className="mt-2 text-xl" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>{c.headline}</p>
      {moods.length > 0 && (
        <p className="mt-2 text-lg tracking-wider" aria-label="Your moods in this period">
          {moods.map(e => MOOD_FACES[e.mood! - 1]).join(' ')}
        </p>
      )}
      <p className="mt-3 text-sm leading-relaxed" style={{ color: NIGHT.muted }}>{c.story}</p>
      {c.wins.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm" style={{ color: NIGHT.text }}>
          {c.wins.map(w => <li key={w}>✓ {w}</li>)}
        </ul>
      )}
      {c.best_sentence && (
        <p className="mt-4 text-sm italic" style={{ color: NIGHT.muted }}>
          Your best sentence ({short(c.best_sentence.date)}): <span style={{ color: NIGHT.text }}>"{c.best_sentence.text}"</span>
        </p>
      )}
      {c.writing_note && <p className="mt-3 text-sm" style={{ color: NIGHT.muted }}>{c.writing_note}</p>}
      {c.letter && (
        <div className="mt-5 rounded-xl p-4" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <p className="text-xs mb-2" style={{ color: NIGHT.accent }}>A letter from your past self</p>
          <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>{c.letter}</p>
        </div>
      )}
    </div>
  );
}
