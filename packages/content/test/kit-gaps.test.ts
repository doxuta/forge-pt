import {
  allocateFocus,
  type BuildSessionInput,
  buildSession,
  focusExcluded,
  type Level,
  type Muscle,
  projectWeek,
  rankSubstitutes,
  TEMPLATES,
  type TemplateKey,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import { EXERCISES, exerciseById, FULL_GYM, videoFor } from "../src/index.ts";

// The API always adds "bodyweight" to the saved equipment (training/assemble.ts).
const PULLUP_KIT = new Set(["pullup_bar", "bodyweight"]);

// Each gap the kit had: the gym lift it stood in for, and the lift that closes it.
const GAPS: ReadonlyArray<[Muscle, string, string]> = [
  ["side_delts", "dumbbell-lateral-raise", "bodyweight-lateral-raise"],
  ["rear_delts", "dumbbell-reverse-fly", "bodyweight-rear-delt-fly"],
  ["upper_back", "barbell-row", "towel-row"],
  ["triceps", "cable-triceps-pushdown", "sphinx-push-up"],
  ["biceps", "dumbbell-curl", "towel-biceps-curl"],
  ["hamstrings", "seated-leg-curl", "sliding-leg-curl"],
  ["calves", "standing-calf-raise", "single-leg-calf-raise"],
];

const input = (over: Partial<BuildSessionInput> = {}): BuildSessionInput => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  level: "intermediate",
  goal: "recomp",
  minutesAvailable: 90,
  equipment: PULLUP_KIT,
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
  ...over,
});

const swapsFor = (targetId: string, equipment: ReadonlySet<string>) =>
  rankSubstitutes(exerciseById(targetId)!, EXERCISES, {
    equipment,
    painFlags: new Set(),
    goal: "recomp",
  }).map((s) => s.exerciseId);

const TEMPLATE_KEYS: TemplateKey[] = ["ul4", "ulppl5"];
const LEVELS: Level[] = ["novice", "intermediate", "advanced"];

describe("a pull-up bar and bodyweight only", () => {
  it.each(GAPS)("offers %s as a focus muscle", (muscle) => {
    expect(focusExcluded(EXERCISES, PULLUP_KIT).has(muscle)).toBe(false);
  });

  it.each(GAPS)("swaps %s from %s to %s", (_muscle, target, lift) => {
    expect(swapsFor(target, PULLUP_KIT)).toContain(lift);
  });

  it.each(TEMPLATE_KEYS.flatMap((t) => LEVELS.map((l) => [t, l] as const)))(
    "fills every item naming a gap muscle in %s for %s",
    (templateKey, level) => {
      const gaps = new Set(GAPS.map(([m]) => m));
      for (const slot of TEMPLATES[templateKey].slots) {
        const s = buildSession(input({ templateKey, level, slotKey: slot.key }));
        expect(
          s.reasons.map((r) => r.ruleId),
          slot.key,
        ).not.toContain("equipment.missing");
        for (const r of s.reasons)
          if (r.ruleId === "volume.band")
            expect(gaps.has(r.params?.muscle as Muscle), `${slot.key} ${r.params?.muscle}`).toBe(
              false,
            );
        for (const [i, item] of slot.items.entries()) {
          if (!item.muscle || !gaps.has(item.muscle) || item.sets[level] === 0) continue;
          const key = `${slot.key}:${i}`;
          const ex = exerciseById(s.exercises.find((e) => e.itemKey === key)?.exerciseId ?? "");
          expect(ex?.primary, key).toContain(item.muscle);
          expect(
            ex?.equipment.every((q) => PULLUP_KIT.has(q)),
            key,
          ).toBe(true);
        }
      }
    },
  );

  it("puts a horizontal pull in the row items instead of doubling the pull-ups", () => {
    const pull = buildSession(input({ templateKey: "ulppl5", slotKey: "pull" }));
    expect(pull.exercises.map((e) => e.exerciseId)).toContain("towel-row");
  });

  it("places side-delt focus sets on the bodyweight raise", () => {
    const week = input({ templateKey: "ulppl5", slotKey: "upper" });
    const keys = TEMPLATES.ulppl5.slots.map((s) => s.key);
    const focus: Muscle[] = ["side_delts"];
    const r = allocateFocus({ input: week, focus, dose: new Map([["side_delts", 4]]) });
    expect(r.placements.length).toBeGreaterThan(0);
    const placed = projectWeek(
      { ...week, focus: { muscles: focus, placements: r.placements, rows: r.rows } },
      keys,
    ).flatMap((s) => s.exercises.filter((e) => e.itemKey.includes(":focus:")));
    expect(placed.map((e) => e.exerciseId)).toContain("bodyweight-lateral-raise");
  });
});

describe("the other new lifts", () => {
  it.each([
    ["close-grip-push-up", "push-up", ["bodyweight"]],
    ["close-grip-push-up", "sphinx-push-up", ["bodyweight"]],
    ["scapular-pull-up", "towel-row", ["pullup_bar", "bodyweight"]],
    ["lean-away-cable-lateral-raise", "cable-lateral-raise", ["cable", "bodyweight"]],
    ["dumbbell-reverse-curl", "dumbbell-wrist-curl", ["dumbbells", "bodyweight"]],
    ["dumbbell-sumo-squat", "cable-hip-adduction", ["dumbbells", "bodyweight"]],
    ["dumbbell-sumo-squat", "barbell-back-squat", ["dumbbells", "bodyweight"]],
  ])("%s is a swap for %s", (lift, target, kit) => {
    expect(swapsFor(target, new Set(kit))).toContain(lift);
  });

  it("swaps a stalled cable raise for the lean-away one", () => {
    const s = buildSession(
      input({
        equipment: new Set(["cable", "bodyweight"]),
        stallActions: new Map([["upper_a:5", "swap"]]),
      }),
    );
    expect(s.exercises.find((e) => e.itemKey === "upper_a:5")?.exerciseId).toBe(
      "lean-away-cable-lateral-raise",
    );
  });

  it("leaves a full gym's first choices alone", () => {
    const added = new Set([
      ...GAPS.map(([, , lift]) => lift),
      "close-grip-push-up",
      "scapular-pull-up",
      "lean-away-cable-lateral-raise",
      "dumbbell-reverse-curl",
      "dumbbell-sumo-squat",
    ]);
    for (const templateKey of TEMPLATE_KEYS)
      for (const slot of TEMPLATES[templateKey].slots)
        for (const e of buildSession(input({ templateKey, slotKey: slot.key, equipment: FULL_GYM }))
          .exercises)
          expect(added.has(e.exerciseId), `${slot.key} ${e.exerciseId}`).toBe(false);
    for (const id of added) {
      expect(exerciseById(id)?.reviewed, id).toBe(false);
      expect(videoFor(id).video, id).not.toBeNull();
    }
  });
});
