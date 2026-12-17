// Tonight's page: Arrive → Feeling → Yesterday → Write → Park → Good things →
// Goodnight (or the short version late at night). The order is deliberate —
// see docs/NIGHT_JOURNAL_PLAN.md §1.1. The draft autosaves on this device and
// the page is saved before the AI is asked for anything.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { NIGHT, NIGHT_STYLES } from './NightTheme';
import { ArriveStep, FeelingStep, GoodThingsStep, ParkStep, QuickStep, StepDots, WriteStep, YesterdayStep, fade, type DraftWorry } from './steps';
import { NightSky } from './NightSky';
import { MorningNoteSheet } from './MorningNote';
import { useCheckWorry, useGrowthEntries, useJournalWorries, useSaveJournalSettings, useSaveNightEntry, useUpdateEntry, type NewEntry } from '@/hooks/useJournal';
import { SKILLS, advanceSkill, mondayOf, skillForNight } from '@/lib/journal/skills';
import { useWords, useWordStats } from '@/hooks/useWords';
import { DEEP_PROMPTS, gratitudeStyleFor, GRATITUDE_STYLES, pickQuestion, type QuestionSource } from '@/lib/journal/content';
import { pickTonightsWords } from '@/lib/journal/words';
import { textStats } from '@/lib/journal/text-stats';
import { addDays, isLate, type NightWindow } from '@/lib/journal/time';
import { journalReply } from '@/lib/journal/api';
import type { JournalEntry, JournalSettings, JournalWorry, PlanItem, ReplyResult } from '@/lib/journal/types';

type Step = 'arrive' | 'feeling' | 'yesterday' | 'write' | 'park' | 'good' | 'quick' | 'goodnight';

interface Draft {
  step: Step;
  kind: 'night' | 'short' | 'deep';
  mood: number | null;
  feeling: string | null;
  shuffle: number;
  freeWrite: boolean;
  body: string;
  worries: DraftWorry[];
  plan: string[];
  goodThings: string[];
  why: string;
  isPrivate: boolean;
  wordIds: string[] | null;     // null until tonight's words are picked
  startedAt: string;
  writeStartedAt: number | null;
  usualQuestion?: boolean;      // chose the usual question over the hard-day one
}

const draftKey = (date: string) => `lexcore.journal.draft.v1.${date}`;

function loadDraft(date: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(date)) ?? 'null');
    if (!d || typeof d.step !== 'string') return null;
    // Drafts saved before worries had dates stored them as plain text
    d.worries = (d.worries ?? []).map((w: unknown) =>
      typeof w === 'string' ? { text: w, date: null, predicted: 5 } : w);
    return d as Draft;
  } catch {
    return null;
  }
}

function playChime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.35;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.7);
    });
    setTimeout(() => ctx.close(), 2500);
  } catch { /* no sound available */ }
}

