import { describe, it, expect } from "vitest";
import { journalDateFor, nightWindow, isLate, reminderTime, addDays, BEDTIME_OPTIONS } from "@/lib/journal/time";
import { journalStreak } from "@/lib/journal/streak";
import { textStats, countWords } from "@/lib/journal/text-stats";
import { pickTonightsWords } from "@/lib/journal/words";
import { buildNightlyIcs } from "@/lib/journal/ics";
import { pickQuestion, feelingsFor, unlockedTier, gratitudeStyleFor, isVaguePlan, HARD_DAY_BANK } from "@/lib/journal/content";
import type { Word, WordStats } from "@/lib/types";

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi);

describe("journal time", () => {
  it("flips the journal day at 04:00", () => {
    expect(journalDateFor(at(2026, 12, 18, 1, 30))).toBe("2026-12-17");
    expect(journalDateFor(at(2026, 12, 18, 4, 5))).toBe("2026-12-18");
  });

  it("opens an hour before a 23:00 bedtime", () => {
    expect(nightWindow(at(2026, 12, 17, 22, 15), "23:00", 60).isOpen).toBe(true);
    expect(nightWindow(at(2026, 12, 17, 21, 30), "23:00", 60).isOpen).toBe(false);
  });

  it("handles a bedtime after midnight", () => {
    expect(nightWindow(at(2026, 12, 17, 23, 45), "00:30", 60).isOpen).toBe(true);
    const w = nightWindow(at(2026, 12, 18, 1, 10), "00:30", 60);
    expect(w.journalDate).toBe("2026-12-17");
    expect(w.isOpen).toBe(true);
    expect(isLate(w)).toBe(true);
    expect(w.minutesPastBedtime).toBe(40);
  });

  it("closes at 04:00", () => {
    const w = nightWindow(at(2026, 12, 18, 4, 5), "23:00", 60);
    expect(w.journalDate).toBe("2026-12-18");
    expect(w.isOpen).toBe(false);
  });

  it("works out the reminder time", () => {
    expect(reminderTime("00:30", 60)).toBe("23:30");
    expect(reminderTime("23:00", 90)).toBe("21:30");
  });

  it("adds days across months and lists bedtimes 18:00–03:00", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(BEDTIME_OPTIONS[0]).toBe("18:00");
    expect(BEDTIME_OPTIONS[BEDTIME_OPTIONS.length - 1]).toBe("03:00");
  });
});

describe("journal streak", () => {
  const today = "2026-12-17";
  it("forgives one missed night", () => {
    expect(journalStreak([today, "2026-12-15"], today).streak).toBe(2);
  });
  it("keeps the run alive while tonight is still open", () => {
    expect(journalStreak(["2026-12-16", "2026-12-15"], today).streak).toBe(2);
    expect(journalStreak(["2026-12-15"], today).streak).toBe(1);
  });
  it("ends after two missed nights and starts a new chapter", () => {
    const s = journalStreak(["2026-12-14", "2026-12-13", "2026-12-12"], today);
    expect(s.streak).toBe(0);
    expect(s.chapter).toBe(2);
    expect(s.freshStart).toBe(true);
  });
  it("counts alternate nights", () => {
    expect(journalStreak(["2026-12-17", "2026-12-15", "2026-12-13", "2026-12-11"], today).streak).toBe(4);
  });
  it("starts at zero", () => {
    const s = journalStreak([], today);
    expect(s.streak).toBe(0);
    expect(s.nightsWritten).toBe(0);
    expect(s.freshStart).toBe(false);
  });
  it("counts this week's nights from Monday", () => {
    // 2026-12-14 is a Monday
    expect(journalStreak(["2026-12-13", "2026-12-14", "2026-12-16"], today).weekNights).toBe(2);
  });
});

describe("text stats", () => {
  it("ignores bracketed words and counts sentences", () => {
    const s = textStats("I felt [ক্লান্ত] today. I realized why, because work was long!");
    expect(s.words).toBe(10);
    expect(s.sentences).toBe(2);
    expect(s.insightWords).toBe(2);
    expect(countWords("hello [word] there")).toBe(2);
  });
});

