import { useState } from 'react';
import { motion } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { Brain, Check, Loader2, PenLine, MessageSquareText, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useLearnerMemory, useClearLearnerMemory, NOTES_PER_MERGE } from '@/hooks/useLearnerMemory';

// "What your coach knows": the profile the AI coach reads before every
// request, plus the latest one-line notes waiting to be merged into it.
// Styled as the coach's notebook: a ring counting notes toward the next
// profile rewrite, the profile on ruled paper, the notes as a timeline.

const GOLD = '#f0c96a';
const MINT = '#00FFC8';
const SERIF = "'Lora', Georgia, serif";
const DISPLAY = "'Space Grotesk', sans-serif";
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

const ago = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true });

/** One arc per note slot; filled arcs are notes waiting to be merged. */
function MemoryRing({ filled }: { filled: number }) {
  const r = 27;
  const c = 2 * Math.PI * r;
  const slot = c / NOTES_PER_MERGE;
  const lit = Math.min(filled, NOTES_PER_MERGE);
  return (
    <div className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0">
      <div className="absolute inset-2 rounded-full blur-xl" style={{ background: 'rgba(240,201,106,0.25)' }} />
      <svg viewBox="0 0 64 64" className="relative w-full h-full -rotate-90">
        {Array.from({ length: NOTES_PER_MERGE }, (_, i) => (
          <motion.circle
            key={i}
            cx="32" cy="32" r={r}
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${slot - 4} ${c}`}
            strokeDashoffset={-(i * slot + 2)}
            stroke={i < lit ? GOLD : 'rgba(240,201,106,0.14)'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.15 + i * 0.05, duration: 0.3 }}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <Brain className="h-5 w-5" style={{ color: GOLD }} strokeWidth={1.8} />
      </div>
    </div>
  );
}

function Eyebrow({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color }}>
      {children}
    </p>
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
  const pending = data?.pendingCount ?? 0;
  const isEmpty = !isLoading && !isError && bullets.length === 0 && notes.length === 0;
  const hasContent = !isLoading && !isError && !isEmpty;
  const toNext = Math.max(NOTES_PER_MERGE - pending, 0);

  const handleClear = async () => {
    if (!confirming) { setConfirming(true); return; }
    try {
      await clear.mutateAsync();
      toast.success('Your coach has forgotten everything');
    } catch {
      toast.error('Could not clear coach memory');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="relative overflow-hidden rounded-[1.75rem] p-5 sm:p-7 backdrop-blur-2xl"
      style={{
        background:
          'radial-gradient(110% 70% at 0% 0%, rgba(240,201,106,0.11), transparent 55%),' +
          'radial-gradient(70% 60% at 100% 100%, rgba(0,255,200,0.06), transparent 60%),' +
          'rgba(255,255,255,0.02)',
        border: '1px solid rgba(240,201,106,0.16)',
        boxShadow: '0 24px 70px -30px rgba(0,0,0,0.7)',
      }}
    >
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex items-center gap-4">
        <MemoryRing filled={hasContent ? pending : 0} />
        <div className="min-w-0">
          <Eyebrow color={GOLD}>Coach's notebook</Eyebrow>
          <h2 className="mt-1 text-[19px] sm:text-[23px] font-bold leading-tight tracking-tight text-white" style={{ fontFamily: DISPLAY }}>
            What your coach knows
          </h2>
          <p className="mt-1 text-[12.5px] text-zinc-500 leading-snug">
            {hasContent ? (
              <>
                <span className="font-semibold tabular-nums" style={{ color: GOLD }}>{Math.min(pending, NOTES_PER_MERGE)}/{NOTES_PER_MERGE}</span>
                {' '}new notes · {toNext === 0
                  ? 'profile rewrite is due'
                  : `${toNext} more until it ${bullets.length ? 'rewrites' : 'writes'} your profile`}
              </>
            ) : (
              'Everything it learns about your English, in one place'
            )}
          </p>
        </div>
      </div>

      {/* ── Loading ────────────────────────────────────────────── */}
      {isLoading && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_1fr] animate-pulse">
          <div className="h-40 rounded-2xl" style={{ background: 'rgba(240,201,106,0.04)' }} />
          <div className="h-40 rounded-2xl bg-white/[0.03]" />
        </div>
      )}

      {/* ── Not deployed yet ───────────────────────────────────── */}
      {isError && (
        <p className="mt-6 rounded-2xl px-5 py-4 text-sm text-zinc-500" style={{ background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.08)' }}>
          Coach memory isn't switched on yet — it appears once the latest update is deployed.
        </p>
      )}

      {/* ── Blank notebook ─────────────────────────────────────── */}
      {isEmpty && (
        <div
          className="mt-6 rounded-2xl px-5 py-8 sm:px-8 text-center"
          style={{ background: 'rgba(240,201,106,0.03)', border: '1px dashed rgba(240,201,106,0.2)' }}
        >
          <p className="text-[19px] italic text-zinc-100" style={{ fontFamily: SERIF }}>
            Your coach hasn't met you yet.
          </p>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-zinc-500">
            After each sentence or paragraph you write, it jots down anything worth remembering about your English — and
            uses it to tailor feedback from then on.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {[
              { Icon: MessageSquareText, label: 'Generation Lab' },
              { Icon: PenLine, label: 'Writing Lab' },
            ].map(({ Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold text-zinc-300"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
              >
                <Icon className="h-3.5 w-3.5" style={{ color: GOLD }} /> {label}
              </span>
            ))}
          </div>
        </div>
      )}

      {hasContent && (
        <>
          <div className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
            {/* ── The profile, on ruled paper ─────────────────── */}
            <div
              className="relative rounded-2xl px-4 pt-4 pb-5 sm:px-5"
              style={{
                background:
                  'repeating-linear-gradient(to bottom, transparent 0 35px, rgba(240,201,106,0.07) 35px 36px),' +
                  'rgba(240,201,106,0.035)',
                backgroundPosition: '0 44px',
                border: '1px solid rgba(240,201,106,0.12)',
              }}
            >
              {/* Notebook margin */}
              <span aria-hidden className="absolute top-0 bottom-0 left-[3.6rem] sm:left-[4.1rem] w-px" style={{ background: 'rgba(240,201,106,0.18)' }} />
              <div className="flex items-baseline justify-between gap-3 pl-11 sm:pl-12">
                <Eyebrow color={GOLD}>The profile</Eyebrow>
                {data?.summaryUpdatedAt && (
                  <span className="text-[10.5px] text-zinc-600">updated {ago(data.summaryUpdatedAt)}</span>
                )}
              </div>

              {bullets.length > 0 ? (
                <ol className="mt-3 space-y-1">
                  {bullets.map((b, i) => (
                    <motion.li
                      key={i}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 + i * 0.07, duration: 0.4, ease: EASE }}
                      className="grid grid-cols-[2.25rem_1fr] sm:grid-cols-[2.5rem_1fr] gap-3 py-1.5"
                    >
                      <span className="text-right text-[15px] italic tabular-nums" style={{ fontFamily: SERIF, color: GOLD }}>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[15px] leading-relaxed text-zinc-100" style={{ fontFamily: SERIF }}>
                        {b}
                      </span>
                    </motion.li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 pl-11 sm:pl-12 text-[15px] italic leading-relaxed text-zinc-400" style={{ fontFamily: SERIF }}>
                  Nothing filed yet. Once it has {NOTES_PER_MERGE} notes, your coach writes its first profile of you right here.
                </p>
              )}
            </div>

            {/* ── Fresh notes, as a timeline ──────────────────── */}
            <div className="px-1">
              <div className="flex items-center gap-2">
                <Eyebrow color={MINT}>Latest notes</Eyebrow>
                <span className="h-px flex-1" style={{ background: 'linear-gradient(90deg, rgba(0,255,200,0.2), transparent)' }} />
              </div>

              {notes.length > 0 ? (
                <ol className="relative mt-4">
                  <span aria-hidden className="absolute left-[6px] top-2 bottom-3 w-px" style={{ background: 'linear-gradient(to bottom, rgba(0,255,200,0.35), rgba(255,255,255,0.04))' }} />
                  {notes.map((n, i) => {
                    const filed = n.compacted;
                    const dot = filed ? GOLD : MINT;
                    return (
                      <motion.li
                        key={n.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.25 + i * 0.06, duration: 0.4, ease: EASE }}
                        className="relative pl-7 pb-4 last:pb-0"
                      >
                        <span
                          aria-hidden
                          className="absolute left-0 top-[5px] w-[13px] h-[13px] rounded-full"
                          style={{
                            background: filed ? 'rgba(240,201,106,0.15)' : '#0b0b0e',
                            border: `2px solid ${dot}`,
                            boxShadow: filed ? 'none' : `0 0 10px ${MINT}66`,
                          }}
                        />
                        <p className="text-[13.5px] leading-snug text-zinc-200">{n.note}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-zinc-500">
                          <span className="inline-flex items-center gap-1">
                            {n.source === 'writing' ? <PenLine className="h-3 w-3" /> : <MessageSquareText className="h-3 w-3" />}
                            {n.source === 'writing' ? 'Writing Lab' : 'Sentence practice'}
                          </span>
                          {n.word && (
                            <span className="rounded-full px-2 py-px font-semibold" style={{ background: 'rgba(0,255,200,0.08)', color: MINT }}>
                              {n.word}
                            </span>
                          )}
                          <span>{ago(n.created_at)}</span>
                          {filed && (
                            <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color: 'rgba(240,201,106,0.75)' }}>
                              <Check className="h-3 w-3" strokeWidth={3} /> in profile
                            </span>
                          )}
                        </div>
                      </motion.li>
                    );
                  })}
                </ol>
              ) : (
                <p className="mt-4 text-[13px] text-zinc-500">No notes since the last profile update.</p>
              )}
            </div>
          </div>

          {/* ── Footer ──────────────────────────────────────────── */}
          <div className="mt-6 pt-4 flex flex-wrap items-center justify-between gap-3" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <p className="text-[11px] text-zinc-600">Your coach reads this before every piece of feedback.</p>
            <div className="flex items-center gap-2">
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
                className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-full transition-colors disabled:opacity-50"
                style={confirming
                  ? { background: 'rgba(239,68,68,0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.35)' }
                  : { color: '#71717a', border: '1px solid rgba(255,255,255,0.08)' }}
              >
                {clear.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                {confirming ? 'Forget everything?' : 'Clear memory'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
