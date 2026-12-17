// Numbers for the growth page, honest mood patterns, memory echoes and which
// recaps are due. Pure: everything is worked out from the user's own pages.

import { addDays, localDate } from './time';
import { mondayOf } from './skills';
import type { JournalEntry } from './types';

export type GrowthEntry = Pick<JournalEntry,
  'id' | 'journal_date' | 'kind' | 'mood' | 'feeling' | 'summary' | 'body' | 'word_count' | 'text_stats'
  | 'themes' | 'tomorrow_plan' | 'is_private' | 'skill_key' | 'coach' | 'deep_night'>;

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export interface MonthGrowth {
  month: string;              // 'YYYY-MM'
  pages: number;
  avgWords: number;
  variety: number;            // average share of different words, 0–100
  avgSentence: number;
  errorsPer100: number | null;
  wordsUsedRight: number;
  banglaWords: number;
  skillRate: number | null;   // share of checked pages that used the week's skill, 0–100
}

export function monthlyGrowth(entries: GrowthEntry[]): MonthGrowth[] {
  const byMonth = new Map<string, GrowthEntry[]>();
  for (const e of entries) {
    if (e.is_private) continue;
    const m = e.journal_date.slice(0, 7);
    byMonth.set(m, [...(byMonth.get(m) ?? []), e]);
  }
  return [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, es]) => {
    const coached = es.filter(e => e.coach);
    const coachedWords = coached.reduce((a, e) => a + e.word_count, 0);
    const checks = coached.filter(e => e.coach?.skill_check);
    return {
      month,
      pages: es.length,
      avgWords: Math.round(avg(es.map(e => e.word_count))),
      variety: Math.round(avg(es.filter(e => e.text_stats).map(e => e.text_stats!.uniqueRatio)) * 100),
      avgSentence: round1(avg(es.filter(e => e.text_stats).map(e => e.text_stats!.avgSentenceLen))),
      errorsPer100: coachedWords > 0 ? round1(coached.reduce((a, e) => a + (e.coach?.error_count ?? 0), 0) / coachedWords * 100) : null,
      wordsUsedRight: coached.reduce((a, e) => a + (e.coach?.words_used.filter(w => w.correct).length ?? 0), 0),
      banglaWords: coached.reduce((a, e) => a + (e.coach?.bracket_words.length ?? 0), 0),
      skillRate: checks.length ? Math.round(checks.filter(e => e.coach!.skill_check!.applied).length / checks.length * 100) : null,
    };
  });
}

/** The first and the latest real page (40+ words), for "then vs now". */
export function thenVsNow(entries: GrowthEntry[]): { then: GrowthEntry; now: GrowthEntry } | null {
  const real = entries
    .filter(e => !e.is_private && e.kind !== 'short' && e.word_count >= 40)
    .sort((a, b) => a.journal_date.localeCompare(b.journal_date));
  if (real.length < 2) return null;
  return { then: real[0], now: real[real.length - 1] };
}

// --- Honest patterns ---------------------------------------------------------------------

export interface Pattern { text: string; a: number; b: number; n: number; diff: number }

export const PATTERN_MIN_PAGES = 30;

