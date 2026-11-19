import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Check, CheckCircle2, Lock, SkipForward, X } from 'lucide-react';
import type { DueWordItem } from './types';
import type { Word } from '@/lib/types';
import type { SynonymImposter, ImposterKind } from '@/lib/llm';
import { HERO_GREEN, HERO_MUTED } from './twoTone';

const KIND_LABEL: Record<ImposterKind, string> = {
  opposite: 'Opposite',
  lookalike: 'Look-alike',
  related: 'Related, not equal',
};

const VIOLET_INK = '#7c3aed';
// Violet that reads on the dark hero card
const VIOLET_GLOW = '#a78bfa';

function playChime(frequency = 880, duration = 0.28) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    setTimeout(() => ctx.close(), (duration + 0.1) * 1000);
  } catch {}
}

interface SynonymsPhaseProps {
  currentItem: DueWordItem;
  currentIndex: number;
  totalWords: number;
  synonyms: string[];
  /** AI near-miss decoys: undefined while still being written, null if unavailable. */
  imposters: SynonymImposter[] | null | undefined;
  allWords: Word[];
  onNext: () => void;
}

type TileState = 'idle' | 'correct' | 'wrong';
type Tile = { word: string; isSynonym: boolean; why?: string; kind?: ImposterKind };

// How long the drill waits for late AI decoys before using random library words
const IMPOSTER_WAIT_MS = 1500;

