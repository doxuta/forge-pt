import { type Muscle, rankSubstitutes } from "@forge/engine";
import { expect, it } from "vitest";
import { EXERCISES, exerciseById, FULL_GYM } from "../src/index.ts";

it("prefers the dumbbell press for a barbell bench when dumbbells exist", () => {
  const r = rankSubstitutes(exerciseById("barbell-bench-press")!, EXERCISES, {
    equipment: FULL_GYM,
    painFlags: new Set(),
    goal: "recomp",
  });
  expect(r[0].reasonVi).toBe("Cùng kiểu chuyển động, cùng nhóm cơ chính");
  expect(r.map((x) => x.exerciseId)).toContain("dumbbell-bench-press");
});

it("falls back to the chest press machine in a machine-only gym", () => {
  const r = rankSubstitutes(exerciseById("barbell-bench-press")!, EXERCISES, {
    equipment: new Set(["chest_press", "pec_deck", "bodyweight"]),
    painFlags: new Set(),
    goal: "recomp",
  });
  expect(r[0].exerciseId).toBe("chest-press-machine");
});

it("never suggests the same exercise or a pain-flagged muscle and respects the limit", () => {
  const r = rankSubstitutes(
    exerciseById("barbell-bench-press")!,
    EXERCISES,
    { equipment: FULL_GYM, painFlags: new Set<Muscle>(["chest"]), goal: "recomp" },
    3,
  );
  expect(r.length).toBeLessThanOrEqual(3);
  for (const x of r) {
    expect(x.exerciseId).not.toBe("barbell-bench-press");
    expect(exerciseById(x.exerciseId)!.primary).not.toContain("chest");
  }
});

it("returns an empty list when nothing fits the equipment", () => {
  expect(
    rankSubstitutes(exerciseById("leg-press")!, EXERCISES, {
      equipment: new Set(["pec_deck"]),
      painFlags: new Set(),
      goal: "recomp",
    }),
  ).toEqual([]);
});

it("keeps plyometrics and loaded lifts apart", () => {
  const ctx = { equipment: FULL_GYM, painFlags: new Set<Muscle>(), goal: "recomp" as const };
  const p = rankSubstitutes(exerciseById("box-jump")!, EXERCISES, ctx, 10);
  expect(p.length).toBeGreaterThan(0);
  for (const x of p) expect(exerciseById(x.exerciseId)!.pattern).toBe("plyometric");
  for (const x of rankSubstitutes(exerciseById("leg-press")!, EXERCISES, ctx, 10)) {
    expect(exerciseById(x.exerciseId)!.pattern).not.toBe("plyometric");
  }
});
