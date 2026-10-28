import { describe, expect, it } from "vitest";
import type { PlannedSession } from "../src/index.ts";
import { applyDeload, breakAdjustment, deloadDue, detectStall, painLight } from "../src/index.ts";

const session = (
  items: { sets: number; rir: number | null; kg?: number | null }[],
): PlannedSession => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  estimatedMinutes: 60,
  deload: false,
  reasons: [],
  exercises: items.map(({ sets, rir, kg = 60 }, i) => ({
    itemKey: `upper_a:${i}`,
    exerciseId: `ex-${i}`,
    role: "main",
    restSec: 120,
    substitutes: [],
    reasons: [],
    sets: Array.from({ length: sets }, () => ({ targetReps: [6, 10], targetRir: rir, loadKg: kg })),
  })),
});

describe("fatigue rules", () => {
  it("detects a stall only with enough exposures, days and adherence", () => {
    const flat = [
      { date: "2026-10-01", e1rm: 100 },
      { date: "2026-10-05", e1rm: 100 },
      { date: "2026-10-09", e1rm: 100.5 },
      { date: "2026-10-16", e1rm: 100.4 },
    ];
    expect(detectStall(flat, 0.9)).toBe(true);
    expect(detectStall(flat, 0.7)).toBe(false);
    expect(
      detectStall(
        [
          { date: "2026-10-01", e1rm: 100 },
          { date: "2026-10-05", e1rm: 101.5 },
          { date: "2026-10-09", e1rm: 102 },
          { date: "2026-10-16", e1rm: 103 },
        ],
        0.9,
      ),
    ).toBe(false);
    expect(detectStall(flat.slice(0, 2), 0.9)).toBe(false);
  });

  it("sorts points by date and needs 14 days between the first and last point", () => {
    const shuffled = [
      { date: "2026-10-09", e1rm: 100.5 },
      { date: "2026-10-01", e1rm: 100 },
      { date: "2026-10-16", e1rm: 100.4 },
      { date: "2026-10-05", e1rm: 100 },
    ];
    expect(detectStall(shuffled, 0.9)).toBe(true);
    const short = [
      { date: "2026-10-01", e1rm: 100 },
      { date: "2026-10-05", e1rm: 100 },
      { date: "2026-10-09", e1rm: 100 },
      { date: "2026-10-14", e1rm: 100 },
    ];
    expect(detectStall(short, 0.9)).toBe(false);
  });

  it("schedules deloads by level and reacts to stalls with fatigue", () => {
    expect(
      deloadDue({
        weeksSinceDeload: 6,
        level: "intermediate",
        stalledMainLifts: 0,
        jointPain: false,
        fatigue: false,
      }),
    ).toEqual({ due: true, reason: "deload.scheduled" });
    expect(
      deloadDue({
        weeksSinceDeload: 2,
        level: "intermediate",
        stalledMainLifts: 2,
        jointPain: true,
        fatigue: false,
      }),
    ).toEqual({ due: true, reason: "deload.reactive" });
    expect(
      deloadDue({
        weeksSinceDeload: 2,
        level: "intermediate",
        stalledMainLifts: 2,
        jointPain: false,
        fatigue: false,
      }).due,
    ).toBe(false);
    expect(
      deloadDue({
        weeksSinceDeload: 7,
        level: "novice",
        stalledMainLifts: 1,
        jointPain: false,
        fatigue: true,
      }),
    ).toEqual({ due: false, reason: null });
  });

  it("cuts sets by 40% and raises RIR by 2 during a deload", () => {
    const d = applyDeload(
      session([
        { sets: 4, rir: 2 },
        { sets: 3, rir: 1 },
      ]),
    );
    expect(d.exercises.map((e) => [e.sets.length, e.sets[0].targetRir])).toEqual([
      [2, 4],
      [2, 3],
    ]);
  });

  it("keeps load, plyo null RIR, at least one set and a floor of RIR 3 during a deload", () => {
    const d = applyDeload(
      session([
        { sets: 1, rir: 0, kg: 42.5 },
        { sets: 2, rir: null, kg: null },
      ]),
    );
    expect(d.deload).toBe(true);
    expect(d.exercises[0].sets).toEqual([{ targetReps: [6, 10], targetRir: 3, loadKg: 42.5 }]);
    expect(d.exercises[1].sets.map((s) => s.targetRir)).toEqual([null]);
  });

  it("eases back in after a break", () => {
    expect(breakAdjustment(13)).toMatchObject({ loadFactor: 1, volumeFactor: 1 });
    expect(breakAdjustment(14)).toMatchObject({
      loadFactor: 0.9,
      volumeFactor: 1,
      rirDelta: 1,
      weeks: 1,
    });
    expect(breakAdjustment(28)).toMatchObject({ loadFactor: 0.8, volumeFactor: 0.7, weeks: 2 });
    expect(breakAdjustment(90).restartNovice).toBe(true);
    expect(breakAdjustment(89).restartNovice).toBe(false);
  });

  it("applies the pain traffic light", () => {
    expect([
      painLight(1, null, false),
      painLight(4, 2, false),
      painLight(4, 5, false),
      painLight(6, null, false),
      painLight(3, 3, true),
      painLight(2, 4, false),
    ]).toEqual(["green", "amber", "red", "red", "red", "red"]);
    expect([
      painLight(2, null, false),
      painLight(3, null, false),
      painLight(5, null, false),
    ]).toEqual(["green", "amber", "amber"]);
  });
});
