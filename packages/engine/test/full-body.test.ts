import { describe, expect, it } from "vitest";
import {
  addDays,
  expectedOn,
  nextSlotKey,
  TEMPLATES,
  templateForDays,
  trainedWeekSessions,
  weekSessionTarget,
} from "../src/index.ts";

// The rules that read a template's days or its slots, on the 2- and 3-day programmes (fb2, fb3).
// What their sessions hold is checked against the real catalog in packages/content (builder.test).

const W1 = "2026-11-02"; // Monday

describe("the 2- and 3-day programmes", () => {
  it("maps every number of days to its template, one slot a day", () => {
    for (const d of [2, 3, 4, 5] as const)
      expect(TEMPLATES[templateForDays(d)].slots.length).toBe(d);
    expect(templateForDays(2)).toBe("fb2");
    expect(templateForDays(3)).toBe("fb3");
  });

  it("fb3 is fb2 plus a third session, so a switch keeps A and B as they are", () => {
    expect(TEMPLATES.fb3.slots.slice(0, 2)).toEqual(TEMPLATES.fb2.slots);
    expect(TEMPLATES.fb3.slots.map((s) => s.key)).toEqual(["full_a", "full_b", "full_c"]);
  });

  it("rotates A, B(, C) and back", () => {
    const next = (templateKey: "fb2" | "fb3", cycleSlotKey: string | null) =>
      nextSlotKey({ templateKey, cycleSlotKey, lastHeavySportEndedAt: null, now: new Date() })
        .slotKey;
    expect([null, "full_a", "full_b"].map((k) => next("fb2", k))).toEqual([
      "full_a",
      "full_b",
      "full_a",
    ]);
    expect([null, "full_a", "full_b", "full_c"].map((k) => next("fb3", k))).toEqual([
      "full_a",
      "full_b",
      "full_c",
      "full_a",
    ]);
    // Back from a split, or from C after dropping to 2 days: the cycle starts again at A.
    expect(next("fb2", "upper_b")).toBe("full_a");
    expect(next("fb2", "full_c")).toBe("full_a");
  });

  it("within 24 h of sport a full-body session stays, and says its legs rest and its turn is kept", () => {
    const now = new Date("2026-11-18T12:00:00Z");
    const at = (hoursAgo: number) =>
      nextSlotKey({
        templateKey: "fb2",
        cycleSlotKey: "full_a",
        lastHeavySportEndedAt: new Date(now.getTime() - hoursAgo * 3_600_000),
        now,
      });
    expect(at(5.5)).toEqual({
      slotKey: "full_b",
      reasons: [{ ruleId: "sport.no_heavy_lower", params: { skipped: "full_b", hours: 5 } }],
    });
    expect(at(24)).toEqual({ slotKey: "full_b", reasons: [] });
  });

  it("the counts that read the days: streak target, expected days, the deload's trained week", () => {
    // One session of slack, never under one: 1 of 2, 2 of 3.
    expect([2, 3].map((d) => weekSessionTarget(d, 0))).toEqual([1, 2]);
    // A deload is earned by weeks of 2 sessions on either: one session a week builds no fatigue.
    expect([2, 3].map(trainedWeekSessions)).toEqual([2, 2]);
    // Expected days of an untrained week, Monday first: from Thursday on 2 days (the pace reaches
    // one session), from Wednesday on 3.
    const week = (d: number, trained: string[] = []) =>
      [0, 1, 2, 3, 4, 5, 6].map((i) => expectedOn(addDays(W1, i), trained, d));
    expect(week(2)).toEqual([false, false, false, true, true, true, true]);
    expect(week(3)).toEqual([false, false, true, true, true, true, true]);
    // One session done meets the 2-day week's target: no day is expected after it.
    expect(week(2, [W1]).some(Boolean)).toBe(false);
    // On 3 days the second is expected from Friday.
    expect(week(3, [W1])).toEqual([false, false, false, false, true, true, true]);
  });
});
