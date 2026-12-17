import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { NIGHT } from './NightTheme';
import { useGrowthEntries, useJournalWorries } from '@/hooks/useJournal';
import { honestPatterns, monthlyGrowth, PATTERN_MIN_PAGES, thenVsNow, type GrowthEntry } from '@/lib/journal/growth';
import { worryRecord } from '@/lib/journal/mistakes';
import { localDate } from '@/lib/journal/time';

const card = 'nj-card p-5 sm:p-6';
const label = 'text-[11px] font-semibold uppercase tracking-[0.2em] mb-3';
const monthName = (m: string) => localDate(`${m}-01`, 12).toLocaleDateString([], { month: 'short' });
const dayName = (d: string) => localDate(d, 12).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });

function Stat({ value, text }: { value: string | number; text: string }) {
  return (
    <div>
      <p className="text-2xl font-semibold tabular-nums" style={{ color: NIGHT.text, fontFamily: "'Space Grotesk', sans-serif" }}>{value}</p>
      <p className="text-xs mt-0.5" style={{ color: NIGHT.faint }}>{text}</p>
    </div>
  );
}

function PageText({ e, title }: { e: GrowthEntry; title: string }) {
  return (
    <div className="flex-1 min-w-0">
      <p className="text-xs mb-2" style={{ color: NIGHT.accent }}>{title} · {dayName(e.journal_date)}</p>
      <p className="text-sm leading-relaxed whitespace-pre-wrap line-clamp-[12]" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>{e.body}</p>
      <p className="text-xs mt-3 tabular-nums" style={{ color: NIGHT.faint }}>
        {e.word_count} words
        {e.text_stats && ` · ${Math.round(e.text_stats.uniqueRatio * 100)}% different words`}
        {e.coach && ` · ${e.coach.error_count} mistake${e.coach.error_count === 1 ? '' : 's'}`}
      </p>
    </div>
  );
}

const tooltipStyle = { background: '#1c1917', border: `1px solid ${NIGHT.border}`, borderRadius: 12, color: NIGHT.text, fontSize: 12 };

export function GrowthTab() {
  const { data: entries = [], isLoading } = useGrowthEntries();
  const { data: worries = [] } = useJournalWorries();
  const months = useMemo(() => monthlyGrowth(entries), [entries]);
  const tvn = useMemo(() => thenVsNow(entries), [entries]);
  const patterns = useMemo(() => honestPatterns(entries), [entries]);
  const record = worryRecord(worries);
  const pages = entries.filter(e => !e.is_private);

  if (isLoading) return <p className="text-sm" style={{ color: NIGHT.faint }}>Loading…</p>;
  if (pages.length === 0) {
    return <div className={card} style={{ color: NIGHT.muted }}>Your growth shows up here after a few nights of writing.</div>;
  }

  const totals = {
    words: pages.reduce((a, e) => a + e.word_count, 0),
    used: pages.reduce((a, e) => a + (e.coach?.words_used.filter(w => w.correct).length ?? 0), 0),
    bangla: pages.reduce((a, e) => a + (e.coach?.bracket_words.length ?? 0), 0),
  };
  const chart = months.map(m => ({ ...m, name: monthName(m.month) }));

  return (
    <div className="space-y-5">
      <div className={`${card} grid grid-cols-2 sm:grid-cols-4 gap-5`}>
        <Stat value={pages.length} text="pages" />
        <Stat value={totals.words.toLocaleString()} text="words written" />
        <Stat value={totals.used} text="library words used well" />
        <Stat value={totals.bangla} text="Bangla words learned" />
      </div>

      {months.length >= 1 && (
        <div className={card}>
          <p className={label} style={{ color: NIGHT.accent }}>Month by month</p>
          <p className="text-xs mb-4" style={{ color: NIGHT.faint }}>Mistakes per 100 words should go down; different words should go up.</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" stroke={NIGHT.faint} fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke={NIGHT.faint} fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="errorsPer100" name="Mistakes per 100 words" stroke="#f87171" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                <Line type="monotone" dataKey="variety" name="Different words (%)" stroke={NIGHT.accent} strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="h-40 mt-6">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" stroke={NIGHT.faint} fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke={NIGHT.faint} fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="pages" name="Pages" fill={NIGHT.accent} radius={[6, 6, 0, 0]} opacity={0.8} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {tvn && (
        <div className={card}>
          <p className={label} style={{ color: NIGHT.accent }}>Then vs now</p>
          <div className="flex flex-col sm:flex-row gap-6">
            <PageText e={tvn.then} title="Your first page" />
            <PageText e={tvn.now} title="Your latest page" />
          </div>
        </div>
      )}

      <div className={card}>
        <p className={label} style={{ color: NIGHT.accent }}>Your patterns</p>
        {patterns.length > 0 ? (
          <>
            <ul className="space-y-2">
              {patterns.map(p => <li key={p.text} className="text-sm" style={{ color: NIGHT.text }}>• {p.text}</li>)}
            </ul>
            <p className="text-xs mt-3" style={{ color: NIGHT.faint }}>Patterns, not proof.</p>
          </>
        ) : (
          <p className="text-sm" style={{ color: NIGHT.muted }}>
            Patterns appear after {PATTERN_MIN_PAGES} pages with a mood, and only when they're clear. {Math.max(0, PATTERN_MIN_PAGES - pages.filter(e => e.mood).length)} to go.
          </p>
        )}
      </div>

      {record.checked >= 3 && (
        <div className={card}>
          <p className={label} style={{ color: NIGHT.accent }}>Worry vs reality</p>
          <p className="text-lg" style={{ color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>
            Of {record.checked} worries you checked, {record.better} went better than you feared.
          </p>
        </div>
      )}
    </div>
  );
}
