import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { generateUseCases } from '@/lib/llm';
import type { Word, WordUseCases, UseRegister } from '@/lib/types';
import { SURFACE } from './twoTone';

// "Where to use it" — built to be remembered at a glance, with no scrolling:
//  • an emoji per scene (pictures are remembered far better than text)
//  • four scenes only (about what working memory holds at once)
//  • a short word pair, not a long sentence (phrases are stored as one chunk)
//  • the most common scene starred (the odd one out gets remembered)
//  • tap to flip: guess your own sentence first, then check (the generation effect)
//  • first-person examples (things about "me" stick better)
//  • three "feels like" words (sensory tagging) and a formality slider (a place on a line)
//  • wrong uses crossed out beside the right word (contrast)

const FONT_DISPLAY = "'Space Grotesk', sans-serif";
const CARD_EDGE = '1px solid rgba(15,23,20,0.08)';
const CARD_SHADOW = '0 1px 2px rgba(15,23,20,0.05)';

const REGISTER_TAG: Record<UseRegister, { label: string; dot: string; color: string }> = {
  formal: { label: 'Formal', dot: '#8b5cf6', color: '#6d28d9' },
  neutral: { label: 'Anywhere', dot: '#a1a1aa', color: '#52525b' },
  casual: { label: 'Casual', dot: '#14b8a6', color: '#0f766e' },
};

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Paint the word (and forms like "opulently") with a highlighter stroke. */
function highlight(text: string, word: string) {
  const re = new RegExp(`(${escapeRegex(word)}\\w*)`, 'gi');
  return text.split(re).map((part, i) =>
    i % 2 === 1 ? (
      <span
        key={i}
        className="font-bold text-zinc-900 px-0.5 rounded-sm"
        style={{ background: 'linear-gradient(transparent 55%, #fde68a 55%)' }}
      >
        {part}
      </span>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

const isValid = (v: unknown): v is WordUseCases =>
  !!v && typeof v === 'object' && (v as WordUseCases).v === 2 &&
  Array.isArray((v as WordUseCases).uses) && (v as WordUseCases).uses.length > 0;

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
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const started = useRef(false);

  const load = useCallback(async (fresh: boolean) => {
    setLoading(true);
    setError(false);
    try {
      const exclude = fresh && data ? data.uses.map(u => u.scene) : [];
      const next = await generateUseCases(word.word, word.definition, exclude);
      setData(next);
      setFlipped(new Set());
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

  const flip = (i: number) =>
    setFlipped(prev => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <motion.div
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.38, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      className={`rounded-[2rem] overflow-hidden flex flex-col px-5 pt-5 pb-5 gap-3 ${className}`}
      style={SURFACE}
    >
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="shrink-0 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[9px] uppercase tracking-[0.25em] font-bold text-zinc-500">📍 Where to use it</span>
          <p className="text-[12px] text-zinc-500 mt-0.5 leading-snug">
            Say your own sentence for a scene, then <span className="font-semibold text-zinc-700">tap to check</span>.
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

      {!data && loading && <Skeleton />}

      {!data && error && !loading && (
        <div className="flex-1 flex flex-col items-center justify-center text-center">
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
        <div className={`flex-1 min-h-0 flex flex-col gap-3 transition-opacity ${loading ? 'opacity-50 pointer-events-none' : ''}`}>
          {error && <p className="shrink-0 text-[11px] text-rose-600 -mt-1">Couldn't get new ideas — showing the saved ones.</p>}

          {/* ── Feels like + how formal ──────────────────────────────── */}
          <div className="shrink-0 rounded-2xl bg-white px-3.5 py-2.5 flex flex-col gap-2" style={{ border: CARD_EDGE, boxShadow: CARD_SHADOW }}>
            {data.vibe.length > 0 && (
              <div className="flex items-center gap-2 min-w-0">
                <span className="shrink-0 text-[9px] uppercase tracking-[0.2em] font-bold text-zinc-400 w-[4.5rem]">Feels like</span>
                <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                  {data.vibe.map((v, i) => (
                    <motion.span
                      key={`${v}-${i}`}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.25 + i * 0.12, type: 'spring', stiffness: 400, damping: 22 }}
                      className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap"
                      style={{ background: '#fef3c7', color: '#92400e', fontFamily: FONT_DISPLAY }}
                    >
                      {v}
                    </motion.span>
                  ))}
                </div>
              </div>
            )}
            <FormalityMeter value={data.formality} />
          </div>

          {/* ── Four scenes ──────────────────────────────────────────── */}
          <div className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr gap-2.5">
            {data.uses.map((u, i) => (
              <SceneTile
                key={`${u.scene}-${i}`}
                use={u}
                word={word.word}
                index={i}
                star={i === 0}
                flipped={flipped.has(i)}
                onFlip={() => flip(i)}
              />
            ))}
          </div>

          {/* ── Don't use it for ─────────────────────────────────────── */}
          {data.avoid.length > 0 && (
            <div className="shrink-0 flex flex-col gap-1.5">
              {data.avoid.map((a, i) => (
                <motion.div
                  key={`${a.scene}-${i}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7 + i * 0.1 }}
                  className="rounded-xl px-3 py-1.5 flex items-center gap-2 min-w-0"
                  style={{ background: '#fff1f2', border: '1px solid #fecdd3' }}
                  title={a.why}
                >
                  <span className="shrink-0 text-[13px]">🚫</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[12px] font-semibold text-rose-800 truncate">{a.scene}:</span>
                      <span
                        className="shrink-0 text-[12px] font-bold text-rose-500"
                        style={{ textDecoration: 'line-through', textDecorationColor: '#f43f5e', textDecorationThickness: 2 }}
                      >
                        {word.word}
                      </span>
                      <span className="shrink-0 text-rose-400 text-[12px]">→</span>
                      <span
                        className="shrink-0 text-[12px] font-bold px-2 py-0.5 rounded-md"
                        style={{ background: '#d1fae5', color: '#047857' }}
                      >
                        {a.instead}
                      </span>
                    </div>
                    {a.why && <p className="text-[11px] text-rose-700/75 leading-tight truncate">{a.why}</p>}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

// ── Pieces ─────────────────────────────────────────────────────────

function FormalityMeter({ value }: { value: number }) {
  const pct = ((Math.min(5, Math.max(1, value)) - 1) / 4) * 100;
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-[9px] uppercase tracking-[0.2em] font-bold text-zinc-400 w-[4.5rem]">How formal</span>
      <span className="shrink-0 text-[10px] font-semibold text-teal-700">Chat</span>
      <div className="relative flex-1 h-1.5 rounded-full" style={{ background: 'linear-gradient(90deg, #5eead4, #e4e4e7 50%, #c4b5fd)' }}>
        <motion.span
          initial={{ left: '50%', opacity: 0 }}
          animate={{ left: `${pct}%`, opacity: 1 }}
          transition={{ delay: 0.4, type: 'spring', stiffness: 160, damping: 18 }}
          className="absolute top-1/2 w-3.5 h-3.5 rounded-full bg-zinc-900"
          style={{ transform: 'translate(-50%, -50%)', boxShadow: '0 0 0 3px #fff' }}
        />
      </div>
      <span className="shrink-0 text-[10px] font-semibold text-violet-700">Essay</span>
    </div>
  );
}

interface TileProps {
  use: WordUseCases['uses'][number];
  word: string;
  index: number;
  star: boolean;
  flipped: boolean;
  onFlip: () => void;
}

function SceneTile({ use, word, index, star, flipped, onFlip }: TileProps) {
  const tag = REGISTER_TAG[use.register] ?? REGISTER_TAG.neutral;
  return (
    <motion.button
      type="button"
      onClick={onFlip}
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 0.3 + index * 0.09, type: 'spring', stiffness: 320, damping: 26 }}
      whileTap={{ scale: 0.97 }}
      aria-pressed={flipped}
      aria-label={`${use.scene}: ${flipped ? use.example : use.phrase}`}
      className="relative text-left rounded-2xl overflow-hidden min-h-[6.25rem]"
      style={{
        background: flipped ? '#0a3229' : '#ffffff',
        border: star && !flipped ? '1.5px solid #fbbf24' : CARD_EDGE,
        boxShadow: star && !flipped ? '0 0 0 3px rgba(251,191,36,0.15)' : CARD_SHADOW,
        perspective: 800,
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {!flipped ? (
          <motion.div
            key="front"
            initial={{ rotateY: -90, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            exit={{ rotateY: 90, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 p-3 flex flex-col"
          >
            <div className="flex items-start justify-between gap-1">
              <span className="text-[26px] leading-none" aria-hidden>{use.emoji}</span>
              <div className="flex items-center gap-1">
                {star && (
                  <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full" style={{ background: '#fef3c7', color: '#92400e' }}>
                    ⭐ Top
                  </span>
                )}
                <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: tag.color }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: tag.dot }} />
                  {tag.label}
                </span>
              </div>
            </div>
            <p className="mt-1.5 text-[13px] font-bold text-zinc-900 leading-tight line-clamp-1" style={{ fontFamily: FONT_DISPLAY }}>
              {use.scene}
            </p>
            <p className="mt-auto text-[14px] leading-snug text-zinc-700 line-clamp-2">{highlight(use.phrase, word)}</p>
          </motion.div>
        ) : (
          <motion.div
            key="back"
            initial={{ rotateY: -90, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            exit={{ rotateY: 90, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 p-3 flex flex-col"
          >
            <span className="text-[9px] uppercase tracking-[0.2em] font-bold" style={{ color: 'rgba(209,250,229,0.6)' }}>
              {use.emoji} You could say
            </span>
            <p className="mt-1.5 text-[13px] leading-snug text-white line-clamp-4">
              {use.example.split(new RegExp(`(${escapeRegex(word)}\\w*)`, 'gi')).map((part, i) =>
                i % 2 === 1 ? <span key={i} className="font-bold" style={{ color: '#fbbf24' }}>{part}</span> : <span key={i}>{part}</span>
              )}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

function Skeleton() {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="shrink-0 h-[4.25rem] rounded-2xl bg-white animate-pulse" style={{ border: CARD_EDGE }} />
      <div className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr gap-2.5">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="rounded-2xl bg-white p-3 animate-pulse min-h-[6.25rem]" style={{ border: CARD_EDGE }}>
            <div className="w-7 h-7 rounded-lg bg-zinc-100" />
            <div className="h-3 w-2/3 rounded bg-zinc-200 mt-2.5" />
            <div className="h-3 w-full rounded bg-zinc-100 mt-3" />
          </div>
        ))}
      </div>
      <p className="shrink-0 text-[12px] text-zinc-500 text-center">Finding where this word fits…</p>
    </div>
  );
}
