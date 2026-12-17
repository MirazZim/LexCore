// The morning note on last night's page: celebrate, spot the mistake yourself,
// upgrade a sentence, recall last night's words (a real review), Bangla words,
// mistake cards, "sleep on it" and tonight's question. Feedback waits for the
// morning on purpose — see docs/NIGHT_JOURNAL_PLAN.md §1.2.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plus, Sparkles } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Confetti } from '@/components/achievements/Confetti';
import { NIGHT, NIGHT_STYLES } from './NightTheme';
import { fade } from './steps';
import {
  useDueMistakes, useGrowthEntries, useJournalEntryById, useJournalRecaps, useReviewMistake, useSaveCoachSeen, useUpdateEntry,
} from '@/hooks/useJournal';
import { pickEcho } from '@/lib/journal/growth';
import { RecapCard } from './RecapCard';
import { useUpdateWordStats, useWords, useWordStats } from '@/hooks/useWords';
import { dbStateToCard, Rating } from '@/lib/fsrs';
import { journalCoach } from '@/lib/journal/api';
import { nextMistakeState } from '@/lib/journal/mistakes';
import { STREAK_MILESTONES } from '@/lib/journal/streak';
import { FEELINGS, TIER_UNLOCK } from '@/lib/journal/content';
import type { JournalEntry, JournalMistake } from '@/lib/journal/types';

// --- Small building blocks --------------------------------------------------------

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <motion.div {...fade} className="nj-card p-5 sm:p-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: NIGHT.accent }}>{title}</p>
      {children}
    </motion.div>
  );
}

const textStyle = { color: NIGHT.text };
const muted = { color: NIGHT.muted };
const serif = { fontFamily: 'ui-serif, Georgia, serif' };

/** The sentence of the page that contains the fragment. */
function sentenceWith(body: string, fragment: string): string {
  const sentences = body.split(/(?<=[.!?])\s+|\n+/);
  const f = fragment.toLowerCase().replace(/\s+/g, ' ');
  return sentences.find(s => s.toLowerCase().replace(/\s+/g, ' ').includes(f))?.trim() ?? fragment;
}

/** Wraps the fragment inside the sentence so it can be crossed out on reveal. */
function Highlight({ sentence, fragment, reveal }: { sentence: string; fragment: string; reveal: boolean }) {
  const i = sentence.toLowerCase().indexOf(fragment.toLowerCase());
  if (!reveal || i < 0) return <>{sentence}</>;
  return (
    <>
      {sentence.slice(0, i)}
      <span style={{ textDecoration: 'line-through', color: '#f87171' }}>{sentence.slice(i, i + fragment.length)}</span>
      {sentence.slice(i + fragment.length)}
    </>
  );
}

// --- Sections ------------------------------------------------------------------------

function SpotIt({ body, fix }: { body: string; fix: NonNullable<JournalEntry['coach']>['fix'] & object }) {
  const [reveal, setReveal] = useState(false);
  const [guess, setGuess] = useState('');
  const sentence = sentenceWith(body, fix.original);
  return (
    <Card title="Spot it yourself">
      <p className="text-sm mb-3" style={muted}>There's one small mistake in this sentence. Can you spot it?</p>
      <p className="text-lg leading-relaxed" style={{ ...textStyle, ...serif }}>
        <Highlight sentence={sentence} fragment={fix.original} reveal={reveal} />
      </p>
      {!reveal ? (
        <div className="mt-4 space-y-3">
          <input className="nj-input" value={guess} onChange={e => setGuess(e.target.value)} placeholder="How would you fix it? (optional)" />
          <button type="button" className="nj-btn" onClick={() => setReveal(true)}>Show me</button>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          <p style={textStyle}><span style={{ color: NIGHT.accent }}>Better:</span> {fix.corrected}</p>
          <p className="text-sm" style={muted}>{fix.why}</p>
          {guess.trim() && <p className="text-xs" style={{ color: NIGHT.faint }}>Your try: {guess}</p>}
        </div>
      )}
    </Card>
  );
}

