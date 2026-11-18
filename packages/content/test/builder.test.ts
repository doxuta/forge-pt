import {
  allocateFocus,
  type BuildSessionInput,
  buildSession,
  type Exercise,
  focusMatches,
  focusMatchesIn,
  focusSlotAllows,
  fractionalSetsFromLogs,
  fractionalSetsFromPlans,
  isFlexion,
  isLowerPlyo,
  isPlannedSession,
  isRealJump,
  JUNK_SET_RIR,
  type LastPerformance,
  type Level,
  MAJOR_MUSCLES,
  MINOR_MUSCLES,
  MINOR_VOLUME_BAND,
  type Muscle,
  neutralInput,
  type PlannedExercise,
  type PlannedSession,
  PREGNANCY_NO_AUTO_CORE,
  plyoSkillCap,
  projectWeek,
  roundToIncrement,
  TEMPLATES,
  templateForDays,
  VOLUME_BAND,
} from "@forge/engine";
import { expect, it } from "vitest";
import { EXERCISES, exerciseById, explain, FULL_GYM } from "../src/index.ts";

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
  deloadReason: null,
  breakDays: null,
  moderateOnly: false,
  stallActions: new Map(),
  ...over,
});

// The session's first lift: an upper-body day at 90 min opens on its plyo drill (spec §4.10).
const firstLift = (s: PlannedSession) =>
  s.exercises.find((e) => e.role !== "plyo") as PlannedExercise;
// An upper-body plyo drill: the last step of the minutes (spec §4.10), off by noFill like the fill.
const isUpperPlyo = (e: { role: string; exerciseId: string }) =>
  e.role === "plyo" && !isLowerPlyo(exerciseById(e.exerciseId));

const expectInBands = (week: PlannedSession[], level: Level = "intermediate") => {
  const v = fractionalSetsFromPlans(week, exerciseById);
  for (const [muscles, [min, max]] of [
    [MAJOR_MUSCLES, VOLUME_BAND[level]],
    [MINOR_MUSCLES, MINOR_VOLUME_BAND[level]],
  ] as const)
    for (const m of muscles) {
      expect(v[m], m).toBeGreaterThanOrEqual(min);
      expect(v[m], m).toBeLessThanOrEqual(max);
    }
  for (const s of week)
    for (const [, n] of Object.entries(fractionalSetsFromPlans([s], exerciseById)))
      expect(n).toBeLessThanOrEqual(10);
  for (const m of [...MAJOR_MUSCLES, ...MINOR_MUSCLES])
    expect(
      week.filter((s) => (fractionalSetsFromPlans([s], exerciseById)[m] ?? 0) > 0).length,
    ).toBeGreaterThanOrEqual(2);
};

// A bench session that neither progresses nor drops: 8 reps sits inside [6, 10] at the target RIR.
const holdBench = (loadKg: number): LastPerformance => ({
  loadKg,
  repRange: [6, 10],
  targetRir: 2,
  sets: [0, 1, 2].map((i) => ({
    id: `s${i}`,
    sessionId: "prev",
    exerciseId: "barbell-bench-press",
    setIndex: i,
    loadKg,
    reps: 8,
    rir: 2,
    pain: null,
    isWarmup: false,
    completedAt: "2026-09-20T10:00:00Z",
  })),
  calibration: false,
  missStreak: 0,
  afterBreak: false,
});

it("picks fb2, fb3, ul4 and ulppl5 for 2, 3, 4 and 5 days", () => {
  expect(([2, 3, 4, 5] as const).map(templateForDays)).toEqual(["fb2", "fb3", "ul4", "ulppl5"]);
});

it("fits the available minutes and starts upper days with a main lift", () => {
  const s = buildSession(base({ minutesAvailable: 45 }));
  expect(s.estimatedMinutes).toBeLessThanOrEqual(45);
  expect(s.exercises[0].role).toBe("main");
});

it("keeps the 25-minute session at 25 minutes for every slot and level, main lift first", () => {
  for (const t of ["fb2", "fb3", "ul4", "ulppl5"] as const)
    for (const slot of TEMPLATES[t].slots)
      for (const level of ["novice", "intermediate", "advanced"] as const)
        for (const goal of ["gain", "lose", "recomp"] as const) {
          const s = buildSession(
            base({ templateKey: t, slotKey: slot.key, level, goal, minutesAvailable: 25 }),
          );
          const at = `${t}/${slot.key}/${level}/${goal}`;
          expect(s.estimatedMinutes, at).toBeLessThanOrEqual(25);
          expect(s.exercises[0].role, at).toBe("main");
          expect(s.exercises.length, at).toBeGreaterThanOrEqual(2);
        }
});

it.each(["ul4", "ulppl5"] as const)(
  "keeps an intermediate week of %s inside the volume bands",
  (t) => {
    expectInBands(
      TEMPLATES[t].slots.map((slot) =>
        buildSession(base({ templateKey: t, slotKey: slot.key, plyoSessionsThisWeek: 2 })),
      ),
    );
  },
);

it.each(["ul4", "ulppl5"] as const)(
  "keeps an intermediate week of %s inside the bands at 60 minutes with plyometrics",
  (t) => {
    let plyo = 0;
    const week = TEMPLATES[t].slots.map((slot) => {
      const s = buildSession(
        base({
          templateKey: t,
          slotKey: slot.key,
          minutesAvailable: 60,
          plyoSessionsThisWeek: plyo,
        }),
      );
      if (s.exercises.some((e) => e.role === "plyo")) plyo++;
      return s;
    });
    expectInBands(week);
  },
);

// Audit EVIDENCE-1: ACSM 2026 (Currier et al., MSSE 58(4):851-872) gives >= 10 sets/muscle/week as the
// hypertrophy dose, with no exception for small muscles. Intermediate ul4 arms sat at 6 (all indirect).
const ul4Week = (minutesAvailable: number) => {
  let plyo = 0;
  return TEMPLATES.ul4.slots.map((slot) => {
    const s = buildSession(
      base({ slotKey: slot.key, goal: "gain", minutesAvailable, plyoSessionsThisWeek: plyo }),
    );
    if (s.exercises.some((e) => e.role === "plyo")) plyo++;
    return s;
  });
};
it("EVIDENCE-1: intermediate ul4 trains arms directly when the time allows and says so when it does not", () => {
  for (const min of [75, 90]) {
    const v = fractionalSetsFromPlans(ul4Week(min), exerciseById);
    expect(v.biceps, `biceps ${min}`).toBeGreaterThanOrEqual(8);
    expect(v.triceps, `triceps ${min}`).toBeGreaterThanOrEqual(8);
    for (const m of MAJOR_MUSCLES) expect(v[m], `${m} ${min}`).toBeGreaterThanOrEqual(10);
  }
  // 60 minutes: the direct arm work goes first (compounds still give arms half-sets), side delts keep
  // their only direct work, and the upper days carry the volume.band reason for the arms.
  const week = ul4Week(60);
  const v = fractionalSetsFromPlans(week, exerciseById);
  expect(v.side_delts).toBeGreaterThanOrEqual(10);
  for (const m of MAJOR_MUSCLES) expect(v[m], m).toBeGreaterThanOrEqual(10);
  const reasons = week.flatMap((s) => s.reasons);
  for (const muscle of ["biceps", "triceps"])
    expect(reasons).toContainEqual({ ruleId: "volume.band", params: { muscle } });
});

// Audit W3: the same reasoning holds for an advanced lifter, who had no direct arm work in ul4.
it("W3: advanced ul4 trains arms directly at 90 minutes, and the upper days still fit", () => {
  let plyo = 0;
  const week = TEMPLATES.ul4.slots.map((slot) => {
    const s = buildSession(
      base({ level: "advanced", slotKey: slot.key, goal: "gain", plyoSessionsThisWeek: plyo }),
    );
    if (s.exercises.some((e) => e.role === "plyo")) plyo++;
    return s;
  });
  const v = fractionalSetsFromPlans(week, exerciseById);
  expect(v.biceps).toBeGreaterThanOrEqual(9);
  expect(v.triceps).toBeGreaterThanOrEqual(10);
  for (const s of week) expect(s.estimatedMinutes, s.slotKey).toBeLessThanOrEqual(90);
});

// ACSM 2026 (Currier et al., MSSE 58(4):851-872): >= 10 sets/muscle/week enhances hypertrophy with no
// exception by training status, so a novice week carries the intermediate dose; novices differ in
// load (calibration at RIR 3, then double progression), not in sets.
const levelWeek = (level: Level, t: "ul4" | "ulppl5", minutesAvailable: number) => {
  let plyo = 0;
  return TEMPLATES[t].slots.map((slot) => {
    const s = buildSession(
      base({
        level,
        templateKey: t,
        slotKey: slot.key,
        goal: "gain",
        minutesAvailable,
        plyoSessionsThisWeek: plyo,
      }),
    );
    if (s.exercises.some((e) => e.role === "plyo")) plyo++;
    return s;
  });
};
const majors = (week: PlannedSession[]) => {
  const v = fractionalSetsFromPlans(week, exerciseById);
  return Object.fromEntries(MAJOR_MUSCLES.map((m) => [m, v[m] ?? 0]));
};
const UL4_FULL = {
  chest: 10,
  lats: 12,
  upper_back: 11,
  quads: 12,
  hamstrings: 12,
  glutes: 12,
  side_delts: 10,
};
const ULPPL5_FULL = {
  chest: 10,
  lats: 12,
  upper_back: 11.5,
  quads: 11,
  hamstrings: 11,
  glutes: 12,
  side_delts: 10.5,
};
it.each([
  // Audit W2: side delts 4 -> 8 (an overhead press out before the lateral raises lose sets), for
  // lats 9 -> 8 and upper back 7.5 -> 8. Then upper_b saw upper_a as really cut (no pulldown):
  // chest 9 -> 8 for lats 8 -> 9 and upper back 8 -> 8.5, the week's shortfall spread wider.
  [
    "ul4",
    45,
    { chest: 8, lats: 9, upper_back: 8.5, quads: 9, hamstrings: 9, glutes: 10, side_delts: 8 },
  ],
  ["ul4", 60, UL4_FULL],
  ["ul4", 75, UL4_FULL],
  ["ul4", 90, UL4_FULL],
  // Audit W2: side delts 7.5 -> 9.5, for lats 11 -> 10.
  [
    "ulppl5",
    45,
    { chest: 10, lats: 10, upper_back: 10.5, quads: 9, hamstrings: 9, glutes: 10, side_delts: 9.5 },
  ],
  ["ulppl5", 60, ULPPL5_FULL],
  ["ulppl5", 75, ULPPL5_FULL],
  ["ulppl5", 90, ULPPL5_FULL],
] as const)(
  "ACSM-2026: a novice %s week at %i minutes has these major-muscle sets",
  (t, min, expected) => {
    const week = levelWeek("novice", t, min);
    expect(majors(week)).toEqual(expected);
    for (const s of week) expect(s.estimatedMinutes, s.slotKey).toBeLessThanOrEqual(min);
    // Every muscle the week leaves under its floor is named in some session's volume.band reason.
    const v = fractionalSetsFromPlans(week, exerciseById);
    const named = new Set(
      week.flatMap((s) =>
        s.reasons.filter((r) => r.ruleId === "volume.band").map((r) => r.params?.muscle),
      ),
    );
    for (const [muscles, floor] of [
      [MAJOR_MUSCLES, VOLUME_BAND.novice[0]],
      [MINOR_MUSCLES, MINOR_VOLUME_BAND.novice[0]],
    ] as const)
      for (const m of muscles)
        if ((v[m] ?? 0) < floor) expect(named.has(m), `${t}/${min}/${m}`).toBe(true);
    // Same dose as an intermediate at every minutes option.
    expect(v).toEqual(fractionalSetsFromPlans(levelWeek("intermediate", t, min), exerciseById));
  },
);

// Advanced at 60 minutes is left out on purpose: the time box cannot hold advanced volume.
it.each([
  ["novice", "ul4"],
  ["novice", "ulppl5"],
  ["advanced", "ul4"],
  ["advanced", "ulppl5"],
] as const)("keeps the %s week of %s inside its volume bands at 90 minutes", (level, t) => {
  expectInBands(
    TEMPLATES[t].slots.map((slot) =>
      buildSession(base({ level, templateKey: t, slotKey: slot.key, plyoSessionsThisWeek: 2 })),
    ),
    level,
  );
});

// Audit W2: the role-ordered cut left side delts (a major muscle, floor 10) at 4 sets a week at 45
// minutes while chest, lats and quads kept 9. The cut now takes sets where the week has the most to
// spare (an overhead press credits side delts only half a set), so no major muscle is starved.
it.each(["novice", "intermediate"] as const)(
  "W2: a 45-minute ul4 %s week keeps every major muscle, side delts too, at 8+",
  (level) => {
    const week = levelWeek(level, "ul4", 45);
    const v = fractionalSetsFromPlans(week, exerciseById);
    for (const m of MAJOR_MUSCLES) expect(v[m] ?? 0, m).toBeGreaterThanOrEqual(8);
    for (const s of week) expect(s.estimatedMinutes, s.slotKey).toBeLessThanOrEqual(45);
  },
);

// Audit W2 follow-up: modelling the other sessions with no time limit let upper_a and upper_b each
// drop the reverse pec deck, counting on the other's: rear delts 10 -> 4 a week (floor 6). Each
// later slot now sees the earlier ones as they are really cut.
it("W2: an advanced 60-minute ul4 week keeps rear delts at their floor, every session in time", () => {
  const week = levelWeek("advanced", "ul4", 60);
  const v = fractionalSetsFromPlans(week, exerciseById);
  expect(v.rear_delts).toBeGreaterThanOrEqual(MINOR_VOLUME_BAND.advanced[0]);
  for (const s of week) expect(s.estimatedMinutes, s.slotKey).toBeLessThanOrEqual(60);
});

