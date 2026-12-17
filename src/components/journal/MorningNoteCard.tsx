import { useNavigate } from 'react-router-dom';
import { ArrowRight, Sunrise } from 'lucide-react';
import { JOURNAL_DEFAULTS, useJournalSettings, useLastNightEntry } from '@/hooks/useJournal';
import { addDays, nightWindow } from '@/lib/journal/time';

/** Home: "Your morning note is ready" — from last night's page, until it's read or tonight's page opens. */
export function MorningNoteCard() {
  const navigate = useNavigate();
  const { data: settings } = useJournalSettings();
  const w = nightWindow(
    new Date(),
    settings?.bedtime ?? JOURNAL_DEFAULTS.bedtime,
    settings?.opens_before_min ?? JOURNAL_DEFAULTS.opens_before_min,
  );
  const { data: last } = useLastNightEntry(w.journalDate);

  const show = !!settings && !!last && !w.isOpen && !last.is_private && !last.coach_seen_at
    && last.journal_date === addDays(w.journalDate, -1)
    && (last.coach_status === 'done' || last.coach_status === 'pending' || !!last.sleep_on || !!last.next_question);
  if (!show) return null;

  return (
    <button
      type="button"
      onClick={() => navigate('/journal')}
      className="rv-glass w-full rounded-[1.75rem] p-5 flex items-center gap-4 text-left transition hover:brightness-110"
      style={{ border: '1px solid rgba(245,201,122,0.18)' }}
    >
      <span className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'rgba(245,201,122,0.12)' }}>
        <Sunrise className="w-5 h-5" style={{ color: '#f5c97a' }} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-white font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Your morning note is ready</span>
        <span className="block text-xs text-zinc-500 mt-0.5">Feedback on last night's page · 1–3 min</span>
      </span>
      <ArrowRight className="w-4 h-4 text-zinc-500" />
    </button>
  );
}
