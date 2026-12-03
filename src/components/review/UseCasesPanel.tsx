import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GraduationCap, MessageCircle, RefreshCw } from 'lucide-react';
import type { WordUseCases, UseRegister } from '@/lib/types';

// "Where to use it", designed for one glance: pictures first, a word pair
// instead of a sentence, and every detail tucked behind a hover (or tap).
//  • an emoji per scene — pictures are remembered far better than text
//  • four scenes only — about what working memory holds at once
//  • a 2–3 word phrase — phrases are stored as one chunk
//  • the most common scene starred — the odd one out gets remembered
//  • hover/tap to turn a tile over — guessing first, then checking, is what
//    makes it stick (the generation effect); the folded corner hints at it
//  • first-person examples on the back — things about "me" stick better
//  • wrong uses as small red chips beside the right word — contrast

const FONT_DISPLAY = "'Space Grotesk', sans-serif";
const CARD_EDGE = '1px solid rgba(15,23,20,0.08)';
const CARD_SHADOW = '0 1px 2px rgba(15,23,20,0.05)';
const AMBER = '#fbbf24';
const GREEN = '#0a3229';

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Split text around the word (and forms like "meticulously"); odd parts are the word. */
function splitOnWord(text: string, word: string) {
  return text.split(new RegExp(`(${escapeRegex(word)}\\w*)`, 'gi'));
}

/** Resting the mouse on something reveals its back after a short pause (so a
 *  sweep across the grid doesn't flicker); a tap or click pins it. */
function useReveal() {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return {
    shown: hovered || pinned,
    props: {
      onClick: () => setPinned(p => !p),
      onPointerEnter: (e: React.PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setHovered(true), 120);
      },
      onPointerLeave: () => {
        window.clearTimeout(timer.current);
        setHovered(false);
      },
      // Enter belongs to "Got it" — a focused tile must not flip on it too
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') e.preventDefault(); },
    },
  };
}

// ── Hero: how formal, as a place on a line (no words needed) ───────

export function FormalityGauge({ value, loading, className = '' }: { value: number | null; loading: boolean; className?: string }) {
  if (value === null && !loading) return null;
  const v = value === null ? null : Math.min(5, Math.max(1, value));
  // The end the word leans toward lights up
  const chatOn = v !== null && v <= 2;
  const essayOn = v !== null && v >= 4;
  return (
    <div
      className={`flex items-center gap-2.5 ${className}`}
      role="img"
      aria-label={v === null ? 'Formality loading' : `Formality ${v} of 5, from chat to essay`}
      title="How formal — chat ↔ essay"
    >
      <MessageCircle className="h-4 w-4 shrink-0 transition-colors" style={{ color: chatOn ? '#5eead4' : 'rgba(209,250,229,0.4)' }} />
      <div className="relative w-32 h-1.5 rounded-full" style={{ background: 'linear-gradient(90deg, rgba(94,234,212,0.55), rgba(255,255,255,0.14) 50%, rgba(196,181,253,0.65))' }}>
        {v === null ? (
          <span className="absolute inset-0 rounded-full bg-white/10 animate-pulse" />
        ) : (
          <motion.span
            initial={{ left: '50%', opacity: 0 }}
            animate={{ left: `${((v - 1) / 4) * 100}%`, opacity: 1 }}
            transition={{ delay: 0.4, type: 'spring', stiffness: 160, damping: 18 }}
            className="absolute top-1/2 w-3.5 h-3.5 rounded-full bg-white"
            style={{ transform: 'translate(-50%, -50%)', boxShadow: `0 0 0 3px ${GREEN}, 0 0 12px rgba(255,255,255,0.5)` }}
          />
        )}
      </div>
      <GraduationCap className="h-4 w-4 shrink-0 transition-colors" style={{ color: essayOn ? '#c4b5fd' : 'rgba(209,250,229,0.4)' }} />
    </div>
  );
}

// ── Use it column ──────────────────────────────────────────────────

