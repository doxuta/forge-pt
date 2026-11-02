import {
  type BuildSessionInput,
  buildSession,
  fractionalSetsFromPlans,
  isPlannedSession,
  type LastPerformance,
  type Level,
  MAJOR_MUSCLES,
  MINOR_MUSCLES,
  MINOR_VOLUME_BAND,
  type PlannedSession,
  roundToIncrement,
  TEMPLATES,
  templateForDays,
  VOLUME_BAND,
} from "@forge/engine";
import { expect, it } from "vitest";
import { EXERCISES, exerciseById, FULL_GYM } from "../src/index.ts";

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

it("picks ul4 for 4 days and ulppl5 for 5 days", () => {
  expect(templateForDays(4)).toBe("ul4");
  expect(templateForDays(5)).toBe("ulppl5");
});

it("fits the available minutes and starts upper days with a main lift", () => {
  const s = buildSession(base({ minutesAvailable: 45 }));
  expect(s.estimatedMinutes).toBeLessThanOrEqual(45);
  expect(s.exercises[0].role).toBe("main");
});

it("keeps the 25-minute session at 25 minutes for every slot and level, main lift first", () => {
  for (const t of ["ul4", "ulppl5"] as const)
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
  [
    "ul4",
    45,
    { chest: 9, lats: 9, upper_back: 7.5, quads: 9, hamstrings: 9, glutes: 10, side_delts: 4 },
  ],
  ["ul4", 60, UL4_FULL],
  ["ul4", 75, UL4_FULL],
  ["ul4", 90, UL4_FULL],
  [
    "ulppl5",
    45,
    { chest: 10, lats: 11, upper_back: 10.5, quads: 9, hamstrings: 9, glutes: 10, side_delts: 7.5 },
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
  expect(s.exercises[0].exerciseId).toBe("dumbbell-bench-press");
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
});

it("eases a return after 30 days off", () => {
  const input = base({ lastPerformance: new Map([["barbell-bench-press", holdBench(80)]]) });
  // Without the break the hold keeps 80 kg, so the 62.5 below comes from the break alone.
  expect(buildSession(input).exercises[0].sets[0].loadKg).toBe(80);

  const s = buildSession({ ...input, breakDays: 30 });
  const bench = s.exercises[0];
  expect(bench.exerciseId).toBe("barbell-bench-press");
  expect(bench.sets[0].loadKg).toBe(62.5); // 80 × 0.8 = 64, rounded down to the 2.5 kg step
  const templateSets = TEMPLATES.ul4.slots.find((x) => x.key === "upper_a")!.items[0].sets
    .intermediate;
  expect(bench.sets).toHaveLength(Math.round(templateSets * 0.7));
  expect(s.reasons.map((r) => r.ruleId)).toContain("break.return");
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

it("only builds plans the sync contract accepts, so a session can always start", () => {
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
      ]),
    },
    {
      stallActions: new Map([
        ["upper_a:0", "swap"],
        ["lower_a:0", "swap"],
      ]),
    },
    { hoursSinceLastSport: 2 },
    { easy: true },
    { easy: true, afterIllness: true },
    { easy: true, moderateOnly: true },
  ];
  let n = 0;
  for (const t of ["ul4", "ulppl5"] as const)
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
  const first = s.exercises[0];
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
  const reduced = buildSession(input).exercises[0];
  expect(reduced.sets[0].loadKg).toBe(90);
  expect(reduced.reasons).toContainEqual({ ruleId: "stall.detected", params: { step: "reduce" } });

  const normal = buildSession({ ...input, stallActions: new Map() });
  const deload = buildSession({ ...input, deloadReason: "deload.scheduled" });
  const bench = deload.exercises[0];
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
  ).exercises[0];
  expect(bench.exerciseId).toBe("barbell-bench-press");
  expect(bench.sets[0].loadKg).toBe(100);
  expect(bench.reasons).toContainEqual({ ruleId: "progress.cut_expectation" });
  expect(bench.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
});