/** Mood differences that are big enough and based on enough pages. Patterns, not proof. */
export function honestPatterns(entries: GrowthEntry[]): Pattern[] {
  const pages = entries
    .filter(e => !e.is_private && e.mood !== null)
    .sort((a, b) => a.journal_date.localeCompare(b.journal_date));
  if (pages.length < PATTERN_MIN_PAGES) return [];

  const out: Pattern[] = [];
  const consider = (inGroup: (e: GrowthEntry, i: number) => boolean | null, text: (a: string, b: string, n: number) => string) => {
    const yes: number[] = [];
    const no: number[] = [];
    pages.forEach((e, i) => {
      const g = inGroup(e, i);
      if (g === null) return;
      (g ? yes : no).push(e.mood!);
    });
    if (yes.length < 6 || no.length < 6) return;
    const a = round1(avg(yes));
    const b = round1(avg(no));
    if (a - b < 0.6) return;
    out.push({ text: text(a.toFixed(1), b.toFixed(1), yes.length + no.length), a, b, n: yes.length + no.length, diff: a - b });
  };

  consider(e => [0, 6].includes(localDate(e.journal_date, 12).getDay()),
    (a, b, n) => `Your mood is higher at weekends: ${a} vs ${b} (from ${n} pages).`);
  consider(e => ![0, 6].includes(localDate(e.journal_date, 12).getDay()),
    (a, b, n) => `Your mood is higher on weekdays: ${a} vs ${b} (from ${n} pages).`);
  consider((_, i) => {
    const plan = i > 0 ? pages[i - 1].tomorrow_plan : [];
    const checked = plan.filter(p => p.done !== null);
    return checked.length ? checked.filter(p => p.done).length / checked.length >= 0.67 : null;
  }, (a, b, n) => `Your mood is higher on days you finish your plan: ${a} vs ${b} (from ${n} pages).`);

  const themeCounts = new Map<string, number>();
  for (const e of pages) for (const t of e.themes ?? []) themeCounts.set(t, (themeCounts.get(t) ?? 0) + 1);
  const top = [...themeCounts.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([t]) => t);
  for (const t of top) {
    consider(e => (e.themes ?? []).includes(t), (a, b, n) => `Your mood is higher on days you write about ${t}: ${a} vs ${b} (from ${n} pages).`);
  }
  return out.sort((x, y) => y.diff - x.diff).slice(0, 3);
}

// --- Memory echoes ---------------------------------------------------------------------------

export interface Echo { kind: 'memory' | 'growth'; label: string; entry: GrowthEntry }

const OFFSETS: { days: number; label: string; slack: number }[] = [
  { days: 365, label: 'A year ago', slack: 1 },
  { days: 91, label: '3 months ago', slack: 1 },
  { days: 30, label: 'A month ago', slack: 1 },
  { days: 7, label: 'A week ago', slack: 0 },
];

/**
 * One old page to bring back. Mostly good moments; a hard one only after 3+
 * months and when recent nights are going well — "look how far you've come".
 */
export function pickEcho(entries: GrowthEntry[], today: string): Echo | null {
  const pages = entries.filter(e => !e.is_private && e.mood !== null);
  const recent = pages.filter(e => e.journal_date > addDays(today, -15) && e.journal_date < today).map(e => e.mood!);
  const recentAvg = recent.length ? avg(recent) : null;
  for (const o of OFFSETS) {
    for (let s = 0; s <= o.slack; s++) {
      for (const sign of s === 0 ? [0] : [-1, 1]) {
        const date = addDays(today, -o.days + sign * s);
        const e = pages.find(p => p.journal_date === date);
        if (!e) continue;
        if (e.mood! >= 3) return { kind: 'memory', label: `${o.label} you wrote:`, entry: e };
        if (o.days >= 91 && recentAvg !== null && recentAvg >= 3.5) {
          return { kind: 'growth', label: `Look how far you've come. ${o.label} you wrote:`, entry: e };
        }
      }
    }
  }
  return null;
}

// --- Recaps ------------------------------------------------------------------------------------

/** The latest finished Monday–Sunday week. */
export function lastFullWeek(today: string): { start: string; end: string } {
  const start = addDays(mondayOf(today), -7);
  return { start, end: addDays(start, 6) };
}

/** The latest finished calendar month. */
export function lastFullMonth(today: string): { start: string; end: string } {
  const [y, m] = today.split('-').map(Number);
  const prev = new Date(y, m - 2, 1);
  const last = new Date(y, m - 1, 0);
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: key(prev), end: key(last) };
}

export function pagesIn(entries: GrowthEntry[], start: string, end: string): number {
  return entries.filter(e => !e.is_private && e.journal_date >= start && e.journal_date <= end).length;
}

/** Which Deep Write night tonight is (1–4), or null when no series is running. */
export function deepWriteNight(topic: string | null, startedOn: string | null, entries: GrowthEntry[], today: string): number | null {
  if (!topic || !startedOn) return null;
  const done = entries.filter(e => e.kind === 'deep' && e.journal_date >= startedOn && e.journal_date < today).length;
  if (done >= 4 || today > addDays(startedOn, 14)) return null;
  return done + 1;
}