interface UseItProps {
  word: string;
  data: WordUseCases | null;
  loading: boolean;
  error: boolean;
  onLoad: (fresh: boolean) => void;
}

export function UseItSection({ word, data, loading, error, onLoad }: UseItProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="shrink-0 flex items-center justify-between gap-2 h-7">
        <span className="text-[13px] font-semibold text-zinc-800" style={{ fontFamily: FONT_DISPLAY }}>📍 Use it</span>
        {data && (
          <button
            onClick={() => onLoad(true)}
            disabled={loading}
            title="New ideas"
            aria-label="New ideas"
            className="w-7 h-7 rounded-full flex items-center justify-center bg-white text-zinc-500 hover:text-zinc-800 disabled:opacity-50 transition-colors"
            style={{ border: CARD_EDGE }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {!data && loading && <Skeleton />}

      {!data && error && !loading && (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
          <p className="text-[13px] text-zinc-600">Couldn't get ideas right now.</p>
          <button
            onClick={() => onLoad(false)}
            className="mt-3 text-[12px] font-semibold px-4 py-2 rounded-full bg-white text-zinc-800"
            style={{ border: CARD_EDGE }}
          >
            Try again
          </button>
        </div>
      )}

      {data && (
        <div className={`flex-1 min-h-0 flex flex-col gap-2.5 transition-opacity ${loading ? 'opacity-50 pointer-events-none' : ''}`}>
          {/* Keyed by the scenes, so new ideas start face-up */}
          <div key={data.uses.map(u => u.scene).join('|')} className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr lg:grid-rows-2 gap-2.5">
            {data.uses.map((u, i) => (
              <SceneTile key={i} use={u} word={word} index={i} star={i === 0} />
            ))}
          </div>

          {data.avoid.length > 0 && (
            <div className="shrink-0 flex flex-col gap-1.5">
              {data.avoid.map((a, i) => (
                <AvoidChip key={`${a.scene}-${i}`} avoid={a} word={word} index={i} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const REGISTER_ICON: Record<UseRegister, { Icon: typeof GraduationCap; color: string; label: string } | null> = {
  formal: { Icon: GraduationCap, color: '#8b5cf6', label: 'Formal' },
  casual: { Icon: MessageCircle, color: '#14b8a6', label: 'Casual' },
  neutral: null,
};

interface TileProps {
  use: WordUseCases['uses'][number];
  word: string;
  index: number;
  star: boolean;
}

function SceneTile({ use, word, index, star }: TileProps) {
  const reveal = useReveal();
  const back = reveal.shown;
  const reg = REGISTER_ICON[use.register];
  const face = {
    initial: { rotateY: -90, opacity: 0 },
    animate: { rotateY: 0, opacity: 1 },
    exit: { rotateY: 90, opacity: 0 },
    transition: { duration: 0.16 },
    className: 'absolute inset-0 p-3 flex flex-col',
  };
  return (
    <motion.button
      type="button"
      {...reveal.props}
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 0.15 + index * 0.07, type: 'spring', stiffness: 320, damping: 26 }}
      whileTap={{ scale: 0.97 }}
      aria-pressed={back}
      aria-label={`${use.scene}: ${back ? use.example : use.phrase}`}
      className="relative text-left rounded-2xl overflow-hidden min-h-[6.25rem] lg:min-h-0"
      style={{
        background: back ? GREEN : '#ffffff',
        border: star && !back ? `1.5px solid ${AMBER}` : CARD_EDGE,
        boxShadow: star && !back ? '0 0 0 3px rgba(251,191,36,0.15)' : CARD_SHADOW,
        perspective: 800,
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {!back ? (
          <motion.div key="front" {...face}>
            <div className="flex items-start justify-between gap-1">
              <span className="text-[40px] leading-none" aria-hidden>{use.emoji}</span>
              <span className="flex items-center gap-1.5">
                {star && <span className="text-[13px] leading-none" style={{ color: AMBER }} title="Most common">★</span>}
                {reg && <reg.Icon className="h-3.5 w-3.5" style={{ color: reg.color }} aria-label={reg.label} />}
              </span>
            </div>
            <div className="mt-auto min-w-0">
              <p className="text-[11px] font-medium text-zinc-400 truncate">{use.scene}</p>
              <p className="text-[15px] leading-tight text-zinc-600 line-clamp-2" style={{ fontFamily: FONT_DISPLAY }}>
                {splitOnWord(use.phrase, word).map((part, i) =>
                  i % 2 === 1
                    ? <span key={i} className="font-bold text-zinc-900" style={{ background: 'linear-gradient(transparent 60%, #fde68a 60%)' }}>{part}</span>
                    : <span key={i}>{part}</span>
                )}
              </p>
            </div>
            {/* Folded corner: there's something on the back */}
            <span
              aria-hidden
              className="absolute bottom-0 right-0 w-4 h-4 rounded-tl-md"
              style={{ background: 'linear-gradient(135deg, #e4e4e7 50%, transparent 50%)', boxShadow: '-1px -1px 2px rgba(15,23,20,0.06)' }}
            />
          </motion.div>
        ) : (
          <motion.div key="back" {...face}>
            <span className="text-[28px] leading-none font-serif" style={{ color: AMBER }} aria-hidden>“</span>
            <p className="-mt-1 text-[13px] leading-snug text-white line-clamp-4">
              {splitOnWord(use.example, word).map((part, i) =>
                i % 2 === 1 ? <span key={i} className="font-bold" style={{ color: AMBER }}>{part}</span> : <span key={i}>{part}</span>
              )}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

function AvoidChip({ avoid, word, index }: { avoid: WordUseCases['avoid'][number]; word: string; index: number }) {
  const reveal = useReveal();
  const why = reveal.shown && !!avoid.why;
  return (
    <motion.button
      type="button"
      {...reveal.props}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5 + index * 0.08 }}
      aria-label={`Not "${word}" for ${avoid.scene}: say ${avoid.instead}. ${avoid.why}`}
      className="relative h-10 rounded-xl px-2.5 text-left overflow-hidden"
      style={{ background: '#fff1f2', border: '1px solid #fecdd3' }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {!why ? (
          <motion.span
            key="front"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="absolute inset-0 px-2.5 flex items-center gap-1.5 min-w-0 text-[12px]"
          >
            <span className="shrink-0" aria-hidden>🚫</span>
            <span className="min-w-0 font-semibold text-rose-800 truncate">{avoid.scene.replace(/^(a|an|the)\s+/i, '')}</span>
            <span className="shrink-0 text-rose-300">→</span>
            <span className="shrink-0 font-bold px-2 py-0.5 rounded-md" style={{ background: '#d1fae5', color: '#047857' }}>
              ✓ {avoid.instead}
            </span>
          </motion.span>
        ) : (
          <motion.span
            key="why"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="absolute inset-0 px-2.5 flex items-center"
          >
            <span className="text-[11px] leading-tight text-rose-700 line-clamp-2">{avoid.why}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

function Skeleton() {
  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
      <div className="flex-1 min-h-0 grid grid-cols-2 auto-rows-fr lg:grid-rows-2 gap-2.5">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="rounded-2xl bg-white p-3 animate-pulse min-h-[6.25rem] lg:min-h-0 flex flex-col" style={{ border: CARD_EDGE }}>
            <div className="w-10 h-10 rounded-xl bg-zinc-100" />
            <div className="h-2.5 w-1/3 rounded bg-zinc-100 mt-auto" />
            <div className="h-3.5 w-2/3 rounded bg-zinc-200 mt-1.5" />
          </div>
        ))}
      </div>
      <div className="shrink-0 flex flex-col gap-1.5">
        {[0, 1].map(i => <div key={i} className="h-10 rounded-xl animate-pulse" style={{ background: '#fff1f2' }} />)}
      </div>
    </div>
  );
}
