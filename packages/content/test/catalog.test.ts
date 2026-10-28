import { expect, it } from "vitest";
import { EQUIPMENT, EXERCISES, exerciseById, exerciseSchema } from "../src/index.ts";

const REQUIRED_IDS = [
  "barbell-back-squat",
  "barbell-bench-press",
  "barbell-row",
  "overhead-press",
  "romanian-deadlift",
  "lat-pulldown",
  "dumbbell-bench-press",
  "chest-press-machine",
  "leg-press",
  "seated-leg-curl",
  "standing-calf-raise",
  "dumbbell-lateral-raise",
  "box-jump",
  "broad-jump",
  "pogo-hops",
  "lateral-bound",
  "squat-jump",
] as const;

it("validates every exercise and keeps ids unique", () => {
  for (const e of EXERCISES) expect(exerciseSchema.safeParse(e).success).toBe(true);
  for (const e of EXERCISES) {
    expect(e.equipment.length).toBeGreaterThan(0);
    expect(e.nameEn).toBeTruthy();
  }
  expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
});

it("only uses known equipment ids", () => {
  const known = new Set(EQUIPMENT.map((q) => q.id));
  for (const e of EXERCISES) for (const q of e.equipment) expect(known.has(q)).toBe(true);
});

it("offers at least 3 full-gym options for every pattern the templates use and 5 plyometrics", () => {
  for (const p of [
    "squat",
    "hinge",
    "lunge",
    "horizontal_push",
    "vertical_push",
    "horizontal_pull",
    "vertical_pull",
  ] as const)
    expect(EXERCISES.filter((e) => e.pattern === p).length).toBeGreaterThanOrEqual(3);
  expect(EXERCISES.filter((e) => e.pattern === "plyometric").length).toBeGreaterThanOrEqual(5);
});

it("contains the required ids with Vietnamese names", () => {
  for (const id of REQUIRED_IDS) expect(exerciseById(id)?.nameVi).toBeTruthy();
});

it("curates delt heads and machine ids instead of upstream 'shoulders'/'machine'", () => {
  for (const e of EXERCISES) {
    expect(e.primary).not.toContain("shoulders");
    expect(e.equipment).not.toContain("machine");
  }
  expect(exerciseById("dumbbell-lateral-raise")!.primary).toEqual(["side_delts"]);
});

it("pins values later tasks depend on", () => {
  const bench = exerciseById("barbell-bench-press")!;
  expect(bench).toMatchObject({
    incrementKg: 2.5,
    repRange: [6, 10],
    primary: ["chest"],
    pattern: "horizontal_push",
  });
  expect(bench.secondary).toContain("triceps");
  const hp = EXERCISES.filter((e) => e.pattern === "horizontal_push");
  expect(hp.filter((e) => e.defaultRank <= bench.defaultRank).map((e) => e.id)).toEqual([
    "barbell-bench-press",
  ]);
  for (const e of hp) expect(e.primary).toContain("chest");
  for (const id of ["chest-press-machine", "dumbbell-bench-press"])
    expect(exerciseById(id)).toMatchObject({
      pattern: "horizontal_push",
      primary: ["chest"],
      secondary: bench.secondary,
    });
  expect(exerciseById("chest-press-machine")!.equipment).toEqual(["chest_press"]);
  for (const e of hp.filter((x) => x.equipment.every((q) => q === "bodyweight"))) {
    expect(exerciseById("chest-press-machine")!.defaultRank).toBeLessThan(e.defaultRank);
    expect(e.longLengthBias).toBe(false);
    expect(e.skill).not.toBe(bench.skill);
  }
  expect(exerciseById("dumbbell-lateral-raise")).toMatchObject({
    incrementKg: 2,
    repRange: [12, 25],
  });
  expect(exerciseById("leg-press")!.equipment).toEqual(["leg_press"]);
});

it("keeps plyometrics unloaded and calves and side delts in the 12-25 rep range", () => {
  for (const e of EXERCISES.filter((x) => x.pattern === "plyometric")) {
    expect(e.loadType).toBe("bodyweight");
    expect(e.e1rmEligible).toBe(false);
  }
  for (const e of EXERCISES.filter(
    (x) => x.pattern === "isolation" && ["calves", "side_delts"].includes(x.primary[0]),
  ))
    expect(e.repRange).toEqual([12, 25]);
});
