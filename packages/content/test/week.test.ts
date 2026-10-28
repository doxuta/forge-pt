import { type BuildSessionInput, PLYO_MAX_PER_WEEK, projectWeek } from "@forge/engine";
import { expect, it } from "vitest";
import { EXERCISES, FULL_GYM } from "../src/index.ts";

const base = (over: Partial<BuildSessionInput> = {}): BuildSessionInput => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  level: "intermediate",
  goal: "recomp",
  minutesAvailable: 90,
  equipment: FULL_GYM,
  catalog: EXERCISES,
  lastPerformance: new Map(),
  lastExerciseForItem: new Map(),
  declaredLoads: new Map(),
  painFlags: new Set(),
  plyoSessionsThisWeek: 0,
  hoursSinceLastSport: null,
  readiness: "green",
  deloadReason: null,
  breakDays: null,
  moderateOnly: false,
  stallActions: new Map(),
  ...over,
});

it("projects real sessions with plyo capped per week and sport only on the first", () => {
  const plans = projectWeek(
    { ...base(), slotKey: "lower_a", hoursSinceLastSport: 5, plyoSessionsThisWeek: 1 },
    ["lower_a", "upper_b", "lower_b"],
  );
  expect(plans.map((p) => p.slotKey)).toEqual(["lower_a", "upper_b", "lower_b"]);
  for (const p of plans) expect(p.estimatedMinutes).toBeGreaterThan(0);
  const hasPlyo = (i: number) => plans[i].exercises.some((e) => e.role === "plyo");
  expect(hasPlyo(0)).toBe(false); // sport within 24 h
  expect(hasPlyo(2)).toBe(true); // hoursSinceLastSport reset, 1 + 1 <= cap
});

it("stops planning plyo once the projected sessions reach the weekly cap", () => {
  const plans = projectWeek(
    { ...base(), slotKey: "lower_a", plyoSessionsThisWeek: PLYO_MAX_PER_WEEK - 1 },
    ["lower_a", "upper_b", "lower_b"],
  );
  const hasPlyo = (i: number) => plans[i].exercises.some((e) => e.role === "plyo");
  expect(hasPlyo(0)).toBe(true); // reaches the cap
  expect(hasPlyo(2)).toBe(false); // would pass it
  // the same lower_b without the projected plyo before it still gets one
  expect(
    projectWeek({ ...base(), slotKey: "lower_b", plyoSessionsThisWeek: PLYO_MAX_PER_WEEK - 1 }, [
      "lower_b",
    ])[0].exercises.some((e) => e.role === "plyo"),
  ).toBe(true);
});