it("COMPUTED-2: at 45 minutes the plyo block goes before any accessory drops under 2 sets", () => {
  for (const t of ["ul4", "ulppl5"] as const)
    for (const slot of TEMPLATES[t].slots)
      for (const level of ["novice", "intermediate", "advanced"] as const) {
        const s = buildSession(
          base({ templateKey: t, slotKey: slot.key, level, goal: "gain", minutesAvailable: 45 }),
        );
        if (!s.exercises.some((e) => e.role === "plyo")) continue;
        for (const e of s.exercises.filter((x) => x.role === "accessory"))
          expect(e.sets.length, `${t}/${slot.key}/${level}/${e.exerciseId}`).toBeGreaterThanOrEqual(
            2,
          );
      }
});

it("skips items with 0 sets at the lifter's level", () => {
  for (const slot of TEMPLATES.ul4.slots) {
    const s = buildSession(base({ slotKey: slot.key }));
    const keys = new Set(s.exercises.map((e) => e.itemKey));
    for (const [i, item] of slot.items.entries())
      if (item.sets.intermediate === 0) expect(keys.has(`${slot.key}:${i}`)).toBe(false);
    for (const e of s.exercises) expect(e.sets.length).toBeGreaterThan(0);
  }
});

it("adds a plyometric block to lower days only when allowed", () => {
  const roles = (o: Partial<BuildSessionInput>) =>
    buildSession(base({ slotKey: "lower_a", ...o })).exercises.map((e) => e.role);
  expect(roles({}).slice(0, 2)).toEqual(["plyo", "plyo"]);
  expect(roles({ plyoSessionsThisWeek: 2 })).not.toContain("plyo");
  expect(roles({ hoursSinceLastSport: 10 })).not.toContain("plyo");
  expect(roles({ moderateOnly: true })).not.toContain("plyo");
});

it("spaces two jump blocks 48 hours apart, the projected week's later days unaffected", () => {
  const roles = (o: Partial<BuildSessionInput>) =>
    buildSession(base({ slotKey: "lower_a", ...o })).exercises.map((e) => e.role);
  expect(roles({ hoursSinceLastPlyo: 47.9 })).not.toContain("plyo");
  expect(roles({ hoursSinceLastPlyo: 48 })).toContain("plyo");
  expect(roles({ hoursSinceLastPlyo: null })).toContain("plyo");
  const week = projectWeek(base({ slotKey: "lower_a", hoursSinceLastPlyo: 10 }), [
    "lower_a",
    "lower_b",
  ]);
  expect(week.map((s) => s.exercises.some((e) => e.role === "plyo"))).toEqual([false, true]);
});

// A made-up skill-3 jump: the E1 catalog has none yet.
const DEPTH_JUMP = {
  ...(exerciseById("box-jump") as Exercise),
  id: "depth-jump-test",
  equipment: ["bodyweight"],
  skill: 3 as const,
  defaultRank: 0,
};

it("jumps only up to the lifter's skill: novice 1, intermediate 2, advanced 3", () => {
  const plyos = (o: Partial<BuildSessionInput>) =>
    buildSession(
      base({ templateKey: "ulppl5", slotKey: "lower", catalog: [...EXERCISES, DEPTH_JUMP], ...o }),
    )
      .exercises.filter((e) => e.role === "plyo")
      .map((e) => e.exerciseId);
  // A beginner gets squat jumps, not the box: both skill-1 drills, the real jump first.
  expect(plyos({ level: "novice" })).toEqual(["squat-jump", "pogo-hops"]);
  expect(plyos({ level: "intermediate" })).toEqual(["box-jump", "broad-jump"]);
  expect(plyos({ level: "advanced" })).toEqual(["depth-jump-test", "box-jump"]);
  // Two real jumps even when a prep drill ranks first; the prep drill only fills in.
  const pogoFirst = EXERCISES.map((e) => (e.id === "pogo-hops" ? { ...e, defaultRank: 0 } : e));
  expect(plyos({ catalog: pogoFirst })).toEqual(["box-jump", "broad-jump"]);
  expect(plyos({ catalog: pogoFirst, level: "novice" })).toEqual(["squat-jump", "pogo-hops"]);
  // The gates' cap (plyoSkillCap) wins over the level, and 0 is no block.
  expect(plyos({ level: "intermediate", plyoMaxSkill: 3 })).toEqual([
    "depth-jump-test",
    "box-jump",
  ]);
  expect(plyos({ level: "advanced", plyoMaxSkill: 1 })).toEqual(["squat-jump", "pogo-hops"]);
  const none = buildSession(base({ templateKey: "ulppl5", slotKey: "lower", plyoMaxSkill: 0 }));
  expect(none.exercises.some((e) => e.role === "plyo")).toBe(false);
  expect(none.reasons).toContainEqual({ ruleId: "plyo.skipped" });
  // A swap kept from before the cap is no way past it, and the cap bounds the swap list too.
  const kept = buildSession(
    base({
      templateKey: "ulppl5",
      slotKey: "lower",
      level: "novice",
      lastExerciseForItem: new Map([["lower:plyo:0", "box-jump"]]),
    }),
  );
  const block = kept.exercises.filter((e) => e.role === "plyo");
  expect(block.map((e) => e.exerciseId)).toEqual(["squat-jump", "pogo-hops"]);
  for (const e of block)
    for (const id of e.substitutes) expect(exerciseById(id)?.skill, id).toBe(1);
});

it("reads the gates into one skill cap", () => {
  const lean = {
    level: "intermediate" as const,
    jumpSessions: 0,
    pregnantOrBreastfeeding: false,
    bmi: 23,
    weightKg: 68,
    age: 23,
  };
  expect(plyoSkillCap(lean)).toBe(2);
  expect(plyoSkillCap({ ...lean, jumpSessions: 11 })).toBe(2);
  expect(plyoSkillCap({ ...lean, jumpSessions: 12 })).toBe(3);
  expect(plyoSkillCap({ ...lean, level: "novice", jumpSessions: 40 })).toBe(1);
  expect(plyoSkillCap({ ...lean, level: "advanced" })).toBe(3);
  expect(plyoSkillCap({ ...lean, level: "advanced", age: 50 })).toBe(2);
  expect(plyoSkillCap({ ...lean, age: 49 })).toBe(2);
  expect(plyoSkillCap({ ...lean, level: "advanced", bmi: 30 })).toBe(1);
  expect(plyoSkillCap({ ...lean, level: "advanced", bmi: 29.9, weightKg: 100 })).toBe(1);
  expect(plyoSkillCap({ ...lean, level: "advanced", pregnantOrBreastfeeding: true })).toBe(0);
});

it("restarts the jumps low after a long break, as the lifts restart (W5)", () => {
  const advanced = {
    level: "advanced" as const,
    jumpSessions: 0,
    pregnantOrBreastfeeding: false,
    bmi: 23,
    weightKg: 68,
    age: 30,
  };
  // During the ramp of a break of 28 days or more: skill 1 only, whatever the level.
  expect(plyoSkillCap({ ...advanced, breakDays: 27 })).toBe(3);
  expect(plyoSkillCap({ ...advanced, breakDays: 28 })).toBe(1);
  expect(plyoSkillCap({ ...advanced, breakDays: 120, jumpSessions: 40 })).toBe(1);
  // After 90 days or more the 12 jump sessions are earned again from the return, by an advanced
  // lifter too (skill 2 until then); jumpSessions then counts from the return date.
  expect(plyoSkillCap({ ...advanced, sinceLongBreak: true, jumpSessions: 11 })).toBe(2);
  expect(plyoSkillCap({ ...advanced, sinceLongBreak: true, jumpSessions: 12 })).toBe(3);
  const intermediate = { ...advanced, level: "intermediate" as const };
  expect(plyoSkillCap({ ...intermediate, sinceLongBreak: true, jumpSessions: 11 })).toBe(2);
  expect(plyoSkillCap({ ...advanced, level: "novice", sinceLongBreak: true })).toBe(1);
  const card = explain({ ruleId: "break.return", params: { days: 30, loadFactor: 0.8 } });
  expect(card.bodyVi).toContain("chỉ bật nhảy các bài dễ nhất trong 2 tuần");
  expect(card.bodyEn).toContain("12 jump workouts since you came back");
});

it("names only catalog core lifts as kept off a pregnant user's schedule, and keeps a hand swap", () => {
  for (const id of PREGNANCY_NO_AUTO_CORE) expect(exerciseById(id)?.pattern, id).toBe("core");
  // A lift the lifter swapped in by hand stays: only Forge's own picks are limited.
  const slot = TEMPLATES.ul4.slots.find((s) => s.key === "lower_a")!;
  const i = slot.items.findIndex((it) => it.pattern === "core");
  const kept = buildSession(
    base({
      slotKey: "lower_a",
      pregnantOrBreastfeeding: true,
      lastExerciseForItem: new Map([[`lower_a:${i}`, "crunch"]]),
    }),
  );
  expect(kept.exercises.map((e) => e.exerciseId)).toContain("crunch");
  // A bar and the floor only: Forge's own pick is a hanging knee raise, a reverse crunch without it.
  for (const equipment of [new Set(["bodyweight", "pullup_bar"]), new Set(["bodyweight"])]) {
    const core = (pregnantOrBreastfeeding: boolean) =>
      buildSession(
        base({ slotKey: "lower_a", equipment, pregnantOrBreastfeeding }),
      ).exercises.filter((e) => exerciseById(e.exerciseId)?.pattern === "core");
    expect(core(false).some((e) => PREGNANCY_NO_AUTO_CORE.has(e.exerciseId))).toBe(true);
    const picked = core(true);
    expect(picked).toHaveLength(core(false).length);
    expect(picked.some((e) => PREGNANCY_NO_AUTO_CORE.has(e.exerciseId))).toBe(false);
  }
});

it("steps the plyo block down 2x3, 2x2, then 1x2 of its real jump, never a lifting set", () => {
  const at = (minutesAvailable: number, slotKey = "lower", o: Partial<BuildSessionInput> = {}) =>
    buildSession(base({ templateKey: "ulppl5", slotKey, goal: "gain", minutesAvailable, ...o }));
  const block = (s: PlannedSession) =>
    s.exercises.filter((e) => e.role === "plyo").map((e) => `${e.exerciseId} ${e.sets.length}`);
  const lifting = (s: PlannedSession) =>
    s.exercises.filter((e) => e.role !== "plyo").map((e) => `${e.exerciseId} ${e.sets.length}`);
  // The owner's lower and legs days at 60 minutes (spec §4.4).
  expect([at(60).estimatedMinutes, block(at(60))]).toEqual([58, ["box-jump 3", "broad-jump 3"]]);
  expect(lifting(at(60))).toEqual(lifting(at(90)));
  const legs = at(60, "legs");
  expect([legs.estimatedMinutes, block(legs)]).toEqual([60, ["box-jump 2", "broad-jump 2"]]);
  expect(lifting(legs)).toEqual(lifting(at(90, "legs")));
  // 1x2 keeps the real jump, wherever the swap put the prep drill.
  const pogoFirst = { lastExerciseForItem: new Map([["lower:plyo:0", "pogo-hops"]]) };
  expect(block(at(90, "lower", pogoFirst))).toEqual(["pogo-hops 3", "box-jump 3"]);
  expect(block(at(55, "lower", pogoFirst))).toEqual(["pogo-hops 2", "box-jump 2"]);
  expect(block(at(53, "lower", pogoFirst))).toEqual(["box-jump 2"]);
  expect(lifting(at(53, "lower", pogoFirst))).toEqual(lifting(at(90)));
  // Then accessories and secondaries step down as before, and the block goes last of all.
  expect(lifting(at(52, "lower", pogoFirst))).not.toEqual(lifting(at(90)));
  expect(block(at(45, "lower", pogoFirst))).toEqual([]);
});

it("takes each jump's reps from its own range", () => {
  const pogo = {
    ...(exerciseById("pogo-hops") as Exercise),
    repRange: [8, 15] as [number, number],
  };
  const catalog = EXERCISES.map((e) => (e.id === pogo.id ? pogo : e));
  const s = buildSession(base({ slotKey: "lower_a", level: "novice", catalog }));
  const reps = Object.fromEntries(
    s.exercises.filter((e) => e.role === "plyo").map((e) => [e.exerciseId, e.sets[0]?.targetReps]),
  );
  expect(reps).toEqual({ "squat-jump": [3, 5], "pogo-hops": [8, 15] });
});

it("gives plyometrics no load, no RIR and no calibration prompt", () => {
  const p = buildSession(base({ slotKey: "lower_a" })).exercises.filter((e) => e.role === "plyo");
  for (const e of p) {
    expect(e.sets.every((s) => s.loadKg === null && s.targetRir === null)).toBe(true);
    expect(e.reasons.map((r) => r.ruleId)).not.toContain("calibration.first_set");
  }
});

it("asks for calibration instead of inventing loads for a new lifter", () => {
  const main = buildSession(base()).exercises.find((e) => e.role === "main")!;
  expect(main.sets[0].loadKg).toBeNull();
  expect(main.reasons.map((r) => r.ruleId)).toContain("calibration.first_set");
  expect(main.sets.every((s) => s.targetRir === 3)).toBe(true);
});