export function NightRitual({ journalDate, window: w, settings, nightsWritten, recentlyOffered, lastEntry, onClose }: {
  journalDate: string;
  window: NightWindow;
  settings: JournalSettings;
  nightsWritten: number;
  recentlyOffered: string[];
  lastEntry: JournalEntry | null;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const late = isLate(w);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(journalDate) ?? {
    step: 'arrive', kind: late ? 'short' : 'night', mood: null, feeling: null, shuffle: 0, freeWrite: false,
    body: '', worries: [], plan: [], goodThings: [], why: '', isPrivate: false, wordIds: null,
    startedAt: new Date().toISOString(), writeStartedAt: null,
  });
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));

  // The writing-skill path: move to the next skill on the first page of a new week
  const { data: growth = [], isLoading: growthLoading } = useGrowthEntries();
  const saveSettings = useSaveJournalSettings();
  const skillPlan = useMemo(() => {
    if (growthLoading) return null;
    const monday = mondayOf(journalDate);
    const state = { index: settings.skill_index, cycle: settings.skill_cycle, weekStart: settings.skill_week_start, repeated: settings.skill_repeated };
    const current = SKILLS[state.index % SKILLS.length];
    const applied = growth.filter(e => e.journal_date >= addDays(monday, -7) && e.journal_date < monday
      && e.skill_key === current.key && e.coach?.skill_check?.applied).length;
    const next = advanceSkill(state, applied, monday);
    const pageNo = growth.filter(e => e.journal_date >= monday && e.journal_date < journalDate).length;
    return { next, changed: next !== state, firstOfWeek: pageNo === 0, tonight: skillForNight(next, pageNo, journalDate) };
  }, [growthLoading, growth, settings, journalDate]);
  const skillSaved = useRef(false);
  useEffect(() => {
    if (!skillPlan?.changed || skillSaved.current) return;
    skillSaved.current = true;
    const n = skillPlan.next;
    saveSettings.mutate({ skill_index: n.index, skill_cycle: n.cycle, skill_week_start: n.weekStart, skill_repeated: n.repeated });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skillPlan]);

  // Deep Write: 4 nights on one big thing, started from the Tonight tab
  const deep = useMemo(() => {
    if (!settings.deep_topic || !settings.deep_started_on || growthLoading) return null;
    const done = growth.filter(e => e.kind === 'deep' && e.journal_date >= settings.deep_started_on! && e.journal_date < journalDate).length;
    if (done >= 4 || journalDate > addDays(settings.deep_started_on, 14)) return null;
    return { night: done + 1, topic: settings.deep_topic };
  }, [settings.deep_topic, settings.deep_started_on, growthLoading, growth, journalDate]);

  // Autosave on this device so nothing is lost if the page closes
  useEffect(() => {
    if (draft.step === 'goodnight') return;
    const id = setTimeout(() => {
      try { localStorage.setItem(draftKey(journalDate), JSON.stringify(draft)); } catch { /* storage full */ }
    }, 800);
    return () => clearTimeout(id);
  }, [draft, journalDate]);

  // Tonight's library words — picked once, then kept with the draft
  const { data: words = [] } = useWords();
  const { data: stats = [], isLoading: statsLoading } = useWordStats();
  useEffect(() => {
    if (draft.wordIds !== null || statsLoading) return;
    set({ wordIds: pickTonightsWords(words, stats, recentlyOffered, new Date()).map(x => x.id) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statsLoading, words, stats]);
  const tonightsWords = useMemo(
    () => (draft.wordIds ?? []).map(id => words.find(x => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x),
    [draft.wordIds, words],
  );

  // Yesterday's plan: only from a page in the last two nights, items not yet ticked
  const update = useUpdateEntry();
  const [lastPlan, setLastPlan] = useState<PlanItem[]>(() => lastEntry?.tomorrow_plan ?? []);
  const lastIsRecent = !!lastEntry && lastEntry.journal_date >= addDays(journalDate, -2);
  const planToCheck = useRef(lastIsRecent && lastPlan.some(p => p.done === null)).current;

  // Worries whose day has come: how did they actually go?
  const { data: allWorries = [] } = useJournalWorries();
  const checkWorry = useCheckWorry();
  const dueWorries = allWorries
    .filter(x => x.status === 'open' && x.about_date && x.about_date <= journalDate && x.predicted !== null);
  // Frozen when the step opens, so a worry doesn't vanish the moment it's answered
  const [worriesToCheck, setWorriesToCheck] = useState<JournalWorry[]>([]);
  const markPlan = (i: number, done: boolean) => {
    const next = lastPlan.map((p, j) => (j === i ? { ...p, done } : p));
    setLastPlan(next);
    if (lastEntry) update.mutate({ id: lastEntry.id, fields: { tomorrow_plan: next } });
  };

  const style = gratitudeStyleFor(journalDate);
  // Last night's personal question, written by the AI, if that page was recent
  const lastQuestion = lastEntry && !lastEntry.is_private && lastEntry.journal_date >= addDays(journalDate, -3)
    ? lastEntry.next_question : null;
  const rumination = !!lastEntry?.rumination && lastEntry.journal_date >= addDays(journalDate, -2);
  const hardDay = draft.mood !== null && draft.mood <= 2 && !draft.usualQuestion;
  const skill = draft.kind === 'deep' ? null : skillPlan?.tonight ?? null;
  const q = draft.kind === 'deep' && deep
    ? { text: DEEP_PROMPTS[deep.night - 1](deep.topic), source: 'bank' as QuestionSource }
    : pickQuestion(journalDate, draft.usualQuestion ? null : draft.mood,
      { lastNextQuestion: lastQuestion, skillNudge: skill?.skill.nudge ?? null, shuffle: draft.shuffle });
  const question: { text: string; source: QuestionSource } | null = draft.freeWrite ? null : q;

  const go = (step: Step) => {
    set({ step, ...(step === 'write' && !draft.writeStartedAt ? { writeStartedAt: Date.now() } : {}) });
    window.scrollTo({ top: 0 });
  };
  const afterFeeling = () => {
    if (draft.kind === 'short') go('quick');
    else if (planToCheck || dueWorries.length > 0) {
      setWorriesToCheck(dueWorries);
      go('yesterday');
    } else go('write');
  };

  const begin = () => {
    if (settings.sound_on) playChime();
    if (deep && draft.kind !== 'deep') set({ kind: 'deep' });
    go('feeling');
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto" style={{ background: NIGHT.bg }}>
      <style>{NIGHT_STYLES}</style>
      {draft.step !== 'goodnight' && (
        <button type="button" aria-label="Close for now (your draft is kept)" onClick={onClose}
          className="fixed top-4 right-4 z-10 w-10 h-10 rounded-full flex items-center justify-center"
          style={{ color: NIGHT.faint, background: 'rgba(255,255,255,0.03)' }}>
          <X className="w-5 h-5" />
        </button>
      )}
      <NightSky />
      {/* Where you are in tonight's page */}
      {draft.step !== 'arrive' && draft.step !== 'goodnight' && (() => {
        const steps: Step[] = draft.kind === 'short'
          ? ['feeling', 'quick', 'goodnight']
          : ['feeling', ...(planToCheck || worriesToCheck.length ? ['yesterday' as Step] : []), 'write', 'park', 'good', 'goodnight'];
        return <div className="relative z-10"><StepDots total={steps.length} current={Math.max(0, steps.indexOf(draft.step))} /></div>;
      })()}
      <AnimatePresence mode="wait">
        <motion.div key={draft.step} {...fade} className="relative z-10">
          {draft.step === 'arrive' && (
            <ArriveStep
              late={draft.kind === 'short' && late}
              showSleepPrepTip={(() => { const h = new Date().getHours(); return h >= 20 || h < 3; })()}
              ifThenPlan={settings.if_then_plan}
              lesson={skillPlan?.firstOfWeek && !deep ? { ...skillPlan.tonight.skill, level: skillPlan.tonight.level } : null}
              deepNight={deep?.night ?? null}
              onBegin={begin}
              onFullPage={() => { set({ kind: 'night' }); begin(); }}
              onSleepPrep={() => navigate('/review?mode=sleep_prep')}
            />
          )}
          {draft.step === 'feeling' && (
            <FeelingStep mood={draft.mood} feeling={draft.feeling} nightsWritten={nightsWritten}
              onMood={m => set({ mood: m })} onFeeling={f => set({ feeling: f })} onNext={afterFeeling} />
          )}
          {draft.step === 'yesterday' && (
            <YesterdayStep plan={planToCheck ? lastPlan : []} worries={worriesToCheck} onMark={markPlan}
              onWorry={(id, actual) => checkWorry.mutate({ id, actual })} onNext={() => go('write')} />
          )}
          {draft.step === 'write' && (
            <WriteStep
              question={question?.text ?? null}
              banner={draft.kind === 'deep' && deep
                ? `Deep Write · night ${deep.night} of 4 · about 15 minutes`
                : rumination && !hardDay
                  ? "This has been on your mind for a few nights. Tonight, let's try one small step."
                  : null}
              skillLabel={skill ? `${skill.isReview ? 'Quick check' : 'This week'}: ${skill.skill.title}` : null}
              onUsualQuestion={hardDay && draft.kind !== 'deep' ? () => set({ usualQuestion: true, shuffle: 0 }) : undefined}
              freeWrite={draft.freeWrite}
              canShuffle={draft.shuffle < 2}
              body={draft.body}
              words={tonightsWords}
              isPrivate={draft.isPrivate}
              startedAt={draft.writeStartedAt ?? Date.now()}
              onShuffle={() => set({ shuffle: draft.shuffle + 1 })}
              onFreeWrite={v => set({ freeWrite: v })}
              onBody={v => set({ body: v })}
              onPrivate={v => set({ isPrivate: v })}
              onNext={() => go('park')}
            />
          )}
          {draft.step === 'park' && (
            <ParkStep worries={draft.worries} plan={draft.plan}
              tomorrow={addDays(journalDate, 1)} maxDate={addDays(journalDate, 60)}
              onWorries={v => set({ worries: v })} onPlan={v => set({ plan: v })} onNext={() => go('good')} />
          )}
          {draft.step === 'good' && (
            <GoodThingsStep style={style} items={draft.goodThings} why={draft.why}
              onItems={v => set({ goodThings: v })} onWhy={v => set({ why: v })} onNext={() => go('goodnight')} />
          )}
          {draft.step === 'quick' && (
            <QuickStep body={draft.body} good={draft.goodThings[0] ?? ''} plan={draft.plan} isPrivate={draft.isPrivate}
              onBody={v => set({ body: v })} onGood={v => set({ goodThings: [v] })} onPlan={v => set({ plan: v })}
              onPrivate={v => set({ isPrivate: v })} onNext={() => go('goodnight')} />
          )}
          {draft.step === 'goodnight' && (
            <Goodnight
              journalDate={journalDate}
              draft={draft}
              question={draft.kind !== 'short' ? question?.text ?? null : null}
              wordsOffered={tonightsWords.map(x => x.word)}
              gratitudeStyle={draft.kind !== 'short' ? style.key : null}
              skillKey={skill?.skill.key ?? null}
              deepNight={draft.kind === 'deep' ? deep?.night ?? null : null}
              onDeepFinished={() => saveSettings.mutate({ deep_topic: null, deep_started_on: null })}
              onBack={() => go(draft.kind === 'short' ? 'quick' : 'good')}
              onDone={() => { try { localStorage.removeItem(draftKey(journalDate)); } catch { /* ignore */ } }}
              onClose={onClose}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// --- 7. Goodnight -----------------------------------------------------------------

const CRISIS_TEXT = "I'm really glad you wrote this down. You don't have to carry it alone. Please talk to someone you trust tonight. If you might hurt yourself or you're in danger, call your local emergency number or a crisis line now. You can find one at findahelpline.com.";

function Goodnight({ journalDate, draft, question, wordsOffered, gratitudeStyle, skillKey, deepNight, onDeepFinished, onBack, onDone, onClose }: {
  journalDate: string;
  draft: Draft;
  question: string | null;
  wordsOffered: string[];
  gratitudeStyle: string | null;
  skillKey: string | null;
  deepNight: number | null;
  onDeepFinished: () => void;
  onBack: () => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const save = useSaveNightEntry();
  const [phase, setPhase] = useState<'saving' | 'error' | 'waiting' | 'done'>('saving');
  const [reply, setReply] = useState<ReplyResult | null>(null);
  const [dim, setDim] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const started = useRef(false);

  const run = () => {
    setPhase('saving');
    const stats = textStats(draft.body);
    const clean = (xs: string[]) => xs.map(x => x.trim()).filter(Boolean);
    const goods = clean(draft.goodThings);
    const entry: NewEntry = {
      journal_date: journalDate,
      kind: draft.kind,
      mood: draft.mood,
      feeling: draft.feeling,
      question,
      body: draft.body.trim(),
      good_things: goods.map((text, i) => (i === 0 && draft.why.trim() ? { text, why: draft.why.trim() } : { text })),
      gratitude_style: gratitudeStyle ?? (draft.kind === 'short' ? null : GRATITUDE_STYLES.three.key),
      tomorrow_plan: clean(draft.plan).slice(0, 3).map(text => ({ text, done: null })),
      words_offered: wordsOffered,
      is_private: draft.isPrivate,
      word_count: stats.words,
      text_stats: stats,
      started_at: draft.startedAt,
      finished_at: new Date().toISOString(),
      ai_status: draft.isPrivate ? 'skipped' : 'pending',
      coach_status: draft.isPrivate ? 'skipped' : 'none',
      skill_key: skillKey,
      deep_night: deepNight,
    };
    const worries = draft.worries
      .filter(x => x.text.trim()).slice(0, 5)
      .map(x => ({ text: x.text.trim(), about_date: x.date, predicted: x.date ? x.predicted : null }));
    save.mutate({ entry, worries }, {
      onSuccess: async saved => {
        onDone();
        setSavedId(saved.id);
        if (deepNight === 4) onDeepFinished();
        if (draft.isPrivate) { setPhase('done'); return; }
        setPhase('waiting');
        const r = await journalReply(saved.id);
        setReply(r);
        setPhase('done');
        queryClient.invalidateQueries({ queryKey: ['journal_entry'] });
      },
      onError: () => setPhase('error'),
    });
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (dim) {
    return (
      <motion.button type="button" onClick={() => navigate('/')} className="fixed inset-0 w-full h-full flex flex-col items-center justify-center"
        style={{ background: '#000' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
        <motion.div initial={{ opacity: 0.9 }} animate={{ opacity: 0.35 }} transition={{ delay: 2, duration: 3 }} className="text-center">
          <div className="mx-auto w-10 h-10 rounded-full" style={{ background: NIGHT.accent, opacity: 0.7, boxShadow: '0 0 40px rgba(245,201,122,0.25)' }} />
          <p className="mt-6 text-lg" style={{ color: NIGHT.muted, fontFamily: 'ui-serif, Georgia, serif' }}>Good night.</p>
        </motion.div>
      </motion.button>
    );
  }

  return (
    <motion.div {...fade} className="min-h-[85vh] flex flex-col items-center justify-center text-center px-6 max-w-[560px] mx-auto">
      {phase === 'error' && (
        <>
          <p style={{ color: NIGHT.text }}>Couldn't save. Check your connection and try again.</p>
          <p className="text-xs mt-2" style={{ color: NIGHT.faint }}>Your writing is kept on this device.</p>
          <div className="flex gap-3 mt-6">
            <button type="button" className="nj-btn" onClick={run}>Try again</button>
            <button type="button" className="nj-btn-ghost" onClick={onBack}>Back</button>
          </div>
        </>
      )}

      {phase !== 'error' && (
        <motion.div className="nj-motion rounded-full mb-10"
          style={{ width: 64, height: 64, background: 'radial-gradient(circle at 35% 35%, #fbe3b0, #f5c97a 60%, #d9a85a)',
            boxShadow: '0 0 60px rgba(245,201,122,0.35), 0 0 140px rgba(245,201,122,0.15)' }}
          initial={{ y: 60, opacity: 0 }}
          animate={phase === 'done' ? { y: 0, opacity: 1 } : { y: [60, 40, 60], opacity: [0.4, 0.8, 0.4] }}
          transition={phase === 'done' ? { duration: 2, ease: 'easeOut' } : { duration: 3, repeat: Infinity, ease: 'easeInOut' }} />
      )}

      {phase === 'done' && (
        <>
          {draft.isPrivate ? (
            <p className="text-xl leading-relaxed" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>
              Saved just for you. Good night.
            </p>
          ) : reply?.status === 'done' && reply.safety === 'crisis' ? (
            <div className="nj-card p-6 text-left">
              <p className="leading-relaxed" style={{ color: NIGHT.text }}>{CRISIS_TEXT}</p>
            </div>
          ) : reply?.status === 'done' && reply.reply ? (
            <>
              <motion.p {...fade} className="text-xl leading-relaxed" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>
                {reply.reply}
              </motion.p>
              {reply.sleep_on && (
                <p className="mt-8 text-sm" style={{ color: NIGHT.muted }}>
                  <span style={{ color: NIGHT.accent }}>Sleep on this:</span> {reply.sleep_on}
                </p>
              )}
            </>
          ) : (
            <p className="text-lg leading-relaxed" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>
              Saved. Your goodnight note will be here in the morning.
            </p>
          )}
          <div className="flex gap-3 mt-12">
            <button type="button" className="nj-btn" onClick={() => setDim(true)}>Good night</button>
            <button type="button" className="nj-btn-ghost" onClick={onClose}>Stay here</button>
          </div>
          {/* Feedback waits for the morning; this is for anyone who wants it now */}
          {savedId && reply?.status === 'done' && reply.safety === 'none' && draft.kind === 'night'
            && textStats(draft.body).words >= 40 && (
            <button type="button" className="nj-link mt-8 text-xs" onClick={() => setFeedbackOpen(true)}>
              See writing feedback now
            </button>
          )}
          {savedId && <MorningNoteSheet entryId={savedId} open={feedbackOpen} onOpenChange={setFeedbackOpen} />}
        </>
      )}
    </motion.div>
  );
}
