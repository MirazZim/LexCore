// The screens of the night ritual. Presentational: NightRitual owns the draft.

import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Archive, Lock, Moon, Shuffle, Star } from 'lucide-react';
import { NIGHT } from './NightTheme';
import { MOOD_FACES, feelingsFor, isVaguePlan, type Feeling, type GratitudeStyle } from '@/lib/journal/content';
import { countWords } from '@/lib/journal/text-stats';
import type { JournalWorry, PlanItem } from '@/lib/journal/types';
import type { Word } from '@/lib/types';
import type { Skill } from '@/lib/journal/skills';

export const fade = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0 },
  transition: { duration: 0.6, ease: 'easeOut' },
} as const;

/** Small dots at the top of the ritual: where you are, without a countdown feel. */
export function StepDots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex items-center justify-center gap-2 pt-6" aria-label={`Step ${current + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <motion.span key={i} className="rounded-full"
          animate={{
            width: i === current ? 22 : 6,
            opacity: i <= current ? 1 : 0.35,
            backgroundColor: i <= current ? NIGHT.accent : 'rgba(255,255,255,0.25)',
          }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          style={{ height: 6 }} />
      ))}
    </div>
  );
}

export function StepShell({ title, hint, children, footer }: { title: ReactNode; hint?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <motion.div {...fade} className="w-full max-w-[640px] mx-auto px-5 py-10 sm:py-16">
      <h2 className="text-2xl sm:text-[28px] leading-snug" style={{ color: NIGHT.text, fontFamily: "ui-serif, Georgia, serif" }}>{title}</h2>
      {hint && <p className="text-sm mt-2" style={{ color: NIGHT.faint }}>{hint}</p>}
      <div className="mt-8">{children}</div>
      {footer && <div className="mt-10 flex flex-wrap items-center gap-4">{footer}</div>}
    </motion.div>
  );
}

// --- 1. Arrive ----------------------------------------------------------------

export function ArriveStep({ late, showSleepPrepTip, ifThenPlan, lesson, deepNight, onBegin, onFullPage, onSleepPrep }: {
  late: boolean;
  showSleepPrepTip: boolean;
  ifThenPlan: string | null;
  /** The new skill of the week, shown on the week's first page (a 30-second read) */
  lesson?: (Skill & { level: number }) | null;
  deepNight?: number | null;
  onBegin: () => void;
  onFullPage: () => void;
  onSleepPrep: () => void;
}) {
  return (
    <motion.div {...fade} className="min-h-[80vh] flex flex-col items-center justify-center text-center px-6">
      <BreathingMoon />
      {late && <p className="mt-3 text-sm" style={{ color: NIGHT.muted }}>It's late. Let's keep tonight short.</p>}
      {ifThenPlan && !late && !lesson && <p className="mt-3 text-sm italic" style={{ color: NIGHT.faint }}>{ifThenPlan}</p>}
      {deepNight && <p className="mt-3 text-sm" style={{ color: NIGHT.accent }}>Deep Write · night {deepNight} of 4</p>}
      {lesson && (
        <div className="nj-card mt-8 p-5 max-w-md text-left">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: NIGHT.accent }}>This week's skill</p>
          <p className="mt-2 text-lg" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>{lesson.title}</p>
          <p className="mt-2 text-sm" style={{ color: NIGHT.muted }}>{lesson.level >= 2 ? lesson.level2 : lesson.lesson}</p>
          <p className="mt-2 text-sm italic" style={{ color: NIGHT.faint }}>{lesson.example}</p>
        </div>
      )}
      <button type="button" className="nj-btn mt-10" onClick={onBegin}>Begin</button>
      {late && <button type="button" className="nj-link mt-4" onClick={onFullPage}>Write the full page anyway</button>}
      {showSleepPrepTip && (
        <button type="button" className="nj-link mt-6 text-xs" onClick={onSleepPrep}>
          Tip: do Sleep Prep first, then use those words here.
        </button>
      )}
    </motion.div>
  );
}

