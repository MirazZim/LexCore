import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Info, Settings2 } from 'lucide-react';
import { AppLayout } from '@/components/AppLayout';
import { NIGHT, NIGHT_STYLES } from '@/components/journal/NightTheme';
import { JournalSetup } from '@/components/journal/JournalSetup';
import { SettingsSheet } from '@/components/journal/SettingsSheet';
import { LockedTonight } from '@/components/journal/LockedTonight';
import { MoonStreak } from '@/components/journal/MoonStreak';
import { NightRitual } from '@/components/journal/NightRitual';
import { PagesTab, PageView } from '@/components/journal/PagesTab';
import { MorningNote } from '@/components/journal/MorningNote';
import { AskTab } from '@/components/journal/AskTab';
import { AboutYouTab } from '@/components/journal/AboutYouTab';
import { GrowthTab } from '@/components/journal/GrowthTab';
import { RecapCard, useRecapTrigger } from '@/components/journal/RecapCard';
import { LetterEditor, LettersList } from '@/components/journal/Letters';
import { TonightExtras } from '@/components/journal/TonightExtras';
import { WhySheet } from '@/components/journal/WhySheet';
import { NightSky } from '@/components/journal/NightSky';
import { CozyRoom } from '@/components/journal/CozyRoom';
import { motion } from 'framer-motion';
import {
  JOURNAL_DEFAULTS, useGrowthEntries, useJournalDates, useJournalEntry, useJournalRecaps, useJournalSettings, useLastNightEntry,
} from '@/hooks/useJournal';
import { deepWriteNight } from '@/lib/journal/growth';
import { addDays, nightWindow } from '@/lib/journal/time';
import { journalStreak } from '@/lib/journal/streak';

const TABS = [
  { id: 'tonight', label: 'Tonight' },
  { id: 'pages', label: 'Pages' },
  { id: 'ask', label: 'Ask' },
  { id: 'about', label: 'About you' },
  { id: 'growth', label: 'Growth' },
] as const;
const TITLES: Record<string, string> = { tonight: 'Tonight', pages: 'Your pages', ask: 'Ask your journal', about: 'About you', growth: 'Your growth' };
type Tab = (typeof TABS)[number]['id'];

const openEarlyKey = (date: string) => `lexcore.journal.openEarly.${date}`;

