import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { toast } from 'sonner';
import { NIGHT } from './NightTheme';
import { BEDTIME_OPTIONS, formatClock, reminderTime, journalDateFor } from '@/lib/journal/time';
import { IF_THEN_SUGGESTIONS } from '@/lib/journal/content';
import { buildNightlyIcs, downloadIcs } from '@/lib/journal/ics';
import { JOURNAL_DEFAULTS, useSaveJournalSettings } from '@/hooks/useJournal';
import type { JournalSettings } from '@/lib/journal/types';

const OPEN_BEFORE = [30, 60, 90, 120];

export const PRIVACY_NOTE =
  'Your pages are private to your account. To write replies and feedback, the app sends your page to Google\'s Gemini AI. On Gemini\'s free plan, Google may use what it receives to improve its AI. Turn on "Just for me" for anything you want to keep completely private.';

function clockLabel(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return formatClock(new Date(2026, 0, 1, h, m));
}

/** Parse "After I brush my teeth, I'll open my journal." back to "brush my teeth". */
function anchorFrom(plan: string | null | undefined): string {
  const m = plan?.match(/^After I (.+?), I'll open my journal\.?$/i);
  return m ? m[1] : '';
}

export function addReminderToCalendar(bedtime: string, opensBeforeMin: number) {
  const ics = buildNightlyIcs({
    hhmm: reminderTime(bedtime, opensBeforeMin),
    url: `${window.location.origin}/journal`,
    startDate: journalDateFor(new Date()),
  });
  downloadIcs(ics);
  toast.success('Open the downloaded file to add the reminder to your calendar.');
}

/** Bedtime, opening time and the if-then plan. Used on first visit and in the settings sheet. */
export function JournalSetupForm({
  settings,
  submitLabel,
  onSaved,
}: {
  settings: JournalSettings | null;
  submitLabel: string;
  onSaved?: () => void;
}) {
  const save = useSaveJournalSettings();
  const [bedtime, setBedtime] = useState(settings?.bedtime ?? JOURNAL_DEFAULTS.bedtime);
  const [before, setBefore] = useState(settings?.opens_before_min ?? JOURNAL_DEFAULTS.opens_before_min);
  const [anchor, setAnchor] = useState(anchorFrom(settings?.if_then_plan));
  const [sound, setSound] = useState(settings?.sound_on ?? false);

  const opens = reminderTime(bedtime, before);

  const submit = () => {
    const a = anchor.trim().replace(/[.,]+$/, '');
    save.mutate(
      { bedtime, opens_before_min: before, if_then_plan: a ? `After I ${a}, I'll open my journal.` : null, sound_on: sound },
      {
        onSuccess: () => { toast.success('Saved'); onSaved?.(); },
        onError: () => toast.error("Couldn't save. Check your connection and try again."),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: NIGHT.text }}>When do you usually go to bed?</label>
        <select className="nj-input" value={bedtime} onChange={e => setBedtime(e.target.value)}>
          {BEDTIME_OPTIONS.map(t => <option key={t} value={t}>{clockLabel(t)}</option>)}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: NIGHT.text }}>Open tonight's page how long before bed?</label>
        <div className="flex flex-wrap gap-2">
          {OPEN_BEFORE.map(m => (
            <button key={m} type="button" className="nj-chip" data-on={before === m} onClick={() => setBefore(m)}>
              {m < 60 ? `${m} min` : `${m / 60} hour${m > 60 ? 's' : ''}`}
            </button>
          ))}
        </div>
        <p className="text-xs mt-2" style={{ color: NIGHT.faint }}>Your page will open at {clockLabel(opens)}.</p>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1" style={{ color: NIGHT.text }}>Your plan</label>
        <p className="text-xs mb-2" style={{ color: NIGHT.faint }}>Tie the journal to something you already do every night. Plans like this make a habit much more likely to stick.</p>
        <div className="flex items-center gap-2 flex-wrap text-sm" style={{ color: NIGHT.muted }}>
          <span>After I</span>
          <input className="nj-input flex-1 min-w-[10rem]" value={anchor} maxLength={60}
            placeholder="brush my teeth" onChange={e => setAnchor(e.target.value)} />
          <span>, I'll open my journal.</span>
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {IF_THEN_SUGGESTIONS.map(s => (
            <button key={s} type="button" className="nj-chip" data-on={anchor === s} onClick={() => setAnchor(s)}>{s}</button>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-3 text-sm cursor-pointer" style={{ color: NIGHT.muted }}>
        <input type="checkbox" checked={sound} onChange={e => setSound(e.target.checked)} />
        Play a soft sound when I open my page
      </label>

      <div className="flex flex-col sm:flex-row gap-3">
        <button type="button" className="nj-btn" onClick={submit} disabled={save.isPending}>{submitLabel}</button>
        <button type="button" className="nj-btn-ghost" onClick={() => addReminderToCalendar(bedtime, before)}>
          <CalendarPlus className="w-4 h-4" /> Add a nightly reminder to my calendar
        </button>
      </div>

      <p className="text-xs leading-relaxed" style={{ color: NIGHT.faint }}>{PRIVACY_NOTE}</p>
    </div>
  );
}

export function JournalSetup({ settings }: { settings: JournalSettings | null }) {
  return (
    <div className="nj-card p-6 sm:p-8">
      <p className="text-sm mb-6" style={{ color: NIGHT.muted }}>
        Every night you write a little about your day. The journal listens, remembers, and helps your English grow.
      </p>
      <JournalSetupForm settings={settings} submitLabel="Start my journal" />
    </div>
  );
}
