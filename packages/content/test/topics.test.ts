import { ALL_RULE_IDS } from "@forge/engine";
import { expect, it } from "vitest";
import {
  CARDS,
  explainTopic,
  HABIT_TOPICS,
  NUTRITION_TOPICS,
  READ_MORE,
  TECHNIQUE_TOPICS,
  TOPIC_CARDS,
  TRAINING_TOPICS,
} from "../src/index.ts";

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
  // "Đọc thêm" lists topics in TOPIC_CARDS order.
  expect(READ_MORE.get("checkin.ai_comment")).toEqual([
    "edu.habit.tracking_feedback",
    "edu.ai.why_engine",
    "edu.ai.data_sent",
  ]);
  for (const [rule, topics] of READ_MORE)
    expect(topics, rule).toEqual(
      TOPIC_CARDS.filter((t) => t.readFrom?.includes(rule)).map((t) => t.topicId),
    );
});

it("ships the 12 habit, reminder and AI topics", () => {
  expect(HABIT_TOPICS).toHaveLength(12);
});

it("keeps the library under 150 cards, at least 100 of them with a literature source", () => {
  // The rule cards and the four library files; each screen adds its own cards (topics/from-*.ts).
  const core =
    CARDS.length +
    HABIT_TOPICS.length +
    TECHNIQUE_TOPICS.length +
    TRAINING_TOPICS.length +
    NUTRITION_TOPICS.length;
  expect(core).toBe(126); // + readiness.easy, progression.restore, screening.moderate_lifted, the six body-analysis, four focus, pain.skip_joint, pain.return and plyo.upper cards, body.standards, programme.full_body
  const n = CARDS.length + TOPIC_CARDS.length;
  expect(n).toBeLessThanOrEqual(150);
  // A Forge-policy card (forge(), strength "heuristic") does not count toward the 100 (spec §8.6).
  const sourced = [...CARDS.map((c) => c.sources), ...TOPIC_CARDS.map((t) => t.sources)].filter(
    (sources) => sources.some((s) => s.strength !== "heuristic"),
  );
  expect(sourced.length).toBeGreaterThanOrEqual(100);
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
