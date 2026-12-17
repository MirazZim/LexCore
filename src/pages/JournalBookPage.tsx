// Your year as a book: every page, month by month, ready to print or save as PDF.

import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { useGrowthEntries, useJournalLetters, useJournalRecaps } from '@/hooks/useJournal';
import { localDate } from '@/lib/journal/time';

const PRINT_CSS = `
  .book { background: #faf8f5; color: #1c1917; min-height: 100vh; font-family: ui-serif, Georgia, Cambria, serif; }
  .book h1, .book h2 { font-family: ui-serif, Georgia, serif; }
  @media print {
    .no-print { display: none !important; }
    .book { background: #fff; }
    .book-month { break-before: page; }
    .book-month:first-of-type { break-before: auto; }
    .book-page { break-inside: avoid; }
  }
`;

export default function JournalBookPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const year = params.get('year') ?? String(new Date().getFullYear());
  const [withLetters, setWithLetters] = useState(false);
  const { data: entries = [], isLoading } = useGrowthEntries();
  const { data: recaps = [] } = useJournalRecaps();
  const { data: letters = [] } = useJournalLetters();

  const months = useMemo(() => {
    const out = new Map<string, typeof entries>();
    for (const e of entries.filter(x => x.journal_date.startsWith(year))) {
      const m = e.journal_date.slice(0, 7);
      out.set(m, [...(out.get(m) ?? []), e]);
    }
    return [...out.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [entries, year]);
  const years = [...new Set(entries.map(e => e.journal_date.slice(0, 4)))].sort();

  return (
    <div className="book">
      <style>{PRINT_CSS}</style>
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-3 px-5 py-3 bg-zinc-900 text-white">
        <button type="button" onClick={() => navigate('/journal?tab=pages')} className="inline-flex items-center gap-1 text-sm text-zinc-300 hover:text-white">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <select value={year} onChange={e => navigate(`/journal/book?year=${e.target.value}`, { replace: true })}
          className="bg-zinc-800 rounded-lg px-2 py-1 text-sm">
          {(years.length ? years : [year]).map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <label className="text-sm text-zinc-300 inline-flex items-center gap-2">
          <input type="checkbox" checked={withLetters} onChange={e => setWithLetters(e.target.checked)} /> Include letters
        </label>
        <button type="button" onClick={() => window.print()} className="ml-auto inline-flex items-center gap-2 rounded-lg bg-amber-300 text-zinc-900 px-4 py-1.5 text-sm font-semibold">
          <Printer className="w-4 h-4" /> Save as PDF
        </button>
      </div>

      <div className="max-w-[680px] mx-auto px-6 py-14">
        <h1 className="text-4xl text-center">My {year}</h1>
        <p className="text-center text-sm text-stone-500 mt-2">A Night Journal</p>
        {isLoading && <p className="text-center mt-10 text-stone-500">Loading…</p>}

        {months.map(([m, es]) => {
          const recap = recaps.find(r => r.kind === 'month' && r.period_start.startsWith(m));
          return (
            <section key={m} className="book-month mt-16">
              <h2 className="text-2xl border-b border-stone-300 pb-2">
                {localDate(`${m}-01`, 12).toLocaleDateString([], { month: 'long', year: 'numeric' })}
              </h2>
              {recap && (
                <p className="mt-4 text-sm italic text-stone-600 leading-relaxed">{recap.content.headline}. {recap.content.story}</p>
              )}
              {es.map(e => (
                <article key={e.id} className="book-page mt-8">
                  <p className="text-xs uppercase tracking-widest text-stone-500">
                    {localDate(e.journal_date, 12).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
                    {e.feeling && ` · ${e.feeling}`}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap leading-relaxed">{e.body}</p>
                </article>
              ))}
            </section>
          );
        })}

        {withLetters && letters.filter(l => l.created_at.startsWith(year)).length > 0 && (
          <section className="book-month mt-16">
            <h2 className="text-2xl border-b border-stone-300 pb-2">Letters I didn't send</h2>
            {letters.filter(l => l.created_at.startsWith(year)).map(l => (
              <article key={l.id} className="book-page mt-8">
                <p className="text-sm text-stone-500">Dear {l.to_name || '…'},</p>
                <p className="mt-2 whitespace-pre-wrap leading-relaxed">{l.body}</p>
              </article>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
