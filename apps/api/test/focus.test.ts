import { EXERCISES, FULL_GYM } from "@forge/content";
import type { BuildSessionInput, InBodyScan, Muscle, Sex } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { type FocusInput, focusFor } from "../src/training/focus.ts";

// focusFor on its own (addendum §6.3): when the owner's pick may be called caught up, and what a
// pick with no exercise for the equipment shows.
const limbs = (arms: number, legs: number): NonNullable<InBodyScan["lean"]> => ({
  rightArm: { kg: 2.6, pct: arms },
  leftArm: { kg: 2.7, pct: arms },
  trunk: { kg: 22.6, pct: 106 },
  rightLeg: { kg: 8.3, pct: legs },
  leftLeg: { kg: 8.2, pct: legs },
});
const scan = (id: string, measuredAt: string, lean: InBodyScan["lean"]): InBodyScan => ({
  id,
  measuredAt,
  device: "InBody270",
  weightKg: 56,
  smmKg: 28.5,
  pbf: 10,
  bodyFatKg: 5.6,
  totalBodyWaterL: 37,
  proteinKg: 10,
  mineralKg: 3.3,
  fatFreeKg: 50.5,
  bmrKcal: 1460,
  visceralLevel: 1,
  waistHip: 0.8,
  score: 71,
  smi: 7.4,
  lean,
  fat: null,
});
// An October scan with the arms 12 points under the legs (one InBody point each), then a November
// scan with them level.
const OCT = scan("oct", "2026-10-20T07:30:00+07:00", limbs(100, 112));
const NOV = scan("nov", "2026-11-03T07:30:00+07:00", limbs(108, 110));
const tape = (cm: number, day = "2026-11-03") => [{ day, cm }];
const GIRTHS = { chest: tape(82), waist: tape(73), arm: tape(31), wrist: tape(15) };
const neutral = (equipment: ReadonlySet<string> = FULL_GYM): BuildSessionInput => ({
  templateKey: "ulppl5",
  slotKey: "upper",
  level: "intermediate",
  goal: "gain",
  minutesAvailable: 60,
  equipment,
  catalog: EXERCISES,
  lastPerformance: new Map(),
  lastExerciseForItem: new Map(),
  declaredLoads: new Map(),
  painFlags: new Set(),
  plyoSessionsThisWeek: 0,
  hoursSinceLastSport: null,
  deloadReason: null,
  breakDays: null,
  moderateOnly: false,
  stallActions: new Map(),
});
const view = (over: Partial<FocusInput> & { muscles?: Muscle[]; sex?: Sex } = {}) => {
  const { muscles = ["chest", "triceps"], sex = "male", ...rest } = over;
  return focusFor({
    today: "2026-11-04",
    monday: "2026-11-02",
    mondays: ["2026-10-26", "2026-11-02"],
    profile: { sex, heightCm: 172, focusMuscles: muscles, focusSince: "2026-10-27" },
    scans: [OCT, NOV],
    girths: GIRTHS,
    neutral: neutral(),
    basePlanned: {},
    recent: [],
    sickWithin7: false,
    hardTwoOfThree: false,
    sleepMean7: null,
    ...rest,
  });
};
const caught = (v: ReturnType<typeof view>) =>
  v.muscles.filter((m) => m.caughtUp).map((m) => m.muscle);

describe("the owner's pick caught up (§6.3)", () => {
  it("is offered once a muscle Forge saw lag reads level on a new measurement", () => {
    const v = view();
    // The triceps had its InBody point before 27 Oct and none on 3 Nov; the chest waits for the
    // ankle, so the same new data says nothing about it.
    expect(v.pending.map((p) => p.muscle)).toContain("chest");
    expect(caught(v)).toEqual(["triceps"]);
  });

  it("is not offered while the lag is still there, or with nothing measured since", () => {
    expect(caught(view({ scans: [OCT] }))).toEqual([]);
    expect(caught(view({ scans: [OCT, { ...NOV, lean: limbs(100, 112) }] }))).toEqual([]);
  });

  it("is not offered for a muscle Forge never saw lag", () => {
    expect(caught(view({ scans: [{ ...OCT, lean: limbs(108, 110) }, NOV] }))).toEqual([]);
  });

  it("is not offered when the source that saw the lag can no longer read the muscle", () => {
    // The ankle, arm and chest of 20 Oct put the chest behind (2 points) under a lean October scan;
    // the 3 Nov scan at 16 % body fat closes the tape, so its 0 is a blind spot, not a catch-up.
    const girths = { ...GIRTHS, ankle: tape(21) };
    for (const site of ["chest", "waist", "arm", "wrist", "ankle"] as const)
      girths[site] = tape(girths[site][0]?.cm ?? 0, "2026-10-20");
    const v = view({ girths, scans: [OCT, { ...NOV, pbf: 16 }] });
    expect(v.muscles.find((m) => m.muscle === "chest")?.points).toBe(0);
    expect(caught(v)).toEqual(["triceps"]);
  });

  it("is not offered while the tape still waits for more sites", () => {
    // Only the arm on the tape: the arms wait for another site, even with InBody level now.
    const v = view({ girths: { arm: tape(31), waist: tape(73), wrist: tape(15) } });
    expect(v.pending.map((p) => p.muscle)).toEqual(["biceps", "triceps"]);
    expect(caught(v)).toEqual([]);
  });

  it("is not offered for a muscle no source reads", () => {
    // The delts and abs never get a reading; a woman's tape reads nothing.
    expect(caught(view({ muscles: ["side_delts", "abs", "rear_delts"] }))).toEqual([]);
    const woman = view({ sex: "female", muscles: ["glutes", "chest", "abs"] });
    expect(woman.muscles.map((m) => m.caughtUp)).toEqual([false, false, false]);
  });
});

describe("a pick with no exercise for the equipment", () => {
  it("lists it as excluded and leaves its sets unmet", () => {
    const v = view({ neutral: neutral(new Set(["dumbbells"])), muscles: ["quads"] });
    expect(v.excluded).toEqual(expect.arrayContaining(["chest", "lats", "quads", "glutes"]));
    expect(v.placements).toEqual([]);
    expect(v.muscles[0]).toMatchObject({ muscle: "quads", planned: v.muscles[0]?.base });
    expect(v.muscles[0]?.unmet).toBeGreaterThan(0);
    expect(view().excluded).toEqual([]);
  });
});