describe("tonight's words", () => {
  const w = (id: string, word: string, created: string): Word => ({
    id, user_id: "u", word, definition: "d", example_sentence: null, emotion_anchor: null,
    source: "user", register: "formal", frequency_band: 3, created_at: created,
  });
  const s = (word_id: string, state: number, last: string | null, next: string, lapses = 0): WordStats => ({
    id: `s-${word_id}`, user_id: "u", word_id, stability: 1, difficulty: 5, state, elapsed_days: 0,
    scheduled_days: 1, lapses, repetitions: 1, next_review_at: next, last_reviewed_at: last,
    times_correct: 0, times_incorrect: 0,
  });
  const now = new Date("2026-12-17T20:00:00Z");

  it("prefers words reviewed today, struggling ones first, and skips new words", () => {
    const words = [w("1", "alpha", "2026-12-10"), w("2", "beta", "2026-12-09"), w("3", "gamma", "2026-12-08"), w("4", "delta", "2026-12-07")];
    const stats = [
      s("1", 2, "2026-12-17T10:00:00Z", "2026-12-20T00:00:00Z", 0),
      s("2", 2, "2026-12-17T09:00:00Z", "2026-12-20T00:00:00Z", 3),
      s("3", 0, null, "2026-12-17T00:00:00Z"),
      s("4", 2, "2026-12-01T00:00:00Z", "2026-12-16T00:00:00Z"),
    ];
    expect(pickTonightsWords(words, stats, [], now).map(x => x.word)).toEqual(["beta", "alpha", "delta"]);
    expect(pickTonightsWords(words, stats, ["beta"], now).map(x => x.word)).toEqual(["alpha", "delta"]);
    expect(pickTonightsWords([], [], [], now)).toEqual([]);
  });
});

describe("calendar reminder", () => {
  it("builds a daily floating-time event", () => {
    const ics = buildNightlyIcs({ hhmm: "22:00", url: "https://x.app/journal", startDate: "2026-12-17", uid: "u1", now: new Date("2026-12-17T10:00:00Z") });
    expect(ics).toContain("DTSTART:20261217T220000\r\n");
    expect(ics).toContain("RRULE:FREQ=DAILY");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("DTSTAMP:20261217T100000Z");
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
  });
});

describe("journal content", () => {
  it("uses the hard-day bank on low moods and the AI question otherwise", () => {
    expect(pickQuestion("2026-12-17", 2).source).toBe("hard_day");
    expect(HARD_DAY_BANK).toContain(pickQuestion("2026-12-17", 1).text);
    expect(pickQuestion("2026-12-17", 4, { lastNextQuestion: "How did it go?" })).toEqual({ text: "How did it go?", source: "ai" });
    expect(pickQuestion("2026-12-17", 4, { lastNextQuestion: "How did it go?", shuffle: 1 }).source).toBe("bank");
  });
  it("unlocks feeling words over time", () => {
    expect(unlockedTier(0)).toBe(1);
    expect(unlockedTier(10)).toBe(2);
    expect(unlockedTier(45)).toBe(4);
    expect(feelingsFor(1, 0).every(f => f.band === "low" && f.tier === 1)).toBe(true);
    expect(feelingsFor(5, 30).some(f => f.tier === 3)).toBe(true);
  });
  it("rotates gratitude styles and spots vague plans", () => {
    expect(gratitudeStyleFor("2026-12-17").key).toBeTruthy();
    expect(gratitudeStyleFor("2026-12-17").key).not.toBe(gratitudeStyleFor("2026-12-18").key);
    expect(isVaguePlan("call Rahim")).toBe(true);
    expect(isVaguePlan("call Rahim at 10 about the job")).toBe(false);
  });
});

import { nextMistakeState, worryRecord } from "@/lib/journal/mistakes";

describe("mistake cards and worry record", () => {
  it("climbs 3 → 7 → 21 days, retires, and restarts on a miss", () => {
    expect(nextMistakeState(0, "got", "2026-12-17")).toEqual({ step: 1, due_on: "2026-12-24", status: "active" });
    expect(nextMistakeState(1, "got", "2026-12-17")).toEqual({ step: 2, due_on: "2027-01-07", status: "active" });
    expect(nextMistakeState(2, "got", "2026-12-17").status).toBe("retired");
    expect(nextMistakeState(2, "missed", "2026-12-17")).toEqual({ step: 0, due_on: "2026-12-20", status: "active" });
  });
  it("counts worries that went better than feared", () => {
    expect(worryRecord([
      { status: "checked", predicted: 8, actual: 3 },
      { status: "checked", predicted: 5, actual: 5 },
      { status: "open", predicted: 9, actual: null },
      { status: "dropped", predicted: 7, actual: null },
    ])).toEqual({ checked: 2, better: 1 });
  });
});

