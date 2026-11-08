import { isLowerPlyo, type Muscle, rankSubstitutes } from "@forge/engine";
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

it("swaps a plyometric only within its region: no chest pass for a box jump (spec §4.10)", () => {
  const ctx = { equipment: FULL_GYM, painFlags: new Set<Muscle>(), goal: "recomp" as const };
  const all = EXERCISES.length;
  const lower = rankSubstitutes(exerciseById("box-jump")!, EXERCISES, ctx, all);
  expect(lower.map((x) => x.exerciseId)).not.toContain("med-ball-chest-pass");
  for (const x of lower) expect(isLowerPlyo(exerciseById(x.exerciseId)), x.exerciseId).toBe(true);
  const upper = rankSubstitutes(exerciseById("med-ball-chest-pass")!, EXERCISES, ctx, all);
  expect(upper.length).toBeGreaterThan(0);
  for (const x of upper) {
    expect(exerciseById(x.exerciseId)!.pattern, x.exerciseId).toBe("plyometric");
    expect(isLowerPlyo(exerciseById(x.exerciseId)), x.exerciseId).toBe(false);
  }
});

it("never offers an isolation substitute without a shared primary muscle (TR7)", () => {
  const ctx = { equipment: FULL_GYM, painFlags: new Set<Muscle>(), goal: "recomp" as const };
  for (const target of EXERCISES) {
    const catchAll = target.pattern === "isolation" || target.pattern === "core";
    for (const x of rankSubstitutes(target, EXERCISES, ctx, 3)) {
      const sub = exerciseById(x.exerciseId)!;
      const shared = sub.primary.some((m) => target.primary.includes(m));
      // Core lifts swap for each other whatever their primary (spec §4.2).
      const ok =
        shared || (sub.pattern === target.pattern && (!catchAll || target.pattern === "core"));
      expect(ok, `${target.id} swaps to ${sub.id}`).toBe(true);
    }
  }
  for (const x of rankSubstitutes(exerciseById("leg-extension")!, EXERCISES, ctx, 3))
    expect(exerciseById(x.exerciseId)!.primary).toContain("quads");
});

it("swaps core lifts for each other across primaries (spec §4.2)", () => {
  const ctx = { equipment: FULL_GYM, painFlags: new Set<Muscle>(), goal: "recomp" as const };
  // A carry's primary is the grip: it still swaps with every core lift, and they with it.
  const carry = {
    ...exerciseById("cable-crunch")!,
    id: "test-carry",
    primary: ["forearms" as Muscle],
    coreType: "loaded_carry" as const,
  };
  const catalog = [...EXERCISES, carry];
  const core = EXERCISES.filter((e) => e.pattern === "core").map((e) => e.id);
  const subs = rankSubstitutes(carry, catalog, ctx, catalog.length).map((x) => x.exerciseId);
  for (const id of core) expect(subs, id).toContain(id);
  expect(
    rankSubstitutes(exerciseById("dead-bug")!, catalog, ctx, catalog.length).map(
      (x) => x.exerciseId,
    ),
  ).toContain("test-carry");
});
