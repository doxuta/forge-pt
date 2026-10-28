import { ALL_RULE_IDS } from "@forge/engine";
import { expect, it } from "vitest";
import { CARDS, explainTopic, HABIT_TOPICS, READ_MORE, TOPIC_CARDS } from "../src/index.ts";

it("keeps every topic card well-formed and linked from real rules", () => {
  const ids = TOPIC_CARDS.map((t) => t.topicId);
  expect(new Set(ids).size).toBe(ids.length);
  const rules = new Set<string>(ALL_RULE_IDS);
  for (const t of TOPIC_CARDS) {
    expect(t.topicId).toMatch(/^edu\.[a-z_]+\.[a-z_]+$/);
    expect(t.titleVi, t.topicId).not.toBe("");
    expect(t.bodyVi, t.topicId).not.toBe("");
    expect(t.bodyVi, t.topicId).not.toMatch(/\{|Tuần này/);
    expect(t.titleVi, t.topicId).not.toMatch(/Tuần này/);
    expect(t.sources.length, t.topicId).toBeGreaterThanOrEqual(1);
    expect(t.sources.length, t.topicId).toBeLessThanOrEqual(2);
    for (const s of t.sources)
      expect(
        s.strength === "heuristic" || /^10\.\d{4,9}\//.test(s.doi ?? "") || Boolean(s.pmid),
        t.topicId,
      ).toBe(true);
    for (const r of t.readFrom ?? []) expect(rules.has(r), `${t.topicId} → ${r}`).toBe(true);
  }
  expect(explainTopic("edu.habit.time_to_form")!.titleVi).toBe("Bao lâu thì thành thói quen");
  expect(explainTopic("edu.nope")).toBeUndefined();
  expect(READ_MORE.get("checkin.ai_comment")).toEqual(
    expect.arrayContaining([
      "edu.ai.why_engine",
      "edu.ai.data_sent",
      "edu.habit.tracking_feedback",
    ]),
  );
});

it("ships the 11 habit, reminder and AI topics", () => {
  expect(HABIT_TOPICS).toHaveLength(11);
});

it("has 102 cards in the library", () => {
  const n = CARDS.length + TOPIC_CARDS.length;
  expect(n).toBe(102);
  expect(n).toBeGreaterThanOrEqual(100);
  expect(n).toBeLessThanOrEqual(150);
  // Keys of GROUP_VI in apps/web/src/routes/_app.thu-vien.tsx: a group missing there is not listed.
  const groups = [
    "technique",
    "safety",
    "training",
    "volume",
    "rir",
    "deload",
    "gain",
    "energy",
    "protein",
    "supplement",
    "nutrition",
    "weigh",
    "body",
    "sleep",
    "habit",
    "reminder",
    "ai",
  ];
  for (const t of TOPIC_CARDS) expect(groups, t.topicId).toContain(t.topicId.split(".")[1]);
});
