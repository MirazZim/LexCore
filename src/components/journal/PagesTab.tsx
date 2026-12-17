import { useMemo, useState } from 'react';
import { ArrowLeft, Lock, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { NIGHT } from './NightTheme';
import { useDeleteEntry, useJournalEntries, useJournalEntryById, type EntrySummary } from '@/hooks/useJournal';
import { MOOD_FACES } from '@/lib/journal/content';
import { localDate } from '@/lib/journal/time';

function dayLabel(date: string) {
  return localDate(date, 12).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

function monthLabel(date: string) {
  return localDate(date, 12).toLocaleDateString([], { month: 'long', year: 'numeric' });
}

function firstLine(e: EntrySummary) {
  const text = (e.summary?.trim() || e.body.trim().split(/\n/)[0] || '').trim();
  return text.length > 140 ? `${text.slice(0, 139)}…` : text;
}

export function PagesTab({ header }: { header?: React.ReactNode }) {
  const { data: entries = [], isLoading } = useJournalEntries();
  const [openId, setOpenId] = useState<string | null>(null);

  const months = useMemo(() => {
    const groups: { label: string; items: EntrySummary[] }[] = [];
    for (const e of entries) {
      const label = monthLabel(e.journal_date);
      const last = groups[groups.length - 1];
      if (last?.label === label) last.items.push(e);
      else groups.push({ label, items: [e] });
    }
    return groups;
  }, [entries]);

  if (openId) return <PageView id={openId} onBack={() => setOpenId(null)} />;

  if (isLoading) return <p className="text-sm" style={{ color: NIGHT.faint }}>Loading…</p>;
  if (entries.length === 0) {
    return (
      <div className="space-y-8">
        {header}
        <div className="nj-card p-6 text-sm" style={{ color: NIGHT.muted }}>Your pages will appear here after your first night.</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {header}
      {months.map(m => (
        <div key={m.label}>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: NIGHT.faint }}>{m.label}</p>
          <div className="space-y-2">
            {m.items.map(e => (
              <button key={e.id} type="button" onClick={() => setOpenId(e.id)}
                className="nj-card w-full text-left px-4 py-3 flex items-start gap-3 hover:brightness-125 transition">
                <span className="text-2xl leading-none mt-0.5">{e.mood ? MOOD_FACES[e.mood - 1] : '·'}</span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-2 text-sm" style={{ color: NIGHT.text }}>
                    {dayLabel(e.journal_date)}
                    {e.feeling && <span style={{ color: NIGHT.accent }}>· {e.feeling}</span>}
                    {e.kind === 'short' && <span className="text-xs" style={{ color: NIGHT.faint }}>· short</span>}
                    {e.is_private && <Lock className="w-3.5 h-3.5" style={{ color: NIGHT.faint }} />}
                  </span>
                  <span className="block text-sm mt-1 truncate" style={{ color: NIGHT.muted }}>{firstLine(e)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-2" style={{ color: NIGHT.faint }}>{title}</p>
      {children}
    </div>
  );
}

export function PageView({ id, onBack }: { id: string; onBack: () => void }) {
  const { data: e, isLoading } = useJournalEntryById(id);
  const del = useDeleteEntry();
  const [confirm, setConfirm] = useState(false);

  if (isLoading || !e) return <p className="text-sm" style={{ color: NIGHT.faint }}>{isLoading ? 'Loading…' : 'Page not found.'}</p>;

  const remove = () => {
    if (!confirm) { setConfirm(true); return; }
    del.mutate(e.id, { onSuccess: () => { toast.success('Page deleted'); onBack(); } });
  };

  return (
    <div className="max-w-[640px]">
      <button type="button" className="nj-link inline-flex items-center gap-1" onClick={onBack}>
        <ArrowLeft className="w-4 h-4" /> All pages
      </button>
      <p className="mt-6 text-sm" style={{ color: NIGHT.faint }}>
        {localDate(e.journal_date, 12).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        {e.mood && ` · ${MOOD_FACES[e.mood - 1]}`}
        {e.feeling && ` · ${e.feeling}`}
        {e.is_private && ' · just for me'}
      </p>
      {e.question && <p className="mt-4 text-lg italic" style={{ color: NIGHT.muted, fontFamily: 'ui-serif, Georgia, serif' }}>{e.question}</p>}
      <p className="mt-4 whitespace-pre-wrap" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif', fontSize: 18, lineHeight: 1.8 }}>
        {e.body}
      </p>

      {e.good_things.length > 0 && (
        <Section title="Good things">
          <ul className="space-y-1 text-sm" style={{ color: NIGHT.text }}>
            {e.good_things.map((g, i) => (
              <li key={i}>• {g.text}{g.why && <span style={{ color: NIGHT.muted }}> (why: {g.why})</span>}</li>
            ))}
          </ul>
        </Section>
      )}

      {e.tomorrow_plan.length > 0 && (
        <Section title="Plan for the next day">
          <ul className="space-y-1 text-sm" style={{ color: NIGHT.text }}>
            {e.tomorrow_plan.map((p, i) => (
              <li key={i}>{p.done === true ? '✓' : p.done === false ? '–' : '○'} {p.text}</li>
            ))}
          </ul>
        </Section>
      )}

      {e.ai_reply && (
        <Section title="Goodnight note">
          <p className="text-sm leading-relaxed" style={{ color: NIGHT.muted }}>{e.ai_reply}</p>
          {e.sleep_on && <p className="text-sm mt-2" style={{ color: NIGHT.muted }}><span style={{ color: NIGHT.accent }}>Sleep on this:</span> {e.sleep_on}</p>}
        </Section>
      )}

      <button type="button" className="nj-link mt-12 inline-flex items-center gap-1.5" style={{ color: confirm ? '#f87171' : undefined }}
        onClick={remove} disabled={del.isPending}>
        <Trash2 className="w-3.5 h-3.5" /> {confirm ? 'Tap again to delete this page forever' : 'Delete this page'}
      </button>
    </div>
  );
}
