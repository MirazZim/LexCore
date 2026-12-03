import { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useIsMutating } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Moon, CheckCircle2, Flame, X, Brain, Zap, Clock3 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Rating } from 'ts-fsrs';
import { dbStateToCard, getReviewTier, currentRetrievability } from '@/lib/fsrs';
import { useDueWords, useUpdateWordStats, useSaveWordContext, useWords, useWordStats, useReviewSessions, useReviewEvents, useUserPreferences } from '@/hooks/useWords';
import { useSaveClozeAttempt } from '@/hooks/useClozeAttempts';
import { useCollocationHistoryForWord } from '@/hooks/useCollocationAttempts';
import { supabase } from '@/lib/supabase';
import { BattlePhase } from '@/components/review/BattlePhase';
import { ContextPhase } from '@/components/review/ContextPhase';
import { CollocationPhase, matureForgeDue, type ForgeMode } from '@/components/review/CollocationPhase';
import { GenerationPhase } from '@/components/review/GenerationPhase';
import { SummaryPhase } from '@/components/review/SummaryPhase';
import { SynonymsPhase } from '@/components/review/SynonymsPhase';
import { MemoryTrickPhase } from '@/components/review/MemoryTrickPhase';
import { prefetchUseCases } from '@/hooks/useUseCases';
import type { ReviewPhase, ReviewResult, AiFeedback, WordContext, WordCollocation, ClozeDialogue, DueWordItem } from '@/components/review/types';
import { scoreSentence, generateClozeSentence, generateSynonymImposters, type SynonymImposter } from '@/lib/llm';
import { RV_STYLES } from '@/lib/rv-styles';
import { getTopicOfDay } from '@/lib/topic-of-day';
import { getRoastMode, setRoastMode } from '@/lib/local-prefs';
import { calculateStreak } from '@/lib/streak';
import { matureNeedsGeneration, markGenerated } from '@/lib/generation-log';
import { REVIEW_CHUNK_SIZE } from '@/lib/review-chunks';

interface WordData {
  contexts: WordContext[];
  collocations: WordCollocation[];
  synonyms: string[];
}

// How long Context Theater waits for the AI dialogue before using a stored example
const CLOZE_WAIT_MS = 5000;

