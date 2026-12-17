import { useState } from 'react';
import { Feather, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { NIGHT } from './NightTheme';
import { useSaveJournalSettings } from '@/hooks/useJournal';
import type { JournalSettings } from '@/lib/journal/types';

/** Deep Write and unsent letters: the two extra ways to write, on the Tonight tab. */
export function TonightExtras({ settings, today, deepActive, onLetter }: {
  settings: JournalSettings;
  today: string;
  deepActive: { night: number } | null;
  onLetter: () => void;
}) {
  const save = useSaveJournalSettings();
  const [asking, setAsking] = useState(false);
  const [topic, setTopic] = useState('');

  const start = () => save.mutate({ deep_topic: topic.trim().slice(0, 120), deep_started_on: today }, {
    onSuccess: () => { setAsking(false); toast.success('Deep Write starts with tonight\'s page.'); },
  });

  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <div className="nj-card p-5">
        <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: NIGHT.text }}>
          <Feather className="w-4 h-4" style={{ color: NIGHT.accent }} /> Deep Write
        </p>
        {deepActive ? (
          <>
            <p className="text-sm mt-2" style={{ color: NIGHT.muted }}>
              Night {deepActive.night} of 4 about "{settings.deep_topic}".
            </p>
            <button type="button" className="nj-link mt-3 text-xs" onClick={() => save.mutate({ deep_topic: null, deep_started_on: null })}>
              End Deep Write
            </button>
          </>
        ) : asking ? (
          <div className="mt-3 space-y-2">
            <input className="nj-input" value={topic} maxLength={120} autoFocus placeholder="What is it about? (only you see this)"
              onChange={e => setTopic(e.target.value)} />
            <button type="button" className="nj-btn !py-2" disabled={!topic.trim()} onClick={start}>Start</button>
          </div>
        ) : (
          <>
            <p className="text-sm mt-2" style={{ color: NIGHT.muted }}>Something big happened? 4 nights, 15 minutes each, about one thing.</p>
            <button type="button" className="nj-link mt-3 text-xs" onClick={() => setAsking(true)}>Try Deep Write</button>
          </>
        )}
      </div>
      <div className="nj-card p-5">
        <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: NIGHT.text }}>
          <Mail className="w-4 h-4" style={{ color: NIGHT.accent }} /> A letter you won't send
        </p>
        <p className="text-sm mt-2" style={{ color: NIGHT.muted }}>Write to someone you can't talk to. No AI reads it.</p>
        <button type="button" className="nj-link mt-3 text-xs" onClick={onLetter}>Write a letter</button>
      </div>
    </div>
  );
}