/** Grows for 4 seconds (breathe in), shrinks for 4 (breathe out), as long as you like. */
function BreathingMoon() {
  const [inhale, setInhale] = useState(true);
  useEffect(() => {
    const id = setInterval(() => setInhale(v => !v), 4000);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <div className="relative flex items-center justify-center" style={{ width: 200, height: 200 }}>
        <motion.div className="nj-motion absolute rounded-full"
          style={{ width: 200, height: 200, background: 'radial-gradient(circle, rgba(245,201,122,0.18), transparent 70%)' }}
          animate={{ scale: inhale ? 1.15 : 0.75, opacity: inhale ? 1 : 0.5 }}
          transition={{ duration: 4, ease: 'easeInOut' }} />
        <motion.div className="nj-motion rounded-full flex items-center justify-center"
          style={{ width: 110, height: 110, background: NIGHT.accentSoft, border: '1px solid rgba(245,201,122,0.18)' }}
          animate={{ scale: inhale ? 1.25 : 0.95 }}
          transition={{ duration: 4, ease: 'easeInOut' }}>
          <Moon className="w-10 h-10" style={{ color: NIGHT.accent }} />
        </motion.div>
      </div>
      <motion.p key={String(inhale)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }}
        className="mt-6 text-lg" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>
        {inhale ? 'Breathe in…' : '…and out.'}
      </motion.p>
    </>
  );
}

// --- 2. Feeling ---------------------------------------------------------------