export function SynonymsPhase({
  currentItem, currentIndex, synonyms, imposters, allWords, totalWords, onNext,
}: SynonymsPhaseProps) {
  const [tileStates, setTileStates] = useState<Record<string, TileState>>({});
  // Synonyms in the order they were found; they collect under the word
  const [found, setFound] = useState<string[]>([]);
  // The decoy last tapped, with the reason it isn't a synonym
  const [lastMiss, setLastMiss] = useState<{ word: string; why?: string; kind?: ImposterKind } | null>(null);

  // Built once, from the AI decoys when they're ready, topped up with random
  // library words if the AI sent too few (or none).
  const [tiles, setTiles] = useState<Tile[] | null>(null);
  const [waitedTooLong, setWaitedTooLong] = useState(false);
  const decoysPending = imposters === undefined;
  useEffect(() => {
    if (!decoysPending) return;
    const timer = setTimeout(() => setWaitedTooLong(true), IMPOSTER_WAIT_MS);
    return () => clearTimeout(timer);
  }, [decoysPending]);
  useEffect(() => {
    if (tiles || synonyms.length === 0) return;
    const build = (decoys: SynonymImposter[]) => {
      const count = synonyms.length >= 4 ? 3 : 2;
      const taken = new Set([currentItem.word.word, ...synonyms].map(s => s.toLowerCase()));
      const picked: Tile[] = [];
      for (const d of decoys) {
        if (picked.length >= count || taken.has(d.word.toLowerCase())) continue;
        taken.add(d.word.toLowerCase());
        picked.push({ word: d.word, isSynonym: false, why: d.why || undefined, kind: d.kind });
      }
      const filler = allWords
        .map(w => w.word)
        .filter(w => !taken.has(w.toLowerCase()))
        .sort(() => Math.random() - 0.5);
      for (const w of filler) {
        if (picked.length >= count) break;
        taken.add(w.toLowerCase());
        picked.push({ word: w, isSynonym: false });
      }
      if (picked.length < count && !taken.has('ordinary')) picked.push({ word: 'ordinary', isSynonym: false });
      setTiles([
        ...synonyms.map(s => ({ word: s, isSynonym: true })),
        ...picked,
      ].sort(() => Math.random() - 0.5));
    };
    if (imposters !== undefined) build(imposters ?? []);
    else if (waitedTooLong) build([]);
  }, [tiles, imposters, waitedTooLong, synonyms, allWords, currentItem.word.word]);

  const foundCount = (tiles ?? []).filter(t => t.isSynonym && tileStates[t.word] === 'correct').length;
  const gridDone = synonyms.length > 0 && foundCount === synonyms.length;

  useEffect(() => {
    if (gridDone) {
      playChime(1046, 0.35);
      setTimeout(() => playChime(1318, 0.45), 140);
    }
  }, [gridDone]);

  // Enter moves to the next word once every synonym is found (or when there's
  // nothing to find). Ignores key-repeat so a held Enter can't skip ahead.
  const canAdvance = gridDone || synonyms.length === 0;
  useEffect(() => {
    if (!canAdvance) return;
    const handler = (e: KeyboardEvent) => {
      if (e.repeat || e.key !== 'Enter') return;
      // Stop a focused button from also reacting to this Enter
      e.preventDefault();
      onNext();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [canAdvance, onNext]);

  const handleTap = (tile: Tile) => {
    if (tileStates[tile.word] === 'correct' || gridDone) return;
    if (tile.isSynonym) {
      setTileStates(prev => ({ ...prev, [tile.word]: 'correct' }));
      setFound(prev => [...prev, tile.word]);
      setLastMiss(null);
      playChime(880, 0.25);
    } else {
      setLastMiss({ word: tile.word, why: tile.why, kind: tile.kind });
      setTileStates(prev => ({ ...prev, [tile.word]: 'wrong' }));
      setTimeout(() => setTileStates(prev => ({ ...prev, [tile.word]: 'idle' })), 500);
    }
  };

  if (synonyms.length === 0) {
    return (
      <motion.div
        key={`syn-${currentIndex}`}
        initial={{ opacity: 0, x: 60 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -60 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="mt-4"
      >
        <div className="rv-surface rounded-[2rem] p-8 text-center space-y-5">
          <p className="text-zinc-500 text-sm">No synonyms saved for this word yet.</p>
          <button onClick={onNext} className="rv-btn-hero">
            {currentIndex + 1 >= totalWords ? 'View Summary' : 'Next Word'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </motion.div>
    );
  }

  const isLastWord = currentIndex + 1 >= totalWords;

  return (
    <motion.div
      key={`syn-${currentIndex}`}
      initial={{ opacity: 0, x: 60 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -60 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="mt-4 flex flex-col gap-3"
    >
      {/* ── Header card — the word and its growing family ──────────── */}
      <div className="rv-hero shrink-0 rounded-[2rem] px-6 py-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span
            className="text-[9px] uppercase tracking-[0.25em] font-bold px-2.5 py-1 rounded-full"
            style={{ background: 'rgba(167,139,250,0.16)', color: '#c4b5fd' }}
          >
            🔮 Synonym Drill
          </span>
          {/* Progress: one dot per synonym, filling as each is found */}
          <div className="flex items-center gap-1.5" aria-label={`${foundCount} of ${synonyms.length} synonyms found`}>
            {synonyms.map((_, i) => {
              const filled = i < foundCount;
              return (
                <motion.span
                  key={i}
                  className="block h-2 w-2 rounded-full"
                  initial={false}
                  animate={{
                    scale: filled ? [1, 1.6, 1] : 1,
                    backgroundColor: filled ? VIOLET_GLOW : 'rgba(255,255,255,0)',
                    boxShadow: filled ? `0 0 8px ${VIOLET_GLOW}` : '0 0 0 rgba(0,0,0,0)',
                  }}
                  transition={{ duration: 0.35 }}
                  style={{ border: `1px solid ${filled ? VIOLET_GLOW : 'rgba(196,181,253,0.45)'}` }}
                />
              );
            })}
          </div>
        </div>
        <motion.h2
          initial={{ opacity: 0, scale: 0.82, filter: 'blur(8px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          transition={{ type: 'spring', stiffness: 180, damping: 18, delay: 0.06 }}
          className="font-bold leading-none select-none"
          style={{
            fontSize: 'clamp(1.9rem, 6vw, 2.6rem)',
            color: '#fff',
            fontFamily: "'Space Grotesk', sans-serif",
            letterSpacing: '-0.01em',
          }}
        >
          {currentItem.word.word}
        </motion.h2>
        {/* The meaning, so synonyms are judged against it rather than guessed */}
        {currentItem.word.definition && (
          <p className="text-[13px] mt-1.5 leading-snug line-clamp-2" style={{ color: HERO_MUTED }}>
            {currentItem.word.definition}
          </p>
        )}

        {/* Found synonyms collect here, building the word's family */}
        <div className="mt-3 min-h-[28px] flex flex-wrap items-center gap-1.5">
          {found.length === 0 ? (
            <p className="text-xs" style={{ color: HERO_MUTED }}>Tap all the synonyms. Watch out for imposters.</p>
          ) : (
            <AnimatePresence initial={false}>
              {found.map(syn => (
                <motion.span
                  key={syn}
                  initial={{ opacity: 0, y: 18, scale: 0.6 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                  className="inline-flex items-center h-7 px-3 rounded-full text-[13px] font-semibold"
                  style={{
                    background: 'rgba(167,139,250,0.18)',
                    border: '1px solid rgba(196,181,253,0.4)',
                    color: '#ede9fe',
                    fontFamily: "'Space Grotesk', sans-serif",
                  }}
                >
                  {syn}
                </motion.span>
              ))}
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* ── Matching grid ──────────────────────────────────────────── */}
      <div className="rv-surface rounded-[2rem] p-5 flex flex-col gap-3">
        {/* Top slot — the question, swapped for feedback after a pick. Fixed
            height so the tiles below never jump. */}
        <div className="h-[64px]">
          <AnimatePresence mode="wait">
            {gridDone ? (
              <motion.div
                key="done"
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="relative overflow-hidden h-full flex items-center gap-3 rounded-2xl bg-white px-4"
                style={{
                  border: '1px solid rgba(15,23,20,0.08)',
                  boxShadow: '0 1px 2px rgba(15,23,20,0.04), 0 8px 24px -12px rgba(16,185,129,0.35)',
                }}
                role="status"
              >
                <span className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: 'linear-gradient(180deg, #34d399 0%, #059669 100%)' }} />
                <motion.span
                  initial={{ scale: 0.3, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 280, damping: 14 }}
                  className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center bg-emerald-50 ring-1 ring-emerald-100"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </motion.span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-zinc-900" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                    Family complete
                  </p>
                  <p className="text-xs text-zinc-500">All {synonyms.length} synonyms of {currentItem.word.word} found.</p>
                </div>
              </motion.div>
            ) : lastMiss ? (
              <motion.div
                key={lastMiss.word}
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="relative overflow-hidden h-full flex items-center gap-3 rounded-2xl bg-white px-4"
                style={{
                  border: '1px solid rgba(15,23,20,0.08)',
                  boxShadow: '0 1px 2px rgba(15,23,20,0.04), 0 8px 24px -12px rgba(225,29,72,0.25)',
                }}
                role="status"
              >
                <span className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: 'linear-gradient(180deg, #fb7185 0%, #e11d48 100%)' }} />
                <span className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center bg-rose-50 text-rose-500 ring-1 ring-rose-100">
                  <X className="h-4 w-4" strokeWidth={2.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="truncate text-[15px] font-semibold text-zinc-900 line-through decoration-rose-400/70 decoration-2"
                      style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                    >
                      {lastMiss.word}
                    </span>
                    <span className="shrink-0 text-[9px] uppercase tracking-[0.18em] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600">
                      {lastMiss.kind ? KIND_LABEL[lastMiss.kind] : 'Not a synonym'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-snug text-zinc-500 line-clamp-2">
                    {lastMiss.why ?? `Doesn't mean the same as ${currentItem.word.word}.`}
                  </p>
                </div>
              </motion.div>
            ) : (
              <motion.p
                key="question"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full flex items-center px-1 text-[15px] text-zinc-600"
              >
                <span>
                  Which of these can replace{' '}
                  <span style={{ color: VIOLET_INK, fontWeight: 700 }}>{currentItem.word.word}</span>?
                </span>
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div>
          <div className="grid grid-cols-2 gap-2">
            {!tiles && Array.from({ length: synonyms.length + 2 }, (_, i) => (
              <motion.div
                key={i}
                className="rounded-xl h-12 bg-zinc-200/60"
                animate={{ opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.08 }}
              />
            ))}

            {tiles?.map((tile, i) => {
              const state: TileState = tileStates[tile.word] ?? 'idle';
              const isCorrectTile = state === 'correct';
              const isWrong = state === 'wrong';
              const idle = !isCorrectTile && !isWrong;
              return (
                <motion.button
                  key={tile.word}
                  type="button"
                  onClick={() => handleTap(tile)}
                  disabled={isCorrectTile || gridDone}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{
                    opacity: gridDone && !tile.isSynonym ? 0.4 : 1,
                    y: 0,
                    x: isWrong ? [-5, 5, -4, 4, -2, 2, 0] : 0,
                  }}
                  transition={{
                    opacity: { delay: i * 0.05, duration: 0.2 },
                    y: { delay: i * 0.05, duration: 0.2 },
                    x: { duration: 0.38 },
                  }}
                  whileTap={idle ? { scale: 0.96 } : {}}
                  className={[
                    'group relative h-12 pl-3.5 pr-2.5 rounded-xl flex items-center justify-between gap-2 text-left outline-none',
                    'transition-[background-color,border-color,box-shadow,transform] duration-200',
                    'focus-visible:ring-2 focus-visible:ring-violet-500/40',
                    idle && !gridDone ? 'hover:-translate-y-px hover:border-violet-300 hover:shadow-[0_6px_16px_-8px_rgba(124,58,237,0.35)]' : '',
                  ].join(' ')}
                  style={{
                    background: isCorrectTile ? '#ecfdf5' : isWrong ? '#fff1f2' : '#ffffff',
                    border: `1px solid ${isCorrectTile ? '#6ee7b7' : isWrong ? '#fda4af' : 'rgba(15,23,20,0.09)'}`,
                    boxShadow: isCorrectTile ? 'inset 0 0 0 1px rgba(16,185,129,0.15)' : '0 1px 2px rgba(15,23,20,0.05)',
                    cursor: idle && !gridDone ? 'pointer' : 'default',
                  }}
                >
                  <span
                    className="truncate text-[15px] font-semibold"
                    style={{
                      fontFamily: "'Space Grotesk', sans-serif",
                      color: isCorrectTile ? '#047857' : isWrong ? '#e11d48' : '#18181b',
                    }}
                  >
                    {tile.word}
                  </span>
                  {/* Status mark: an empty ring that fills on tap */}
                  <span
                    className={[
                      'shrink-0 h-6 w-6 rounded-full flex items-center justify-center transition-colors duration-200',
                      idle ? 'ring-1 ring-zinc-200 group-hover:ring-violet-300 group-hover:bg-violet-50' : '',
                    ].join(' ')}
                    style={{
                      background: isCorrectTile ? '#10b981' : isWrong ? '#f43f5e' : undefined,
                    }}
                  >
                    {isCorrectTile && (
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
                        <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
                      </motion.span>
                    )}
                    {isWrong && <X className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* ── Action dock: Next unlocks once the family is complete ───── */}
        <div
          className="shrink-0 flex gap-1.5 p-1.5 rounded-[1.4rem]"
          style={{ background: 'rgba(15,23,20,0.04)', border: '1px solid rgba(15,23,20,0.06)' }}
        >
          <button
            type="button"
            onClick={onNext}
            disabled={!gridDone}
            className="group relative flex-1 min-w-0 h-12 pl-1.5 pr-3 rounded-2xl flex items-center gap-2.5 text-left text-white overflow-hidden transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 enabled:hover:-translate-y-px enabled:hover:brightness-110 enabled:active:translate-y-0 enabled:active:scale-[0.985] disabled:cursor-not-allowed"
            style={{
              background: gridDone
                ? `radial-gradient(120% 140% at 0% 0%, rgba(0,255,200,0.22) 0%, transparent 55%), ${HERO_GREEN}`
                : 'rgba(10,50,41,0.28)',
              boxShadow: gridDone ? 'inset 0 1px 0 rgba(255,255,255,0.14), 0 6px 16px -8px rgba(10,50,41,0.6)' : 'none',
            }}
          >
            <span className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.14)' }}>
              {gridDone
                ? <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                : <Lock className="h-3.5 w-3.5" />}
            </span>
            <span className="flex-1 min-w-0 flex flex-col leading-none">
              <span className="text-[14px] font-bold truncate" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                {isLastWord ? 'View Summary' : 'Next Word'}
              </span>
              <span className="text-[10px] font-medium mt-1 truncate" style={{ color: 'rgba(236,253,245,0.75)' }}>
                {gridDone ? 'Family complete' : `Find ${synonyms.length - foundCount} more to unlock`}
              </span>
            </span>
            {gridDone && (
              <kbd className="hidden sm:inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-md text-[10px] font-semibold" style={{ background: 'rgba(255,255,255,0.14)' }}>↵</kbd>
            )}
          </button>

          {!gridDone && (
            <button
              type="button"
              onClick={onNext}
              title="Skip the synonyms and move on"
              aria-label="Skip synonyms"
              className="group shrink-0 h-12 pl-1.5 pr-1.5 sm:pr-4 rounded-2xl flex items-center gap-2.5 bg-white text-left transition-all duration-200 outline-none hover:-translate-y-px active:translate-y-0 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-emerald-600/40"
              style={{
                border: '1px solid rgba(15,23,20,0.1)',
                boxShadow: '0 1px 2px rgba(15,23,20,0.06), 0 4px 12px -6px rgba(15,23,20,0.12)',
              }}
            >
              <span className="relative w-9 h-9 rounded-xl overflow-hidden flex items-center justify-center bg-zinc-100 text-zinc-600 transition-colors duration-200 group-hover:text-white">
                <span className="absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100" style={{ background: HERO_GREEN }} />
                <SkipForward className="relative h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </span>
              <span className="hidden sm:flex flex-col leading-none">
                <span className="text-[13px] font-bold text-zinc-800" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Skip</span>
                <span className="text-[10px] font-medium text-zinc-500 mt-1">{isLastWord ? 'end session' : 'next word'}</span>
              </span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
