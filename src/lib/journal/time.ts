// When tonight's page is open. Pure: no React, no Supabase.
// Dates are local 'YYYY-MM-DD' keys (same format as lib/streak dateKey).
// Never parse a key with new Date('YYYY-MM-DD') — that reads it as UTC.

import { dateKey } from '@/lib/streak';

export const DAY_FLIP_HOUR = 4;        // the journal day changes at 04:00
export const LATE_AFTER_MIN = 30;

function parseKey(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

function parseHHMM(hhmm: string): [number, number] {
  const [h, m] = hhmm.split(':').map(Number);
  return [Number.isFinite(h) ? h : 23, Number.isFinite(m) ? m : 0];
}

export function localDate(date: string, hour = 0, minute = 0): Date {
  const [y, m, d] = parseKey(date);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = parseKey(date);
  return dateKey(new Date(y, m - 1, d + n));
}

/** Writing at 01:30 still belongs to the previous night. */
export function journalDateFor(now: Date): string {
  const d = new Date(now);
  if (d.getHours() < DAY_FLIP_HOUR) d.setDate(d.getDate() - 1);
  return dateKey(d);
}

/** Days since 2026-01-01 — used to rotate questions and styles. */
export function dayIndex(date: string): number {
  const start = new Date(2026, 0, 1).getTime();
  return Math.round((localDate(date, 12).getTime() - start) / 86400000);
}

/** Bedtime for journal date D: 12:00+ is the same day, earlier hours are after midnight (D+1). */
export function bedtimeFor(journalDate: string, bedtime: string): Date {
  const [h, m] = parseHHMM(bedtime);
  return localDate(h >= 12 ? journalDate : addDays(journalDate, 1), h, m);
}

export interface NightWindow {
  journalDate: string;
  opensAt: Date;
  bedtimeAt: Date;
  closesAt: Date;
  isOpen: boolean;
  minutesPastBedtime: number;
}

export function nightWindow(now: Date, bedtime: string, opensBeforeMin: number): NightWindow {
  const journalDate = journalDateFor(now);
  const bedtimeAt = bedtimeFor(journalDate, bedtime);
  const opensAt = new Date(bedtimeAt.getTime() - opensBeforeMin * 60000);
  const closesAt = localDate(addDays(journalDate, 1), DAY_FLIP_HOUR);
  return {
    journalDate,
    opensAt,
    bedtimeAt,
    closesAt,
    isOpen: now >= opensAt && now < closesAt,
    minutesPastBedtime: Math.floor((now.getTime() - bedtimeAt.getTime()) / 60000),
  };
}

export function isLate(w: NightWindow): boolean {
  return w.minutesPastBedtime > LATE_AFTER_MIN;
}

/** Clock time the page opens, for the calendar reminder. */
export function reminderTime(bedtime: string, opensBeforeMin: number): string {
  const [h, m] = parseHHMM(bedtime);
  const total = (((h * 60 + m - opensBeforeMin) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function formatClock(d: Date): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** Bedtime choices: 18:00 → 03:00 in 15-minute steps. */
export const BEDTIME_OPTIONS: string[] = (() => {
  const out: string[] = [];
  for (let i = 0; i <= 36; i++) {
    const total = (18 * 60 + i * 15) % 1440;
    out.push(`${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`);
  }
  return out;
})();