import { advanceSkill, skillForNight, mondayOf, SKILLS } from "@/lib/journal/skills";
import { monthlyGrowth, honestPatterns, pickEcho, lastFullWeek, lastFullMonth, thenVsNow, type GrowthEntry } from "@/lib/journal/growth";

describe("skill path", () => {
  const mon = "2026-12-14";
  it("starts, waits within a week, advances, repeats once, then wraps to level 2", () => {
    const s0 = advanceSkill({ index: 0, cycle: 1, weekStart: null, repeated: false }, 0, mon);
    expect(s0).toEqual({ index: 0, cycle: 1, weekStart: mon, repeated: false });
    expect(advanceSkill(s0, 0, mon)).toBe(s0);
    expect(advanceSkill(s0, 3, "2026-12-21").index).toBe(1);
    const rep = advanceSkill(s0, 1, "2026-12-21");
    expect(rep).toEqual({ index: 0, cycle: 1, weekStart: "2026-12-21", repeated: true });
    expect(advanceSkill(rep, 0, "2026-12-28").index).toBe(1);
    const last = { index: SKILLS.length - 1, cycle: 1, weekStart: mon, repeated: false };
    expect(advanceSkill(last, 4, "2026-12-21")).toMatchObject({ index: 0, cycle: 2 });
  });
  it("mixes in an earlier skill on every third page from skill 3", () => {
    const st = { index: 4, cycle: 1, weekStart: mon, repeated: false };
    expect(skillForNight(st, 0, "2026-12-17").isReview).toBe(false);
    const r = skillForNight(st, 2, "2026-12-17");
    expect(r.isReview).toBe(true);
    expect(SKILLS.indexOf(r.skill)).toBeLessThan(4);
    expect(skillForNight({ ...st, index: 1 }, 2, "2026-12-17").isReview).toBe(false);
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
  });
});

describe("growth, patterns, echoes, recaps", () => {
  const e = (date: string, over: Partial<GrowthEntry> = {}): GrowthEntry => ({
    id: date, journal_date: date, kind: "night", mood: 3, feeling: null, summary: "s", body: "b", word_count: 100,
    text_stats: { words: 100, uniqueWords: 60, uniqueRatio: 0.6, sentences: 8, avgSentenceLen: 12.5, sentenceLenSpread: 3, insightWords: 2 },
    themes: [], tomorrow_plan: [], is_private: false, skill_key: null, coach: null, deep_night: null, ...over,
  });
  it("sums a month and skips private pages", () => {
    const coach = { did_well: "", fix: null, upgrade: null, words_used: [{ word: "a", word_id: "1", correct: true, note: "" }], bracket_words: [], error_count: 3, skill_check: null };
    const g = monthlyGrowth([e("2026-12-01", { coach }), e("2026-12-02"), e("2026-12-03", { is_private: true })]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ month: "2026-12", pages: 2, avgWords: 100, variety: 60, errorsPer100: 3, wordsUsedRight: 1 });
  });
  it("needs 30 pages and a clear difference before naming a pattern", () => {
    const few = Array.from({ length: 10 }, (_, i) => e(addDays("2026-11-01", i), { themes: ["family"], mood: 5 }));
    expect(honestPatterns(few)).toEqual([]);
    const many = Array.from({ length: 40 }, (_, i) => e(addDays("2026-11-01", i), i % 2 ? { themes: ["family"], mood: 5 } : { mood: 2 }));
    expect(honestPatterns(many)[0].text).toContain("family");
  });
  it("brings back good memories, and hard ones only as growth", () => {
    const today = "2026-12-17";
    expect(pickEcho([e("2026-12-10", { mood: 4 })], today)?.label).toBe("A week ago you wrote:");
    expect(pickEcho([e("2026-12-10", { mood: 1 })], today)).toBeNull();
    const hard = [e("2026-09-17", { mood: 1 }), ...[1, 2, 3].map(i => e(addDays(today, -i), { mood: 4 }))];
    expect(pickEcho(hard, today)?.kind).toBe("growth");
  });
  it("finds the last full week and month, and then vs now", () => {
    expect(lastFullWeek("2026-12-17")).toEqual({ start: "2026-12-07", end: "2026-12-13" });
    expect(lastFullMonth("2027-01-05")).toEqual({ start: "2026-12-01", end: "2026-12-31" });
    expect(thenVsNow([e("2026-12-01"), e("2026-12-05", { word_count: 10 }), e("2026-12-09")])?.now.journal_date).toBe("2026-12-09");
  });
});