it("keeps last time's exercise for the same slot item", () => {
  const s = buildSession(
    base({ lastExerciseForItem: new Map([["upper_a:0", "dumbbell-bench-press"]]) }),
  );
  expect(firstLift(s).exerciseId).toBe("dumbbell-bench-press");
});

it("never repeats an exercise inside one session", () => {
  for (const slot of TEMPLATES.ul4.slots) {
    const s = buildSession(base({ slotKey: slot.key }));
    const ids = s.exercises.map((e) => e.exerciseId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of s.exercises) for (const sub of e.substitutes) expect(ids).not.toContain(sub);
  }
});

it("drops an item whose muscle is flagged with pain.skip_muscle", () => {
  const s = buildSession(base({ painFlags: new Set(["chest"]) }));
  expect(s.reasons).toContainEqual({ ruleId: "pain.skip_muscle", params: { muscle: "chest" } });
  expect(s.reasons.map((r) => r.ruleId)).not.toContain("equipment.missing");
  // The flag no longer borrows the "pain.light" card; that one is for a logged pain level.
  expect(s.reasons.some((r) => r.ruleId === "pain.light")).toBe(false);
});

it("still reports pain.light with the pain level when progression holds after pain", () => {
  const last = holdBench(80);
  const painful: LastPerformance = {
    ...last,
    sets: last.sets.map((x, i) => (i === 0 ? { ...x, pain: 4 } : x)),
  };
  const s = buildSession(base({ lastPerformance: new Map([["barbell-bench-press", painful]]) }));
  const bench = s.exercises.find((e) => e.exerciseId === "barbell-bench-press");
  expect(bench?.reasons).toContainEqual({ ruleId: "pain.light", params: { pain: 4 } });
  expect(bench?.sets[0].loadKg).toBe(80);
});

it("PAIN: a deload week keeps the long-standing-pain cut its card promises", () => {
  const last = holdBench(80);
  const chronic: LastPerformance = {
    ...last,
    sets: last.sets.map((x, i) => (i === 0 ? { ...x, pain: 7, painKind: "chronic" } : x)),
  };
  const input = base({ lastPerformance: new Map([["barbell-bench-press", chronic]]) });
  for (const deloadReason of [null, "deload.reactive"] as const) {
    const bench = buildSession({ ...input, deloadReason }).exercises.find(
      (e) => e.exerciseId === "barbell-bench-press",
    )!;
    expect(bench.sets[0].loadKg, String(deloadReason)).toBe(70); // 80 x 0.9 = 72, down to 70
    expect(bench.reasons).toContainEqual({ ruleId: "pain.chronic", params: { pain: 7 } });
  }
  // On the empty bar nothing lighter exists: the plan holds 20 kg a rep lower, deload or not, as
  // the card says.
  const bar: LastPerformance = {
    ...chronic,
    loadKg: 20,
    sets: chronic.sets.map((x) => ({ ...x, loadKg: 20 })),
  };
  for (const deloadReason of [null, "deload.reactive"] as const) {
    const bench = buildSession({
      ...input,
      lastPerformance: new Map([["barbell-bench-press", bar]]),
      deloadReason,
    }).exercises.find((e) => e.exerciseId === "barbell-bench-press")!;
    expect(bench.sets[0], String(deloadReason)).toMatchObject({ loadKg: 20, targetReps: [5, 10] });
    const reason = bench.reasons.find((r) => r.ruleId === "pain.chronic");
    expect(reason).toEqual({ ruleId: "pain.chronic", params: { pain: 7, reps: 5 } });
    const card = explain(reason as NonNullable<typeof reason>);
    expect(card.bodyVi).toContain("giữ tạ và hạ số lần thấp nhất còn 5.");
    expect(card.bodyEn).toContain("lowers the bottom of the range to 5.");
  }
  // A real cut does not say it held.
  expect(explain({ ruleId: "pain.chronic", params: { pain: 7 } }).bodyVi).not.toContain(
    "giữ tạ và",
  );
});

it("eases a return after 30 days off", () => {
  const input = base({ lastPerformance: new Map([["barbell-bench-press", holdBench(80)]]) });
  // Without the break the hold keeps 80 kg, so the 62.5 below comes from the break alone.
  expect(firstLift(buildSession(input)).sets[0].loadKg).toBe(80);

  const s = buildSession({ ...input, breakDays: 30 });
  const bench = firstLift(s);
  expect(bench.exerciseId).toBe("barbell-bench-press");
  expect(bench.sets[0].loadKg).toBe(62.5); // 80 × 0.8 = 64, rounded down to the 2.5 kg step
  const templateSets = TEMPLATES.ul4.slots.find((x) => x.key === "upper_a")!.items[0].sets
    .intermediate;
  expect(bench.sets).toHaveLength(Math.round(templateSets * 0.7));
  expect(s.reasons.map((r) => r.ruleId)).toContain("break.return");
});

it("a break's eased lift files the load it came from, beside the card's numbers", () => {
  const { input } = easyInput();
  const bench = exOf(buildSession({ ...input, breakDays: 18 }), "barbell-bench-press");
  expect(bench.reasons).toContainEqual({
    ruleId: "break.return",
    params: { days: 18, loadFactor: 0.9, from: 80 },
  });
});

// Every set at the top of the range at the asked RIR: on its own it earns the 2.5 kg step.
const topBench = (loadKg: number): LastPerformance => ({
  ...holdBench(loadKg),
  sets: holdBench(loadKg).sets.map((x) => ({ ...x, reps: 10 })),
});
// One lift's own break (liftBreaks): `off` when no session at all was done for 14+ days inside it.
const away = (id: string, days: number, off = true) => new Map([[id, { days, off }]]);

it("holds a lift on its first session back from 7 to 13 days off: no step, nothing eased", () => {
  const lastPerformance = new Map([["barbell-bench-press", topBench(52.5)]]);
  const usual = firstLift(buildSession(base({ lastPerformance })));
  expect(usual.sets[0].loadKg).toBe(55);

  const liftBreaks = away("barbell-bench-press", 13, false);
  const s = buildSession(base({ lastPerformance, liftBreaks }));
  const bench = firstLift(s);
  expect(bench.sets[0]).toEqual({ loadKg: 52.5, targetRir: 2, targetReps: [6, 10] });
  expect(bench.sets).toHaveLength(usual.sets.length);
  expect(bench.reasons).toContainEqual({
    ruleId: "break.return",
    params: { days: 13, held: 52.5 },
  });
  expect(bench.reasons.map((r) => r.ruleId)).not.toContain("progression.double");
  // A hold is no ramp: the session carries no break headline and "Tập nhẹ hơn" still applies.
  expect(s.reasons.map((r) => r.ruleId)).not.toContain("break.return");
  // A lift with no step due says nothing.
  const held = buildSession(
    base({ lastPerformance: new Map([["barbell-bench-press", holdBench(52.5)]]), liftBreaks }),
  );
  expect(firstLift(held).sets[0].loadKg).toBe(52.5);
  expect(firstLift(held).reasons.map((r) => r.ruleId)).not.toContain("break.return");
});

it("holds the rep range too when the step it withholds is a reps-first one", () => {
  // 16 kg dumbbells: +2 kg is over 10 %, so the top of the range would go to 11 first.
  const id = "dumbbell-bench-press";
  const lastPerformance = new Map([[id, topBench(16)]]);
  expect(exOf(buildSession(base({ lastPerformance })), id).sets[0].targetReps).toEqual([6, 11]);
  const e = exOf(buildSession(base({ lastPerformance, liftBreaks: away(id, 9, false) })), id);
  expect(e.sets[0]).toMatchObject({ loadKg: 16, targetReps: [6, 10] });
  expect(e.reasons.map((r) => r.ruleId)).not.toContain("progression.reps_first");
});

it("cuts a break's ramp from the load last lifted, not from the step it had earned", () => {
  const lastPerformance = new Map([["barbell-bench-press", topBench(52.5)]]);
  const s = buildSession(base({ lastPerformance, liftBreaks: away("barbell-bench-press", 30) }));
  const bench = firstLift(s);
  expect(bench.sets[0]).toMatchObject({ loadKg: 40, targetRir: 3 }); // 52.5 × 0.8 = 42, down a step
  expect(bench.reasons).toContainEqual({
    ruleId: "break.return",
    params: { days: 30, loadFactor: 0.8, from: 52.5 },
  });
});

it("eases each lift by its own days off, in a session with no break of its own", () => {
  const row = "barbell-row";
  const lastPerformance = new Map([
    ["barbell-bench-press", holdBench(80)],
    [row, holdBench(60)],
  ]);
  const usual = buildSession(base({ lastPerformance }));
  const s = buildSession(base({ lastPerformance, liftBreaks: away(row, 44) }));
  // The bench, trained this week, is planned as ever.
  expect(firstLift(s)).toEqual(firstLift(usual));
  const e = exOf(s, row);
  expect(e.sets[0]).toMatchObject({ loadKg: 47.5, targetRir: 3 }); // 60 × 0.8 = 48, down a step
  expect(e.sets).toHaveLength(Math.max(1, Math.round(exOf(usual, row).sets.length * 0.7)));
  expect(e.reasons).toContainEqual({
    ruleId: "break.return",
    params: { days: 44, loadFactor: 0.8, from: 60 },
  });
  // The session says why one of its lifts is light.
  expect(s.reasons).toContainEqual({
    ruleId: "break.return",
    params: { days: 44, loadFactor: 0.8 },
  });
  // Already lifted since it came back: its ramp goes on (sets, RIR), the load is not cut again.
  const again = buildSession(
    base({
      lastPerformance: new Map([[row, { ...holdBench(47.5), targetRir: 3, afterBreak: true }]]),
      liftBreaks: away(row, 44),
    }),
  );
  expect(exOf(again, row).sets[0]).toMatchObject({ loadKg: 47.5, targetRir: 3 });
  expect(exOf(again, row).sets).toHaveLength(e.sets.length);
});

it("recalibrates a lift back from 90 days off, the session's other lifts kept", () => {
  const row = "barbell-row";
  const lastPerformance = new Map([
    ["barbell-bench-press", holdBench(80)],
    [row, holdBench(60)],
  ]);
  const s = buildSession(base({ lastPerformance, liftBreaks: away(row, 95) }));
  expect(firstLift(s).sets[0].loadKg).toBe(80);
  expect(exOf(s, row).sets[0].loadKg).toBeNull();
  expect(exOf(s, row).reasons.map((r) => r.ruleId)).toContain("calibration.first_set");
});

it("only lightens a lift that was out of the plan while training went on: sets and history kept", () => {
  const row = "barbell-row";
  const lastPerformance = new Map([[row, holdBench(60)]]);
  const usual = exOf(buildSession(base({ lastPerformance })), row);
  // Rotated or swapped back in after 95 days of training other lifts.
  const s = buildSession(base({ lastPerformance, liftBreaks: away(row, 95, false) }));
  const e = exOf(s, row);
  expect(e.sets[0]).toMatchObject({ loadKg: 47.5, targetRir: 3 });
  expect(e.sets).toHaveLength(usual.sets.length);
  expect(e.reasons).toContainEqual({
    ruleId: "break.return",
    params: { days: 95, loadFactor: 0.8, from: 60 },
  });
  // The lifter took no break: the session carries no break headline.
  expect(s.reasons.map((r) => r.ruleId)).not.toContain("break.return");
});

it("off again before the ramp ended: cut from the load before the first break, never above the last one lifted", () => {
  const id = "barbell-bench-press";
  const eased = (loadKg: number, easedFrom: number): LastPerformance => ({
    ...holdBench(loadKg),
    targetRir: 3,
    easedFrom,
  });
  // 30 days off, one session at 42.5 (eased from 52.5), 14 more days off.
  const once = buildSession(
    base({
      lastPerformance: new Map([[id, eased(42.5, 52.5)]]),
      liftBreaks: away(id, 14),
    }),
  );
  expect(firstLift(once).sets[0].loadKg).toBe(42.5); // 52.5 × 0.9 rounds to 45: over the last 42.5
  expect(firstLift(once).reasons).toContainEqual({
    ruleId: "break.return",
    params: { days: 14, loadFactor: 0.9, from: 52.5 },
  });
  // A lift that comes up every 30 days while training goes on is eased from the same load each
  // time, never lower and lower.
  const rhythm = buildSession(
    base({ lastPerformance: new Map([[id, eased(40, 50)]]), liftBreaks: away(id, 30, false) }),
  );
  expect(firstLift(rhythm).sets[0].loadKg).toBe(40);
  expect(firstLift(rhythm).reasons).toContainEqual({
    ruleId: "break.return",
    params: { days: 30, loadFactor: 0.8, from: 50 },
  });
});

it("does not ease a lift away under 28 days while training went on: held once, never cut", () => {
  // Two sessions a week on a five-day programme: every lift comes up each 15 to 20 days.
  const id = "barbell-bench-press";
  const lastPerformance = new Map([[id, holdBench(52.5)]]);
  const usual = firstLift(buildSession(base({ lastPerformance })));
  const s = buildSession(base({ lastPerformance, liftBreaks: away(id, 17, false) }));
  expect(firstLift(s).sets).toEqual(usual.sets);
  expect(firstLift(s).reasons.map((r) => r.ruleId)).not.toContain("break.return");
  expect(s.reasons.map((r) => r.ruleId)).not.toContain("break.return");
  // With a real break inside those 17 days it is its own ramp.
  const off = firstLift(buildSession(base({ lastPerformance, liftBreaks: away(id, 17) })));
  expect(off.sets[0]).toMatchObject({ loadKg: 45, targetRir: 3 }); // 52.5 × 0.9 = 47.25, down a step
});

