import { useState } from 'react';
import { Search } from 'lucide-react';
import { motion } from 'framer-motion';
import { NIGHT } from './NightTheme';
import { fade } from './steps';
import { journalAsk } from '@/lib/journal/api';
import { localDate } from '@/lib/journal/time';
import type { AskResult } from '@/lib/journal/types';

const EXAMPLES = ['When did I feel proud?', 'What was I worried about last month?', 'What did I write about my family?'];

/** Search your pages by meaning ("when did I feel proud?" finds pages that never say "proud"). */
export function AskTab({ onOpenPage }: { onOpenPage: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);
  const [error, setError] = useState(false);

  const ask = async (question: string) => {
    if (!question.trim() || loading) return;
    setQ(question);
    setLoading(true);
    setError(false);
    try {
      setResult(await journalAsk(question));
    } catch {
      setError(true);
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); ask(q); }}>
        <input className="nj-input" value={q} maxLength={300} placeholder="Ask your journal…" onChange={e => setQ(e.target.value)} />
        <button type="submit" className="nj-btn !px-4" disabled={!q.trim() || loading} aria-label="Ask">
          <Search className="w-4 h-4" />
        </button>
      </form>
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map(x => <button key={x} type="button" className="nj-chip" onClick={() => ask(x)}>{x}</button>)}
      </div>

      {loading && <p className="text-sm" style={{ color: NIGHT.faint }}>Looking through your pages…</p>}
      {error && <p className="text-sm" style={{ color: NIGHT.muted }}>Sorry, that didn't work. Please try again.</p>}

      {result && !loading && (
        <motion.div {...fade} className="nj-card p-5 sm:p-6">
          <p className="text-lg leading-relaxed" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>{result.answer}</p>
          {result.sources.length > 0 && (
            <div className="mt-5 space-y-2">
              {result.sources.map((s, i) => (
                <button key={i} type="button" onClick={() => onOpenPage(s.entry_id)}
                  className="block w-full text-left rounded-xl px-4 py-3 transition hover:brightness-125"
                  style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${NIGHT.border}` }}>
                  <span className="text-xs" style={{ color: NIGHT.accent }}>
                    {localDate(s.date, 12).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                  <span className="block text-sm mt-1 italic" style={{ color: NIGHT.muted }}>"{s.quote}"</span>
                </button>
              ))}
            </div>
          )}
        </motion.div>
      )}
      <p className="text-xs" style={{ color: NIGHT.faint }}>
        It searches by meaning, so it finds pages even when you used different words. Pages marked "Just for me" are never searched.
      </p>
    </div>
  );
}
