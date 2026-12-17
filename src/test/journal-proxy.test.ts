import { describe, it, expect } from "vitest";
import { buildReplyPrompt, parseReply, type ReplyInput } from "../../supabase/functions/llm-proxy/journal.ts";

const base: ReplyInput = {
  date: "2026-12-17", kind: "night", mood: 3, feeling: "restless",
  question: "How did the mock test go?", body: "The test was hard but I finished it.",
  goodThings: [{ text: "Ammu cooked khichuri", why: "she knew I was tired" }],
  plan: [{ text: "Call Rahim at 10 about the job" }], worries: ["visa documents"],
  yesterdayPlan: { done: 2, total: 3 }, memories: [], recent: [], past: [], skill: null,
};

describe("journal reply prompt", () => {
  it("includes tonight's page and leaves out empty blocks", () => {
    const p = buildReplyPrompt(base);
    expect(p.user).toContain("The test was hard but I finished it.");
    expect(p.user).toContain("Yesterday's plan: 2 of 3 done");
    expect(p.user).toContain('Worries put away: "visa documents"');
    expect(p.user).not.toContain("<about_you>");
    expect(p.user).not.toContain("<past_pages>");
    expect(p.user).not.toContain("<skill>");
    expect(p.system).toContain('"safety"');
  });

  it("marks short pages and adds context blocks when given", () => {
    const p = buildReplyPrompt({
      ...base, kind: "short",
      memories: [{ id: "m1", kind: "person", text: "Rahim is their brother." }],
      recent: [{ date: "2026-12-16", mood: 2, feeling: "anxious", summary: "Worried about the test." }],
    });
    expect(p.user).toContain("(short page)");
    expect(p.user.startsWith("<about_you>\nm1 (person): Rahim is their brother.")).toBe(true);
    expect(p.user).toContain("2026-12-16 · mood 2/5 · anxious · Worried about the test.");
  });
});

describe("journal reply parsing", () => {
  const ctx = { memoryIds: new Map([["m1", "uuid-1"]]), pastDates: new Set(["2026-11-03"]) };

  it("reads a good reply, even inside code fences", () => {
    const r = parseReply("```json\n" + JSON.stringify({
      reply: "That sounds like a long day.", sleep_on: null, summary: "Finished a hard test.",
      themes: ["IELTS", "work", "a", "b", "c"], next_question: "How do you feel about the result?",
      rumination: false, safety: "none",
      memory_add: [{ kind: "goal", text: "IELTS 7.5 by March." }, { kind: "mood", text: "tired" }],
      memory_archive: ["m1", "m9"], connection: { date: "2026-11-03", note: "Same nerves before a test." },
    }) + "\n```", ctx)!;
    expect(r.reply).toBe("That sounds like a long day.");
    expect(r.themes).toEqual(["ielts", "work", "a", "b"]);
    expect(r.memory_add).toEqual([{ kind: "goal", text: "IELTS 7.5 by March." }]);
    expect(r.memory_archive).toEqual(["uuid-1"]);
    expect(r.connection?.date).toBe("2026-11-03");
  });

  it("guards against bad or unsafe output", () => {
    expect(parseReply("not json", ctx)).toBeNull();
    expect(parseReply(JSON.stringify({ summary: "x" }), ctx)).toBeNull();
    const r = parseReply(JSON.stringify({
      reply: "I'm glad you wrote this down.", safety: "panic", connection: { date: "2020-01-01", note: "x" },
    }), ctx)!;
    expect(r.safety).toBe("none");
    expect(r.connection).toBeNull();
    const crisis = parseReply(JSON.stringify({
      reply: "Please talk to someone tonight.", safety: "crisis", sleep_on: "What next?",
      memory_add: [{ kind: "goal", text: "x" }],
    }), ctx)!;
    expect(crisis.sleep_on).toBeNull();
    expect(crisis.memory_add).toEqual([]);
  });
});

import { findLibraryWords, parseCoach, parseAsk, parseCompact, memoryBlock, buildCoachPrompt } from "../../supabase/functions/llm-proxy/journal.ts";

