import { describe, expect, it } from "vitest";
import type { Exercise, LastPerformance, SetLog } from "../src/index.ts";
import { nextPrescription } from "../src/index.ts";
import { bench, lateralRaise } from "./fixtures.ts";

// Catalog values of two machine lifts with a 5 kg stack step.
const latPulldown: Exercise = {
  ...bench,
  id: "lat-pulldown",
  pattern: "vertical_pull",
  primary: ["lats"],
  secondary: ["biceps", "upper_back"],
  equipment: ["lat_pulldown"],
  riskClass: "C",
  incrementKg: 5,
};
const legExtension: Exercise = {
  ...bench,
  id: "leg-extension",
  pattern: "isolation",
  primary: ["quads"],
  secondary: [],
  equipment: ["leg_extension"],
  riskClass: "C",
  repRange: [10, 20],
  incrementKg: 5,
};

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

describe("the 500 kg a set can log", () => {
  it("caps every planned load, a declared 500 kg × 10 bench included (was 552,5 kg)", () => {
    const declared = nextPrescription(null, bench, { loadKg: 500, reps: 10 });
    expect(declared.loadKg).toBe(500);
    expect(declared.reason?.ruleId).toBe("calibration.first_set");
    const step = nextPrescription(last(500, [10, 10, 10], 2), bench, null);
    expect(step.loadKg).toBe(500);
  });
});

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

  // Audit 2026-11-11, finding 9: bench planned 3x6-10 at 62.5 kg, the session cut short after one
  // set of 10 @RIR2. The next plan was 65 kg.
  it("needs the planned sets, less one at most and two at least, to earn a step", () => {
    const stepped = (repsPerSet: number[], plannedSets: number | undefined, load = 62.5) =>
      nextPrescription(last(load, repsPerSet, 2, [6, 10], null, { plannedSets }), bench, null);
    expect(stepped([10], 3)).toMatchObject({ loadKg: 62.5, repRange: [6, 10], reason: null });
    expect(stepped([10, 10], 3)).toMatchObject({
      loadKg: 65,
      reason: { ruleId: "progression.double" },
    });
    expect(stepped([10, 10], 4).loadKg).toBe(62.5);
    expect(stepped([10, 10, 10], 4).loadKg).toBe(65);
    // A plan of two sets needs both; a plan of one set (a time-boxed accessory) needs that one.
    expect(stepped([10], 2).loadKg).toBe(62.5);
    expect(stepped([10, 10], 2).loadKg).toBe(65);
    expect(stepped([10], 1).loadKg).toBe(65);
    // A session stored without its planned sets is read as before.
    expect(stepped([10], undefined).loadKg).toBe(65);
    // The reps-first step is a step too: one set of a planned three does not raise the range.
    const raise = (reps: number[], plannedSets: number) =>
      nextPrescription(last(8, reps, 1, [12, 25], null, { plannedSets }), lateralRaise, null);
    expect(raise([25], 3)).toMatchObject({ loadKg: 8, repRange: [12, 25], reason: null });
    expect(raise([25, 25], 3).reason?.ruleId).toBe("progression.reps_first");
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

  it("takes a big machine step before the cap when every set was far easier than asked", () => {
    // gainer-steady: lat pulldown 30 x 10 at RIR 5/4/4 (target 2). Weakest set: 30 x (1 + 14/30)
    // = 44 kg, over the 42 kg that 6 reps at 35 kg need, so the plan stops sitting at 30 kg.
    const easy = last(30, [10, 10, 10], 4);
    easy.sets[0] = { ...easy.sets[0], rir: 5 };
    expect(nextPrescription(easy, latPulldown, null)).toEqual({
      loadKg: 35,
      repRange: [6, 10],
      reason: { ruleId: "progression.double", params: { from: 30, to: 35 } },
    });
    // One set only 1 over target: reps first, as before.
    const near = last(30, [10, 10, 10], 4);
    near.sets[2] = { ...near.sets[2], rir: 3 };
    expect(nextPrescription(near, latPulldown, null)).toMatchObject({
      loadKg: 30,
      repRange: [6, 11],
      reason: { ruleId: "progression.reps_first" },
    });
    // Far easier, but 20 x 10 at RIR 4 (29.3 kg) says 6 reps at 25 kg (30 kg) would not fit.
    expect(nextPrescription(last(20, [10, 10, 10], 4), latPulldown, null)).toMatchObject({
      loadKg: 20,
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

  it("the first session back after a joint's week holds the load, even after a clean last time", () => {
    const clean = last(80, [10, 10, 10], 2, [6, 10]);
    expect(nextPrescription(clean, bench, null)).not.toMatchObject({ loadKg: 80 });
    expect(nextPrescription(clean, bench, null, 2, "shoulder")).toEqual({
      loadKg: 80,
      repRange: [6, 10],
      reason: { ruleId: "pain.return", params: { joint: "shoulder" } },
    });
    // What the lift's own pain asks for comes first, and a first time has nothing to hold.
    expect(
      nextPrescription(last(80, [10, 10, 10], 2, [6, 10], 4), bench, null, 2, "shoulder"),
    ).toEqual({
      loadKg: 80,
      repRange: [6, 10],
      reason: { ruleId: "pain.light", params: { pain: 4 } },
    });
    expect(nextPrescription(null, bench, null, 2, "shoulder").reason?.ruleId).toBe(
      "calibration.first_set",
    );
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
    // At the lightest step there is nothing to take off: the load holds, a rep lower at the bottom.
    const light = { ...chronic(7), loadKg: 2.5 };
    expect(nextPrescription(light, bench, null)).toEqual({
      loadKg: 2.5,
      repRange: [5, 10],
      reason: { ruleId: "pain.chronic", params: { pain: 7, reps: 5 } },
    });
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
      reason: { ruleId: "progression.restore", params: { from: 72.5, to: 80 } },
    });
    // A return to a known load is no earned step, however many plates it puts back.
    expect(p.reason?.ruleId).not.toBe("progression.double");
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

describe("light loads", () => {
  it("BAR: a barbell lift used at 20 kg is never prescribed under the empty bar", () => {
    // A weak calibration on the bar: 20 x 5, 5, 4 at RIR 1 used to give 17.5 kg.
    const weak = last(20, [5, 5, 4], 1, [6, 10], null, { calibration: true, targetRir: 3 });
    expect(nextPrescription(weak, bench, null)).toMatchObject({
      loadKg: 20,
      reason: { ruleId: "calibration.first_set" },
    });
    // Two missed sessions on the bar: the load holds and the bottom of the range comes down.
    expect(
      nextPrescription(last(20, [5, 4, 4], 2, [6, 10], null, { missStreak: 2 }), bench, null),
    ).toEqual({
      loadKg: 20,
      repRange: [5, 10],
      reason: { ruleId: "progression.decrease", params: { from: 20, reps: 5 } },
    });
    // Long-standing red pain on the bar: nothing lighter to give, so it holds a rep lower.
    const sore = last(20, [8, 8, 8], 2);
    const chronic = {
      ...sore,
      sets: sore.sets.map((s) => ({ ...s, pain: 7, painKind: "chronic" as const })),
    };
    expect(nextPrescription(chronic, bench, null)).toEqual({
      loadKg: 20,
      repRange: [5, 10],
      reason: { ruleId: "pain.chronic", params: { pain: 7, reps: 5 } },
    });
    // A lifter who declares 20 x 5 (Epley 23.3 kg) used to start at 17.5 kg.
    expect(nextPrescription(null, bench, { loadKg: 20, reps: 5 }).loadKg).toBe(20);
    expect(nextPrescription(null, bench, { loadKg: 20, reps: 3 }).loadKg).toBe(20);
  });

  it("PAIN: long-standing red pain on a coarse step still eases the session, a rep lower", () => {
    const sore = (load: number, range: [number, number]): LastPerformance => {
      const l = last(load, [range[0], range[0], range[0]], 2, range, 7);
      return { ...l, sets: l.sets.map((s) => ({ ...s, painKind: "chronic" as const })) };
    };
    // 4 → 2 kg and 25 → 20 kg would take off 50 % and 20 %: the load holds, the bottom drops a rep.
    expect(nextPrescription(sore(4, [12, 25]), lateralRaise, null)).toEqual({
      loadKg: 4,
      repRange: [11, 25],
      reason: { ruleId: "pain.chronic", params: { pain: 7, reps: 11 } },
    });
    expect(nextPrescription(sore(25, [10, 20]), legExtension, null)).toEqual({
      loadKg: 25,
      repRange: [9, 20],
      reason: { ruleId: "pain.chronic", params: { pain: 7, reps: 9 } },
    });
    // A step small enough for 10 % still lightens it, same range: 50 x 0.9 = 45 on the stack.
    expect(nextPrescription(sore(50, [10, 20]), legExtension, null)).toEqual({
      loadKg: 45,
      repRange: [10, 20],
      reason: { ruleId: "pain.chronic", params: { pain: 7 } },
    });
  });

  it("DECREASE: a 5 kg stack at 30 kg holds 30 kg with a lower rep bottom instead of -17 %", () => {
    const missed = last(30, [5, 5, 4], 2, [6, 10], null, { missStreak: 2 });
    expect(nextPrescription(missed, latPulldown, null)).toEqual({
      loadKg: 30,
      repRange: [5, 10],
      reason: { ruleId: "progression.decrease", params: { from: 30, reps: 5 } },
    });
    // Still short of the new bottom: one rep lower again, never under 1.
    expect(
      nextPrescription(last(30, [3, 3, 3], 2, [5, 10], null, { missStreak: 3 }), latPulldown, null)
        .repRange,
    ).toEqual([4, 10]);
    expect(
      nextPrescription(last(30, [0, 0, 0], 2, [1, 10], null, { missStreak: 9 }), latPulldown, null)
        .repRange,
    ).toEqual([1, 10]);
    // A step small enough for the cut still lowers the load: 60 x 0.95 = 57 → 55.
    expect(
      nextPrescription(last(60, [5, 5, 4], 2, [6, 10], null, { missStreak: 2 }), latPulldown, null),
    ).toMatchObject({ loadKg: 55, repRange: [6, 10] });
  });

  it("DECREASE: a 4 kg lateral raise never drops to 2 kg", () => {
    const missed = last(4, [9, 8, 8], 1, [12, 25], null, { missStreak: 2 });
    expect(nextPrescription(missed, lateralRaise, null)).toMatchObject({
      loadKg: 4,
      repRange: [11, 25],
    });
  });

  it("CALIBRATION: a too-light first load moves up at least one step", () => {
    // 20 x 10 at RIR 5 (15 from failure): Epley 30 kg, 10 reps at 22.5 kg (6 needed).
    const bar = last(20, [10, 10, 10], 5, [6, 10], null, { calibration: true });
    expect(nextPrescription(bar, bench, null).loadKg).toBeGreaterThanOrEqual(22.5);
    expect(nextPrescription(bar, bench, null).loadKg).toBe(22.5);
    // 30 x 20 at RIR 5 (25 from failure): Epley 55 kg, about 17 reps at 35 kg (10 needed).
    const ext = last(30, [20, 20, 20], 5, [10, 20], null, { calibration: true });
    expect(nextPrescription(ext, legExtension, null).loadKg).toBeGreaterThanOrEqual(35);
    // A light set the next step would not fit: 4 x 15 at RIR 2 gives 6 kg about 1 rep.
    const raise = last(4, [15, 15, 15], 2, [12, 25], null, { calibration: true });
    expect(nextPrescription(raise, lateralRaise, null).loadKg).toBe(4);
  });

  it("REPS-FIRST: a 4 kg lateral raise at the cap moves to 6 kg only when 12 reps fit there", () => {
    // The plan's top is 28 and the most RIR a set can log is 5 ("5+").
    const atCap = (rir: number) =>
      nextPrescription(last(4, [28, 28, 28], rir, [12, 28]), lateralRaise, null);
    // 28 x 4 kg at RIR 1: Epley 7.9 kg, about 9 reps at 6 kg: hold at 4 kg.
    expect(atCap(1)).toEqual({ loadKg: 4, repRange: [12, 28], reason: null });
    // At RIR 4: about 11 reps at 6 kg, still short of 12.
    expect(atCap(4).loadKg).toBe(4);
    // At RIR 5+: Epley 8.4 kg, 12 reps at 6 kg: the step is taken and the range resets.
    expect(atCap(5)).toEqual({
      loadKg: 6,
      repRange: [12, 25],
      reason: { ruleId: "progression.double", params: { from: 4, to: 6 } },
    });
  });

  it("REPS-FIRST: a 2 kg raise logged 5+ at the cap moves on, though no log can prove 4 kg", () => {
    // 2 x 28 at 5+ gives Epley 4.2 kg, under the 5.6 kg 12 reps at 4 kg need, and no RIR above 5
    // can be logged: holding would keep the lift at 2 kg for good.
    const at2 = (reps: number, rir: number) =>
      nextPrescription(last(2, [reps, reps, reps], rir, [12, 28]), lateralRaise, null);
    for (const reps of [28, 40])
      expect(at2(reps, 5), String(reps)).toEqual({
        loadKg: 4,
        repRange: [12, 25],
        reason: { ruleId: "progression.double", params: { from: 2, to: 4 } },
      });
    // ponytail: a lifter who logs RIR 4 there still holds; the reps say the step is too big.
    expect(at2(28, 4).loadKg).toBe(2);
    // One set under 5+ is enough to hold.
    const mixed = last(2, [28, 28, 28], 5, [12, 28]);
    mixed.sets[2] = { ...mixed.sets[2], rir: 3 };
    expect(nextPrescription(mixed, lateralRaise, null).loadKg).toBe(2);
  });
});

describe("bodyweight lifts", () => {
  const pushUp: Exercise = {
    ...bench,
    id: "push-up",
    equipment: ["bodyweight"],
    repRange: [8, 20],
    loadType: "bodyweight",
    e1rmEligible: false,
  };
  // A bodyweight plan carries no load, so the API reads every one of its sessions as calibration.
  const bw = (reps: number[], range: [number, number], missStreak: number): LastPerformance => {
    const l = last(0, reps, 1, range, null, { calibration: true, missStreak });
    return { ...l, loadKg: null, sets: l.sets.map((s) => ({ ...s, loadKg: null })) };
  };

  it("BW-UNDER-RANGE: push-ups at 5/4/4 for two sessions lower the bottom instead of 8-20 again", () => {
    // One short session holds, as for a loaded lift.
    expect(nextPrescription(bw([5, 4, 4], [8, 20], 1), pushUp, null)).toEqual({
      loadKg: null,
      repRange: [8, 20],
      reason: null,
    });
    expect(nextPrescription(bw([5, 4, 4], [8, 20], 2), pushUp, null)).toEqual({
      loadKg: null,
      repRange: [7, 20],
      reason: { ruleId: "progression.decrease", params: { bottom: 7 } },
    });
    // Still short: a rep lower again, until the bottom is one she reaches.
    expect(nextPrescription(bw([5, 4, 4], [7, 20], 3), pushUp, null).repRange).toEqual([6, 20]);
    expect(nextPrescription(bw([5, 5, 4], [5, 20], 0), pushUp, null).repRange).toEqual([5, 20]);
  });

  it("BW-UNDER-RANGE: the lift's own range comes back once every set reaches it", () => {
    expect(nextPrescription(bw([9, 8, 8], [5, 20], 0), pushUp, null)).toEqual({
      loadKg: null,
      repRange: [8, 20],
      reason: null,
    });
    // Not yet on every set: the lowered bottom stays.
    expect(nextPrescription(bw([9, 8, 7], [5, 20], 0), pushUp, null).repRange).toEqual([5, 20]);
  });

  it("BW-TOP: the top of the range holds, with no reps-first step to a weight that never comes", () => {
    expect(nextPrescription(bw([20, 20, 20], [8, 20], 0), pushUp, null)).toEqual({
      loadKg: null,
      repRange: [8, 20],
      reason: null,
    });
  });
});

describe("nextPrescription for seconds (spec §4.7)", () => {
  const plank: Exercise = {
    ...bench,
    id: "front-plank",
    pattern: "core",
    primary: ["abs"],
    secondary: [],
    equipment: ["bodyweight"],
    riskClass: "C",
    repRange: [20, 60],
    loadType: "bodyweight",
    e1rmEligible: false,
    measure: "seconds",
  };
  const carry: Exercise = {
    ...plank,
    id: "farmer-carry",
    equipment: ["dumbbells"],
    repRange: [30, 60],
    incrementKg: 2,
    loadType: "external",
  };
  /** Sets of seconds; an old bundle may still send a RIR, so one is given. */
  const held = (
    kg: number | null,
    secs: number[],
    range: [number, number],
    rir: number | null = 2,
  ) =>
    last(kg as number, secs, rir as number, range, null, { loadKg: kg, calibration: kg === null });

  it("starts on the catalog range with no load and no calibration card", () => {
    expect(nextPrescription(null, plank, null)).toEqual({
      loadKg: null,
      repRange: [20, 60],
      reason: null,
    });
    expect(nextPrescription(null, carry, null)).toEqual({
      loadKg: null,
      repRange: [30, 60],
      reason: null,
    });
  });

  it("keeps a plank at the top of its range session after session, never past it", () => {
    let range: [number, number] = [20, 60];
    for (let i = 0; i < 5; i++) {
      const p = nextPrescription(held(null, [60, 60, 60], range), plank, null);
      expect(p).toEqual({ loadKg: null, repRange: [20, 60], reason: null });
      range = p.repRange;
    }
    // A load an old bundle made him type on a plank is never planned.
    expect(nextPrescription(held(1, [60, 60, 60], range), plank, null)).toEqual({
      loadKg: null,
      repRange: [20, 60],
      reason: null,
    });
    // Short of the range two sessions running, still the catalog range: no bottom a second lower.
    const short = { ...held(null, [12, 10, 10], range, null), missStreak: 2 };
    expect(nextPrescription(short, plank, null).repRange).toEqual([20, 60]);
  });

  it("adds 2 kg to a carry held to the top on every set, then goes back to the bottom", () => {
    expect(nextPrescription(held(20, [60, 60], [30, 60]), carry, null)).toEqual({
      loadKg: 22,
      repRange: [30, 60],
      reason: { ruleId: "progression.double", params: { from: 20, to: 22 } },
    });
    // With no RIR too: a carry logs none.
    expect(nextPrescription(held(20, [60, 62], [30, 60], null), carry, null).loadKg).toBe(22);
    // One set short of the top holds the load: no reps-first second added.
    expect(nextPrescription(held(20, [60, 55], [30, 60]), carry, null)).toEqual({
      loadKg: 20,
      repRange: [30, 60],
      reason: null,
    });
  });

  it("holds a carry after pain, a pain report or a joint's first session back", () => {
    const sore = held(20, [60, 60], [30, 60]);
    sore.sets.push({ ...sore.sets[0], id: "p", reps: 0, loadKg: null, pain: 4, isWarmup: true });
    expect(nextPrescription(sore, carry, null).loadKg).toBe(20);
    expect(nextPrescription(held(20, [60, 60], [30, 60]), carry, null, 0, "shoulder").loadKg).toBe(
      20,
    );
  });
});
