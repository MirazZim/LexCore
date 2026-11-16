import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Eye, Lightbulb, Loader2, PenLine, MessageSquareText, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useLearnerMemory, useClearLearnerMemory, useHabitLessons } from '@/hooks/useLearnerMemory';
import type { HabitLesson } from '@/lib/llm';
import { wordDiff } from '@/lib/word-diff';

// "What your coach knows", as a one-on-one with the Professor. Each habit the
// coach noticed is a three-beat lesson built on how people actually learn:
//   1. spot it   — the learner hunts for the mistake first (active recall);
//   2. reveal    — the fix appears marked in the sentence, with the why and a rule;
//   3. commit    — "I'll fix this" (a small public commitment), which fills
//                  the progress bar and moves to the next habit.
// Commitments are remembered per habit in localStorage.

const PURPLE = '#a78bfa';
// Purple dark enough to read on the white thought cloud
const PURPLE_INK = '#6d28d9';
// Each habit gets its own colour so the cards feel distinct, not one long list
const HABIT_COLORS = [
  { main: '#a78bfa', deep: '#7c3aed' },
  { main: '#38bdf8', deep: '#0284c7' },
  { main: '#fbbf24', deep: '#d97706' },
  { main: '#f472b6', deep: '#db2777' },
  { main: '#34d399', deep: '#059669' },
];
const DISPLAY = "'Space Grotesk', sans-serif";
const SERIF = "'Lora', Georgia, serif";
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];
const PROFESSOR_IMG = '/memes/professor%20x.webp';
const PLEDGES_KEY = 'lexcore.habitPledges';

