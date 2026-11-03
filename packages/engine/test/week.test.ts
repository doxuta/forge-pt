import { describe, expect, it } from "vitest";
import type { PlannedSession, SetLog } from "../src/index.ts";
import { MAJOR_MUSCLES, MINOR_MUSCLES, projectSlots, slotsLeft, weekVolume } from "../src/index.ts";
import { bench, byId, lateralRaise } from "./fixtures.ts";

let seq = 0;
const log = (
  exerciseId: string,
  rir: number | null,
  isWarmup: boolean,
  completedAt: string,
): SetLog => ({
  id: `l${++seq}`,
  sessionId: "s1",
  exerciseId,
  setIndex: 0,
  loadKg: 60,
  reps: 8,
  rir,
  pain: null,
  isWarmup,
  completedAt,
});

const plan = (...items: [string, number][]): PlannedSession => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  estimatedMinutes: 60,
  deload: false,
  reasons: [],
  exercises: items.map(([exerciseId, n], i) => ({
    itemKey: `upper_a:${i}`,
    exerciseId,
    role: "main",
    restSec: 120,
    substitutes: [],
    reasons: [],
    sets: Array.from({ length: n }, () => ({ targetReps: [6, 10], targetRir: 2, loadKg: null })),
  })),
});

describe("week", () => {
  it("projects the rest of the week from the queue", () => {
    const now = new Date("2026-10-28T05:00:00Z");
    expect(
      projectSlots({
        templateKey: "ul4",
        cycleSlotKey: "upper_a",
        next: { slotKey: "lower_a", reasons: [] },
        count: 3,
        now,
      }),
    ).toEqual(["lower_a", "upper_b", "lower_b"]);
    expect(
      projectSlots({
        templateKey: "ul4",
        cycleSlotKey: "upper_a",
        next: { slotKey: "upper_b", reasons: [{ ruleId: "sport.no_heavy_lower" }] },
        count: 3,
        now,
      }),
    ).toEqual(["upper_b", "lower_a", "upper_b"]);
    expect(
      projectSlots({
        templateKey: "ulppl5",
        cycleSlotKey: null,
        next: { slotKey: "upper", reasons: [] },
        count: 5,
        now,
      }),
    ).toEqual(["upper", "lower", "push", "pull", "legs"]);
    expect(
      projectSlots({
        templateKey: "ul4",
        cycleSlotKey: null,
        next: { slotKey: "upper_a", reasons: [] },
        count: 0,
        now,
      }),
    ).toEqual([]);
  });

  it("never plans more sessions than days left in the local week", () => {
    expect(slotsLeft({ slots: 4, done: 1, now: new Date("2026-10-28T05:00:00Z") })).toBe(3); // Wed
    expect(slotsLeft({ slots: 4, done: 0, now: new Date("2026-11-01T05:00:00Z") })).toBe(1); // Sun 12:00 +07
    expect(slotsLeft({ slots: 4, done: 0, now: new Date("2026-10-25T17:00:00Z") })).toBe(4); // Mon 00:00 +07
    expect(slotsLeft({ slots: 4, done: 5, now: new Date("2026-10-28T05:00:00Z") })).toBe(0);
  });

  it("adds done and planned fractional sets against the level band", () => {
    const from = new Date("2026-10-26T00:00:00Z");
    const to = new Date("2026-11-02T00:00:00Z");
    const inWeek = "2026-10-28T10:00:00Z";
    const logs = [
      log(bench.id, 2, false, inWeek),
      log(bench.id, 2, false, inWeek),
      log(bench.id, 2, false, inWeek),
      log(bench.id, 2, true, inWeek),
      log(bench.id, 2, false, "2026-10-20T10:00:00Z"),
    ];
    const rows = weekVolume({
      logs,
      plans: [plan([bench.id, 2], [lateralRaise.id, 3])],
      byId,
      from,
      to,
      level: "intermediate",
    });
    const row = (m: string) => rows.find((r) => r.muscle === m);
    expect(row("chest")).toMatchObject({ done: 3, planned: 2, min: 10, max: 16 });
    expect(row("triceps")).toMatchObject({ done: 1.5, planned: 1 });
    expect(row("side_delts")).toMatchObject({ done: 0, planned: 3 });
    expect(rows.slice(0, 12).map((r) => r.muscle)).toEqual([...MAJOR_MUSCLES, ...MINOR_MUSCLES]);
    expect(rows[12]).toMatchObject({ muscle: "front_delts", min: null, max: null });
    expect(rows).toHaveLength(13);
    expect(row("chest")).not.toHaveProperty("focus");
    const focused = weekVolume({
      logs,
      plans: [plan([bench.id, 2])],
      byId,
      from,
      to,
      level: "intermediate",
      focus: [{ muscle: "chest", target: 14 }],
    });
    expect(focused.find((r) => r.muscle === "chest")?.focus).toEqual({ target: 14 });
    expect(focused.find((r) => r.muscle === "triceps")).not.toHaveProperty("focus");
  });
});