it("keeps RIR at 3 or more for a moderate-only lifter", () => {
  // Known loads, so nothing calibrates (calibration already targets RIR 3).
  const declaredLoads = new Map(EXERCISES.map((e) => [e.id, { loadKg: 20, reps: 8 }]));
  const input = base({ declaredLoads, plyoSessionsThisWeek: 2 });
  const rirs = (s: PlannedSession) =>
    s.exercises.flatMap((e) => e.sets.map((x) => x.targetRir)).filter((r) => r !== null);
  expect(Math.min(...rirs(buildSession(input)))).toBeLessThan(3);

  for (const slotKey of ["upper_a", "lower_a"]) {
    const s = buildSession({ ...input, slotKey, moderateOnly: true });
    expect(rirs(s).length).toBeGreaterThan(0);
    expect(rirs(s).every((r) => r >= 3)).toBe(true);
    for (const e of s.exercises)
      for (const r of e.reasons.filter((x) => x.ruleId === "rir.target"))
        expect(r.params?.rir).toBe(e.sets[0].targetRir);
    expect(s.exercises.some((e) => e.reasons.some((r) => r.ruleId === "rir.target"))).toBe(true);
  }
});

it("gives calibrated loads the lifter can move at the session's raised RIR", () => {
  // Declared 60×6 everywhere → e1RM 60 × (1 + 8/30) = 76 for every loaded exercise.
  const e1rm = 60 * (1 + 8 / 30);
  const declaredLoads = new Map(EXERCISES.map((e) => [e.id, { loadKg: 60, reps: 6 }]));
  for (const over of [{ moderateOnly: true }, { breakDays: 20 }] as const) {
    for (const slotKey of ["upper_a", "lower_a"]) {
      const s = buildSession(base({ slotKey, declaredLoads, ...over }));
      const loaded = s.exercises.flatMap((e) => e.sets).filter((x) => x.loadKg !== null);
      expect(loaded.length).toBeGreaterThan(0);
      for (const x of loaded) {
        const needed = x.loadKg! * (1 + (x.targetReps[0] + x.targetRir!) / 30);
        expect(needed).toBeLessThanOrEqual(e1rm + 1e-9);
      }
    }
  }
});

it.each([
  ["novice", "ul4"],
  ["intermediate", "ul4"],
  ["advanced", "ul4"],
  ["novice", "ulppl5"],
  ["intermediate", "ulppl5"],
  ["advanced", "ulppl5"],
] as const)("keeps direct abs and calf work in a 45-minute %s week of %s", (level, t) => {
  let plyo = 0;
  const week = TEMPLATES[t].slots.map((slot) => {
    const s = buildSession(
      base({
        level,
        templateKey: t,
        slotKey: slot.key,
        minutesAvailable: 45,
        plyoSessionsThisWeek: plyo,
      }),
    );
    if (s.exercises.some((e) => e.role === "plyo")) plyo++;
    return s;
  });
  for (const m of ["abs", "calves"] as const) {
    const hit = week.filter((s) => (fractionalSetsFromPlans([s], exerciseById)[m] ?? 0) > 0);
    expect(hit.length, m).toBeGreaterThanOrEqual(2);
  }
  for (const s of week) expect(s.estimatedMinutes).toBeLessThanOrEqual(45);
  // Still under the band at 45 minutes, and the plan says so.
  expect(week.some((s) => s.reasons.some((r) => r.ruleId === "volume.band"))).toBe(true);
});

// Thousands of builds (more since the 2- and 3-day programmes): over the 5 s default, and over
// 60 s on a machine that is also running agents and a game.
it("only builds plans the sync contract accepts, so a session can always start", {
  timeout: 240_000,
}, () => {
  const declaredLoads = new Map(EXERCISES.map((e) => [e.id, { loadKg: 2, reps: 9 }]));
  const histories = [
    new Map(),
    new Map([["barbell-bench-press", holdBench(80)]]),
    new Map([
      [
        "barbell-bench-press",
        {
          ...holdBench(2.5),
          missStreak: 3,
          sets: holdBench(2.5).sets.map((s) => ({ ...s, reps: 3 })),
        },
      ],
    ]),
    new Map([
      [
        "barbell-bench-press",
        { ...holdBench(60), sets: holdBench(60).sets.map((s) => ({ ...s, reps: 10, rir: 3 })) },
      ],
    ]),
    new Map([
      [
        "barbell-bench-press",
        {
          ...holdBench(60),
          calibration: true,
          sets: holdBench(60).sets.map((s) => ({ ...s, rir: null })),
        },
      ],
    ]),
  ];
  const variants: Partial<BuildSessionInput>[] = [
    {},
    { deloadReason: "deload.scheduled" },
    { breakDays: 20 },
    { breakDays: 40 },
    { breakDays: 100 },
    { moderateOnly: true },
    { declaredLoads },
    {
      stallActions: new Map([
        ["upper_a:0", "reduce"],
        ["upper:0", "reduce"],
        ["full_a:0", "reduce"],
      ]),
    },
    {
      stallActions: new Map([
        ["upper_a:0", "swap"],
        ["lower_a:0", "swap"],
        ["full_b:0", "swap"],
      ]),
    },
    { hoursSinceLastSport: 2 },
    { easy: true },
    { easy: true, afterIllness: true },
    { easy: true, moderateOnly: true },
  ];
  let n = 0;
  for (const t of ["fb2", "fb3", "ul4", "ulppl5"] as const)
    for (const slot of TEMPLATES[t].slots)
      for (const level of ["novice", "intermediate", "advanced"] as const)
        for (const minutesAvailable of [25, 45, 60, 90])
          for (const lastPerformance of histories)
            for (const v of variants) {
              const plan = buildSession(
                base({
                  templateKey: t,
                  slotKey: slot.key,
                  level,
                  minutesAvailable,
                  lastPerformance,
                  ...v,
                }),
              );
              expect(
                isPlannedSession(plan),
                `${t}/${slot.key}/${level}/${minutesAvailable}/${JSON.stringify(v)}`,
              ).toBe(true);
              n++;
            }
  expect(n).toBeGreaterThan(1000);
});

it("still builds a session from dumbbells, a bench and bodyweight only", () => {
  const s = buildSession(base({ equipment: new Set(["dumbbells", "bench", "bodyweight"]) }));
  expect(s.exercises.length).toBeGreaterThanOrEqual(4);
  for (const e of s.exercises)
    expect(
      exerciseById(e.exerciseId)!.equipment.every((q) =>
        ["dumbbells", "bench", "bodyweight"].includes(q),
      ),
    ).toBe(true);
});

it("swaps a stalled item to its top substitute and recalibrates it", () => {
  const s = buildSession(base({ stallActions: new Map([["upper_a:0", "swap"]]) }));
  const first = firstLift(s);
  expect(first.itemKey).toBe("upper_a:0");
  expect(first.exerciseId).not.toBe("barbell-bench-press");
  expect(first.reasons).toContainEqual({ ruleId: "stall.detected", params: { step: "swap" } });
  expect(first.reasons.map((r) => r.ruleId)).toContain("calibration.first_set");
  expect(first.sets.every((x) => x.loadKg === null && x.targetRir === 3)).toBe(true);
});

it.each([
  ["ul4", "upper_a", "upper_a:3"],
  ["ulppl5", "upper", "upper:3"],
] as const)(
  "CODE-4: a %s/%s swap takes the stalled lift out of the session and leaves the secondary press alone",
  (templateKey, slotKey, secondary) => {
    const s = buildSession(
      base({
        templateKey,
        slotKey,
        minutesAvailable: 60,
        stallActions: new Map([[`${slotKey}:0`, "swap"]]),
        lastExerciseForItem: new Map([
          [`${slotKey}:0`, "barbell-bench-press"],
          [secondary, "dumbbell-bench-press"],
        ]),
        lastPerformance: new Map([["barbell-bench-press", holdBench(52.5)]]),
      }),
    );
    const ids = new Map(s.exercises.map((e) => [e.itemKey, e.exerciseId]));
    expect([...ids.values()]).not.toContain("barbell-bench-press");
    expect(ids.get(secondary)).toBe("dumbbell-bench-press");
    expect(ids.get(`${slotKey}:0`)).not.toBe("dumbbell-bench-press");
  },
);