function readPledges(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PLEDGES_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

type Stage = 'spot' | 'revealed' | 'committed';

/** Wrong sentence with the fix marked in place: struck red → bold green. */
function FixedSentence({ wrong, right }: { wrong: string; right: string }) {
  return (
    <>
      {wordDiff(wrong, right).map((p, k, all) => (
        <span key={k}>
          {p.kind === 'same' && <span className="text-zinc-200">{p.text}</span>}
          {/* The wrong word gets struck out by a pen line drawn across it… */}
          {p.kind === 'del' && (
            <motion.span
              className="relative inline-block rounded px-1"
              initial={{ color: '#f4f4f5', backgroundColor: 'rgba(244,63,94,0)' }}
              animate={{ color: 'rgba(253,164,175,0.7)', backgroundColor: 'rgba(244,63,94,0.1)' }}
              transition={{ delay: 0.3, duration: 0.4 }}
            >
              {p.text}
              <motion.span
                aria-hidden
                className="absolute left-0.5 right-0.5 top-1/2 h-[2.5px] -mt-px rounded-full origin-left"
                style={{ background: '#f43f5e' }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ delay: 0.35, duration: 0.35, ease: 'easeOut' }}
              />
            </motion.span>
          )}
          {/* …then the right word pops in and glows for a moment */}
          {p.kind === 'add' && (
            <motion.span
              initial={{ opacity: 0, scale: 0.5, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0, boxShadow: ['0 0 0px rgba(52,211,153,0)', '0 0 18px rgba(52,211,153,0.6)', '0 0 0px rgba(52,211,153,0)'] }}
              transition={{
                delay: 0.8, type: 'spring', stiffness: 420, damping: 16,
                boxShadow: { delay: 0.9, duration: 1.1 },
              }}
              className="inline-block font-bold text-emerald-300 bg-emerald-400/15 rounded px-1"
            >
              {p.text}
            </motion.span>
          )}
          {k < all.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  );
}

/** Quoted bits like 'i' or 'I' become small code-like chips. */
function withChips(text: string, color: string, keyPrefix: string) {
  return text.split(/(['‘’][^'‘’\s][^'‘’]{0,18}['‘’])/).map((part, i) =>
    /^['‘’].+['‘’]$/.test(part)
      ? (
        <span
          key={`${keyPrefix}-${i}`}
          className="inline-block mx-0.5 px-1.5 rounded-md text-[0.85em] font-bold not-italic align-[0.08em]"
          style={{ fontFamily: DISPLAY, color: '#fff', background: `${color}33`, border: `1px solid ${color}66` }}
        >
          {part.slice(1, -1)}
        </span>
      )
      : <span key={`${keyPrefix}-${i}`}>{part}</span>
  );
}

/** The lesson's "why": the **key phrase** is swept in with a highlighter in
 *  the habit's colour and underlined; quoted words become chips. */
function RichWhy({ text, color }: { text: string; color: string }) {
  return (
    <>
      {text.split(/\*\*(.+?)\*\*/).map((part, i) =>
        i % 2 === 1
          ? (
            <motion.span
              key={i}
              initial={{ backgroundSize: '0% 100%' }}
              animate={{ backgroundSize: '100% 100%' }}
              transition={{ duration: 0.7, delay: 0.45, ease: 'easeOut' }}
              className="font-semibold text-white underline decoration-2 underline-offset-[6px] rounded-sm px-0.5"
              style={{
                backgroundImage: `linear-gradient(transparent 58%, ${color}59 58%)`,
                backgroundRepeat: 'no-repeat',
                textDecorationColor: color,
                boxDecorationBreak: 'clone',
                WebkitBoxDecorationBreak: 'clone',
              }}
            >
              {withChips(part, color, `k${i}`)}
            </motion.span>
          )
          : <span key={i}>{withChips(part, color, `p${i}`)}</span>
      )}
    </>
  );
}

/** A comic thought cloud: puffy white bubble whose text swaps with a soft
 *  fade. The trailing circles that lead to his head are drawn by the caller. */
function Thought({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      <div
        className="relative rounded-[26px] bg-white px-4 py-3"
        style={{ boxShadow: '0 12px 30px -10px rgba(0,0,0,0.55)' }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={id}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="text-[14px] leading-snug font-medium text-zinc-800 text-center"
          >
            {children}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

// Where his head is in the picture, as a share of the image's width/height.
// The thought cloud and its trail are placed from here, so they always meet
// his head whatever size the picture renders at.
const HEAD_TOP = '8%';
const HEAD_X = 52;

function ProfessorPortrait({ thought }: { thought: React.ReactNode }) {
  return (
    <div
      className="relative h-full min-h-[320px] overflow-hidden rounded-2xl"
      style={{ background: 'linear-gradient(to bottom, #15112a 0%, #2c2350 30%, #8f82b9 100%)' }}
    >
      {/* Picture hangs from a fixed line below the cloud; if the card is
          short, his chair is cropped instead of the card growing to fit */}
      <div className="absolute inset-x-0" style={{ top: 112 }}>
        <img
          src={PROFESSOR_IMG}
          alt="Professor X"
          className="block w-full h-auto"
          style={{
            maskImage: 'linear-gradient(to bottom, transparent, black 22%)',
            WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 22%)',
          }}
        />

        {/* Trail of bubbles from his head up to the cloud */}
        {[{ s: 6, up: 6, dx: 0 }, { s: 9, up: 20, dx: -3 }, { s: 13, up: 38, dx: -7 }].map((d, i) => (
          <motion.span
            key={i}
            aria-hidden
            className="absolute rounded-full bg-white"
            style={{
              width: d.s, height: d.s,
              top: `calc(${HEAD_TOP} - ${d.up + d.s}px)`,
              left: `calc(${HEAD_X}% + ${d.dx}px)`,
              boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
            }}
            animate={{ y: [0, -2, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.3 }}
          />
        ))}

        {/* The cloud itself, just above the trail */}
        <div className="absolute inset-x-3" style={{ bottom: `calc(100% - ${HEAD_TOP} + 54px)` }}>{thought}</div>
      </div>

      <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(to top, rgba(10,8,20,0.95) 0%, rgba(10,8,20,0.15) 30%, transparent 45%)' }} />
      <div className="absolute bottom-0 inset-x-0 p-4">
        <p className="text-[18px] font-bold text-white leading-tight" style={{ fontFamily: DISPLAY }}>Professor X</p>
      </div>
    </div>
  );
}

function Lessons({ lessons }: { lessons: HabitLesson[] }) {
  const [pledges, setPledges] = useState<string[]>(readPledges);
  const firstOpen = lessons.findIndex(l => !pledges.includes(l.title));
  const [idx, setIdx] = useState(firstOpen === -1 ? 0 : firstOpen);
  const lesson = lessons[Math.min(idx, lessons.length - 1)];
  const hasExample = !!(lesson.wrong && lesson.right);
  const committed = pledges.includes(lesson.title);
  const [revealed, setRevealed] = useState(false);
  const stage: Stage = committed ? 'committed' : revealed || !hasExample ? 'revealed' : 'spot';

  useEffect(() => { setRevealed(false); }, [idx]);

  const doneCount = lessons.filter(l => pledges.includes(l.title)).length;
  const allDone = doneCount === lessons.length;

  const commit = () => {
    const next = [...new Set([...pledges, lesson.title])];
    setPledges(next);
    try { localStorage.setItem(PLEDGES_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
    // Move on to the next habit still waiting for a commitment
    const after = lessons.findIndex((l, i) => i > idx && !next.includes(l.title));
    const before = lessons.findIndex(l => !next.includes(l.title));
    const target = after !== -1 ? after : before;
    if (target !== -1) setTimeout(() => setIdx(target), 900);
  };

  // Start the whole set again: forget these commitments, back to habit 1
  const redo = () => {
    const titles = new Set(lessons.map(l => l.title));
    const next = pledges.filter(t => !titles.has(t));
    setPledges(next);
    try { localStorage.setItem(PLEDGES_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
    setRevealed(false);
    setIdx(0);
  };

  const color = HABIT_COLORS[idx % HABIT_COLORS.length];
  const speech =
    allDone && committed
      ? <>All done. <span className="font-bold" style={{ color: color.deep }}>I'll be watching your next sentences.</span></>
      : stage === 'spot'
        ? <>You keep making this one. <span className="font-bold" style={{ color: color.deep }}>Can you spot it?</span></>
        : stage === 'revealed'
          ? <>Here's what's going on. <span className="font-bold" style={{ color: color.deep }}>Read this one carefully.</span></>
          : <>Good. <span className="font-bold" style={{ color: color.deep }}>I'll notice if it comes back.</span></>;
  const thought = <Thought id={`${idx}-${stage}-${allDone}`}>{speech}</Thought>;

  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,15rem)_1fr]">
      {/* Portrait with his thought (desktop) */}
      <div className="hidden lg:block">
        <ProfessorPortrait thought={thought} />
      </div>

      <div className="min-w-0 flex flex-col gap-4">
        {/* Phones: small portrait with the thought beside it */}
        <div className="lg:hidden flex items-center gap-4 pt-3">
          <img
            src={PROFESSOR_IMG}
            alt="Professor X"
            className="w-14 h-14 shrink-0 rounded-full object-cover object-top"
            style={{ border: `2px solid ${PURPLE}` }}
          />
          <div className="relative flex-1 min-w-0">
            <span aria-hidden className="absolute -left-3 top-1/2 w-2 h-2 rounded-full bg-white" />
            <span aria-hidden className="absolute -left-1 top-[40%] w-3 h-3 rounded-full bg-white" />
            {thought}
          </div>
        </div>

        {/* The lesson */}
        <AnimatePresence mode="wait">
          <motion.div
            key={idx}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="relative overflow-hidden flex-1 rounded-2xl p-5 sm:p-6 flex flex-col"
            style={{
              background: `radial-gradient(120% 90% at 100% 0%, ${color.main}2e, transparent 55%), linear-gradient(160deg, ${color.deep}24, rgba(255,255,255,0.02) 65%)`,
              border: `1px solid ${color.main}40`,
              boxShadow: `0 20px 50px -30px ${color.main}66`,
            }}
          >
            <div className="flex items-center gap-3">
              <span
                className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-[15px] font-black text-white"
                style={{ background: `linear-gradient(135deg, ${color.main}, ${color.deep})`, fontFamily: DISPLAY }}
              >
                {idx + 1}
              </span>
              {/* Title stays hidden until the reveal: it would give the answer away */}
              <h3 className="flex-1 min-w-0 text-[22px] sm:text-[26px] font-bold leading-tight text-white" style={{ fontFamily: DISPLAY }}>
                {stage === 'spot' ? 'Find the mistake' : lesson.title}
              </h3>
              {committed && (
                <span className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center bg-emerald-400/15" title="Committed">
                  <Check className="h-4 w-4 text-emerald-300" strokeWidth={3} />
                </span>
              )}
            </div>

            {/* The explanation is the heart of the lesson: the Professor's
                words as a quote, key phrase swept in highlighter */}
            {stage !== 'spot' && lesson.why && (
              <motion.figure
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: EASE }}
                className="relative mt-5 pl-12 sm:pl-14 pr-2"
              >
                <span
                  aria-hidden
                  className="absolute left-0 -top-3 text-[72px] sm:text-[84px] leading-none font-bold select-none"
                  style={{ fontFamily: SERIF, color: color.main, textShadow: `0 0 30px ${color.main}80` }}
                >
                  “
                </span>
                <blockquote className="text-[20px] sm:text-[22px] leading-[1.5] text-zinc-50" style={{ fontFamily: SERIF }}>
                  <RichWhy text={lesson.why} color={color.main} />
                </blockquote>
                <figcaption className="mt-2 text-[12px] font-semibold tracking-wide" style={{ color: `${color.main}cc` }}>
                  — Professor X
                </figcaption>
              </motion.figure>
            )}

            {hasExample && (
              <div className="mt-4 rounded-xl px-4 py-3.5" style={{ background: 'rgba(0,0,0,0.3)', border: `1px solid ${color.main}26` }}>
                <p className="text-[18px] sm:text-[19px] leading-relaxed" style={{ fontFamily: DISPLAY }}>
                  {stage === 'spot'
                    ? <span className="text-zinc-100">{lesson.wrong}</span>
                    : <FixedSentence wrong={lesson.wrong} right={lesson.right} />}
                </p>
              </div>
            )}

            {stage !== 'spot' && lesson.rule && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
                className="mt-3 flex items-start gap-2.5 rounded-xl px-4 py-3"
                style={{ background: 'rgba(250,204,21,0.07)', border: '1px solid rgba(250,204,21,0.2)' }}
              >
                <Lightbulb className="h-4 w-4 shrink-0 mt-0.5 text-yellow-300" />
                <p className="text-[14.5px] leading-snug text-yellow-50">{lesson.rule}</p>
              </motion.div>
            )}

            <div className="flex-1 min-h-4" />

            {/* One clear action per beat */}
            <div className="mt-5">
              {stage === 'spot' && (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full text-[14px] font-bold text-white transition-transform hover:-translate-y-px"
                  style={{ background: `linear-gradient(135deg, ${color.main}, ${color.deep})`, boxShadow: `0 10px 30px -10px ${color.deep}b3` }}
                >
                  <Eye className="h-4 w-4" /> Show the fix
                </button>
              )}
              {stage === 'revealed' && (
                <button
                  type="button"
                  onClick={commit}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full text-[14px] font-bold text-zinc-950 transition-transform hover:-translate-y-px"
                  style={{ background: 'linear-gradient(135deg, #6ee7b7, #10b981)', boxShadow: '0 10px 30px -10px rgba(16,185,129,0.7)' }}
                >
                  <Check className="h-4 w-4" strokeWidth={3} /> I'll fix this
                </button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Progress: committed habits fill the bar; dots jump between habits */}
        <div className="flex items-center gap-4">
          {doneCount > 0 && (
            <button
              type="button"
              onClick={redo}
              className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12px] font-bold text-zinc-300 transition-colors hover:text-white hover:bg-white/[0.06]"
              style={{ border: '1px solid rgba(255,255,255,0.12)' }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Redo
            </button>
          )}
          <span className="text-[12px] font-bold tabular-nums text-zinc-400">{doneCount}/{lessons.length}</span>
          <div className="flex-1">
            <div className="h-1.5 rounded-full overflow-hidden bg-white/[0.06]">
              <motion.div
                className="h-full rounded-full"
                style={{ background: `linear-gradient(90deg, ${HABIT_COLORS.map(c => c.main).join(', ')})` }}
                initial={false}
                animate={{ width: `${(doneCount / lessons.length) * 100}%` }}
                transition={{ duration: 0.6, ease: EASE }}
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {lessons.map((l, i) => {
              const done = pledges.includes(l.title);
              const c = HABIT_COLORS[i % HABIT_COLORS.length].main;
              return (
                <button
                  key={l.title + i}
                  type="button"
                  onClick={() => setIdx(i)}
                  aria-label={`Habit ${i + 1}`}
                  className="h-2.5 rounded-full transition-all"
                  style={{
                    width: i === idx ? 22 : 10,
                    background: done || i === idx ? c : 'rgba(255,255,255,0.15)',
                    opacity: done && i !== idx ? 0.6 : 1,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CoachMemoryCard() {
  const { data, isLoading, isError } = useLearnerMemory();
  const clear = useClearLearnerMemory();
  const [confirming, setConfirming] = useState(false);

  const bullets = (data?.summary ?? '')
    .split('\n')
    .map(l => l.replace(/^\s*[-•]\s*/, '').trim())
    .filter(Boolean);
  const notes = data?.recentNotes ?? [];
  // Lessons come from the merged profile; before it exists, from the notes
  const habits = bullets.length ? bullets : notes.map(n => n.note);
  const lessonsQuery = useHabitLessons(habits);
  const lessons = lessonsQuery.data ?? [];

  const isEmpty = !isLoading && !isError && habits.length === 0;
  const hasContent = !isLoading && !isError && !isEmpty;

  const handleClear = async () => {
    if (!confirming) { setConfirming(true); return; }
    try {
      await clear.mutateAsync();
      try { localStorage.removeItem(PLEDGES_KEY); } catch { /* storage blocked */ }
      toast.success('Your coach has forgotten everything');
    } catch {
      toast.error('Could not clear coach memory');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="relative overflow-hidden rounded-[1.75rem] p-5 sm:p-7"
      style={{
        background:
          'radial-gradient(90% 60% at 0% 0%, rgba(124,58,237,0.16), transparent 60%),' +
          'radial-gradient(60% 50% at 100% 100%, rgba(16,185,129,0.06), transparent 60%),' +
          '#0c0b12',
        border: '1px solid rgba(167,139,250,0.18)',
        boxShadow: '0 30px 80px -30px rgba(0,0,0,0.8)',
      }}
    >
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4">
        <h2 className="min-w-0 text-[21px] sm:text-[26px] font-bold leading-tight tracking-tight text-white" style={{ fontFamily: DISPLAY }}>
          {hasContent && lessons.length
            ? <><span style={{ color: PURPLE }}>{lessons.length} habit{lessons.length > 1 ? 's' : ''}</span> holding your English back</>
            : 'What your coach knows'}
        </h2>
        {hasContent && (
          <div className="shrink-0 flex items-center gap-1.5">
            {confirming && (
              <button type="button" onClick={() => setConfirming(false)} className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-300 px-2 py-1">
                Keep it
              </button>
            )}
            <button
              type="button"
              onClick={handleClear}
              onBlur={() => setConfirming(false)}
              disabled={clear.isPending}
              title="Clear memory"
              aria-label="Clear memory"
              className="inline-flex items-center gap-1.5 h-8 rounded-full text-[11px] font-bold transition-colors disabled:opacity-50"
              style={confirming
                ? { padding: '0 12px', background: 'rgba(239,68,68,0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.35)' }
                : { width: 32, justifyContent: 'center', color: '#71717a', border: '1px solid rgba(255,255,255,0.08)' }}
            >
              {clear.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              {confirming && 'Forget everything?'}
            </button>
          </div>
        )}
      </div>

      {/* ── Loading ────────────────────────────────────────────── */}
      {(isLoading || (hasContent && lessonsQuery.isLoading)) && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,15rem)_1fr]">
          <div className="hidden lg:block h-[300px] rounded-2xl bg-white/[0.03] animate-pulse" />
          <div className="flex flex-col gap-4">
            <p className="flex items-center gap-2 text-[14px] text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin" style={{ color: PURPLE }} /> The Professor is reading your sentences…
            </p>
            <div className="h-60 rounded-2xl bg-white/[0.03] animate-pulse" />
          </div>
        </div>
      )}

      {/* ── Not deployed yet ───────────────────────────────────── */}
      {isError && (
        <p className="mt-6 rounded-2xl px-5 py-4 text-sm text-zinc-500" style={{ background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.08)' }}>
          Coach memory isn't switched on yet — it appears once the latest update is deployed.
        </p>
      )}

      {/* ── Nothing yet ────────────────────────────────────────── */}
      {isEmpty && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,15rem)_1fr]">
          <div className="hidden lg:block">
            <ProfessorPortrait thought={<Thought id="empty">Write me a few sentences. <span className="font-bold" style={{ color: PURPLE_INK }}>I'll find your habits.</span></Thought>} />
          </div>
          <div className="flex flex-col justify-center gap-4">
            <div className="lg:hidden pt-3">
              <Thought id="empty-m">Write me a few sentences. <span className="font-bold" style={{ color: PURPLE_INK }}>I'll find your habits.</span></Thought>
            </div>
            <p className="text-[15px] leading-relaxed text-zinc-300">
              Practise in the labs. Professor X spots the mistakes you keep making and turns each one into a short lesson here.
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { Icon: MessageSquareText, label: 'Generation Lab' },
                { Icon: PenLine, label: 'Writing Lab' },
              ].map(({ Icon, label }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold text-zinc-300"
                  style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  <Icon className="h-3.5 w-3.5" style={{ color: PURPLE }} /> {label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {hasContent && !lessonsQuery.isLoading && (
        <>
          {lessons.length > 0 ? (
            <Lessons key={lessons.map(l => l.title).join('|')} lessons={lessons} />
          ) : lessonsQuery.isError ? (
            // AI unavailable: still show what the coach noticed
            <div className="mt-6 rounded-2xl p-5" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <p className="text-[13px] text-zinc-500 mb-3">Couldn't write the lessons right now. Here's what your coach noticed:</p>
              <ul className="space-y-2">
                {habits.map((h, i) => (
                  <li key={i} className="flex gap-2.5 text-[14.5px] leading-snug text-zinc-200">
                    <span className="mt-[7px] w-1.5 h-1.5 rounded-full shrink-0" style={{ background: PURPLE }} />
                    {h}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => lessonsQuery.refetch()}
                className="mt-4 text-[12px] font-bold px-3 py-1.5 rounded-full"
                style={{ color: PURPLE, border: '1px solid rgba(167,139,250,0.3)' }}
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,15rem)_1fr]">
              <div className="hidden lg:block">
                <ProfessorPortrait thought={<Thought id="clean">Your writing is clean. <span className="font-bold" style={{ color: PURPLE_INK }}>I'm still watching.</span></Thought>} />
              </div>
              <div className="flex flex-col justify-center gap-4">
                <div className="lg:hidden pt-3">
                  <Thought id="clean-m">Your writing is clean. <span className="font-bold" style={{ color: PURPLE_INK }}>I'm still watching.</span></Thought>
                </div>
                <p className="text-[15px] leading-relaxed text-zinc-300">No habits worth a lesson right now. Keep writing — new ones show up here.</p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
