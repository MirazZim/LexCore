import { useNavigate } from 'react-router-dom';
import { MoonStar } from 'lucide-react';
import { JOURNAL_DEFAULTS, useJournalEntry, useJournalSettings } from '@/hooks/useJournal';
import { formatClock, nightWindow } from '@/lib/journal/time';

/** Home hero chip: glows when tonight's journal page is open and not written yet. */
export function JournalChip() {
  const navigate = useNavigate();
  const { data: settings } = useJournalSettings();
  const w = nightWindow(
    new Date(),
    settings?.bedtime ?? JOURNAL_DEFAULTS.bedtime,
    settings?.opens_before_min ?? JOURNAL_DEFAULTS.opens_before_min,
  );
  const { data: tonight } = useJournalEntry(w.journalDate);

  const open = !!settings && w.isOpen && !tonight;
  const label = !settings
    ? 'Night Journal'
    : tonight
      ? "Tonight's page is written ✓"
      : w.isOpen
        ? "Tonight's page is open"
        : `Journal opens at ${formatClock(w.opensAt)}`;

  return (
    <button
      onClick={() => navigate('/journal')}
      className={`hero-chip ${open ? 'hero-sleep-active' : ''}`}
      style={{ color: '#f5c97a' }}
    >
      <MoonStar className="h-3.5 w-3.5" />
      <span className="tabular-nums">{label}</span>
    </button>
  );
}
