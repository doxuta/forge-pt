import { describe, expect, it } from "vitest";
import type { LastPerformance, SetLog } from "../src/index.ts";
import { nextPrescription } from "../src/index.ts";
import { bench, lateralRaise } from "./fixtures.ts";

/** Builds a LastPerformance from working sets at one load and RIR. */
function last(
  load: number,
  repsPerSet: number[],
  rir: number,
  range: [number, number] = [6, 10],
  pain: number | null = null,
  over: Partial<LastPerformance> = {},
): LastPerformance {
  const sets: SetLog[] = repsPerSet.map((reps, i) => ({
    id: `s${i}`,
    sessionId: "prev",
    exerciseId: "x",
    setIndex: i,
    loadKg: load,
    reps,
    rir,
    pain,
    isWarmup: false,
    completedAt: "2026-10-26T10:00:00Z",
  }));
  const missed = repsPerSet.filter((r) => r < range[0]).length > repsPerSet.length / 2;
  return {
    loadKg: load,
    repRange: range,
    targetRir: range[1] <= 10 ? 2 : 1, // compound ranges target 2, isolation ranges 1
    sets,
    calibration: false,
    missStreak: missed ? 1 : 0,
    afterBreak: false,
    ...over,
  };
}

describe("nextPrescription", () => {
  it("adds the smallest step when every set hits the top of the range", () => {
    const r = nextPrescription(last(80, [10, 10, 10], 2), bench, null);
    expect(r).toMatchObject({
      loadKg: 82.5,
      repRange: [6, 10],
      reason: { ruleId: "progression.double" },
    });
  });

  it("keeps the load when the range was not completed", () => {
    expect(nextPrescription(last(80, [10, 9, 8], 2), bench, null).loadKg).toBe(80);
    expect(nextPrescription(last(80, [10, 9, 8], 2), bench, null).reason).toBeNull();
  });

  it("does not progress when the top of the range was reached below the target RIR", () => {
    expect(nextPrescription(last(80, [10, 10, 10], 1), bench, null)).toMatchObject({
      loadKg: 80,
      reason: null,
    });
  });

  it("progresses reps first when the next step is over 10%", () => {
    const r = nextPrescription(last(8, [25, 25, 25], 1, [12, 25]), lateralRaise, null);
    expect(r).toMatchObject({
      loadKg: 8,
      repRange: [12, 26],
      reason: { ruleId: "progression.reps_first" },
    });
  });

  it("adds the step and resets the range once reps-first reaches its +3 cap", () => {
    const r = nextPrescription(last(8, [28, 28, 28], 1, [12, 28]), lateralRaise, null);
    expect(r).toMatchObject({
      loadKg: 10,
      repRange: [12, 25],
      reason: { ruleId: "progression.double", params: { from: 8, to: 10 } },
    });
  });

  it("holds after one missed session and backs off 5% after two", () => {
    expect(nextPrescription(last(80, [5, 5, 4], 2), bench, null).loadKg).toBe(80);
    expect(
      nextPrescription(last(80, [5, 5, 4], 2, [6, 10], null, { missStreak: 2 }), bench, null),
    ).toMatchObject({ loadKg: 75, reason: { ruleId: "progression.decrease" } });
  });

  it("re-prescribes from the calibration set instead of adding 2.5 kg", () => {
    // r* = 18 > 12 → sessionE1rm null → 60 × 1.4 = 84 → 84 / (1 + 8/30) = 66.3 → 65 → max(65, 60) = 65
    expect(
      nextPrescription(last(60, [15], 3, [6, 10], null, { calibration: true }), bench, null),
    ).toMatchObject({
      loadKg: 65,
      repRange: [6, 10],
      reason: { ruleId: "calibration.first_set", params: { e1rm: 84 } },
    });
  });

  it("never re-prescribes below a light high-rep calibration load", () => {
    // r* 22 → 11.2 → 7.81 → 6 < 8 → keep 8
    expect(
      nextPrescription(last(8, [20], 2, [12, 25], null, { calibration: true }), lateralRaise, null),
    ).toMatchObject({ loadKg: 8, repRange: [12, 25], reason: { ruleId: "calibration.first_set" } });
  });

  it("never raises the load after a calibration logged without RIR", () => {
    const unrated = (reps: number[]) => {
      const p = last(60, reps, 0, [6, 10], null, { calibration: true });
      return { ...p, sets: p.sets.map((s) => ({ ...s, rir: null })) };
    };
    // 60×3 read at RIR 0: e1RM 66 → 66 / (1 + 8/30) = 52.1 → 50 kg
    expect(nextPrescription(unrated([3, 3, 3]), bench, null)).toMatchObject({
      loadKg: 50,
      reason: { ruleId: "calibration.first_set", params: { e1rm: 66 } },
    });
    // 60×10 at RIR 0 would give 62.5 and 60×15 the light-calibration 65: both are capped at 60.
    expect(nextPrescription(unrated([10, 10, 10]), bench, null).loadKg).toBe(60);
    expect(nextPrescription(unrated([15, 15, 15]), bench, null).loadKg).toBe(60);
    // The same sets with a real RIR still calibrate as before.
    expect(
      nextPrescription(last(60, [10, 10, 10], 0, [6, 10], null, { calibration: true }), bench, null)
        .loadKg,
    ).toBe(62.5);
  });

  it("chooses a calibrated load for the RIR the session will ask for", () => {
    // Declared 60×6 → e1RM 76. At RIR 2: 76 / 1.2667 = 60. At RIR 3: 76 / 1.3 = 58.5 → 57.5.
    expect(nextPrescription(null, bench, { loadKg: 60, reps: 6 }).loadKg).toBe(60);
    expect(nextPrescription(null, bench, { loadKg: 60, reps: 6 }, 3).loadKg).toBe(57.5);
  });

  it("never calibrates a light isolation lift down to 0 kg", () => {
    // 2 kg × 10 @ RIR 2 → e1RM 2.8 → 1.95 rounds down to 0 → floored at one 2 kg step.
    expect(
      nextPrescription(last(2, [10], 2, [12, 25], null, { calibration: true }), lateralRaise, null)
        .loadKg,
    ).toBe(2);
    expect(nextPrescription(null, lateralRaise, { loadKg: 2, reps: 10 }).loadKg).toBe(2);
  });

  it("holds the load when the last session hurt (pain 3-5)", () => {
    expect(nextPrescription(last(80, [10, 10, 10], 2, [6, 10], 4), bench, null)).toMatchObject({
      loadKg: 80,
      reason: { ruleId: "pain.light", params: { pain: 4 } },
    });
  });

  it("PAIN: long-standing pain modifies the lift instead of removing it (Smith 2017)", () => {
    const withKind = (pain: number, painKind: "acute" | "chronic"): LastPerformance => {
      const l = last(80, [10, 10, 10], 2, [6, 10], pain);
      return { ...l, sets: l.sets.map((x) => ({ ...x, painKind })) };
    };
    const chronic = (pain: number) => withKind(pain, "chronic");
    // 1-2: progress as usual; 3-5: hold; above 5: about 10 % lighter, then double progression again.
    expect(nextPrescription(chronic(2), bench, null)).toMatchObject({ loadKg: 82.5 });
    expect(nextPrescription(chronic(4), bench, null)).toEqual({
      loadKg: 80,
      repRange: [6, 10],
      reason: { ruleId: "pain.chronic", params: { pain: 4 } },
    });
    expect(nextPrescription(chronic(7), bench, null)).toEqual({
      loadKg: 70, // 80 x 0.9 = 72, rounded down to the 2.5 kg step
      repRange: [6, 10],
      reason: { ruleId: "pain.chronic", params: { pain: 7 } },
    });
    // At the lightest step there is nothing to take off: it holds.
    const light = { ...chronic(7), loadKg: 2.5 };
    expect(nextPrescription(light, bench, null).loadKg).toBe(2.5);
    // Acute or unanswered pain keeps the traffic-light hold.
    expect(nextPrescription(withKind(4, "acute"), bench, null).reason).toEqual({
      ruleId: "pain.light",
      params: { pain: 4 },
    });
  });

  it("never invents a load for a brand-new lifter", () => {
    expect(nextPrescription(null, bench, null)).toMatchObject({
      loadKg: null,
      reason: { ruleId: "calibration.first_set" },
    });
    // e1RM 106.67 → 6 reps @2 → 84.2 → down to 82.5
    expect(nextPrescription(null, bench, { loadKg: 80, reps: 8 })).toMatchObject({
      loadKg: 82.5,
      repRange: [6, 10],
      reason: { ruleId: "calibration.first_set", params: { e1rm: 106.7 } },
    });
    expect(nextPrescription(null, bench, { loadKg: 80, reps: 12 })).toMatchObject({
      loadKg: null,
      reason: { ruleId: "calibration.first_set" },
    });
  });
});

describe("the session after a sick day's eased one", () => {
  it("goes straight back to the load from before the ease when the range was met", () => {
    const p = nextPrescription(
      last(72.5, [8, 8, 7], 3, [6, 10], null, { easedFrom: 80 }),
      bench,
      null,
    );
    expect(p).toEqual({
      loadKg: 80,
      repRange: [6, 10],
      reason: { ruleId: "progression.double", params: { from: 72.5, to: 80 } },
    });
  });

  it("keeps the eased load when most sets fell short of the range", () => {
    const p = nextPrescription(
      last(72.5, [5, 4, 6], 3, [6, 10], null, { easedFrom: 80 }),
      bench,
      null,
    );
    expect(p.loadKg).toBe(72.5);
  });

  it("lets pain win over the restore", () => {
    const p = nextPrescription(
      last(72.5, [8, 8, 8], 3, [6, 10], 4, { easedFrom: 80 }),
      bench,
      null,
    );
    expect(p).toMatchObject({ loadKg: 72.5, reason: { ruleId: "pain.light" } });
  });
});