describe("library words in a page", () => {
  const words = [
    { id: "w1", word: "mitigate" }, { id: "w2", word: "study" }, { id: "w3", word: "rule of thumb" },
    { id: "w4", word: "an" }, { id: "w5", word: "serene" },
  ];
  it("finds word forms and phrases, ignoring brackets", () => {
    const body = "I mitigated the stress. She studies late. As a rule of  thumb, sleep early. [serene] calm night.";
    const found = findLibraryWords(body, words);
    expect(found.map(f => f.word)).toEqual(["mitigate", "study", "rule of thumb"]);
    expect(found[0]).toEqual({ word_id: "w1", word: "mitigate", sentence: "I mitigated the stress." });
    expect(findLibraryWords("Mitigating risks matters.", words)[0]?.word).toBe("mitigate");
  });
});

describe("coach note parsing", () => {
  const body = "Yesterday I go to the market. I felt serene when it rained.";
  const ctx = { body, candidates: new Map([["serene", "w5"]]), skillKey: null };
  it("keeps only fragments that are really in the page", () => {
    const r = parseCoach(JSON.stringify({
      did_well: 'You wrote "felt serene".',
      fix: { original: "Yesterday I go", corrected: "Yesterday I went", why: "Past time needs past tense.", category: "tense" },
      upgrade: { original: "This sentence is not there.", better: "x", why: "y" },
      words_used: [{ word: "Serene", correct: true, note: "Good." }, { word: "market", correct: true, note: "" }],
      bracket_words: [], error_count: "3", skill_check: { applied: true, note: "x" }, learner_note: "Uses present tense for past events: 'Yesterday I go'",
    }), ctx)!;
    expect(r.coach.fix?.corrected).toBe("Yesterday I went");
    expect(r.coach.upgrade).toBeNull();
    expect(r.coach.words_used).toEqual([{ word: "Serene", word_id: "w5", correct: true, note: "Good." }]);
    expect(r.coach.error_count).toBe(3);
    expect(r.coach.skill_check).toBeNull();
    expect(r.learnerNote).toContain("present tense");
  });
  it("drops a fix that isn't in the page and caps the count", () => {
    const r = parseCoach(JSON.stringify({ fix: { original: "made up words", corrected: "x", why: "y", category: "weird" }, error_count: 999 }), ctx)!;
    expect(r.coach.fix).toBeNull();
    expect(r.coach.error_count).toBe(50);
    expect(parseCoach("nope", ctx)).toBeNull();
  });
  it("adds the learner block only when there is one", () => {
    const p = buildCoachPrompt({ date: "2026-12-17", body, wordCount: 12, learner: "", libraryWords: [], skill: null });
    expect(p.user).not.toContain("<learner>");
    expect(p.system).not.toContain("LEARNER CONTEXT");
    expect(p.system).toContain('"learner_note"');
  });
});

describe("ask and memory parsing", () => {
  it("keeps sources from the given pages only", () => {
    const r = parseAsk(JSON.stringify({
      answer: "On 3 November you wrote about your test.", found: true,
      sources: [{ date: "2026-11-03", quote: "I was nervous" }, { date: "2020-01-01", quote: "made up" }],
    }), new Map([["2026-11-03", "e1"]]))!;
    expect(r.sources).toEqual([{ entry_id: "e1", date: "2026-11-03", quote: "I was nervous" }]);
    expect(parseAsk("{}", new Map())).toBeNull();
  });
  it("maps short memory ids and refuses to wipe the memory", () => {
    const { memories, idMap } = memoryBlock([{ id: "uuid-a", kind: "goal", text: "IELTS 7.5" }]);
    expect(memories[0].id).toBe("m1");
    expect(idMap.get("m1")).toBe("uuid-a");
    expect(parseCompact(JSON.stringify({ items: [{ kind: "goal", text: "x" }] }), 30)).toBeNull();
    expect(parseCompact(JSON.stringify({ items: [{ kind: "goal", text: "x" }, { kind: "bad", text: "y" }] }), 4)).toEqual([{ kind: "goal", text: "x" }]);
  });
});
