import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin, Ban, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { generateUseCases } from '@/lib/llm';
import type { Word, WordUseCases, UseRegister } from '@/lib/types';
import { SURFACE } from './twoTone';

const FONT_DISPLAY = "'Space Grotesk', sans-serif";

const REGISTER_TAG: Record<UseRegister, { label: string; bg: string; border: string; color: string }> = {
  formal: { label: 'Formal', bg: '#ede9fe', border: '#c4b5fd', color: '#6d28d9' },
  neutral: { label: 'Anywhere', bg: '#ffffff', border: 'rgba(15,23,20,0.14)', color: '#3f3f46' },
  casual: { label: 'Casual', bg: '#ccfbf1', border: '#5eead4', color: '#0f766e' },
};

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Bold the word (and forms like "opulently") inside an example sentence. */
function highlight(sentence: string, word: string) {
  const re = new RegExp(`(${escapeRegex(word)}\\w*)`, 'gi');
  return sentence.split(re).map((part, i) =>
    i % 2 === 1 ? <span key={i} className="font-semibold text-zinc-900">{part}</span> : <span key={i}>{part}</span>
  );
}

const isValid = (v: unknown): v is WordUseCases =>
  !!v && typeof v === 'object' && Array.isArray((v as WordUseCases).uses) && (v as WordUseCases).uses.length > 0;

interface Props {
  word: Word;
  /** Sizing from the page, e.g. a fixed height beside the memory hook card. */
  className?: string;
}

export function UseCasesPanel({ word, className = '' }: Props) {
  const queryClient = useQueryClient();
  const [data, setData] = useState<WordUseCases | null>(isValid(word.use_cases) ? word.use_cases : null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const started = useRef(false);

  const load = useCallback(async (fresh: boolean) => {
    setLoading(true);
    setError(false);
    try {
      const exclude = fresh && data ? data.uses.map(u => u.situation) : [];
      const next = await generateUseCases(word.word, word.definition, exclude);
      setData(next);
      // Save so it opens instantly next time; a failed save only costs a regenerate later.
      const { error: saveError } = await supabase.from('words').update({ use_cases: next }).eq('id', word.id);
      if (saveError) console.warn('[use-cases] save failed', saveError);
      // Keep the cached word list in step, so a second review this visit doesn't ask again.
      queryClient.setQueriesData<Word[]>({ queryKey: ['words'] }, old =>
        Array.isArray(old) ? old.map(w => (w.id === word.id ? { ...w, use_cases: next } : w)) : old
      );
    } catch (e) {
      console.warn('[use-cases] generate failed', e);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [data, word.id, word.word, word.definition, queryClient]);

  useEffect(() => {
    if (data || started.current) return;
    started.current = true;
    load(false);
  }, [data, load]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.38, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      className={`rounded-[2rem] overflow-hidden flex flex-col ${className}`}
      style={SURFACE}
    >
      {/* Header */}
      <div className="shrink-0 px-6 pt-5 pb-3 flex items-center justify-between gap-2">
        <div>
          <span className="text-[9px] uppercase tracking-[0.25em] font-bold text-zinc-500 flex items-center gap-1.5">
            <MapPin className="h-3 w-3" /> Where to use it
          </span>
          <p className="text-[13px] text-zinc-600 mt-1">
            Real moments where <span className="font-semibold text-zinc-900">{word.word}</span> fits.
          </p>
        </div>
        {data && (
          <button
            onClick={() => load(true)}
            disabled={loading}
            className="shrink-0 flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-full bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition-colors"
            style={{ border: '1px solid rgba(15,23,20,0.1)' }}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> New ideas
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6">
        {!data && loading && (
          <div className="space-y-3 pt-1">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="rounded-2xl bg-white p-4 animate-pulse" style={{ border: '1px solid rgba(15,23,20,0.06)' }}>
                <div className="h-3.5 w-2/3 rounded bg-zinc-200" />
                <div className="h-3 w-full rounded bg-zinc-100 mt-3" />
              </div>
            ))}
            <p className="text-[12px] text-zinc-500 text-center pt-1">Finding where this word fits…</p>
          </div>
        )}

        {!data && error && !loading && (
          <div className="pt-6 text-center">
            <p className="text-[13px] text-zinc-600">Couldn't get ideas right now.</p>
            <button
              onClick={() => load(false)}
              className="mt-3 text-[12px] font-semibold px-4 py-2 rounded-full bg-white text-zinc-800"
              style={{ border: '1px solid rgba(15,23,20,0.12)' }}
            >
              Try again
            </button>
          </div>
        )}

        {data && (
          <div className={`space-y-2.5 transition-opacity ${loading ? 'opacity-50' : ''}`}>
            {error && <p className="text-[12px] text-rose-600">Couldn't get new ideas — showing the saved ones.</p>}

            {data.uses.map((u, i) => {
              const tag = REGISTER_TAG[u.register] ?? REGISTER_TAG.neutral;
              return (
                <motion.div
                  key={`${u.situation}-${i}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + i * 0.08 }}
                  className="rounded-2xl bg-white px-4 py-3"
                  style={{ border: '1px solid rgba(15,23,20,0.08)', boxShadow: '0 1px 2px rgba(15,23,20,0.05)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[14px] font-bold text-zinc-900 leading-snug" style={{ fontFamily: FONT_DISPLAY }}>
                      {u.situation}
                    </p>
                    <span
                      className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: tag.bg, border: `1px solid ${tag.border}`, color: tag.color }}
                    >
                      {tag.label}
                    </span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-zinc-600 mt-1.5">“{highlight(u.example, word.word)}”</p>
                </motion.div>
              );
            })}

            {data.avoid.length > 0 && (
              <div className="pt-2">
                <span className="text-[9px] uppercase tracking-[0.25em] font-bold text-rose-600 flex items-center gap-1.5 mb-2">
                  <Ban className="h-3 w-3" /> Don't use it for
                </span>
                <div className="space-y-2">
                  {data.avoid.map((a, i) => (
                    <div
                      key={`${a.situation}-${i}`}
                      className="rounded-2xl px-4 py-3"
                      style={{ background: '#fff1f2', border: '1px solid #fecdd3' }}
                    >
                      <p className="text-[13px] font-semibold text-rose-800">{a.situation}</p>
                      <p className="text-[12px] text-rose-700/80 mt-0.5 leading-snug">{a.why}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