function Upgrade({ upgrade }: { upgrade: NonNullable<NonNullable<JournalEntry['coach']>['upgrade']> }) {
  const [reveal, setReveal] = useState(false);
  const [attempt, setAttempt] = useState('');
  return (
    <Card title="Upgrade a sentence">
      <p className="text-lg leading-relaxed" style={{ ...textStyle, ...serif }}>{upgrade.original}</p>
      {!reveal ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm" style={muted}>How could this sound better? Try it.</p>
          <textarea className="nj-input" rows={2} value={attempt} onChange={e => setAttempt(e.target.value)} />
          <button type="button" className="nj-btn" onClick={() => setReveal(true)}>Compare</button>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {attempt.trim() && <p className="text-sm" style={muted}>Yours: {attempt}</p>}
          <p className="text-lg leading-relaxed" style={{ color: NIGHT.accent, ...serif }}>{upgrade.better}</p>
          <p className="text-sm" style={muted}>{upgrade.why}</p>
        </div>
      )}
    </Card>
  );
}

/** Recall each word from its meaning; the answer is a real review in the word schedule. */
function RecallWords({ used }: { used: NonNullable<JournalEntry['coach']>['words_used'] }) {
  const { data: words = [] } = useWords();
  const { data: stats = [] } = useWordStats();
  const rate = useUpdateWordStats();
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<Record<string, 'got' | 'missed'>>({});

  const recall = used
    .filter(u => u.correct)
    .map(u => ({ u, word: words.find(w => w.id === u.word_id), stat: stats.find(s => s.word_id === u.word_id) }))
    .filter(x => x.word && x.stat && x.stat.state !== 0)
    .slice(0, 3);
  const wrong = used.filter(u => !u.correct);
  if (recall.length === 0 && wrong.length === 0) return null;

  const answer = (x: typeof recall[number], got: boolean) => {
    setDone(d => ({ ...d, [x.u.word_id]: got ? 'got' : 'missed' }));
    rate.mutate({
      wordStatsId: x.stat!.id,
      wordId: x.u.word_id,
      rating: got ? Rating.Good : Rating.Again,
      cardBefore: dbStateToCard(x.stat!),
      confidence: null,
    });
  };

  return (
    <Card title="Last night's words">
      <div className="space-y-4">
        {recall.map(x => (
          <div key={x.u.word_id}>
            <p className="text-sm" style={muted}>Which word means: <span style={textStyle}>{x.word!.definition}</span></p>
            {!revealed[x.u.word_id] ? (
              <button type="button" className="nj-link mt-2" onClick={() => setRevealed(r => ({ ...r, [x.u.word_id]: true }))}>
                Think of it, then tap to see
              </button>
            ) : done[x.u.word_id] ? (
              <p className="mt-2" style={{ color: NIGHT.accent }}>{x.word!.word} · {done[x.u.word_id] === 'got' ? 'nice' : "it'll come back soon"}</p>
            ) : (
              <div className="mt-2 flex items-center gap-3 flex-wrap">
                <span className="text-lg" style={{ color: NIGHT.accent, ...serif }}>{x.word!.word}</span>
                <button type="button" className="nj-chip" onClick={() => answer(x, true)}>Got it</button>
                <button type="button" className="nj-chip" onClick={() => answer(x, false)}>Missed</button>
              </div>
            )}
          </div>
        ))}
        {wrong.map(u => (
          <p key={u.word_id} className="text-sm" style={muted}>
            You used <span style={{ color: NIGHT.accent }}>{u.word}</span>. {u.note}
          </p>
        ))}
      </div>
    </Card>
  );
}

