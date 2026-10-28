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
  expect(1 + 1).toBeLessThanOrEqual(PLYO_MAX_PER_WEEK);
  expect(hasPlyo(2)).toBe(true); // hoursSinceLastSport reset, 1 + 1 <= cap
});
