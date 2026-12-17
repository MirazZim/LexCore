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