/** Re-render every 30 s so the page opens on time without a refresh. */
function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export default function JournalPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find(t => t.id === params.get('tab'))?.id ?? 'tonight';
  const setTab = (t: Tab) => setParams(t === 'tonight' ? {} : { tab: t }, { replace: true });

  const now = useNow();
  const { data: settings, isLoading: settingsLoading } = useJournalSettings();
  const bedtime = settings?.bedtime ?? JOURNAL_DEFAULTS.bedtime;
  const before = settings?.opens_before_min ?? JOURNAL_DEFAULTS.opens_before_min;
  const w = nightWindow(now, bedtime, before);
  const today = w.journalDate;

  const { data: dates = [] } = useJournalDates();
  const { data: tonight, isLoading: tonightLoading } = useJournalEntry(today);
  const { data: lastEntry, isLoading: lastLoading } = useLastNightEntry(today);
  const streak = useMemo(() => journalStreak(dates.map(d => d.journal_date), today), [dates, today]);
  const recentlyOffered = useMemo(
    () => dates.filter(d => d.journal_date >= addDays(today, -3) && d.journal_date < today).flatMap(d => d.words_offered ?? []),
    [dates, today],
  );

  const [openEarly, setOpenEarly] = useState(false);
  useEffect(() => {
    try { setOpenEarly(localStorage.getItem(openEarlyKey(today)) === '1'); } catch { /* ignore */ }
  }, [today]);
  const [ritualOpen, setRitualOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [readTonight, setReadTonight] = useState(false);
  // A page opened from an Ask answer
  const [askPageId, setAskPageId] = useState<string | null>(null);
  const [letterOpen, setLetterOpen] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);

  // Weekly and monthly recaps are made in the background when they're due
  useRecapTrigger(today);
  const { data: recaps = [] } = useJournalRecaps();
  const { data: growth = [] } = useGrowthEntries();
  const deepNight = settings ? deepWriteNight(settings.deep_topic, settings.deep_started_on, growth, today) : null;

  const isOpen = w.isOpen || openEarly;
  const nightLook = isOpen;

  const openEarlyNow = () => {
    try { localStorage.setItem(openEarlyKey(today), '1'); } catch { /* ignore */ }
    setOpenEarly(true);
    setRitualOpen(true);
  };

  const loading = settingsLoading || tonightLoading || lastLoading;

  // Last night's morning note shows during the day, until tonight's page opens
  const morningEntry = lastEntry && lastEntry.journal_date === addDays(today, -1) && !lastEntry.is_private && !isOpen
    ? lastEntry : null;
  const streakLastNight = useMemo(
    () => journalStreak(dates.map(d => d.journal_date), addDays(today, -1)),
    [dates, today],
  );

  return (
    <AppLayout>
      <style>{NIGHT_STYLES}</style>
      <div className="relative overflow-hidden min-h-screen -mt-24 pt-24" style={{ background: NIGHT.bg }}>
        {/* Bright stars at night, a fainter sky by day; covers the whole page as you scroll */}
        <NightSky dim={!nightLook} cover />
        <div className="relative z-10 max-w-6xl mx-auto px-4 lg:px-8 pt-5 pb-10 lg:pb-6">
          {/* Title on the left; tabs and buttons share the same row on big screens */}
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.3em]" style={{ color: NIGHT.accent }}>Night Journal</p>
              <h1 className="mt-1.5 text-3xl lg:text-4xl font-bold tracking-tight" style={{ color: NIGHT.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                {!settings && !loading ? 'Ten quiet minutes before sleep' : TITLES[tab]}
              </h1>
            </div>
            {settings && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap p-1 rounded-2xl" style={{ background: 'rgba(255,255,255,0.04)', border: `1px solid ${NIGHT.border}` }}>
                  {TABS.map(t => (
                    <button key={t.id} type="button" onClick={() => { setTab(t.id); setAskPageId(null); setReadTonight(false); }}
                      className="relative h-9 px-4 text-sm font-medium rounded-xl transition-colors duration-300"
                      style={{ color: tab === t.id ? '#1c1917' : NIGHT.muted }}>
                      {tab === t.id && (
                        <motion.span layoutId="journal-tab-pill" className="absolute inset-0 rounded-xl"
                          style={{ background: NIGHT.accent }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} />
                      )}
                      <span className="relative">{t.label}</span>
                    </button>
                  ))}
                </div>
                <button type="button" aria-label="Why it works" onClick={() => setWhyOpen(true)}
                  className="w-11 h-11 rounded-xl flex items-center justify-center transition-colors hover:text-white"
                  style={{ color: NIGHT.muted, background: 'rgba(255,255,255,0.04)', border: `1px solid ${NIGHT.border}` }}>
                  <Info className="w-5 h-5" />
                </button>
                <button type="button" aria-label="Journal settings" onClick={() => setSettingsOpen(true)}
                  className="w-11 h-11 rounded-xl flex items-center justify-center transition-colors hover:text-white"
                  style={{ color: NIGHT.muted, background: 'rgba(255,255,255,0.04)', border: `1px solid ${NIGHT.border}` }}>
                  <Settings2 className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>

          <div className="mt-6">
            {loading ? (
              <p className="text-sm" style={{ color: NIGHT.faint }}>Loading…</p>
            ) : !settings ? (
              <div className="max-w-2xl"><JournalSetup settings={null} /></div>
            ) : tab === 'pages' ? (
              <div className="max-w-3xl">
                <PagesTab header={
                  <div className="space-y-5">
                    {recaps.slice(0, 2).map(r => <RecapCard key={r.id} recap={r} />)}
                    <LettersList />
                    <button type="button" className="nj-link inline-flex items-center gap-1.5"
                      onClick={() => navigate(`/journal/book?year=${today.slice(0, 4)}`)}>
                      <BookOpen className="w-4 h-4" /> Make a book of your year
                    </button>
                  </div>
                } />
              </div>
            ) : tab === 'growth' ? (
              <div className="max-w-4xl"><GrowthTab /></div>
            ) : tab === 'ask' ? (
              <div className="max-w-3xl">
                {askPageId
                  ? <PageView id={askPageId} onBack={() => setAskPageId(null)} />
                  : <AskTab onOpenPage={setAskPageId} />}
              </div>
            ) : tab === 'about' ? (
              <div className="max-w-3xl"><AboutYouTab /></div>
            ) : tonight && readTonight ? (
              <div className="max-w-3xl"><PageView id={tonight.id} onBack={() => setReadTonight(false)} /></div>
            ) : (
              /* Tonight: the sleepy room on the left, everything for tonight on the right.
                 On big screens it fits one screen; long morning notes scroll inside their column. */
              <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr] lg:h-[min(calc(100vh-14rem),500px)] lg:min-h-[440px]">
                <div className="min-h-0">
                  <CozyRoom fill />
                </div>
                <div className="flex flex-col gap-4 min-h-0 lg:overflow-y-auto lg:pr-1 nj-scroll">
                  {tonight ? (
                    <div className="nj-card p-6">
                      <p className="text-sm" style={{ color: NIGHT.accent }}>Tonight's page is written ✓</p>
                      {tonight.is_private ? (
                        <p className="mt-3 text-lg" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>Saved just for you. Good night.</p>
                      ) : tonight.ai_reply ? (
                        <>
                          <p className="mt-3 text-lg leading-relaxed" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>{tonight.ai_reply}</p>
                          {tonight.sleep_on && (
                            <p className="mt-3 text-sm" style={{ color: NIGHT.muted }}><span style={{ color: NIGHT.accent }}>Sleep on this:</span> {tonight.sleep_on}</p>
                          )}
                        </>
                      ) : (
                        <p className="mt-3" style={{ color: NIGHT.muted }}>Saved. Your goodnight note will be here in the morning.</p>
                      )}
                      <button type="button" className="nj-link mt-5" onClick={() => setReadTonight(true)}>Read tonight's page</button>
                    </div>
                  ) : isOpen ? (
                    <div className="nj-card p-6 text-center">
                      <p className="text-xl font-semibold" style={{ color: NIGHT.text, fontFamily: "'Space Grotesk', sans-serif" }}>
                        {streak.freshStart ? `Chapter ${streak.chapter} begins tonight.` : "Tonight's page is open"}
                      </p>
                      <p className="text-sm mt-1.5" style={{ color: NIGHT.faint }}>About 10 quiet minutes.</p>
                      <button type="button" className="nj-btn mt-5" onClick={() => setRitualOpen(true)}>Open tonight's page</button>
                    </div>
                  ) : (
                    <>
                      {morningEntry && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: NIGHT.faint }}>Your morning note</p>
                          <MorningNote entry={morningEntry} today={today}
                            streak={streakLastNight.streak} nightsWritten={streakLastNight.nightsWritten} />
                        </div>
                      )}
                      <LockedTonight window={w} ifThenPlan={settings.if_then_plan} onOpenEarly={openEarlyNow} />
                    </>
                  )}
                  <MoonStreak s={streak} />
                  {!tonight && (
                    <TonightExtras settings={settings} today={today} deepActive={deepNight ? { night: deepNight } : null} onLetter={() => setLetterOpen(true)} />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stays mounted after saving, so the goodnight reply can show */}
      {settings && ritualOpen && (
        <NightRitual
          journalDate={today}
          window={w}
          settings={settings}
          nightsWritten={streak.nightsWritten}
          recentlyOffered={recentlyOffered}
          lastEntry={lastEntry ?? null}
          onClose={() => setRitualOpen(false)}
        />
      )}
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} settings={settings ?? null} />
      <WhySheet open={whyOpen} onOpenChange={setWhyOpen} />
      {letterOpen && <LetterEditor onClose={() => setLetterOpen(false)} />}
    </AppLayout>
  );
}