export default function ReviewPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isSleepPrep = searchParams.get('mode') === 'sleep_prep';
  const sessionStartRef = useRef(new Date().toISOString());

  const { data: dueWordsData = [], isLoading, isFetching } = useDueWords();
  const pendingWrites = useIsMutating();
  const { data: allWords = [], isLoading: wordsLoading } = useWords();
  const { data: allStats = [], isLoading: statsLoading } = useWordStats();
  const updateWordStats = useUpdateWordStats();
  const saveContext = useSaveWordContext();
  const saveClozeAttempt = useSaveClozeAttempt();
  const { data: reviewSessions = [], isLoading: sessionsLoading } = useReviewSessions();

  const { data: prefs, isLoading: prefsLoading } = useUserPreferences();
  const { data: reviewEvents = [] } = useReviewEvents();
  const { streak } = calculateStreak(
    [...reviewSessions.map(s => s.started_at), ...reviewEvents.map(e => e.reviewed_at)],
    prefs?.streak_recovery_date ?? null,
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<ReviewPhase>('battle');
  const [results, setResults] = useState<ReviewResult[]>([]);
  const [clozeAnswer, setClozeAnswer] = useState('');
  const [clozeSubmitted, setClozeSubmitted] = useState(false);
  const [generationText, setGenerationText] = useState('');
  const [generationSaved, setGenerationSaved] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<AiFeedback | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [contexts, setContexts] = useState<WordContext[]>([]);
  const [clozeDialogue, setClozeDialogue] = useState<ClozeDialogue | null>(null);
  const [clozeLoading, setClozeLoading] = useState(false);
  const [collocations, setCollocations] = useState<WordCollocation[]>([]);
  const [synonyms, setSynonyms] = useState<string[]>([]);
  // undefined = still being written, null = AI unavailable (drill uses random words)
  const [imposters, setImposters] = useState<SynonymImposter[] | null | undefined>(undefined);
  const [sessionWords, setSessionWords] = useState<typeof dueWordsData>([]);
  const [sessionReady, setSessionReady] = useState(false);
  const [showScienceModal, setShowScienceModal] = useState(false);
  const [activeConnector, setActiveConnector] = useState<string | null>(null);
  const [sleepCountdown, setSleepCountdown] = useState('');
  const [isSleepPrepActive, setIsSleepPrepActive] = useState(false);
  const [roastMode, setRoast] = useState<boolean>(() => getRoastMode());

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const h = now.getHours();
      const active = h >= 20 || h < 3;
      setIsSleepPrepActive(active);
      const target = new Date(now);
      if (active) {
        if (h >= 20) target.setDate(target.getDate() + 1);
        target.setHours(3, 0, 0, 0);
      } else {
        target.setHours(20, 0, 0, 0);
      }
      const diff = target.getTime() - now.getTime();
      const hh = Math.floor(diff / 3600000);
      const mm = Math.floor((diff % 3600000) / 60000);
      const ss = Math.floor((diff % 60000) / 1000);
      setSleepCountdown(
        `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const liveDueWords = isSleepPrep
    ? allStats
      .filter(s => s.last_reviewed_at && new Date(s.last_reviewed_at) >= new Date(Date.now() - 86400000))
      .map(stats => ({
        word: allWords.find(w => w.id === stats.word_id)!,
        stats,
      }))
      .filter(item => item.word)
    : dueWordsData.slice(0, REVIEW_CHUNK_SIZE);

  // Sleep prep builds its list from words + stats, and the normal queue
  // depends on prefs (new-cards cap changes the due_words query key) — so
  // gate the one-time session snapshot on the sources it actually uses.
  // When starting the next set, the previous set's stat writes and the due
  // refetch they trigger must land first, or the snapshot would re-serve
  // words that were just reviewed.
  const sourcesReady = isSleepPrep
    ? !wordsLoading && !statsLoading
    : !isLoading && !prefsLoading && !isFetching && pendingWrites === 0;

  useEffect(() => {
    if (sourcesReady && !sessionReady) {
      setSessionWords(liveDueWords);
      setSessionReady(true);
    }
  }, [sourcesReady, liveDueWords, sessionReady]);

  const currentItem = sessionWords[currentIndex];
  const totalWords = sessionWords.length;
  // Fetched as soon as the word comes up, so it's ready by the time the
  // Forge gating decision is made after the battle phase.
  const { data: collocationHistory } = useCollocationHistoryForWord(currentItem?.word.id);

  // Each word's stored data and Context Theater dialogue, requested once per
  // session. The next word is requested while the current one is on screen, so
  // its dialogue is usually written before the learner gets there.
  const wordDataCache = useRef(new Map<string, Promise<WordData>>());
  const clozeCache = useRef(new Map<string, Promise<ClozeDialogue | null>>());
  // The word on screen; replies for any other word are ignored
  const activeWordId = useRef<string | null>(null);
  // Which word's dialogue is final; a reply arriving later must not swap it mid-answer
  const clozeSettled = useRef<string | null>(null);

  const fetchWordData = (wordId: string) => {
    let data = wordDataCache.current.get(wordId);
    if (!data) {
      data = Promise.all([
        supabase.from('word_contexts').select('*').eq('word_id', wordId),
        supabase.from('word_collocations').select('*').eq('word_id', wordId),
        supabase.from('semantic_connections').select('connected_word').eq('word_id', wordId).eq('connection_type', 'synonym'),
      ]).then(([ctxRes, colRes, synRes]) => ({
        contexts: ctxRes.data || [],
        collocations: colRes.data || [],
        synonyms: (synRes.data || []).map((r: { connected_word: string }) => r.connected_word),
      }));
      // A failed load is retried next time instead of being cached
      data.catch(() => wordDataCache.current.delete(wordId));
      wordDataCache.current.set(wordId, data);
    }
    return data;
  };

  // Resolves to null when the AI is unavailable; the caller falls back to a stored example
  const fetchCloze = (item: DueWordItem, contexts: WordContext[]) => {
    let dialogue = clozeCache.current.get(item.word.id);
    if (!dialogue) {
      dialogue = generateClozeSentence(item.word.word, item.word.definition, contexts.map(c => c.sentence))
        .catch(() => null);
      clozeCache.current.set(item.word.id, dialogue);
    }
    return dialogue;
  };

  // Near-miss decoys for the Synonym Drill, asked for as soon as the word comes
  // up so they're ready by the last phase. Null means use random library words.
  const imposterCache = useRef(new Map<string, Promise<SynonymImposter[] | null>>());
  const fetchImposters = (item: DueWordItem, syns: string[]) => {
    let decoys = imposterCache.current.get(item.word.id);
    if (!decoys) {
      decoys = generateSynonymImposters(item.word.word, item.word.definition, syns, syns.length >= 4 ? 3 : 2)
        .catch(() => null);
      imposterCache.current.set(item.word.id, decoys);
    }
    return decoys;
  };

  const prefetchWord = (item: DueWordItem) => {
    if (item.word.emotion_anchor) prefetchUseCases(item.word);
    fetchWordData(item.word.id)
      .then(data => { if (data.contexts.length > 0) fetchCloze(item, data.contexts); })
      .catch(() => { /* loaded again when the word comes up */ });
  };

  // A randomly picked stored example, so the exercise works without the AI
  const fallbackDialogue = (contexts: WordContext[]): ClozeDialogue => ({
    setup: '',
    response: contexts[Math.floor(Math.random() * contexts.length)].sentence,
  });

  const loadWordData = async (item: DueWordItem) => {
    const wordId = item.word.id;
    activeWordId.current = wordId;
    clozeSettled.current = null;
    const { contexts: loadedContexts, collocations, synonyms } = await fetchWordData(wordId);
    if (activeWordId.current !== wordId) return;
    setContexts(loadedContexts);
    setCollocations(collocations);
    setSynonyms(synonyms);
    setImposters(undefined);
    if (synonyms.length > 0) {
      fetchImposters(item, synonyms).then(decoys => {
        if (activeWordId.current === wordId) setImposters(decoys);
      });
    }

    // Ask for the dialogue as soon as the word comes up (if it wasn't already
    // prefetched), so the AI has the whole Battle phase to answer.
    if (loadedContexts.length > 0) {
      setClozeLoading(true);
      setClozeDialogue(null);
      const dialogue = await fetchCloze(item, loadedContexts);
      // Moved on, or the learner already got the stored example after waiting too long
      if (activeWordId.current !== wordId || clozeSettled.current === wordId) return;
      clozeSettled.current = wordId;
      setClozeDialogue(dialogue ?? fallbackDialogue(loadedContexts));
      setClozeLoading(false);
    }
  };

  useEffect(() => {
    if (!currentItem) return;
    // "Where to use it" sits on the memory hook page right after Battle —
    // start it now so it's ready by the time the learner answers.
    if (currentItem.word.emotion_anchor) prefetchUseCases(currentItem.word);
    loadWordData(currentItem);
    const next = sessionWords[currentIndex + 1];
    if (next) prefetchWord(next);
  }, [currentItem?.word.id]);

  // Don't keep the learner staring at a skeleton: if the dialogue still isn't
  // here a few seconds after they reach Context Theater, use a stored example.
  const currentWordId = currentItem?.word.id;
  useEffect(() => {
    if (phase !== 'context' || !clozeLoading || !currentWordId || contexts.length === 0) return;
    const wordId = currentWordId;
    const timer = setTimeout(() => {
      if (activeWordId.current !== wordId || clozeSettled.current === wordId) return;
      clozeSettled.current = wordId;
      setClozeDialogue(fallbackDialogue(contexts));
      setClozeLoading(false);
    }, CLOZE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [phase, clozeLoading, currentWordId, contexts]);

  useEffect(() => {
    setClozeAnswer('');
    setClozeSubmitted(false);
    setClozeDialogue(null);
    setClozeLoading(false);
  }, [currentIndex]);

  if (sessionsLoading || !sessionReady) {
    return (
      <div className="min-h-screen px-4 pt-8 pb-24 max-w-lg mx-auto space-y-4">
        <Skeleton className="h-8 w-full rounded-2xl bg-zinc-800/60" />
        <Skeleton className="h-[420px] w-full rounded-[2rem] bg-zinc-800/60" />
      </div>
    );
  }

  if (isSleepPrep) {
    return (
      <div className="min-h-screen px-4 pt-8 pb-24 max-w-lg mx-auto">
        <style>{RV_STYLES}</style>
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => navigate('/')}
            className="flex items-center justify-center w-10 h-10 rounded-full"
            style={{ background: 'rgba(255,255,255,0.05)', color: '#a1a1aa' }}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <Moon className="h-5 w-5" style={{ color: '#00FFC8' }} />
            <h1 className="text-xl font-bold text-white" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              Sleep Prep
            </h1>
          </div>
        </div>
        {sessionWords.length === 0 ? (
          <div className="text-center py-20">
            <Moon className="h-12 w-12 mx-auto mb-4 text-zinc-700" />
            <p className="text-xl font-bold text-white mb-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              No recent words
            </p>
            <p className="text-sm text-zinc-500">Review some words first, then come back tonight.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {sessionWords.map(({ word }) => (
              <div key={word.id} className="rv-glass p-5 rounded-2xl">
                <h2 className="text-xl font-bold mb-2" style={{ color: '#00FFC8', fontFamily: "'Space Grotesk', sans-serif" }}>
                  {word.word}
                </h2>
                <p className="text-zinc-300 text-sm mb-3">{word.definition}</p>
                {word.emotion_anchor && (
                  <p className="text-xs text-zinc-500 italic">💭 {word.emotion_anchor}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (totalWords === 0) {
    return (
      <div className="min-h-screen px-4 pt-8 pb-24 max-w-lg mx-auto flex flex-col justify-center">
        <style>{RV_STYLES}</style>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6"
        >
          {/* Badge */}
          <div className="flex justify-center">
            <span
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.3em]"
              style={{ background: 'rgba(0,255,200,0.1)', color: '#00FFC8' }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Today's mission complete
            </span>
          </div>

          {/* Headline */}
          <div className="text-center">
            <h1
              className="text-4xl font-bold text-white leading-tight mb-3"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              You've done<br />
              <span style={{ color: '#00FFC8' }}>today's part.</span>
            </h1>
            <p className="text-zinc-400 text-base leading-relaxed mb-4">
              Your brain is consolidating right now.<br />
              Don't skip tonight — sleep prep locks it in.
            </p>
            <button
              onClick={() => setShowScienceModal(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all"
              style={{ background: 'rgba(255,255,255,0.06)', color: '#a1a1aa', border: '1px solid rgba(255,255,255,0.09)' }}
            >
              <Brain className="w-4 h-4" />
              Why is Sleep Prep important?
            </button>
          </div>

          {/* Sleep Prep card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, duration: 0.4 }}
            className="rv-glass rounded-[1.75rem] p-6"
            style={isSleepPrepActive ? { border: '1px solid rgba(0,255,200,0.18)' } : undefined}
          >
            <div className="flex items-start gap-4 mb-4">
              <div
                className="flex-shrink-0 w-11 h-11 rounded-2xl flex items-center justify-center"
                style={{ background: 'rgba(0,255,200,0.1)' }}
              >
                <Moon className="w-5 h-5" style={{ color: '#00FFC8' }} />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <p className="text-white font-bold text-base" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                    Sleep Prep Mode
                  </p>
                  {isSleepPrepActive && (
                    <span
                      className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full"
                      style={{ background: 'rgba(0,255,200,0.12)', color: '#00FFC8' }}
                    >
                      Live
                    </span>
                  )}
                </div>
                <p className="text-zinc-500 text-sm mt-1">
                  {isSleepPrepActive
                    ? 'Active now — revisit today\'s words before bed.'
                    : 'Available 8 PM – 3 AM. Locks in what you learned.'}
                </p>
              </div>
            </div>

            {/* Countdown */}
            <div
              className="rounded-xl px-4 py-3 flex items-center justify-between"
              style={{ background: 'rgba(255,255,255,0.04)' }}
            >
              <span className="text-xs text-zinc-500 font-medium">
                {isSleepPrepActive ? 'Ends in' : 'Starts in'}
              </span>
              <span
                className="text-lg font-bold tabular-nums tracking-widest"
                style={{ color: isSleepPrepActive ? '#00FFC8' : '#52525b', fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {sleepCountdown}
              </span>
            </div>

            {isSleepPrepActive && (
              <button
                onClick={() => navigate('/review?mode=sleep_prep')}
                className="rv-btn-mint mt-3"
              >
                <Moon className="w-4 h-4" />
                Start Sleep Prep
              </button>
            )}
          </motion.div>

          {/* Streak card */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.4 }}
            className="rv-glass rounded-[1.75rem] p-5 flex items-center gap-5"
          >
            <div
              className="flex-shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(249,115,22,0.12)' }}
            >
              <Flame className="w-7 h-7" style={{ color: '#f97316' }} />
            </div>
            <div className="flex-1">
              <p
                className="text-3xl font-bold text-white leading-none"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {streak} day{streak !== 1 ? 's' : ''}
              </p>
              <p className="text-zinc-500 text-xs mt-1">
                {streak > 0
                  ? "Don't review tomorrow and your streak resets."
                  : 'Start your streak — come back tomorrow.'}
              </p>
            </div>
          </motion.div>

          {/* Dashboard link */}
          <button
            onClick={() => navigate('/')}
            className="rv-btn-secondary"
          >
            Back to Dashboard
          </button>
        </motion.div>

        {/* Science modal */}
        <AnimatePresence>
          {showScienceModal && (
            <>
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowScienceModal(false)}
                className="fixed inset-0 z-40"
                style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)' }}
              />

              {/* Sheet */}
              <motion.div
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 40 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="fixed bottom-0 left-0 right-0 z-50 max-w-lg mx-auto rounded-t-[2rem] px-6 pt-6 pb-10"
                style={{ background: '#18181b', border: '1px solid rgba(255,255,255,0.07)' }}
              >
                {/* Handle */}
                <div className="w-10 h-1 rounded-full bg-zinc-700 mx-auto mb-6" />

                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold text-white" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                    The Science of Sleep Prep
                  </h2>
                  <button
                    onClick={() => setShowScienceModal(false)}
                    className="w-8 h-8 rounded-full flex items-center justify-center"
                    style={{ background: 'rgba(255,255,255,0.07)', color: '#71717a' }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Cards */}
                <div className="space-y-3">
                  <div className="rounded-2xl p-4 flex gap-4" style={{ background: 'rgba(0,255,200,0.07)', border: '1px solid rgba(0,255,200,0.12)' }}>
                    <div className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(0,255,200,0.12)' }}>
                      <Brain className="w-5 h-5" style={{ color: '#00FFC8' }} />
                    </div>
                    <div>
                      <p className="text-white font-bold text-sm mb-1">Memory Consolidation</p>
                      <p className="text-zinc-400 text-xs leading-relaxed">
                        During sleep, your hippocampus replays what you learned and transfers it to long-term memory. Reviewing words right before sleep feeds this process directly.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl p-4 flex gap-4" style={{ background: 'rgba(249,115,22,0.07)', border: '1px solid rgba(249,115,22,0.12)' }}>
                    <div className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(249,115,22,0.12)' }}>
                      <Zap className="w-5 h-5" style={{ color: '#f97316' }} />
                    </div>
                    <div>
                      <p className="text-white font-bold text-sm mb-1">The Spacing Effect</p>
                      <p className="text-zinc-400 text-xs leading-relaxed">
                        Two exposures to a word in one day — once during review, once before sleep — is dramatically more effective than one. Your retention can jump by up to 40%.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl p-4 flex gap-4" style={{ background: 'rgba(139,92,246,0.07)', border: '1px solid rgba(139,92,246,0.12)' }}>
                    <div className="flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(139,92,246,0.12)' }}>
                      <Clock3 className="w-5 h-5" style={{ color: '#8b5cf6' }} />
                    </div>
                    <div>
                      <p className="text-white font-bold text-sm mb-1">The Last 5 Minutes Rule</p>
                      <p className="text-zinc-400 text-xs leading-relaxed">
                        What you think about in the final minutes before sleep gets prioritised for consolidation. Sleep prep is timed exactly for this window.
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-center text-zinc-600 text-xs mt-5">
                  Based on research by Walker (2017), Stickgold (2005), and Ebbinghaus forgetting curve studies.
                </p>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    );
  }

  const currentTier = currentItem
    ? getReviewTier(
      currentItem.stats,
      currentRetrievability(dbStateToCard(currentItem.stats)),
    )
    : 'new';

  const advancePastGeneration = () => {
    if (synonyms.length > 0) {
      setPhase('synonyms');
    } else if (currentIndex + 1 >= totalWords) {
      setPhase('summary');
    } else {
      setCurrentIndex(prev => prev + 1);
      setPhase('battle');
    }
  };

  const skipGenerationAndAdvance = () => {
    if (contexts.length > 0) {
      setPhase('mature_examples');
    } else {
      advancePastGeneration();
    }
  };

  const handleMatureExamplesNext = () => advancePastGeneration();

  // Collocation Forge gating: new / learning / leech words always drill (3 phrases).
  // Mature words get a 2-phrase quick check only when a phrase is due — missed
  // last time, never tested, or not seen in 30 days — otherwise they skip it.
  const forgeMode: ForgeMode = currentTier === 'mature' ? 'repair' : 'full';
  const forgeNeeded = collocations.length > 0 && (forgeMode === 'full' || matureForgeDue(collocations, collocationHistory));

  const resolveGenerationPhase = (wordId: string, tier: typeof currentTier) => {
    if (tier === 'mature' && !matureNeedsGeneration(wordId)) {
      skipGenerationAndAdvance();
    } else {
      setPhase('generation');
    }
  };

  const handleRate = (rating: Rating, confidence: 'sure' | 'unsure' | null) => {
    if (!currentItem) return;

    const cardBefore = dbStateToCard(currentItem.stats);
    const vars = { wordStatsId: currentItem.stats.id, wordId: currentItem.word.id, rating, cardBefore, confidence };

    // Fire-and-forget: the phase transition below is a local state update and
    // shouldn't wait on a network round trip (that's what made Battle→Memory
    // Hook feel like it stalled while every other phase change was instant).
    // A failed save doesn't block the review — it surfaces a retry toast.
    updateWordStats.mutate(vars, {
      onError: () => {
        toast.error("Couldn't save your rating — tap to retry.", {
          action: { label: 'Retry', onClick: () => updateWordStats.mutate(vars) },
        });
      },
    });

    setResults(prev => [...prev, {
      wordId: currentItem.word.id,
      word: currentItem.word.word,
      quality: rating,
      correct: rating !== Rating.Again,
    }]);

    // Show memory trick first (if the word has one), then proceed to context/collocation/generation
    if (currentItem.word.emotion_anchor) {
      setPhase('memory_trick');
    } else if (contexts.length > 0) {
      setPhase('context');
    } else if (forgeNeeded) {
      setPhase('collocation');
    } else {
      resolveGenerationPhase(currentItem.word.id, currentTier);
    }
  };

  const handleMemoryTrickNext = () => {
    if (contexts.length > 0) {
      setPhase('context');
    } else if (forgeNeeded) {
      setPhase('collocation');
    } else {
      resolveGenerationPhase(currentItem!.word.id, currentTier);
    }
  };

  const handleClozeSubmit = () => {
    setClozeSubmitted(true);
    const wasCorrect = clozeAnswer.toLowerCase().trim() === currentItem!.word.word.toLowerCase();
    saveClozeAttempt.mutate({
      wordId: currentItem!.word.id,
      userAnswer: clozeAnswer,
      wasCorrect,
    }, {
      onError: (error) => {
        console.error('Failed to save cloze attempt:', error);
        toast.error('Attempt not saved: ' + error.message);
      },
    });
  };

  const handleClozeNext = () => {
    setClozeAnswer('');
    setClozeSubmitted(false);
    if (forgeNeeded) {
      setPhase('collocation');
    } else {
      resolveGenerationPhase(currentItem!.word.id, currentTier);
    }
  };

  // From the Collocation Forge (Tab or the skip buttons): skip writing but still
  // practise synonyms; with none saved, go straight to the next word. The rating
  // was already saved in Battle.
  const handleSkipToSynonyms = () => {
    if (synonyms.length > 0) setPhase('synonyms');
    else handleSynonymsNext();
  };

  // Wrong answer: reset for another attempt on the SAME word — does NOT advance the phase.
  const handleClozeRetry = () => {
    setClozeAnswer('');
    setClozeSubmitted(false);
  };

  const handleCollocationNext = () => resolveGenerationPhase(currentItem!.word.id, currentTier);

  const handleSynonymsNext = () => {
    setGenerationText('');
    setGenerationSaved(false);
    setAiFeedback(null);
    setAiLoading(false);
    setAiError(null);
    if (currentIndex + 1 >= totalWords) {
      setPhase('summary');
    } else {
      setCurrentIndex(prev => prev + 1);
      setPhase('battle');
    }
  };

  const handleGenerationRetry = () => {
    setGenerationText('');
    setGenerationSaved(false);
    setAiFeedback(null);
    setAiLoading(false);
    setAiError(null);
  };

  const topic = getTopicOfDay();
  const handleToggleRoast = () => {
    setRoast(prev => {
      const next = !prev;
      setRoastMode(next);
      return next;
    });
  };

  const priorSentence = (() => {
    if (!currentItem) return null;
    // Newest first — ids are random UUIDs, so only created_at orders these.
    const mine = contexts
      .filter(c => c.source_label === 'My sentence' && c.sentence?.trim())
      .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
    return mine[0]?.sentence ?? null;
  })();

  const handleGenerationSave = async () => {
    if (!currentItem) return;
    setGenerationSaved(true);
    setAiLoading(true);
    setAiError(null);
    try {
      const parsed = await scoreSentence(
        currentItem.word.word,
        currentItem.word.definition,
        generationText.trim(),
        { roast: roastMode, topic: topic.prompt },
      );
      setAiFeedback(parsed);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI request failed for an unknown reason.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleNextWord = async () => {
    if (!currentItem) return;
    await saveContext.mutateAsync({
      word_id: currentItem.word.id,
      sentence: generationText.trim(),
      source_label: 'My sentence',
    });
    markGenerated(currentItem.word.id);
    if (synonyms.length > 0) {
      setPhase('synonyms');
    } else {
      setGenerationText('');
      setGenerationSaved(false);
      setAiFeedback(null);
      setAiLoading(false);
      setAiError(null);
      if (currentIndex + 1 >= totalWords) {
        setPhase('summary');
      } else {
        setCurrentIndex(prev => prev + 1);
        setPhase('battle');
      }
    }
  };

  const progressPercent = phase === 'summary' ? 100 : (currentIndex / totalWords) * 100;

  if (phase === 'summary') {
    return <SummaryPhase results={results} sessionStartedAt={sessionStartRef.current} />;
  }

  return (
    <div className={`min-h-screen pt-8 ${phase === 'battle' || phase === 'generation' ? 'pb-6' : 'pb-24'} px-4 max-w-lg mx-auto ${phase === 'battle' ? 'lg:max-w-2xl' : phase === 'context' ? 'lg:max-w-6xl lg:px-8' : phase === 'memory_trick' ? 'lg:max-w-5xl lg:px-8' : phase === 'generation' ? 'lg:max-w-7xl lg:px-8' : ''}`}>
      <style>{RV_STYLES}</style>

      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => navigate('/')}
          className="flex items-center justify-center w-10 h-10 rounded-full shrink-0"
          style={{ background: 'rgba(255,255,255,0.05)', color: '#a1a1aa' }}
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.07)' }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%`, background: 'linear-gradient(90deg, #2cffca, #00FFC8)' }}
          />
        </div>

        <span className="text-xs font-bold text-zinc-500 shrink-0">
          {currentIndex + 1} / {totalWords}
        </span>
      </div>

      <div>
        <AnimatePresence mode="wait">
          {phase === 'battle' && currentItem && (
            <BattlePhase
              key={currentItem.word.id}
              currentItem={currentItem}
              currentIndex={currentIndex}
              onRate={handleRate}
              allWords={allWords}
              streak={streak}
            />
          )}

          {phase === 'memory_trick' && currentItem && (
            <MemoryTrickPhase
              key={currentItem.word.id}
              currentItem={currentItem}
              currentIndex={currentIndex}
              onNext={handleMemoryTrickNext}
            />
          )}

          {phase === 'context' && currentItem && (
            <ContextPhase
              currentItem={currentItem}
              currentIndex={currentIndex}
              clozeDialogue={clozeDialogue}
              clozeLoading={clozeLoading}
              clozeAnswer={clozeAnswer}
              clozeSubmitted={clozeSubmitted}
              onClozeAnswerChange={setClozeAnswer}
              onClozeSubmit={handleClozeSubmit}
              onClozeNext={handleClozeNext}
              onClozeRetry={handleClozeRetry}
            />
          )}

          {phase === 'collocation' && currentItem && (
            <CollocationPhase
              currentItem={currentItem}
              currentIndex={currentIndex}
              collocations={collocations}
              mode={forgeMode}
              onNext={handleCollocationNext}
              onSkipWord={handleSkipToSynonyms}
              hasSynonyms={synonyms.length > 0}
              isLastWord={currentIndex + 1 >= totalWords}
            />
          )}

          {phase === 'mature_examples' && currentItem && (
            <motion.div
              key="mature_examples"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24 }}
              className="space-y-4"
            >
              <div className="text-center mb-2">
                <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: 'rgba(139,92,246,0.15)', color: '#a78bfa' }}>
                  Mature · Quick Review
                </span>
              </div>
              <div className="text-center mb-4">
                <h2 className="text-2xl font-bold text-white">{currentItem.word.word}</h2>
                <p className="text-zinc-400 text-sm mt-1">{currentItem.word.definition}</p>
              </div>
              <div className="space-y-3">
                {contexts.slice(0, 3).map((ctx, i) => {
                  const target = currentItem.word.word;
                  const parts = ctx.sentence.split(new RegExp(`(${target})`, 'gi'));
                  const isMatch = (s: string) => s.toLowerCase() === target.toLowerCase();
                  return (
                    <div
                      key={ctx.id}
                      className="rounded-2xl p-4"
                      style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
                    >
                      <p className="text-xs text-zinc-500 mb-1">Example {i + 1}</p>
                      <p className="text-white text-sm leading-relaxed">
                        {parts.map((part, j) =>
                          isMatch(part)
                            ? <span key={j} style={{ color: '#a78bfa', fontWeight: 700 }}>{part}</span>
                            : part
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={handleMatureExamplesNext}
                className="w-full py-3 rounded-2xl font-bold text-sm mt-2"
                style={{ background: 'linear-gradient(135deg, #2cffca, #00c896)', color: '#0a0a0a' }}
              >
                Got it →
              </button>
            </motion.div>
          )}

          {phase === 'generation' && currentItem && (
            <GenerationPhase
              currentItem={currentItem}
              currentIndex={currentIndex}
              totalWords={totalWords}
              generationText={generationText}
              generationSaved={generationSaved}
              aiFeedback={aiFeedback}
              aiLoading={aiLoading}
              aiError={aiError}
              isSaving={saveContext.isPending}
              activeConnector={activeConnector}
              onConnectorChange={setActiveConnector}
              onGenerationTextChange={setGenerationText}
              onSave={handleGenerationSave}
              onNextWord={handleNextWord}
              onRetry={handleGenerationRetry}
              tier={currentTier}
              topic={topic}
              priorSentence={priorSentence}
              roastMode={roastMode}
              onToggleRoast={handleToggleRoast}
              collocations={collocations}
            />
          )}

          {phase === 'synonyms' && currentItem && (
            <SynonymsPhase
              currentItem={currentItem}
              currentIndex={currentIndex}
              totalWords={totalWords}
              synonyms={synonyms}
              imposters={imposters}
              allWords={allWords}
              onNext={handleSynonymsNext}
            />
          )}

        </AnimatePresence>

        {/* Outside AnimatePresence — mode="wait" supports only one child */}
        {/* Skipping is optional, so it's a quiet pill — the send button stays the main action */}
        {phase === 'generation' && (
          <div className="mt-3 flex justify-end">
            <button
              onClick={() => setPhase('synonyms')}
              className="group inline-flex items-center gap-2.5 h-10 pl-4 pr-1.5 rounded-full text-[13px] font-semibold text-zinc-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 transition-colors active:scale-[0.97]"
            >
              Skip to synonyms
              <span className="w-7 h-7 rounded-full flex items-center justify-center bg-[#00FFC8] text-zinc-950 transition-transform group-hover:translate-x-0.5">
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.6} />
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
