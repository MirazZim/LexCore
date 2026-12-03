import { useState } from 'react';
import { motion } from 'framer-motion';
import type { WordUseCases } from '@/lib/types';
import { HERO_GREEN, HERO_MUTED } from './twoTone';

// Two extras under the memory hook, each leaning on a well-studied memory effect.
// No labels: the film strip and the gesture pill explain themselves.
//  • Mind movie — the hook acted out as a 3-frame silent comic. Pictures are
//    remembered far better than words, odd/exaggerated ones best of all, and
//    acting out the SAME hook strengthens one memory instead of starting a rival.
//  • Do it — a small gesture that mimics the meaning. Acting a word out makes
//    it stick better than reading it.

const FONT_DISPLAY = "'Space Grotesk', sans-serif";
const AMBER = '#fbbf24';

/** Sprocket holes along a film strip edge. */
const PERFORATION = {
  height: 6,
  backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.2) 1.4px, transparent 1.9px)',
  backgroundSize: '12px 6px',
};

export function MindMovie({ frames }: { frames: WordUseCases['movie'] }) {
  // Clicking the strip plays it again
  const [take, setTake] = useState(0);
  return (
    <button
      type="button"
      onClick={() => setTake(t => t + 1)}
      onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
      title="Play again"
      aria-label={`Mind movie: ${frames.map(f => f.text).join(', then ')}. Play again.`}
      className="w-full rounded-2xl overflow-hidden text-left"
      style={{ background: HERO_GREEN, boxShadow: '0 8px 22px -12px rgba(10,50,41,0.7)' }}
    >
      <div style={PERFORATION} className="mx-2 mt-1" />
      <div key={take} className="grid grid-cols-3 gap-1.5 px-2 py-1.5">
        {frames.map((f, i) => {
          const payoff = i === frames.length - 1;
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, filter: 'brightness(2.2) blur(3px)' }}
              animate={{ opacity: 1, filter: 'brightness(1) blur(0px)' }}
              transition={{ delay: 0.35 + i * 0.45, duration: 0.35 }}
              className="rounded-xl px-2 pt-5 pb-4 flex flex-col items-center text-center"
              style={{
                background: payoff ? 'rgba(251,191,36,0.12)' : 'rgba(255,255,255,0.06)',
                border: payoff ? '1px solid rgba(251,191,36,0.35)' : '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <motion.span
                initial={{ scale: 0.4, rotate: -12 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.35 + i * 0.45, type: 'spring', stiffness: 420, damping: 14 }}
                className="text-[44px] leading-none"
                aria-hidden
              >
                {f.emoji}
              </motion.span>
              <span
                className="mt-3 text-[12px] leading-tight font-semibold line-clamp-2"
                style={{ color: payoff ? AMBER : HERO_MUTED, fontFamily: FONT_DISPLAY }}
              >
                {f.text}
              </span>
            </motion.div>
          );
        })}
      </div>
      <div style={PERFORATION} className="mx-2 mb-1" />
    </button>
  );
}

export function MindMovieSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: HERO_GREEN }}>
      <div style={PERFORATION} className="mx-2 mt-1" />
      <div className="grid grid-cols-3 gap-1.5 px-2 py-1.5">
        {[0, 1, 2].map(i => (
          <div key={i} className="h-[7.5rem] rounded-xl bg-white/5 animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
      <div style={PERFORATION} className="mx-2 mb-1" />
    </div>
  );
}

/** One pill: the gesture to do. */
export function DoIt({ gesture, emoji }: { gesture: string; emoji?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1.6 }}
      className="min-h-11 rounded-[1.375rem] bg-white pl-2 pr-4 py-1.5 flex items-center gap-2.5"
      style={{ border: '1px solid rgba(15,23,20,0.08)', boxShadow: '0 1px 2px rgba(15,23,20,0.05)' }}
    >
      {/* The picture must match the action — a fist beside "open your palm"
          would fight the memory, so without the gesture's own emoji we show a
          plain label instead of guessing. */}
      <motion.span
        animate={{ scale: [1, 1.2, 1] }}
        transition={{ delay: 1.9, duration: 0.6, repeat: 2, repeatDelay: 0.4 }}
        className={emoji
          ? 'shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-[18px] leading-none bg-amber-50'
          : 'shrink-0 pl-1.5 text-[9px] uppercase tracking-[0.2em] font-bold text-zinc-500'}
        aria-hidden
      >
        {emoji || 'Do it'}
      </motion.span>
      <span className="flex-1 min-w-0 text-[13px] leading-snug font-semibold text-zinc-800 line-clamp-2" style={{ fontFamily: FONT_DISPLAY }}>
        {gesture.replace(/[.!]+$/, '')}
      </span>
    </motion.div>
  );
}