it("cuts a stalled lift by 10% once, but not in a deload week", () => {
  const input = base({
    lastPerformance: new Map([["barbell-bench-press", holdBench(100)]]),
    stallActions: new Map([["upper_a:0", "reduce"]]),
  });
  const reduced = firstLift(buildSession(input));
  expect(reduced.sets[0].loadKg).toBe(90);
  expect(reduced.reasons).toContainEqual({ ruleId: "stall.detected", params: { step: "reduce" } });

  const normal = buildSession({ ...input, stallActions: new Map() });
  const deload = buildSession({ ...input, deloadReason: "deload.scheduled" });
  const bench = firstLift(deload);
  expect(bench.sets[0].loadKg).toBe(100);
  expect(bench.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
  expect(bench.sets.every((x) => x.targetRir === 4)).toBe(true); // RIR 2 + 2
  expect(deload.deload).toBe(true);
  expect(deload.reasons.map((r) => r.ruleId)).toContain("deload.scheduled");
  expect(deload.estimatedMinutes).toBeLessThan(normal.estimatedMinutes);
});

const perfOf = (exerciseId: string, loadKg: number): LastPerformance => ({
  ...holdBench(loadKg),
  sets: holdBench(loadKg).sets.map((x) => ({ ...x, exerciseId })),
});

/** upper_a with a load on the main lift, one secondary and one accessory, never time-boxed. */
const easyInput = () => {
  const plain = buildSession(base({ minutesAvailable: 240 }));
  const row = plain.exercises.find((e) => e.role === "secondary")!.exerciseId;
  const side = plain.exercises.find((e) => e.role === "accessory")!.exerciseId;
  const input = base({
    minutesAvailable: 240,
    lastPerformance: new Map([
      ["barbell-bench-press", holdBench(80)],
      [row, perfOf(row, 60)],
      [side, perfOf(side, 10)],
    ]),
  });
  return { input, row, side };
};
const exOf = (s: PlannedSession, id: string) => s.exercises.find((e) => e.exerciseId === id)!;

it("READINESS: an easy session lifts 90 %, stops 1 rep earlier and has one set fewer from 3", () => {
  const { input, row, side } = easyInput();
  const normal = buildSession(input);
  const easy = buildSession({ ...input, easy: true });
  expect(normal.reasons.map((r) => r.ruleId)).not.toContain("time.boxed");
  expect(easy.exercises.map((e) => e.exerciseId)).toEqual(
    normal.exercises.map((e) => e.exerciseId),
  );

  expect(exOf(normal, "barbell-bench-press").sets[0].loadKg).toBe(80);
  const bench = exOf(easy, "barbell-bench-press");
  expect(bench.sets[0].loadKg).toBe(70); // 80 x 0.9 = 72, down to the 2.5 kg step
  // The load it eased from, so the next session goes straight back to it.
  expect(bench.reasons).toContainEqual({ ruleId: "readiness.easy", params: { from: 80 } });
  const rowInc = exerciseById(row)!.incrementKg;
  expect(exOf(easy, row).sets[0].loadKg).toBe(roundToIncrement(60 * 0.9, rowInc, "down"));
  // Accessories keep their load: a 10 % cut on a small weight is a whole step or more.
  expect(exOf(easy, side).sets[0].loadKg).toBe(exOf(normal, side).sets[0].loadKg);

  for (const e of normal.exercises) {
    const n = e.sets.length;
    const eased = exOf(easy, e.exerciseId);
    expect(eased.sets, e.exerciseId).toHaveLength(n >= 3 ? n - 1 : n);
    for (const [i, s] of eased.sets.entries())
      expect(s.targetRir, e.exerciseId).toBe(
        e.sets[i].targetRir === null ? null : (e.sets[i].targetRir as number) + 1,
      );
  }
  expect(easy.reasons).toContainEqual({ ruleId: "readiness.easy" });
  expect(normal.reasons.map((r) => r.ruleId)).not.toContain("readiness.easy");
  expect(easy.estimatedMinutes).toBeLessThan(normal.estimatedMinutes);
});

it("READINESS: under a time limit easy keeps the same exercises with fewer sets, never more", () => {
  const { input } = easyInput();
  for (const t of ["ul4", "ulppl5"] as const)
    for (const slot of TEMPLATES[t].slots)
      for (const minutesAvailable of [25, 45, 60]) {
        const over = { templateKey: t, slotKey: slot.key, minutesAvailable };
        const normal = buildSession({ ...input, ...over });
        const easy = buildSession({ ...input, ...over, easy: true });
        const at = `${t}/${slot.key}/${minutesAvailable}`;
        expect(
          easy.exercises.map((e) => e.exerciseId),
          at,
        ).toEqual(normal.exercises.map((e) => e.exerciseId));
        for (const e of easy.exercises)
          expect(e.sets.length, at).toBeLessThanOrEqual(exOf(normal, e.exerciseId).sets.length);
        const total = (s: PlannedSession) => s.exercises.reduce((n, e) => n + e.sets.length, 0);
        expect(total(easy), at).toBeLessThan(total(normal));
        expect(easy.estimatedMinutes, at).toBeLessThanOrEqual(normal.estimatedMinutes);
      }
});

it("READINESS: easy adds nothing to a deload week or a break ramp, which already ease more", () => {
  const { input } = easyInput();
  for (const over of [
    { deloadReason: "deload.scheduled" },
    { deloadReason: "deload.reactive" },
    { breakDays: 20 },
    { breakDays: 40 },
  ] as const)
    expect(buildSession({ ...input, ...over, easy: true }), JSON.stringify(over)).toEqual(
      buildSession({ ...input, ...over }),
    );
});

it("DELOAD: stacked eases never plan a set the volume count throws away as junk", () => {
  const { input } = easyInput();
  for (const over of [
    { afterIllness: true },
    { breakDays: 20 },
    { breakDays: 40 },
    { lastPerformance: new Map() }, // every lift a calibration set (RIR 3 + the deload's 2)
  ] as const) {
    const s = buildSession({ ...input, ...over, deloadReason: "deload.scheduled" });
    const logs = s.exercises.flatMap((e) =>
      e.sets.flatMap((set, setIndex) =>
        set.targetRir === null
          ? []
          : [
              {
                id: `${e.exerciseId}:${setIndex}`,
                sessionId: "s",
                exerciseId: e.exerciseId,
                setIndex,
                loadKg: set.loadKg,
                reps: set.targetReps[0],
                rir: set.targetRir,
                pain: null,
                isWarmup: false,
                completedAt: "2026-11-02T18:00:00.000Z",
              },
            ],
      ),
    );
    expect(logs.length, JSON.stringify(over)).toBeGreaterThan(0);
    for (const l of logs) expect(l.rir, l.exerciseId).toBeLessThan(JUNK_SET_RIR);
    const counted = fractionalSetsFromLogs(logs, exerciseById);
    expect(Object.keys(counted).length, JSON.stringify(over)).toBeGreaterThan(0);
  }
});

it("READINESS: after a sick day easy only takes a set off, never a second 10 % cut", () => {
  const { input } = easyInput();
  const ill = buildSession({ ...input, afterIllness: true });
  const both = buildSession({ ...input, afterIllness: true, easy: true });
  for (const e of ill.exercises) {
    const eased = exOf(both, e.exerciseId);
    expect(eased.sets[0].loadKg, e.exerciseId).toBe(e.sets[0].loadKg);
    expect(eased.sets[0].targetRir, e.exerciseId).toBe(e.sets[0].targetRir);
    expect(eased.sets, e.exerciseId).toHaveLength(
      e.sets.length >= 3 ? e.sets.length - 1 : e.sets.length,
    );
  }
  expect(exOf(both, "barbell-bench-press").sets[0].loadKg).toBe(70);
  expect(both.reasons).toContainEqual({ ruleId: "illness.return" });
  expect(both.reasons).toContainEqual({ ruleId: "readiness.easy" });
});

it("tags time-boxed sessions and the muscles that lost volume", () => {
  const ids = buildSession(base({ minutesAvailable: 45 })).reasons.map((r) => r.ruleId);
  expect(ids).toContain("time.boxed");
  expect(ids).toContain("volume.band");
  expect(buildSession(base()).reasons.map((r) => r.ruleId)).not.toContain("time.boxed");
});

it("keeps a flat main lift on a cut and says why", () => {
  const bench = buildSession(
    base({
      goal: "lose",
      lastPerformance: new Map([["barbell-bench-press", holdBench(100)]]),
      stallActions: new Map([["upper_a:0", "keep"]]),
    }),
  ).exercises.find((e) => e.role !== "plyo") as PlannedExercise;
  expect(bench.exerciseId).toBe("barbell-bench-press");
  expect(bench.sets[0].loadKg).toBe(100);
  expect(bench.reasons).toContainEqual({ ruleId: "progress.cut_expectation" });
  expect(bench.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
});

/** A whole week of `templateKey` from its first slot, plyo counted across the week. */
const weekOf = (over: Partial<BuildSessionInput>) => {
  const t = over.templateKey ?? "ul4";
  const slots = TEMPLATES[t].slots.map((s) => s.key);
  return projectWeek(base({ ...over, slotKey: slots[0] }), slots);
};
const liftingSets = (week: PlannedSession[]) =>
  week
    .flatMap((s) => s.exercises)
    .filter((e) => e.role !== "plyo")
    .reduce((n, e) => n + e.sets.length, 0);
/** The same exercises and plyo items as the normal week, never one the time box dropped. */
const expectNoNewItems = (normal: PlannedSession[], eased: PlannedSession[], at: string) => {
  for (const [i, s] of eased.entries())
    for (const e of s.exercises) {
      const same = normal[i].exercises.find(
        (x) => x.itemKey === e.itemKey && x.exerciseId === e.exerciseId,
      );
      expect(same, `${at} ${e.itemKey} ${e.exerciseId}`).toBeDefined();
      expect(e.sets.length, `${at} ${e.itemKey}`).toBeLessThanOrEqual(same?.sets.length ?? 0);
    }
};

it.each([
  ["ul4", 45],
  ["ul4", 60],
  ["ul4", 75],
  ["ulppl5", 45],
  ["ulppl5", 60],
  ["ulppl5", 75],
] as const)(
  "DELOAD: a deload week of %s at %i minutes is the normal week with fewer sets, no new items",
  (templateKey, minutesAvailable) => {
    for (const level of ["novice", "intermediate"] as const) {
      const at = `${templateKey}/${minutesAvailable}/${level}`;
      const normal = weekOf({ templateKey, level, minutesAvailable });
      const deload = weekOf({
        templateKey,
        level,
        minutesAvailable,
        deloadReason: "deload.scheduled",
      });
      // Spec §8.2: 30–50 % fewer sets; at 45 minutes the old order kept 94 %.
      expect(liftingSets(deload) / liftingSets(normal), at).toBeLessThanOrEqual(0.65);
      const was = fractionalSetsFromPlans(normal, exerciseById);
      for (const [muscle, n] of Object.entries(fractionalSetsFromPlans(deload, exerciseById)))
        expect(n, `${at} ${muscle}`).toBeLessThanOrEqual(was[muscle as keyof typeof was] ?? 0);
      expectNoNewItems(normal, deload, at);
    }
  },
);

it.each([
  ["ul4", 45],
  ["ul4", 60],
  ["ulppl5", 45],
  ["ulppl5", 60],
] as const)(
  "RAMP: the week back after 30 days off at %s/%i minutes cuts sets from the time-boxed week",
  (templateKey, minutesAvailable) => {
    for (const level of ["novice", "intermediate"] as const) {
      const at = `${templateKey}/${minutesAvailable}/${level}`;
      const normal = weekOf({ templateKey, level, minutesAvailable });
      const back = weekOf({ templateKey, level, minutesAvailable, breakDays: 30 });
      // 70 % of the sets (28+ days off); cut before the time box, ul4 novice at 45 kept 96 %.
      expect(liftingSets(back) / liftingSets(normal), at).toBeLessThanOrEqual(0.7);
      expectNoNewItems(normal, back, at);
    }
  },
);

it("BAR: eases and cuts never take a 20 kg barbell lift under the empty bar", () => {
  const input = base({
    level: "novice",
    goal: "lose",
    minutesAvailable: 60,
    lastPerformance: new Map([["barbell-bench-press", holdBench(20)]]),
    lastExerciseForItem: new Map([["upper_a:0", "barbell-bench-press"]]),
  });
  const benchLoad = (over: Partial<BuildSessionInput>) =>
    buildSession({ ...input, ...over }).exercises.find(
      (e) => e.exerciseId === "barbell-bench-press",
    )?.sets[0].loadKg;
  // 20 x 0.9 used to round down to 17.5 kg, and 20 x 0.8 to 15 kg.
  for (const over of [
    { afterIllness: true },
    { easy: true },
    { breakDays: 20 },
    { breakDays: 30 },
    { stallActions: new Map([["upper_a:0", "reduce" as const]]) },
  ])
    expect(benchLoad(over), JSON.stringify(over)).toBe(20);
  // A bench at 35 kg on an easy day: 31.5 rounds down to 30 (-14.3 %), within 1.5 x the 10 % (the
  // spec's example says 32.5: see CUT_OVERSHOOT).
  const at35 = { lastPerformance: new Map([["barbell-bench-press", holdBench(35)]]) };
  expect(benchLoad(at35)).toBe(35);
  expect(benchLoad({ ...at35, easy: true })).toBe(30);
});

it("EQUIPMENT: a gym without leg extension, leg curl or pulldown fills those items with the closest lift", () => {
  const equipment = new Set(["dumbbells", "bench", "bodyweight"]);
  for (const level of ["novice", "intermediate"] as const) {
    const week = weekOf({ level, minutesAvailable: 60, equipment });
    const v = fractionalSetsFromPlans(week, exerciseById);
    // It was 6 each: quads, hamstrings and lats lost their machine items every week.
    for (const m of ["quads", "hamstrings", "lats"] as const)
      expect(v[m], `${level} ${m}`).toBeGreaterThanOrEqual(9);
    const items = new Map(week.flatMap((s) => s.exercises.map((e) => [e.itemKey, e] as const)));
    for (const key of [
      "upper_a:2",
      "lower_a:2",
      "lower_a:3",
      "upper_b:3",
      "lower_b:2",
      "lower_b:3",
    ])
      expect(items.get(key)?.sets.length, key).toBeGreaterThanOrEqual(2);
    expect(week.flatMap((s) => s.reasons.map((r) => r.ruleId))).not.toContain("equipment.missing");
    for (const e of items.values())
      expect(exerciseById(e.exerciseId)?.equipment.every((q) => equipment.has(q))).toBe(true);
    // A stand-in is never a lift the session already has.
    for (const s of week) {
      const ids = s.exercises.map((e) => e.exerciseId);
      expect(new Set(ids).size, `${level} ${s.slotKey}`).toBe(ids.length);
    }
    // The quads item keeps its role and sets, on the substitute's own rep range.
    const quads = items.get("lower_a:2");
    expect(quads?.role).toBe("accessory");
    expect(exerciseById(quads?.exerciseId ?? "")?.primary).toContain("quads");
    expect(quads?.sets[0].targetReps).toEqual(exerciseById(quads?.exerciseId ?? "")?.repRange);
    // The pullover that stands in for the pulldown trains lats but not its helpers: they say so.
    const upper = week[0];
    expect(upper.reasons).toContainEqual({
      ruleId: "volume.band",
      params: { muscle: "upper_back" },
    });
    expect(upper.reasons).not.toContainEqual({ ruleId: "volume.band", params: { muscle: "lats" } });
  }
});

it("EQUIPMENT: an item with no lift left at all is still skipped, and its muscles say so", () => {
  // Dumbbells only: no chest lift fits (every press and fly needs a bench or a machine).
  const s = buildSession(base({ equipment: new Set(["dumbbells"]) }));
  expect(s.exercises.some((e) => e.itemKey === "upper_a:0")).toBe(false);
  expect(s.reasons).toContainEqual({ ruleId: "equipment.missing" });
  expect(s.reasons).toContainEqual({ ruleId: "volume.band", params: { muscle: "chest" } });
});

it("EQUIPMENT: a full gym gets the same week as before the machine stand-ins", () => {
  // Pinned from the engine before the stand-ins, which all 1,848 full-gym weeks checked against it
  // matched (3 levels, 25–120 min, each pain flag, declared loads, moderate-only): each item's lift
  // by slot and index, plyo by index.
  const LIFTS: Record<string, string[]> = {
    upper_a: [
      "barbell-bench-press",
      "barbell-row",
      "lat-pulldown",
      "dumbbell-bench-press",
      "overhead-press",
      "dumbbell-lateral-raise",
      "reverse-pec-deck",
      "cable-triceps-pushdown",
    ],
    upper_b: [
      "barbell-row",
      "barbell-bench-press",
      "overhead-press",
      "lat-pulldown",
      "pec-deck",
      "dumbbell-lateral-raise",
      "reverse-pec-deck",
      "dumbbell-curl",
    ],
    upper: [
      "barbell-bench-press",
      "barbell-row",
      "lat-pulldown",
      "dumbbell-bench-press",
      "overhead-press",
      "dumbbell-lateral-raise",
      "dumbbell-curl",
    ],
    push: [
      "overhead-press",
      "barbell-bench-press",
      "pec-deck",
      "dumbbell-lateral-raise",
      "cable-triceps-pushdown",
    ],
    pull: ["lat-pulldown", "barbell-row", "reverse-pec-deck", "dumbbell-curl"],
    plyo: ["box-jump", "broad-jump"],
    // Spec §4.4: a novice jumps skill 1 only.
    noviceplyo: ["squat-jump", "pogo-hops"],
  };
  const lower = (first: string, second: string) => [
    first,
    second,
    "leg-extension",
    "seated-leg-curl",
    "standing-calf-raise",
    "cable-crunch",
  ];
  LIFTS.lower_a = LIFTS.lower = lower("barbell-back-squat", "romanian-deadlift");
  LIFTS.lower_b = LIFTS.legs = lower("romanian-deadlift", "bulgarian-split-squat");
  // Sets per exercise of each session, in order. Spec §4.4 re-pinned the plyo block at 60 (2x3 or
  // 2x2 at 20 s work and 60 s rest, once 1x2) and the 2 sets the cheaper block hands back to an
  // advanced lower day's calf raise. Audit W2 moved the time-boxed rows (45, advanced 60): the box
  // now takes sets where the week has the most to spare (an overhead press or a pulldown out whole
  // before a lateral raise loses sets), so fewer items remain and the lateral raises keep theirs.
  // A later slot then sees the earlier ones as really cut: upper_b keeps the reverse pec deck
  // upper_a dropped, a leg day the curl set the other one dropped.
  const SETS: Record<string, string> = {
    "ul4/novice/45": "upper_a 33241 | lower_a 322222 | upper_b 33341 | lower_b 322222",
    "ul4/novice/60": "upper_a 3332242 | lower_a 22333333 | upper_b 3323242 | lower_b 22333333",
    "ul4/novice/90": "upper_a 33322422 | lower_a 33333333 | upper_b 33232422 | lower_b 33333333",
    "ul4/advanced/45": "upper_a 4424 | lower_a 422222 | upper_b 4325 | lower_b 422222",
    "ul4/advanced/60": "upper_a 442225 | lower_a 2433243 | upper_b 442253 | lower_b 2432343",
    "ul4/advanced/90": "upper_a 44332532 | lower_a 33433343 | upper_b 44332532 | lower_b 33433343",
    "ulppl5/novice/45": "upper 33223 | lower 322222 | push 33242 | pull 3443 | legs 322222",
    "ulppl5/novice/60": "upper 3322242 | lower 33332233 | push 33243 | pull 3443 | legs 22333333",
    "ulppl5/novice/90": "upper 3322242 | lower 33332233 | push 33243 | pull 3443 | legs 33333333",
    "ulppl5/advanced/45": "upper 4424 | lower 422222 | push 4415 | pull 4442 | legs 422222",
    "ulppl5/advanced/60": "upper 443224 | lower 2433243 | push 44353 | pull 4443 | legs 2432343",
    "ulppl5/advanced/90": "upper 4433343 | lower 33433343 | push 44353 | pull 4443 | legs 33433343",
  };
  for (const templateKey of ["ul4", "ulppl5"] as const)
    for (const level of ["novice", "intermediate", "advanced"] as const)
      for (const minutesAvailable of [45, 60, 90]) {
        const at = `${templateKey}/${level}/${minutesAvailable}`;
        // The core fill (spec §4.4) comes on top of these and has its own tests: every lift and
        // set of the template is pinned here with it on.
        const week = weekOf({ templateKey, level, minutesAvailable }).map((s) => ({
          ...s,
          exercises: s.exercises.filter((e) => !e.itemKey.includes(":fill:") && !isUpperPlyo(e)),
        }));
        expect(week.flatMap((s) => s.reasons.map((r) => r.ruleId))).not.toContain(
          "equipment.missing",
        );
        for (const s of week)
          for (const e of s.exercises) {
            const [, plyoOrIndex, i] = e.itemKey.split(":");
            const lift =
              plyoOrIndex === "plyo"
                ? LIFTS[level === "novice" ? "noviceplyo" : "plyo"][Number(i)]
                : LIFTS[s.slotKey][Number(plyoOrIndex)];
            expect(e.exerciseId, `${at} ${e.itemKey}`).toBe(lift);
          }
        // Novices and intermediates share one dose.
        const sets = SETS[at.replace("intermediate", "novice")];
        expect(
          week
            .map((s) => `${s.slotKey} ${s.exercises.map((e) => e.sets.length).join("")}`)
            .join(" | "),
          at,
        ).toBe(sets);
      }
});

it("EQUIPMENT: a stand-in never takes the lift a later item picks for itself", () => {
  // A hotel week with dumbbells only: pull:0's pulldown has no stand-in once pull:1 has its row,
  // instead of taking the row and leaving pull:1 a shrug (lats 7 → 6 a week).
  const equipment = new Set(["dumbbells", "bodyweight"]);
  for (const [minutesAvailable, lats] of [
    [45, 6],
    [60, 7],
    [75, 7],
  ] as const) {
    const week = weekOf({ templateKey: "ulppl5", minutesAvailable, equipment });
    const pull = week.find((s) => s.slotKey === "pull") as PlannedSession;
    const ids = new Map(pull.exercises.map((e) => [e.itemKey, e.exerciseId]));
    expect(ids.get("pull:1"), String(minutesAvailable)).toBe("bent-over-dumbbell-row");
    expect([...ids.values()]).not.toContain("dumbbell-shrug");
    expect(pull.reasons).toContainEqual({ ruleId: "equipment.missing" });
    expect(fractionalSetsFromPlans(week, exerciseById).lats).toBeGreaterThanOrEqual(lats);
  }
});

it("STALL: a reduce the dumbbell step cannot make keeps the load, and its card says so", () => {
  const dumbbellBench = perfOf("dumbbell-bench-press", 8);
  const s = buildSession(
    base({
      lastExerciseForItem: new Map([["upper_a:0", "dumbbell-bench-press"]]),
      lastPerformance: new Map([["dumbbell-bench-press", dumbbellBench]]),
      stallActions: new Map([["upper_a:0", "reduce"]]),
    }),
  );
  const main = exOf(s, "dumbbell-bench-press");
  expect(main.itemKey).toBe("upper_a:0");
  expect(main.sets[0].loadKg).toBe(8); // 7.2 kg: 6 kg would take off 25 %
  const reason = main.reasons.find((r) => r.ruleId === "stall.detected");
  // The step stays "reduce", so the next stall moves on to a swap.
  expect(reason).toEqual({ ruleId: "stall.detected", params: { step: "reduce", held: 8 } });
  const card = explain(reason as NonNullable<typeof reason>);
  expect(card.bodyVi).toContain(
    "Lần này bước tạ của bài quá lớn để giảm nhẹ như vậy, nên Forge giữ 8 kg.",
  );
  expect(card.bodyEn).toContain(
    "This time the lift's weight steps are too big for that small a drop, so Forge keeps it at 8 kg.",
  );
  // A real 10 % cut does not carry that sentence.
  expect(explain({ ruleId: "stall.detected", params: { step: "reduce" } }).bodyVi).not.toContain(
    "Forge giữ",
  );
});

it("W1: a stall reduce takes 10 % off, 5 % for an advanced lifter", () => {
  const reduced = (level: Level) =>
    exOf(
      buildSession(
        base({
          level,
          lastPerformance: new Map([["barbell-bench-press", perfOf("barbell-bench-press", 100)]]),
          stallActions: new Map([["upper_a:0", "reduce"]]),
        }),
      ),
      "barbell-bench-press",
    ).sets[0].loadKg;
  expect(reduced("novice")).toBe(90);
  expect(reduced("intermediate")).toBe(90);
  expect(reduced("advanced")).toBe(95);
});

it("DECREASE: a lat pulldown short of its reps at 30 kg holds 30 kg, and its card says so", () => {
  const missed: LastPerformance = {
    ...perfOf("lat-pulldown", 30),
    sets: perfOf("lat-pulldown", 30).sets.map((x) => ({ ...x, reps: 5 })),
    missStreak: 2,
  };
  const pulldown = exOf(
    buildSession(base({ lastPerformance: new Map([["lat-pulldown", missed]]) })),
    "lat-pulldown",
  );
  // 30 x 0.95 = 28.5: the 5 kg stack would take off 17 %, so the load holds and the bottom drops.
  expect(pulldown.sets[0]).toMatchObject({ loadKg: 30, targetReps: [5, 10] });
  const reason = pulldown.reasons.find((r) => r.ruleId === "progression.decrease");
  expect(reason).toEqual({ ruleId: "progression.decrease", params: { from: 30, reps: 5 } });
  const card = explain(reason as NonNullable<typeof reason>);
  expect(card.bodyVi).toContain("Buổi này giữ 30 kg, số lần thấp nhất còn 5.");
  expect(card.bodyVi).not.toMatch(/xuống|\{/u);
  expect(card.bodyEn).toContain("This session stays at 30 kg, with the bottom of the range at 5.");
  // A real cut still reads as one, without the hold sentence.
  const cut = explain({ ruleId: "progression.decrease", params: { from: 80, to: 75 } });
  expect(cut.bodyVi).toContain("Mức tạ giảm từ 80 kg xuống 75 kg.");
  expect(cut.bodyVi).not.toContain("Buổi này giữ");
  // volume.band no longer blames the time box alone: a missing machine loses sets too.
  expect(explain({ ruleId: "volume.band", params: { muscle: "lats" } }).bodyVi).toContain(
    "thiếu dụng cụ",
  );
});

it("BW-UNDER-RANGE: push-ups short of 8 twice plan a lower bottom at the usual RIR, and an easier swap", () => {
  const equipment = new Set(["dumbbells", "bodyweight"]);
  const short = (exerciseId: string, reps: number[], missStreak: number): LastPerformance => ({
    ...holdBench(0),
    loadKg: null,
    repRange: [8, 20],
    // The API reads a bodyweight plan, which carries no load, as a calibration session.
    calibration: true,
    missStreak,
    sets: reps.map((r, i) => ({
      ...holdBench(0).sets[i],
      exerciseId,
      loadKg: null,
      reps: r,
      rir: 1,
    })),
  });
  const fresh = buildSession(base({ level: "novice", equipment }));
  // A first session: the lift's own range, no calibration card, and the easier variant offered.
  const first = exOf(fresh, "push-up");
  expect(first.sets[0]).toEqual({ targetReps: [8, 20], targetRir: 2, loadKg: null });
  expect(first.reasons.map((r) => r.ruleId)).toEqual(["rir.target"]);
  expect(first.substitutes).toContain("incline-push-up");

  const s = buildSession(
    base({
      level: "novice",
      equipment,
      lastPerformance: new Map([["push-up", short("push-up", [5, 4, 4], 2)]]),
    }),
  );
  const pushUp = exOf(s, "push-up");
  expect(pushUp.sets[0]).toEqual({ targetReps: [7, 20], targetRir: 2, loadKg: null });
  const reason = pushUp.reasons.find((r) => r.ruleId === "progression.decrease");
  expect(reason).toEqual({ ruleId: "progression.decrease", params: { bottom: 7 } });
  const card = explain(reason as NonNullable<typeof reason>);
  expect(card.bodyVi).toContain("số lần thấp nhất còn 7; nếu vẫn quá khó, bấm nút Đổi bài");
  expect(card.bodyVi).not.toMatch(/ kg|\{/u);
  expect(card.bodyEn).toContain("the bottom of the range is now 7");
  expect(card.bodyEn).not.toMatch(/ kg|adds weight|\{/u);

  // A deload keeps last time's range rather than moving it.
  const deload = exOf(
    buildSession(
      base({
        level: "novice",
        equipment,
        deloadReason: "deload.scheduled",
        lastPerformance: new Map([
          ["push-up", { ...short("push-up", [6, 6, 6], 0), repRange: [6, 20] }],
        ]),
      }),
    ),
    "push-up",
  );
  expect(deload.sets[0].targetReps).toEqual([6, 20]);
});

it("CORE FILL: takes only spare minutes, loses no lifting set, never a flexion lift (spec §4.4)", () => {
  const isFill = (e: { itemKey: string }) => e.itemKey.includes(":fill:");
  const abs = (week: PlannedSession[]) => fractionalSetsFromPlans(week, exerciseById).abs ?? 0;
  for (const templateKey of ["ul4", "ulppl5"] as const)
    for (const level of ["novice", "intermediate", "advanced"] as const)
      for (const minutesAvailable of [25, 45, 60, 75, 90]) {
        const at = `${templateKey}/${level}/${minutesAvailable}`;
        const week = weekOf({ templateKey, level, minutesAvailable });
        const without = weekOf({ templateKey, level, minutesAvailable, noFill: true });
        week.forEach((s, i) => {
          const w = without[i] as PlannedSession;
          expect(
            s.exercises.filter((e) => !isFill(e) && !isUpperPlyo(e)),
            `${at} ${s.slotKey}`,
          ).toEqual(w.exercises);
          expect(s.reasons, `${at} ${s.slotKey}`).toEqual(w.reasons);
          expect(s.estimatedMinutes, `${at} ${s.slotKey}`).toBeLessThanOrEqual(minutesAvailable);
          const fill = s.exercises.filter(isFill);
          const upperDay = s.slotKey.startsWith("upper");
          if (fill.length === 0) return;
          expect(fill.map((e) => e.itemKey)).toEqual([`${s.slotKey}:fill:0`]);
          expect(s.exercises.at(-1)).toBe(fill[0]); // last in the session
          expect(TEMPLATES[templateKey].slots[i]?.lowerBody).toBe(false);
          if (upperDay) expect(minutesAvailable, at).toBeGreaterThanOrEqual(75);
          const ex = exerciseById(fill[0]?.exerciseId ?? "");
          expect(ex?.pattern).toBe("core");
          expect(["spinal_flexion", "hip_flexion"]).not.toContain(ex?.coreType);
          expect(fill[0]?.sets.length).toBeGreaterThanOrEqual(1);
          expect(fill[0]?.sets.length).toBeLessThanOrEqual(3);
        });
        // 45 minutes stays at today's 4 abs sets; from 60 the fill adds to the lower-body days'.
        if (minutesAvailable === 45) expect(abs(week), at).toBe(4);
        if (minutesAvailable >= 60) expect(abs(week), at).toBeGreaterThanOrEqual(abs(without));
      }
  // A short session the lifter asked for and the neutral week get none.
  const short = buildSession(base({ templateKey: "ulppl5", slotKey: "pull", shortSession: true }));
  expect(short.exercises.some(isFill)).toBe(false);
});

it("SWAP: a plyo or core lift lists every valid swap, not 3 (spec §4.2)", () => {
  const s = buildSession(base({ templateKey: "ulppl5", slotKey: "lower", minutesAvailable: 90 }));
  const ids = new Set(s.exercises.map((e) => e.exerciseId));
  for (const pattern of ["core", "plyometric"] as const) {
    const items = s.exercises.filter((e) => exerciseById(e.exerciseId)?.pattern === pattern);
    expect(items.length, pattern).toBeGreaterThan(0);
    const level = pattern === "plyometric" ? 2 : 3; // intermediate jumps to skill 2
    // A lower-body block swaps among lower-body drills only (spec §4.10).
    const valid = EXERCISES.filter(
      (e) =>
        e.pattern === pattern &&
        !ids.has(e.id) &&
        e.skill <= level &&
        (pattern === "core" || isLowerPlyo(e)),
    ).map((e) => e.id);
    expect(valid.length, pattern).toBeGreaterThan(3);
    for (const e of items) expect([...e.substitutes].sort(), e.exerciseId).toEqual(valid.sort());
  }
  // Other lifts keep 3.
  for (const e of s.exercises.filter((x) => x.role === "main"))
    expect(e.substitutes.length).toBe(3);
});

it("keeps the lower block to lower-body drills, ordered by blockRole (spec §4.6, §4.10)", () => {
  const lower = EXERCISES.filter((e) => e.pattern === "plyometric");
  // Every plyometric names its place; the upper-body drills never reach the lower block.
  for (const e of lower) expect(e.blockRole, e.id).toBeDefined();
  for (const level of ["novice", "intermediate", "advanced"] as const)
    for (const slotKey of ["lower", "legs"]) {
      const s = buildSession(base({ templateKey: "ulppl5", slotKey, level, minutesAvailable: 90 }));
      const plyo = s.exercises.filter((e) => e.role === "plyo");
      expect(plyo.length, `${level} ${slotKey}`).toBe(2);
      for (const e of plyo) {
        expect(isLowerPlyo(exerciseById(e.exerciseId)), e.exerciseId).toBe(true);
        for (const id of e.substitutes) expect(isLowerPlyo(exerciseById(id)), id).toBe(true);
      }
      // Two real jumps from skill 2 up; skill 1 has squat-jump and a prep drill.
      const jumps = plyo.filter((e) => isRealJump(exerciseById(e.exerciseId)));
      expect(jumps.length, `${level} ${slotKey}`).toBe(level === "novice" ? 1 : 2);
    }
});

it("plans a hold or a carry in seconds, with no RIR, and offers them as swaps (spec §4.7)", () => {
  const seconds = new Set(EXERCISES.filter((e) => e.measure === "seconds").map((e) => e.id));
  expect([...seconds].sort()).toEqual(
    [
      "copenhagen-plank",
      "farmer-carry",
      "front-plank",
      "hollow-hold",
      "mountain-climber",
      "rkc-plank",
      "side-plank",
      "suitcase-carry",
    ].sort(),
  );
  // Never an abs focus lift: with no RIR logged, the follow-up could never judge its effort.
  for (const id of seconds)
    expect(focusMatches("abs")(exerciseById(id) as Exercise), id).toBe(false);
  expect(focusMatches("abs")(exerciseById("pallof-press") as Exercise)).toBe(true);
  // Every range tops out at 60 s, under the DB's reps cap of 100.
  for (const id of seconds) expect(exerciseById(id)?.repRange[1], id).toBeLessThanOrEqual(60);
  expect(exerciseById("front-plank")?.repRange).toEqual([20, 60]);
  const lower = TEMPLATES.ulppl5.slots.find((s) => s.key === "lower");
  const coreKey = `lower:${lower?.items.findIndex((it) => it.pattern === "core")}`;
  const on = (id: string, last?: LastPerformance) =>
    buildSession(
      base({
        templateKey: "ulppl5",
        slotKey: "lower",
        minutesAvailable: 90,
        equipment: FULL_GYM,
        lastExerciseForItem: new Map([[coreKey, id]]),
        ...(last && { lastPerformance: new Map([[id, last]]) }),
      }),
    ).exercises.find((e) => e.itemKey === coreKey);
  const plank = on("front-plank");
  expect(plank?.exerciseId).toBe("front-plank");
  for (const set of plank?.sets ?? [])
    expect(set).toEqual({ targetReps: [20, 60], targetRir: null, loadKg: null });
  expect(plank?.reasons).toEqual([]);
  // Core swaps offer the holds and carries now that their seconds are logged.
  expect(plank?.substitutes).toContain("side-plank");
  expect(plank?.substitutes).toContain("farmer-carry");
  // A carry held to the top on every set adds 2 kg and goes back to the bottom.
  const top: LastPerformance = {
    ...holdBench(20),
    repRange: [30, 60],
    sets: holdBench(20).sets.map((x) => ({
      ...x,
      exerciseId: "farmer-carry",
      reps: 60,
      rir: null,
    })),
  };
  const carry = on("farmer-carry", top);
  expect(carry?.sets[0]).toEqual({ targetReps: [30, 60], targetRir: null, loadKg: 22 });
  expect(carry?.reasons).toEqual([{ ruleId: "progression.double", params: { from: 20, to: 22 } }]);
});

it("offers the bicycle crunch and the Russian twist only as swaps, at most 20 reps (spec §4.4)", () => {
  for (const id of ["bicycle-crunch", "russian-twist"]) {
    const e = exerciseById(id);
    expect(e?.coreType, id).toBeUndefined();
    expect(e?.repRange[1], id).toBeLessThanOrEqual(20);
  }
  const plans = TEMPLATES.ulppl5.slots.map((slot) =>
    buildSession(base({ templateKey: "ulppl5", slotKey: slot.key, minutesAvailable: 90 })),
  );
  const planned = plans.flatMap((p) => p.exercises.map((e) => e.exerciseId));
  expect(planned).not.toContain("bicycle-crunch");
  expect(planned).not.toContain("russian-twist");
  const subs = plans.flatMap((p) =>
    p.exercises.filter((e) => exerciseById(e.exerciseId)?.pattern === "core"),
  );
  expect(subs.length).toBeGreaterThan(0);
  for (const e of subs) expect(e.substitutes).toContain("russian-twist");
  // 3x20 at most (spec §4.4), on a 4-set abs focus item too, when the swap holds there.
  for (const id of ["bicycle-crunch", "russian-twist"]) {
    const s = buildSession(
      base({
        templateKey: "ulppl5",
        slotKey: "push",
        lastExerciseForItem: new Map([["push:focus:abs", id]]),
        focus: {
          muscles: ["abs"],
          placements: [{ slotKey: "push", muscle: "abs", sets: 4 }],
          rows: [{ muscle: "abs", target: 4, planned: 4 }],
        },
      }),
    );
    const e = s.exercises.find((x) => x.exerciseId === id);
    expect(e?.itemKey, id).toBe("push:focus:abs");
    expect(e?.sets.length, id).toBe(3);
    // A 4-set item never offers one: a swap mid-session keeps the item's set count.
    const fourCore = buildSession(
      base({
        templateKey: "ulppl5",
        slotKey: "push",
        focus: {
          muscles: ["abs"],
          placements: [{ slotKey: "push", muscle: "abs", sets: 4 }],
          rows: [{ muscle: "abs", target: 4, planned: 4 }],
        },
      }),
    ).exercises.find((x) => x.itemKey === "push:focus:abs");
    expect(fourCore?.sets.length).toBe(4);
    expect(fourCore?.substitutes).not.toContain(id);
  }
  // A swing is a loaded hinge, never an e1RM lift.
  expect(exerciseById("kettlebell-swing")).toMatchObject({
    pattern: "hinge",
    loadType: "external",
    e1rmEligible: false,
  });
});

it("UPPER PLYO: push and pull open on one upper-body drill, 1x3, in spare minutes (spec §4.10)", () => {
  const role = (e: PlannedExercise | undefined) => exerciseById(e?.exerciseId ?? "")?.blockRole;
  const drills = (s: PlannedSession) => s.exercises.filter(isUpperPlyo);
  const at90 = (slotKey: string, over: Partial<BuildSessionInput> = {}) =>
    buildSession(base({ templateKey: "ulppl5", slotKey, minutesAvailable: 90, ...over }));
  for (const [slotKey, want] of [
    ["push", "push"],
    ["pull", "throw"],
  ] as const) {
    const s = at90(slotKey);
    const first = s.exercises[0];
    expect(drills(s), slotKey).toEqual([first]);
    expect(first?.itemKey).toBe(`${slotKey}:plyo:0`);
    expect(role(first), slotKey).toBe(want);
    expect(first?.sets.length).toBe(3);
    expect(first?.sets.every((x) => x.targetRir === null && x.loadKg === null)).toBe(true);
    expect(first?.reasons).toEqual([{ ruleId: "plyo.upper" }]);
    // It swaps among the upper-body drills only.
    expect(first?.substitutes.length).toBeGreaterThan(0);
    for (const id of first?.substitutes ?? [])
      expect(isUpperPlyo({ role: "plyo", exerciseId: id }), id).toBe(true);
    // Not a jump block: the week's cap, the 48 h gap and the post-sport guard leave it alone.
    const gated = at90(slotKey, {
      plyoSessionsThisWeek: 2,
      hoursSinceLastPlyo: 10,
      hoursSinceLastSport: 2,
    });
    expect(drills(gated).length, slotKey).toBe(1);
    // Moderate-only, the skill cap at 0 (pregnancy), a short session and the neutral week: none.
    for (const over of [
      { moderateOnly: true },
      { plyoMaxSkill: 0 as const },
      { shortSession: true },
      { noFill: true },
    ])
      expect(drills(at90(slotKey, over)), `${slotKey} ${JSON.stringify(over)}`).toEqual([]);
    // A skill-1 cap takes a skill-1 drill.
    const novice = drills(at90(slotKey, { plyoMaxSkill: 1 }))[0];
    expect(exerciseById(novice?.exerciseId ?? "")?.skill).toBe(1);
  }
  // ulppl5's upper day is not named; its lower-body days keep their lower block only.
  expect(drills(at90("upper"))).toEqual([]);
  for (const slotKey of ["lower", "legs"]) {
    const plyo = at90(slotKey).exercises.filter((e) => e.role === "plyo");
    expect(plyo.length, slotKey).toBe(2);
    for (const e of plyo) expect(isLowerPlyo(exerciseById(e.exerciseId)), e.exerciseId).toBe(true);
  }
  // ul4's upper days only from 75 minutes.
  for (const slotKey of ["upper_a", "upper_b"]) {
    expect(drills(buildSession(base({ slotKey, minutesAvailable: 60 }))), slotKey).toEqual([]);
    expect(drills(buildSession(base({ slotKey, minutesAvailable: 90 }))).length, slotKey).toBe(1);
  }
  // No medicine ball: push takes a bodyweight push-up drill, pull has no throw left.
  const noBall = new Set([...FULL_GYM].filter((q) => q !== "medicine_ball"));
  expect(
    exerciseById(drills(at90("push", { equipment: noBall }))[0]?.exerciseId ?? ""),
  ).toMatchObject({
    blockRole: "push",
    equipment: ["bodyweight"],
  });
  expect(drills(at90("pull", { equipment: noBall }))).toEqual([]);
  // A sore shoulder rules out every upper drill, quietly.
  const shoulder = new Map(
    EXERCISES.filter((e) => isUpperPlyo({ role: "plyo", exerciseId: e.id })).map(
      (e) => [e.id, "shoulder"] as const,
    ),
  );
  expect(drills(at90("push", { painJoints: shoulder }))).toEqual([]);
});

it("UPPER PLYO and CORE FILL: a step left out for time says nothing of the pain it passed over", () => {
  // Last time's lift on the item hurts, so pick() ranks another; the reason belongs to a lift added.
  const sore = (itemKey: string, id: string, minutesAvailable: number) =>
    buildSession(
      base({
        templateKey: "ulppl5",
        slotKey: "pull",
        minutesAvailable,
        lastExerciseForItem: new Map([[itemKey, id]]),
        painJoints: new Map([[id, "hip"]]),
      }),
    );
  const hip = { ruleId: "pain.skip_joint", params: { joint: "hip" } };
  const drill = sore("pull:plyo:0", "med-ball-rotational-throw", 90);
  expect(drill.exercises.filter(isUpperPlyo).length).toBe(1);
  expect(drill.reasons).toContainEqual(hip);
  for (const minutes of [46, 50]) {
    const s = sore("pull:plyo:0", "med-ball-rotational-throw", minutes);
    expect(s.exercises.filter(isUpperPlyo), `${minutes}`).toEqual([]);
    expect(s.reasons, `${minutes}`).not.toContainEqual(hip);
  }
  // The fill: no minutes left for it at 44, so no word of its pain either.
  const fill = sore("pull:fill:0", "pallof-press", 44);
  expect(fill.exercises.some((e) => e.itemKey === "pull:fill:0")).toBe(false);
  expect(fill.reasons).not.toContainEqual(hip);
  expect(sore("pull:fill:0", "pallof-press", 90).reasons).toContainEqual(hip);
});

it("UPPER PLYO: the drills on push and pull eat none of the week's 2 jump sessions (spec §4.10)", () => {
  // ulppl5 runs upper, lower, push, pull, legs: were push or pull counted, legs would lose its block.
  const week = weekOf({ templateKey: "ulppl5", minutesAvailable: 90 });
  const slots = (pick: (e: PlannedExercise) => boolean) =>
    week.filter((s) => s.exercises.some(pick)).map((s) => s.slotKey);
  expect(slots(isUpperPlyo)).toEqual(["push", "pull"]);
  expect(slots((e) => e.role === "plyo" && !isUpperPlyo(e))).toEqual(["lower", "legs"]);
});

// The 2- and 3-day programmes (round 3, idea 2): the whole body every session.
const FB = ["fb2", "fb3"] as const;
const FB_LEVELS = ["novice", "intermediate", "advanced"] as const;
/** A week of the template in order, the jump cap counted as projectWeek does. */
const fbWeek = (t: (typeof FB)[number], o: Partial<BuildSessionInput> = {}) => {
  let plyo = 0;
  return TEMPLATES[t].slots.map((slot) => {
    const s = buildSession(
      base({ templateKey: t, slotKey: slot.key, goal: "gain", plyoSessionsThisWeek: plyo, ...o }),
    );
    if (s.exercises.some((e) => e.role === "plyo")) plyo++;
    return s;
  });
};
const patternOf = (e: PlannedExercise) => exerciseById(e.exerciseId)?.pattern;
const works = (s: PlannedSession, m: Muscle) =>
  (fractionalSetsFromPlans([s], exerciseById)[m] ?? 0) > 0;
const sessionSets = (s: PlannedSession) =>
  s.exercises.filter((e) => e.role !== "plyo").reduce((n, e) => n + e.sets.length, 0);
/** A leg lift, a horizontal press, a pull and a shoulder lift: what makes the session full-body. */
const expectFullBody = (s: PlannedSession, at: string) => {
  const patterns = s.exercises.map(patternOf);
  expect(firstLift(s).role, at).toBe("main");
  expect(["squat", "hinge", "lunge"], at).toContain(patternOf(firstLift(s)));
  expect(patterns, at).toContain("horizontal_push");
  expect(
    patterns.some((p) => p === "horizontal_pull" || p === "vertical_pull"),
    `${at} pull`,
  ).toBe(true);
  expect(patterns.includes("vertical_push") || works(s, "side_delts"), `${at} shoulders`).toBe(
    true,
  );
};

it("FULL BODY: every session of fb2 and fb3 fits its minutes and stays full-body, at every level and time", () => {
  for (const t of FB)
    for (const level of FB_LEVELS)
      for (const minutesAvailable of [45, 60, 75, 90])
        for (const s of fbWeek(t, { level, minutesAvailable })) {
          const at = `${t}/${s.slotKey}/${level}/${minutesAvailable}`;
          expect(s.estimatedMinutes, at).toBeLessThanOrEqual(minutesAvailable);
          expect(isPlannedSession(s), at).toBe(true);
          expectFullBody(s, at);
          expect(new Set(s.exercises.map((e) => e.exerciseId)).size, at).toBe(s.exercises.length);
          for (const [, n] of Object.entries(fractionalSetsFromPlans([s], exerciseById)))
            expect(n, at).toBeLessThanOrEqual(10);
        }
});

it("FULL BODY: from 60 minutes no lifting set is cut, at any level; only the jump block steps down", () => {
  for (const t of FB)
    for (const level of FB_LEVELS)
      for (const minutesAvailable of [60, 75, 90]) {
        const week = fbWeek(t, { level, minutesAvailable });
        for (const s of week) {
          const at = `${t}/${s.slotKey}/${level}/${minutesAvailable}`;
          const slot = TEMPLATES[t].slots.find((x) => x.key === s.slotKey);
          // Every item of the slot at its sets, the same for every level.
          expect(
            s.exercises.filter((e) => e.role !== "plyo").map((e) => [e.itemKey, e.sets.length]),
            at,
          ).toEqual(slot?.items.map((item, i) => [`${s.slotKey}:${i}`, item.sets.intermediate]));
          expect(sessionSets(s), at).toBe(17);
          // Nothing says a muscle lost a set: a 2- or 3-day week is under the band by design, and
          // the plan never reports that as a cut.
          expect(
            s.reasons.filter((r) => r.ruleId === "volume.band"),
            at,
          ).toEqual([]);
          // Every major muscle is trained in every session.
          for (const m of MAJOR_MUSCLES) expect(works(s, m), `${at} ${m}`).toBe(true);
        }
        // Jumps open the first two sessions of the week (2 a week), the third has none.
        expect(
          week.map((s) => s.exercises.some((e) => e.role === "plyo")),
          `${t}/${level}/${minutesAvailable}`,
        ).toEqual(t === "fb2" ? [true, true] : [true, true, false]);
        // At 60 the block is down to one jump of two sets, or two of two; from 75 it is whole. A
        // novice's block has one real jump and a prep drill.
        for (const s of week.slice(0, 2)) {
          const jumps = s.exercises.filter((e) => e.role === "plyo");
          const sets = jumps.reduce((n, e) => n + e.sets.length, 0);
          if (minutesAvailable === 60) expect([2, 4]).toContain(sets);
          else expect(sets).toBe(6);
          expect(jumps.some((e) => isRealJump(exerciseById(e.exerciseId)))).toBe(true);
        }
      }
});

it("FULL BODY: the week's sets, as the evidence card states them (fb2 5-6, fb3 7-9 per major muscle)", () => {
  for (const minutesAvailable of [60, 75, 90]) {
    const sets = (t: (typeof FB)[number]) =>
      fractionalSetsFromPlans(fbWeek(t, { minutesAvailable }), exerciseById);
    expect(sets("fb2")).toMatchObject({
      chest: 6,
      lats: 6,
      upper_back: 5.5,
      quads: 5,
      hamstrings: 5,
      glutes: 6,
      side_delts: 5,
      abs: 4,
    });
    expect(sets("fb3")).toMatchObject({
      chest: 9,
      lats: 9,
      upper_back: 8.5,
      quads: 8,
      hamstrings: 7,
      glutes: 9,
      side_delts: 8,
      abs: 6,
    });
    for (const t of FB)
      for (const m of MAJOR_MUSCLES) {
        const n = sets(t)[m] ?? 0;
        expect(n, `${t} ${m}`).toBeGreaterThanOrEqual(t === "fb2" ? 5 : 7);
        expect(n, `${t} ${m}`).toBeLessThanOrEqual(t === "fb2" ? 6 : 9);
      }
  }
});

it("FULL BODY: at 45 minutes every session keeps its leg lift, press, pull and shoulder lift", () => {
  for (const t of FB) {
    const week = fbWeek(t, { minutesAvailable: 45 });
    for (const s of week) {
      expectFullBody(s, `${t}/${s.slotKey}`);
      // The jump block goes before a whole lift does (a session at 45 once lost its row to it).
      expect(s.exercises.some((e) => e.role === "plyo")).toBe(false);
      expect(s.reasons.map((r) => r.ruleId)).toContain("time.boxed");
    }
    const v = fractionalSetsFromPlans(week, exerciseById);
    for (const m of MAJOR_MUSCLES) expect(v[m], `${t} ${m}`).toBeGreaterThanOrEqual(4);
  }
});

it("FULL BODY: fb3 is fb2 plus session C, whose leg lift is a split squat", () => {
  const [a, b, c] = fbWeek("fb3", { minutesAvailable: 60 });
  expect(fbWeek("fb2", { minutesAvailable: 60 }).map((s) => s.exercises)).toEqual(
    [a, b].map((s) => s?.exercises),
  );
  expect([a, b, c].map((s) => s && patternOf(firstLift(s)))).toEqual(["squat", "hinge", "lunge"]);
});

it("FULL BODY: within 24 h of sport the session leaves out its leg lifts and says so, then has them back", () => {
  const LEGS: Muscle[] = ["quads", "hamstrings", "glutes", "calves"];
  for (const slot of TEMPLATES.fb3.slots) {
    const o = { templateKey: "fb3" as const, slotKey: slot.key, minutesAvailable: 60 };
    const rested = buildSession(base({ ...o, hoursSinceLastSport: 5.5 }));
    for (const e of rested.exercises) {
      const ex = exerciseById(e.exerciseId);
      expect(["squat", "hinge", "lunge", "plyometric"], e.exerciseId).not.toContain(ex?.pattern);
      expect(
        ex?.primary.some((m) => LEGS.includes(m)),
        e.exerciseId,
      ).toBe(false);
    }
    // The upper half is all there: the press, the pull, the shoulder lift, the core lift.
    const patterns = rested.exercises.map(patternOf);
    expect(patterns).toContain("horizontal_push");
    expect(patterns.some((p) => p === "horizontal_pull" || p === "vertical_pull")).toBe(true);
    expect(patterns).toContain("core");
    expect(rested.estimatedMinutes).toBeLessThanOrEqual(60);
    const reason = { ruleId: "sport.no_heavy_lower", params: { skipped: slot.key, hours: 5 } };
    expect(rested.reasons).toContainEqual(reason);
    const card = explain(reason as Parameters<typeof explain>[0]);
    expect(card.bodyVi).toContain(`Buổi ${slot.nameVi} vẫn giữ lượt`);
    expect(card.bodyVi).toContain("giáo án toàn thân thì bỏ các bài chân của buổi");
    expect(card.bodyEn).toContain(`The Full body ${slot.nameVi.slice(-1)} workout keeps its turn`);
    // From 24 h on the whole session, and no word of sport.
    const whole = buildSession(base({ ...o, hoursSinceLastSport: 24 }));
    expectFullBody(whole, slot.key);
    expect(whole.reasons.map((r) => r.ruleId)).not.toContain("sport.no_heavy_lower");
  }
  // A split's lower day is moved by the queue instead: the builder leaves its lifts alone.
  const lower = buildSession(base({ slotKey: "lower_a", hoursSinceLastSport: 5.5 }));
  expect(patternOf(firstLift(lower))).toBe("squat");
  expect(lower.reasons.map((r) => r.ruleId)).not.toContain("sport.no_heavy_lower");
});

it("FULL BODY: the focus may place any muscle, never a flexion lift, and no core fill or upper drill is added", () => {
  for (const slot of TEMPLATES.fb3.slots) {
    for (const m of [...MAJOR_MUSCLES, ...MINOR_MUSCLES])
      expect(focusSlotAllows(m, slot), `${slot.key} ${m}`).toBe(true);
    const abs = EXERCISES.filter(focusMatchesIn("abs", slot));
    expect(abs.length).toBeGreaterThan(0);
    expect(abs.filter(isFlexion)).toEqual([]);
    const s = buildSession(base({ templateKey: "fb3", slotKey: slot.key, minutesAvailable: 90 }));
    expect(s.exercises.filter((e) => e.itemKey.includes(":fill:"))).toEqual([]);
    expect(s.exercises.filter(isUpperPlyo)).toEqual([]);
  }
  // A split keeps its rule: legs on lower days, the rest of the upper body on the others.
  const [upper, lower] = TEMPLATES.ul4.slots;
  expect(upper && focusSlotAllows("quads", upper)).toBe(false);
  expect(lower && focusSlotAllows("chest", lower)).toBe(false);
  expect(lower && EXERCISES.filter(focusMatchesIn("abs", lower)).some(isFlexion)).toBe(true);
});

it("FULL BODY: the owner's lagging chest and shoulders get their extra sets in the minutes a session has", () => {
  const muscles: Muscle[] = ["chest", "side_delts"];
  const placed = (t: (typeof FB)[number], minutesAvailable: number) => {
    const input = base({ templateKey: t, slotKey: "full_a", goal: "gain", minutesAvailable });
    const a = allocateFocus({
      input: neutralInput(input, minutesAvailable),
      focus: muscles,
      dose: new Map(muscles.map((m) => [m, 4])),
    });
    const week = projectWeek(
      { ...input, focus: { muscles, placements: a.placements, rows: a.rows } },
      TEMPLATES[t].slots.map((s) => s.key),
    );
    for (const s of week) {
      expect(s.estimatedMinutes, `${t}/${s.slotKey}/${minutesAvailable}`).toBeLessThanOrEqual(
        minutesAvailable,
      );
      expectFullBody(s, `${t}/${s.slotKey}/${minutesAvailable}`);
      // The base lifts keep every set: the focus takes the jump block's minutes, never theirs.
      expect(sessionSets(s)).toBeGreaterThanOrEqual(17);
      expect(sessionSets(s)).toBeLessThanOrEqual(22);
    }
    return { a, sets: fractionalSetsFromPlans(week, exerciseById) };
  };
  // 60 minutes, 2 days: one 2-set placement a session, the first focus muscle first.
  const two = placed("fb2", 60);
  expect(two.a.placements).toEqual([
    { slotKey: "full_a", muscle: "chest", sets: 2 },
    { slotKey: "full_b", muscle: "chest", sets: 2 },
  ]);
  expect(two.sets.chest).toBe(10);
  // From 75 minutes the chest reaches its 14, within 22 sets a session.
  expect(placed("fb2", 75).sets.chest).toBe(14);
  // 3 days at 75 minutes hold both: 14 or more each.
  const three = placed("fb3", 75);
  expect(three.sets.chest).toBeGreaterThanOrEqual(14);
  expect(three.sets.side_delts).toBeGreaterThanOrEqual(14);
  expect(three.a.rows.map((r) => r.unmet)).toEqual([0, 0]);
});

it("FULL BODY: loads step up as on any programme: double progression on the main lift", () => {
  // Three sets at the top of the range with the target reps left: the next session adds a step.
  const top: LastPerformance = {
    ...holdBench(60),
    sets: holdBench(60).sets.map((s) => ({
      ...s,
      exerciseId: "barbell-back-squat",
      reps: 10,
      rir: 2,
    })),
  };
  const s = buildSession(
    base({
      templateKey: "fb2",
      slotKey: "full_a",
      minutesAvailable: 60,
      lastPerformance: new Map([["barbell-back-squat", top]]),
    }),
  );
  const squat = firstLift(s);
  expect(squat.exerciseId).toBe("barbell-back-squat");
  expect(squat.sets[0]?.loadKg).toBeGreaterThan(60);
  expect(squat.reasons.map((r) => r.ruleId)).toContain("progression.double");
});