export function FeelingStep({ mood, feeling, nightsWritten, onMood, onFeeling, onNext }: {
  mood: number | null;
  feeling: string | null;
  nightsWritten: number;
  onMood: (m: number) => void;
  onFeeling: (f: string | null) => void;
  onNext: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const words: Feeling[] = mood ? feelingsFor(mood, nightsWritten, showAll) : [];
  const picked = words.find(w => w.word === feeling) ?? (feeling ? feelingsFor(mood ?? 3, nightsWritten, true).find(w => w.word === feeling) : undefined);

  return (
    <StepShell title="How was today?" hint="Tap a face, then pick the word that fits best."
      footer={<>
        <button type="button" className="nj-btn" disabled={!mood} onClick={onNext}>Continue</button>
        {mood && !feeling && <button type="button" className="nj-link" onClick={onNext}>Skip the word</button>}
      </>}>
      <div className="flex justify-between max-w-sm">
        {MOOD_FACES.map((face, i) => (
          <motion.button key={face} type="button" aria-label={`Mood ${i + 1} of 5`}
            onClick={() => { onMood(i + 1); onFeeling(null); }}
            whileHover={{ scale: 1.15, y: -3 }} whileTap={{ scale: 0.9 }}
            animate={{ opacity: mood && mood !== i + 1 ? 0.35 : 1, scale: mood === i + 1 ? 1.12 : 1 }}
            className="text-4xl rounded-2xl p-2"
            style={{
              background: mood === i + 1 ? NIGHT.accentSoft : 'transparent',
              boxShadow: mood === i + 1 ? '0 0 30px rgba(245,201,122,0.25)' : 'none',
            }}>
            {face}
          </motion.button>
        ))}
      </div>
      {mood && (
        <motion.div {...fade} className="mt-8">
          <div className="flex flex-wrap gap-2">
            {words.map(w => (
              <button key={w.word} type="button" className="nj-chip" data-on={feeling === w.word}
                onClick={() => onFeeling(feeling === w.word ? null : w.word)}>
                {w.word}
              </button>
            ))}
            <button type="button" className="nj-link ml-1" onClick={() => setShowAll(v => !v)}>
              {showAll ? 'Fewer words' : 'More words'}
            </button>
          </div>
          {picked && (
            <p className="mt-4 text-sm" style={{ color: NIGHT.muted }}>
              <span style={{ color: NIGHT.accent }}>{picked.word}</span>: {picked.meaning}
            </p>
          )}
        </motion.div>
      )}
    </StepShell>
  );
}

// --- 3. Yesterday ---------------------------------------------------------------

export function YesterdayStep({ plan, worries, onMark, onWorry, onNext }: {
  plan: PlanItem[];
  worries: JournalWorry[];
  onMark: (index: number, done: boolean) => void;
  /** actual = null means "it didn't happen" */
  onWorry: (id: string, actual: number | null) => void;
  onNext: () => void;
}) {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [answered, setAnswered] = useState<Record<string, string>>({});
  return (
    <StepShell title={plan.length ? 'Last night you planned:' : 'Before you write'}
      hint={plan.length ? 'Did you do them?' : undefined}
      footer={<button type="button" className="nj-btn" onClick={onNext}>Continue</button>}>
      <div className="space-y-3">
        {plan.map((p, i) => (
          <div key={i} className="nj-card px-4 py-3 flex items-center gap-3 flex-wrap">
            <p className="flex-1 min-w-[10rem]" style={{ color: NIGHT.text }}>{p.text}</p>
            <button type="button" className="nj-chip" data-on={p.done === true} onClick={() => onMark(i, true)}>Done</button>
            <button type="button" className="nj-chip" data-on={p.done === false} onClick={() => onMark(i, false)}>Not today</button>
          </div>
        ))}
      </div>
      {worries.length > 0 && (
        <div className={plan.length ? 'mt-10' : ''}>
          <p className="text-sm mb-3" style={{ color: NIGHT.muted }}>You worried about these. How did they actually go?</p>
          <div className="space-y-3">
            {worries.map(w => (
              <div key={w.id} className="nj-card px-4 py-3">
                <p style={{ color: NIGHT.text }}>{w.text}</p>
                {answered[w.id] ? (
                  <p className="text-xs mt-2" style={{ color: NIGHT.accent }}>{answered[w.id]}</p>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs" style={{ color: NIGHT.faint }}>
                    <span>You expected {w.predicted ?? '?'}/10. It really was:</span>
                    <input type="range" min={1} max={10} value={ratings[w.id] ?? 5}
                      onChange={e => setRatings(r => ({ ...r, [w.id]: Number(e.target.value) }))} />
                    <span className="tabular-nums" style={{ color: NIGHT.accent }}>{ratings[w.id] ?? 5}/10</span>
                    <button type="button" className="nj-chip" onClick={() => {
                      const actual = ratings[w.id] ?? 5;
                      onWorry(w.id, actual);
                      setAnswered(a => ({
                        ...a,
                        [w.id]: w.predicted !== null && actual < w.predicted ? 'Better than you feared.' : 'Saved.',
                      }));
                    }}>Save</button>
                    <button type="button" className="nj-link" onClick={() => {
                      onWorry(w.id, null);
                      setAnswered(a => ({ ...a, [w.id]: "Okay. It didn't happen." }));
                    }}>It didn't happen</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </StepShell>
  );
}

// --- 4. Write -------------------------------------------------------------------

export function WriteStep({
  question, banner, skillLabel, freeWrite, canShuffle, body, words, isPrivate, startedAt,
  onShuffle, onUsualQuestion, onFreeWrite, onBody, onPrivate, onNext,
}: {
  question: string | null;
  banner?: string | null;
  skillLabel?: string | null;
  /** Shown on hard days: swap the gentle question for the usual one */
  onUsualQuestion?: () => void;
  freeWrite: boolean;
  canShuffle: boolean;
  body: string;
  words: Word[];
  isPrivate: boolean;
  startedAt: number;
  onShuffle: () => void;
  onFreeWrite: (v: boolean) => void;
  onBody: (v: string) => void;
  onPrivate: (v: boolean) => void;
  onNext: () => void;
}) {
  const [openWord, setOpenWord] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  const minutes = Math.floor((now - startedAt) / 60000);
  const count = countWords(body);
  const shownWord = words.find(w => w.id === openWord);

  return (
    <motion.div {...fade} className="w-full max-w-[640px] mx-auto px-5 py-10 sm:py-14">
      {skillLabel && <p className="text-xs mb-3" style={{ color: NIGHT.faint }}>{skillLabel}</p>}
      {banner && !freeWrite && <p className="text-sm mb-4" style={{ color: NIGHT.accent }}>{banner}</p>}
      {!freeWrite && question ? (
        <div>
          <h2 className="text-2xl leading-snug" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>{question}</h2>
          <div className="flex gap-4 mt-3">
            {canShuffle && (
              <button type="button" className="nj-link inline-flex items-center gap-1" onClick={onShuffle}>
                <Shuffle className="w-3.5 h-3.5" /> Another question
              </button>
            )}
            {onUsualQuestion && (
              <button type="button" className="nj-link" onClick={onUsualQuestion}>Use the usual question</button>
            )}
            <button type="button" className="nj-link" onClick={() => onFreeWrite(true)}>Write freely</button>
          </div>
        </div>
      ) : (
        <button type="button" className="nj-link" onClick={() => onFreeWrite(false)}>Show a question</button>
      )}

      {words.length > 0 && (
        <div className="mt-8">
          <p className="text-xs mb-2" style={{ color: NIGHT.faint }}>Tonight's words. Use one if it fits.</p>
          <div className="flex flex-wrap gap-2">
            {words.map(w => (
              <button key={w.id} type="button" className="nj-chip" data-on={openWord === w.id}
                onClick={() => setOpenWord(openWord === w.id ? null : w.id)}>{w.word}</button>
            ))}
          </div>
          {shownWord && <p className="text-sm mt-3" style={{ color: NIGHT.muted }}>{shownWord.definition}</p>}
        </div>
      )}

      <div className="nj-paper mt-8">
      <textarea
        className="nj-writing min-h-[45vh]"
        value={body}
        onChange={e => onBody(e.target.value.slice(0, 10000))}
        placeholder="Start with one sentence about today."
        spellCheck={false}
        autoCorrect="off"
        autoComplete="off"
        autoFocus
      />
      </div>

      <p className="text-xs mt-4" style={{ color: NIGHT.faint }}>
        Stuck on a word? Write it in Bangla inside [brackets]. You'll get the English word in the morning.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button type="button" className="nj-btn" disabled={count < 3} onClick={onNext}>Continue</button>
        <label className="inline-flex items-center gap-2 text-sm cursor-pointer" style={{ color: NIGHT.muted }}>
          <input type="checkbox" checked={isPrivate} onChange={e => onPrivate(e.target.checked)} />
          <Lock className="w-3.5 h-3.5" /> Just for me (the AI won't read this page).
        </label>
      </div>
      <p className="text-xs mt-4 tabular-nums" style={{ color: NIGHT.faint }}>
        {count} word{count === 1 ? '' : 's'} · {minutes} min
        {minutes >= 7 && ' · You can wrap up whenever you\'re ready.'}
      </p>
    </motion.div>
  );
}

// --- 5. Park --------------------------------------------------------------------

function ListInputs({ items, max, maxLength, placeholder, onChange, nudge }: {
  items: string[];
  max: number;
  maxLength: number;
  placeholder: string;
  onChange: (items: string[]) => void;
  nudge?: (text: string) => string | null;
}) {
  const rows = items.length < max && (items.length === 0 || items[items.length - 1].trim()) ? [...items, ''] : items;
  return (
    <div className="space-y-2">
      {rows.map((v, i) => {
        const hint = nudge && v.trim() ? nudge(v) : null;
        return (
          <div key={i}>
            <input className="nj-input" value={v} maxLength={maxLength} placeholder={placeholder}
              onChange={e => {
                // Empty rows are dropped when the page is saved
                const next = [...rows];
                next[i] = e.target.value;
                onChange(next);
              }} />
            {hint && <p className="text-xs mt-1 ml-1" style={{ color: NIGHT.faint }}>{hint}</p>}
          </div>
        );
      })}
    </div>
  );
}

export interface DraftWorry { text: string; date: string | null; predicted: number }

/** A worry, plus (optionally) when the feared thing happens and how bad it's expected to be. */
function WorryInputs({ items, tomorrow, maxDate, onChange }: {
  items: DraftWorry[];
  tomorrow: string;
  maxDate: string;
  onChange: (items: DraftWorry[]) => void;
}) {
  const rows = items.length < 5 && (items.length === 0 || items[items.length - 1].text.trim())
    ? [...items, { text: '', date: null, predicted: 5 }]
    : items;
  const setRow = (i: number, patch: Partial<DraftWorry>) => {
    const next = [...rows];
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {rows.map((w, i) => (
        <div key={i}>
          <input className="nj-input" value={w.text} maxLength={140} placeholder="A worry…"
            onChange={e => setRow(i, { text: e.target.value })} />
          {w.text.trim() && (
            <div className="mt-2 ml-1 text-xs" style={{ color: NIGHT.faint }}>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={!!w.date} onChange={e => setRow(i, { date: e.target.checked ? tomorrow : null })} />
                Is this about something coming up?
              </label>
              {w.date && (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <input type="date" className="nj-input !w-auto !py-1.5" value={w.date} min={tomorrow} max={maxDate}
                    onChange={e => setRow(i, { date: e.target.value || tomorrow })} />
                  <span>How bad do you expect it to be?</span>
                  <input type="range" min={1} max={10} value={w.predicted}
                    onChange={e => setRow(i, { predicted: Number(e.target.value) })} />
                  <span className="tabular-nums" style={{ color: NIGHT.accent }}>{w.predicted}/10</span>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function ParkStep({ worries, plan, tomorrow, maxDate, onWorries, onPlan, onNext }: {
  worries: DraftWorry[];
  plan: string[];
  tomorrow: string;
  maxDate: string;
  onWorries: (w: DraftWorry[]) => void;
  onPlan: (p: string[]) => void;
  onNext: () => void;
}) {
  const [boxClosed, setBoxClosed] = useState(false);
  return (
    <StepShell
      title={boxClosed ? "Tomorrow's plan" : 'Anything still on your mind?'}
      hint={boxClosed
        ? 'Up to 3. Make each one specific: when, where, or how.'
        : "Put it in the box. It'll be here tomorrow."}
      footer={boxClosed
        ? <button type="button" className="nj-btn" onClick={onNext}>Continue</button>
        : <>
            <button type="button" className="nj-btn" onClick={() => setBoxClosed(true)}>
              <Archive className="w-4 h-4" /> {worries.some(w => w.text.trim()) ? 'Close the box' : 'Nothing tonight'}
            </button>
          </>}>
      {!boxClosed ? (
        <WorryInputs items={worries} tomorrow={tomorrow} maxDate={maxDate} onChange={onWorries} />
      ) : (
        <>
          {worries.some(w => w.text.trim()) && (
            <div className="mb-8">
              <div className="relative h-10 mb-2">
                {worries.filter(w => w.text.trim()).map((w, i) => (
                  <motion.span key={i} className="nj-motion nj-chip absolute left-0 top-0 whitespace-nowrap"
                    initial={{ x: i * 18, y: 0, opacity: 1, scale: 1 }}
                    animate={{ x: 0, y: 16, opacity: 0, scale: 0.4 }}
                    transition={{ duration: 1.4, delay: i * 0.25, ease: 'easeIn' }}>
                    {w.text.slice(0, 30)}
                  </motion.span>
                ))}
              </div>
              <motion.div className="flex items-center gap-2 text-sm" style={{ color: NIGHT.faint }}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 0.8 }}>
                <motion.span className="nj-motion" animate={{ scale: [1, 1.25, 1] }} transition={{ delay: 1.4, duration: 0.8 }}>
                  <Archive className="w-4 h-4" style={{ color: NIGHT.accent }} />
                </motion.span>
                Your worries are in the box for tonight.
              </motion.div>
            </div>
          )}
          <ListInputs items={plan} max={3} maxLength={120} placeholder="e.g. Call Rahim at 10 about the job"
            onChange={onPlan} nudge={t => (isVaguePlan(t) ? 'Make it specific: when, where, or how?' : null)} />
        </>
      )}
    </StepShell>
  );
}

// --- 6. Good things -------------------------------------------------------------

export function GoodThingsStep({ style, items, why, onItems, onWhy, onNext }: {
  style: GratitudeStyle;
  items: string[];
  why: string;
  onItems: (v: string[]) => void;
  onWhy: (v: string) => void;
  onNext: () => void;
}) {
  const filled = Array.from({ length: style.count }, (_, i) => items[i] ?? '');
  return (
    <StepShell title={style.prompt}
      footer={<button type="button" className="nj-btn" disabled={!filled[0].trim()} onClick={onNext}>Goodnight</button>}>
      <div className="space-y-2">
        {filled.map((v, i) => (
          <div key={i} className="flex items-center gap-3">
            <motion.span className="nj-motion shrink-0"
              animate={{ scale: v.trim() ? [1, 1.35, 1] : 1, opacity: v.trim() ? 1 : 0.3 }}
              transition={{ duration: 0.6 }}>
              <Star className="w-5 h-5" style={{ color: NIGHT.accent, fill: v.trim() ? NIGHT.accent : 'transparent',
                filter: v.trim() ? 'drop-shadow(0 0 8px rgba(245,201,122,0.6))' : 'none' }} />
            </motion.span>
            <input className="nj-input" value={v} maxLength={200}
              placeholder={style.count === 1 ? 'Write it here…' : `${i + 1}.`}
              onChange={e => { const next = [...filled]; next[i] = e.target.value; onItems(next); }} />
          </div>
        ))}
      </div>
      {filled[0].trim() && (
        <motion.div {...fade} className="mt-6">
          <p className="text-sm mb-2" style={{ color: NIGHT.muted }}>{style.why}</p>
          <input className="nj-input" value={why} maxLength={240} onChange={e => onWhy(e.target.value)} />
        </motion.div>
      )}
    </StepShell>
  );
}

// --- Short night ----------------------------------------------------------------

export function QuickStep({ body, good, plan, isPrivate, onBody, onGood, onPlan, onPrivate, onNext }: {
  body: string;
  good: string;
  plan: string[];
  isPrivate: boolean;
  onBody: (v: string) => void;
  onGood: (v: string) => void;
  onPlan: (v: string[]) => void;
  onPrivate: (v: boolean) => void;
  onNext: () => void;
}) {
  return (
    <StepShell title="Today in three lines"
      footer={<>
        <button type="button" className="nj-btn" disabled={countWords(body) < 3} onClick={onNext}>Goodnight</button>
        <label className="inline-flex items-center gap-2 text-sm cursor-pointer" style={{ color: NIGHT.muted }}>
          <input type="checkbox" checked={isPrivate} onChange={e => onPrivate(e.target.checked)} />
          <Lock className="w-3.5 h-3.5" /> Just for me
        </label>
      </>}>
      <textarea className="nj-writing" rows={3} value={body} autoFocus spellCheck={false} autoCorrect="off"
        placeholder="What happened, how you feel…" onChange={e => onBody(e.target.value.slice(0, 3000))} />
      <p className="text-sm mt-8 mb-2" style={{ color: NIGHT.muted }}>One good thing from today</p>
      <input className="nj-input" value={good} maxLength={200} onChange={e => onGood(e.target.value)} />
      <p className="text-sm mt-8 mb-2" style={{ color: NIGHT.muted }}>Tomorrow's plan (up to 3)</p>
      <ListInputs items={plan} max={3} maxLength={120} placeholder="e.g. Study 30 minutes after lunch" onChange={onPlan}
        nudge={t => (isVaguePlan(t) ? 'Make it specific: when, where, or how?' : null)} />
    </StepShell>
  );
}