function BracketWords({ items }: { items: NonNullable<JournalEntry['coach']>['bracket_words'] }) {
  const navigate = useNavigate();
  return (
    <Card title="Your Bangla words in English">
      <div className="space-y-4">
        {items.map((b, i) => (
          <div key={i}>
            <p style={textStyle}>
              <span style={{ color: NIGHT.faint }}>[{b.original}]</span> → <span className="text-lg" style={{ color: NIGHT.accent, ...serif }}>{b.english}</span>
            </p>
            <p className="text-sm mt-1" style={muted}>{b.definition}</p>
            <p className="text-sm mt-1 italic" style={muted}>"{b.example}"</p>
            <button type="button" className="nj-link mt-2 inline-flex items-center gap-1"
              onClick={() => navigate(`/add?word=${encodeURIComponent(b.english)}`)}>
              <Plus className="w-3.5 h-3.5" /> Add to my library
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

function MistakeCards({ cards, today }: { cards: JournalMistake[]; today: string }) {
  const review = useReviewMistake();
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<Record<string, 'got' | 'missed'>>({});
  const answer = (c: JournalMistake, result: 'got' | 'missed') => {
    setDone(d => ({ ...d, [c.id]: result }));
    review.mutate({ id: c.id, result, ...nextMistakeState(c.step, result, today) });
  };
  return (
    <Card title="Mistakes coming back">
      <p className="text-sm mb-4" style={muted}>Old mistakes return after a few days so the fix sticks.</p>
      <div className="space-y-5">
        {cards.map(c => (
          <div key={c.id}>
            <p className="text-lg" style={{ ...textStyle, ...serif }}>{c.original}</p>
            {!revealed[c.id] ? (
              <button type="button" className="nj-link mt-2" onClick={() => setRevealed(r => ({ ...r, [c.id]: true }))}>
                How would you fix it? Think, then tap
              </button>
            ) : (
              <div className="mt-2 space-y-2">
                <p style={{ color: NIGHT.accent }}>{c.corrected}</p>
                <p className="text-sm" style={muted}>{c.why}</p>
                {done[c.id] ? (
                  <p className="text-xs" style={{ color: NIGHT.faint }}>{done[c.id] === 'got' ? 'Great. See you in a while.' : "It'll come back in 3 days."}</p>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" className="nj-chip" onClick={() => answer(c, 'got')}>I got it</button>
                    <button type="button" className="nj-chip" onClick={() => answer(c, 'missed')}>Missed it</button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

function SleepOnIt({ entry }: { entry: JournalEntry }) {
  const update = useUpdateEntry();
  const [text, setText] = useState(entry.sleep_on_answer ?? '');
  const [saved, setSaved] = useState(!!entry.sleep_on_answer);
  return (
    <Card title="Sleep on it">
      <p className="text-sm" style={muted}>Last night you slept on:</p>
      <p className="mt-1 text-lg" style={{ ...textStyle, ...serif }}>{entry.sleep_on}</p>
      <p className="text-sm mt-4 mb-2" style={muted}>Any new idea this morning?</p>
      <textarea className="nj-input" rows={2} value={text} onChange={e => { setText(e.target.value); setSaved(false); }} />
      <button type="button" className="nj-btn-ghost mt-3" disabled={!text.trim() || saved}
        onClick={() => update.mutate({ id: entry.id, fields: { sleep_on_answer: text.trim().slice(0, 600) } }, { onSuccess: () => setSaved(true) })}>
        {saved ? 'Saved' : 'Save my idea'}
      </button>
    </Card>
  );
}

// --- Celebrations (morning only) ---------------------------------------------------------

const SHOWN_KEY = 'lexcore.journal.milestones.v1';

function shownMilestones(): string[] {
  try { return JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '[]'); } catch { return []; }
}

/** New milestones reached as of last night: streak sizes, the habit meter, feeling-word tiers. */
export function newMilestones(streak: number, nightsWritten: number): { key: string; text: string; tier?: number }[] {
  const shown = new Set(shownMilestones());
  const out: { key: string; text: string; tier?: number }[] = [];
  for (const m of STREAK_MILESTONES) {
    if (streak >= m && !shown.has(`streak-${m}`)) out.push({ key: `streak-${m}`, text: `${m} nights in a row. Your habit is growing.` });
  }
  if (nightsWritten >= 66 && !shown.has('habit-66')) out.push({ key: 'habit-66', text: '66 nights. This is a habit now.' });
  for (const t of [2, 3, 4] as const) {
    if (nightsWritten >= TIER_UNLOCK[t] && !shown.has(`tier-${t}`)) {
      out.push({ key: `tier-${t}`, text: 'New feeling words unlocked.', tier: t });
    }
  }
  // Only celebrate the biggest streak milestone reached, not every one at once
  const streaks = out.filter(o => o.key.startsWith('streak-'));
  return [...streaks.slice(-1), ...out.filter(o => !o.key.startsWith('streak-'))];
}

function Celebrate({ items }: { items: ReturnType<typeof newMilestones> }) {
  useEffect(() => {
    // Mark every reached streak milestone as shown, including the smaller ones skipped
    try {
      const all = new Set(shownMilestones());
      for (const i of items) all.add(i.key);
      for (const m of STREAK_MILESTONES) if (items.some(i => i.key.startsWith('streak-') && Number(i.key.slice(7)) >= m)) all.add(`streak-${m}`);
      localStorage.setItem(SHOWN_KEY, JSON.stringify([...all]));
    } catch { /* ignore */ }
  }, [items]);
  const navigate = useNavigate();
  return (
    <Card title="Well done">
      <Confetti variant="light" />
      <div className="space-y-4">
        {items.map(i => (
          <div key={i.key}>
            <p className="text-lg flex items-center gap-2" style={textStyle}><Sparkles className="w-4 h-4" style={{ color: NIGHT.accent }} /> {i.text}</p>
            {i.tier && (
              <div className="mt-2 flex flex-wrap gap-2">
                {FEELINGS.filter(f => f.tier === i.tier).map(f => (
                  <button key={f.word} type="button" className="nj-chip" title={f.meaning}
                    onClick={() => navigate(`/add?word=${encodeURIComponent(f.word)}`)}>
                    {f.word}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {items.some(i => i.tier) && <p className="text-xs" style={{ color: NIGHT.faint }}>Tap a word to add it to your library.</p>}
      </div>
    </Card>
  );
}

// --- The note -----------------------------------------------------------------------------

/** Keeps the coach note up to date: waits while it's being written, asks once if it's missing. */
function useCoach(entry: JournalEntry) {
  const queryClient = useQueryClient();
  const asked = useRef(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const shouldHave = !entry.is_private && entry.coach_status !== 'skipped' && !skipped;

  useEffect(() => {
    if (!shouldHave || entry.coach_status === 'done') return;
    if ((entry.coach_status === 'failed' || entry.coach_status === 'none') && !asked.current) {
      asked.current = true;
      journalCoach(entry.id).then(r => {
        if (r.status === 'failed') setGaveUp(true);
        // Too short, private or a hard night: there is no writing note for this page
        if (r.status === 'skipped') setSkipped(true);
        queryClient.invalidateQueries({ queryKey: ['journal_entry_id'] });
        queryClient.invalidateQueries({ queryKey: ['journal_last_entry'] });
      });
      return;
    }
    if (entry.coach_status === 'pending') {
      const started = Date.now();
      const id = setInterval(() => {
        if (Date.now() - started > 60000) { clearInterval(id); setGaveUp(true); return; }
        queryClient.invalidateQueries({ queryKey: ['journal_entry_id'] });
        queryClient.invalidateQueries({ queryKey: ['journal_last_entry'] });
      }, 5000);
      return () => clearInterval(id);
    }
  }, [entry.coach_status, entry.id, shouldHave, queryClient]);

  return { waiting: shouldHave && entry.coach_status !== 'done' && !gaveUp, gaveUp };
}

export function MorningNote({ entry, today, streak, nightsWritten, showTonightsQuestion = true }: {
  entry: JournalEntry;
  today: string;
  streak?: number;
  nightsWritten?: number;
  showTonightsQuestion?: boolean;
}) {
  const seen = useSaveCoachSeen();
  const { data: dueCards = [] } = useDueMistakes(today);
  // Freeze the cards for this visit so answering one doesn't reshuffle the list
  const [cards, setCards] = useState<JournalMistake[] | null>(null);
  useEffect(() => { if (cards === null && dueCards.length) setCards(dueCards); }, [dueCards, cards]);
  const milestones = useMemo(
    () => (streak !== undefined && nightsWritten !== undefined ? newMilestones(streak, nightsWritten) : []),
    [streak, nightsWritten],
  );
  const { waiting, gaveUp } = useCoach(entry);
  const coach = entry.coach_status === 'done' ? entry.coach : null;

  // Step 3 extras: an old page coming back, a new recap, and the end of a Deep Write
  const { data: growth = [] } = useGrowthEntries();
  const { data: recaps = [] } = useJournalRecaps();
  const echo = useMemo(() => (showTonightsQuestion ? pickEcho(growth, today) : null), [growth, today, showTonightsQuestion]);
  const freshRecap = showTonightsQuestion ? recaps.find(r => !r.seen_at) : undefined;
  const deepPages = entry.kind === 'deep' && entry.deep_night === 4
    ? growth.filter(e => e.kind === 'deep' && e.journal_date <= entry.journal_date).slice(-4)
    : [];

  return (
    <div className="space-y-4">
      {milestones.length > 0 && <Celebrate items={milestones} />}

      {waiting && (
        <div className="nj-card p-5 flex items-center gap-3 text-sm" style={muted}>
          <motion.span className="nj-motion w-2.5 h-2.5 rounded-full" style={{ background: NIGHT.accent }}
            animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 2, repeat: Infinity }} />
          Your coach is still reading last night's page…
        </div>
      )}
      {gaveUp && !coach && (
        <p className="text-sm" style={{ color: NIGHT.faint }}>The writing feedback isn't ready. It'll try again next time you open this.</p>
      )}

      {coach?.did_well && (
        <Card title="What you did well"><p style={textStyle}>{coach.did_well}</p></Card>
      )}
      {coach?.fix && <SpotIt body={entry.body} fix={coach.fix} />}
      {coach?.upgrade && <Upgrade upgrade={coach.upgrade} />}
      {coach && coach.words_used.length > 0 && <RecallWords used={coach.words_used} />}
      {coach && coach.bracket_words.length > 0 && <BracketWords items={coach.bracket_words} />}
      {cards && cards.length > 0 && <MistakeCards cards={cards} today={today} />}
      {deepPages.length >= 2 && (
        <Card title="Deep Write: done">
          <p style={textStyle}>
            You used words like "because" and "I realized" {deepPages[0].text_stats?.insightWords ?? 0} times on the first night
            and {deepPages[deepPages.length - 1].text_stats?.insightWords ?? 0} times on the last.
          </p>
          <p className="text-sm mt-2" style={muted}>That's what making sense of something looks like.</p>
        </Card>
      )}
      {entry.sleep_on && <SleepOnIt entry={entry} />}
      {freshRecap && <RecapCard recap={freshRecap} />}
      {echo && (
        <Card title={echo.kind === 'growth' ? "Look how far you've come" : 'From your journal'}>
          <p className="text-sm" style={muted}>{echo.label}</p>
          <p className="mt-2 text-lg" style={{ ...textStyle, ...serif }}>
            "{(echo.entry.body.split(/(?<=[.!?])\s+/)[0] ?? '').slice(0, 160)}"
          </p>
          {echo.entry.summary && <p className="text-xs mt-2" style={{ color: NIGHT.faint }}>{echo.entry.summary}</p>}
        </Card>
      )}
      {showTonightsQuestion && entry.next_question && (
        <Card title="Tonight's question">
          <p className="text-lg" style={{ ...textStyle, ...serif }}>{entry.next_question}</p>
          <p className="text-xs mt-2" style={{ color: NIGHT.faint }}>Something to think about during the day.</p>
        </Card>
      )}

      {!entry.coach_seen_at && !waiting && (
        <button type="button" className="nj-btn" onClick={() => seen.mutate(entry.id)}>Done</button>
      )}
    </div>
  );
}

/** "See writing feedback now" on the goodnight screen. */
export function MorningNoteSheet({ entryId, open, onOpenChange }: { entryId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: entry } = useJournalEntryById(open ? entryId : null);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="overflow-y-auto border-l-0 w-full sm:max-w-lg z-[70]" style={{ background: NIGHT.bg }}>
        <style>{NIGHT_STYLES}</style>
        <SheetHeader className="mb-6 text-left">
          <SheetTitle style={{ color: NIGHT.text }}>Writing feedback</SheetTitle>
          <SheetDescription style={{ color: NIGHT.faint }}>Usually this waits for the morning. Here it is now.</SheetDescription>
        </SheetHeader>
        {entry ? <MorningNote entry={entry} today={entry.journal_date} showTonightsQuestion={false} />
          : <p className="text-sm" style={muted}>Loading…</p>}
      </SheetContent>
    </Sheet>
  );
}
