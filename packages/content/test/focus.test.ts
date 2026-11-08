import {
  allocateFocus,
  type BuildSessionInput,
  buildSession,
  chooseFocus,
  FOCUS,
  FOCUSABLE,
  focusExcluded,
  fractionalSetsFromPlans,
  isLowerPlyo,
  isPlannedSession,
  JARGON_PATTERN,
  type Joint,
  type Level,
  type Muscle,
  neutralInput,
  type PlannedExercise,
  type PlannedSession,
  projectWeek,
  type Reason,
  TEMPLATES,
  type TemplateKey,
  VOLUME_HARD_CAP,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import {
  CARDS,
  EXERCISES,
  exerciseById,
  explain,
  FULL_GYM,
  MUSCLE_VI,
  painBlocks,
} from "../src/index.ts";

// Addendum §14.3: the real catalog, a full gym, no history, the owner's ulppl5 week.
const base = (over: Partial<BuildSessionInput> = {}): BuildSessionInput => ({
  templateKey: "ulppl5",
  slotKey: "upper",
  level: "intermediate",
  goal: "gain",
  minutesAvailable: 60,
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
const keysOf = (t: TemplateKey) => TEMPLATES[t].slots.map((s) => s.key);
const KEYS = keysOf("ulppl5");
const volume = (plans: PlannedSession[]) => fractionalSetsFromPlans(plans, exerciseById);
const isFocus = (e: { itemKey: string }) => e.itemKey.includes(":focus:");

/** The week's focus for buildSession, at full dose unless `dose` says 2. */
function focusFor(input: BuildSessionInput, muscles: Muscle[], dose: 2 | 4 = 4) {
  const r = allocateFocus({ input, focus: muscles, dose: new Map(muscles.map((m) => [m, dose])) });
  return { ...r, focus: { muscles, placements: r.placements, rows: r.rows } };
}
/** Each slot's focus exercises as "exercise ×sets", and its minutes, where it has any. */
const extras = (week: PlannedSession[]) =>
  Object.fromEntries(
    week
      .filter((s) => s.exercises.some(isFocus))
      .map((s) => [
        s.slotKey,
        {
          minutes: s.estimatedMinutes,
          added: s.exercises.filter(isFocus).map((e) => `${e.exerciseId} ×${e.sets.length}`),
        },
      ]),
  );
/** The focus.no_time cards of a session, muscle → sets short. */
const noTime = (s: PlannedSession) =>
  Object.fromEntries(
    s.reasons
      .filter((x) => x.ruleId === "focus.no_time")
      .map((x) => [x.params?.muscle, x.params?.sets]),
  );
const rows = (r: ReturnType<typeof focusFor>) =>
  Object.fromEntries(r.rows.map((x) => [x.muscle, [x.planned, x.unmet]]));

describe("the owner's week at 60 minutes (§14.3)", () => {
  // §14.3's table is the focus alone: the core fill only takes the minutes it leaves (spec §4.4),
  // checked at the end of this block.
  const input = base({ noFill: true });
  const plain = projectWeek(input, KEYS);

  it("matches the base week", () => {
    expect(Object.fromEntries(plain.map((s) => [s.slotKey, s.estimatedMinutes]))).toEqual({
      upper: 57,
      lower: 58,
      push: 46,
      pull: 43,
      legs: 60,
    });
    expect(volume(plain)).toMatchObject({
      chest: 10,
      triceps: 9.5,
      biceps: 11,
      lats: 12,
      upper_back: 11.5,
      side_delts: 10.5,
      rear_delts: 7.5,
      quads: 11,
      glutes: 12,
      hamstrings: 11,
      calves: 6,
      abs: 6,
    });
  });

  const cases: Array<[Muscle[], Record<string, unknown>, Record<string, [number, number]>]> = [
    [
      ["triceps", "biceps"],
      {
        pull: { minutes: 53, added: ["overhead-cable-triceps-extension ×4"] },
        push: { minutes: 56, added: ["incline-dumbbell-curl ×4"] },
      },
      { triceps: [13.5, 0], biceps: [15, 0] },
    ],
    [
      ["triceps", "biceps", "chest"],
      {
        pull: { minutes: 60, added: ["overhead-cable-triceps-extension ×4", "cable-fly ×3"] },
        push: { minutes: 56, added: ["incline-dumbbell-curl ×4"] },
      },
      { triceps: [13.5, 0], biceps: [15, 0], chest: [13, 1] },
    ],
    [
      ["chest", "triceps", "biceps"],
      {
        lower: { minutes: 58, added: ["overhead-cable-triceps-extension ×2"] },
        pull: { minutes: 60, added: ["cable-fly ×4", "overhead-cable-triceps-extension ×3"] },
        push: { minutes: 56, added: ["incline-dumbbell-curl ×4"] },
      },
      { chest: [14, 0], triceps: [14.5, 0], biceps: [15, 0] },
    ],
    [["chest"], { pull: { minutes: 53, added: ["cable-fly ×4"] } }, { chest: [14, 0] }],
  ];
  for (const [muscles, placed, planned] of cases)
    it(`places [${muscles}] where the table says`, () => {
      const r = focusFor(input, muscles);
      const week = projectWeek({ ...input, focus: r.focus }, KEYS);
      expect(extras(week)).toEqual(placed);
      expect(rows(r)).toEqual(planned);
      for (const s of week) expect(s.estimatedMinutes).toBeLessThanOrEqual(60);
    });

  it("moves front delts and forearms only through the extra exercises' second muscles", () => {
    const two = focusFor(input, ["triceps", "biceps"]);
    expect(volume(projectWeek({ ...input, focus: two.focus }, KEYS)).forearms).toBe(4.5);
    const three = projectWeek(
      { ...input, focus: focusFor(input, ["triceps", "biceps", "chest"]).focus },
      KEYS,
    );
    expect(volume(three).front_delts).toBe(11.5);
    expect(
      three.find((s) => s.slotKey === "pull")?.exercises.reduce((n, e) => n + e.sets.length, 0),
    ).toBe(21);
    const chestFirst = focusFor(input, ["chest", "triceps", "biceps"]);
    expect(volume(projectWeek({ ...input, focus: chestFirst.focus }, KEYS)).front_delts).toBe(12);
  });

  it("gives a dose-2 week only the first placement, at 2 sets", () => {
    const r = focusFor(input, ["triceps", "biceps", "chest"], 2);
    const week = projectWeek({ ...input, focus: r.focus }, KEYS);
    expect(extras(week)).toEqual({
      pull: { minutes: 54, added: ["overhead-cable-triceps-extension ×2", "cable-fly ×2"] },
      push: { minutes: 51, added: ["incline-dumbbell-curl ×2"] },
    });
    expect(volume(week)).toMatchObject({ triceps: 11.5, biceps: 13, chest: 12 });
    // Triceps placed twice at full dose (pull, then lower) keeps only the first, at 2 sets.
    const twice = focusFor(input, ["chest", "triceps", "biceps"], 2);
    expect(twice.placements).toEqual([
      { slotKey: "pull", muscle: "chest", sets: 2 },
      { slotKey: "pull", muscle: "triceps", sets: 2 },
      { slotKey: "push", muscle: "biceps", sets: 2 },
    ]);
  });

  it("builds the exercise with its key, role, place and reason", () => {
    const r = focusFor(input, ["chest", "triceps", "biceps"]);
    const pull = buildSession({ ...input, slotKey: "pull", focus: r.focus });
    expect(pull.exercises.map((e) => [e.itemKey, e.role])).toEqual([
      ["pull:0", "main"],
      ["pull:1", "secondary"],
      ["pull:focus:chest", "accessory"],
      ["pull:focus:triceps", "accessory"],
      ["pull:2", "accessory"],
      ["pull:3", "accessory"],
    ]);
    expect(pull.exercises[2]?.reasons[0]).toEqual({
      ruleId: "focus.extra",
      params: { muscle: "chest", sets: 14, target: 14 },
    });
    expect(pull.exercises[3]?.reasons[0]).toEqual({
      ruleId: "focus.extra",
      params: { muscle: "triceps", sets: 14.5, target: 14 },
    });
    expect(isPlannedSession(pull)).toBe(true);
  });

  it("gives the core fill only the minutes the focus leaves (spec §4.4)", () => {
    const isFill = (e: { itemKey: string }) => e.itemKey.includes(":fill:");
    const fill = (week: PlannedSession[]) =>
      Object.fromEntries(
        week.flatMap((s) => s.exercises.filter(isFill).map((e) => [s.slotKey, e.sets.length])),
      );
    // No focus: 3 sets on push and pull, abs 6 → 12.
    const plain = projectWeek(base(), KEYS);
    expect(fill(plain)).toEqual({ push: 3, pull: 3 });
    expect(volume(plain).abs).toBe(12);
    for (const [muscles] of cases) {
      const r = focusFor(input, muscles);
      const without = projectWeek({ ...input, focus: r.focus }, KEYS);
      const week = projectWeek({ ...base(), focus: r.focus }, KEYS);
      week.forEach((s, i) => {
        const w = without[i] as PlannedSession;
        // The upper-body drill (spec §4.10) takes what the fill leaves; noFill drops both.
        const upperPlyo = (e: PlannedExercise) =>
          e.role === "plyo" && !isLowerPlyo(exerciseById(e.exerciseId));
        expect(
          s.exercises.filter((e) => !isFill(e) && !upperPlyo(e)),
          `${muscles} ${s.slotKey}`,
        ).toEqual(w.exercises);
        expect(s.reasons, `${muscles} ${s.slotKey}`).toEqual(w.reasons);
        expect(s.estimatedMinutes).toBeLessThanOrEqual(60);
        for (const e of s.exercises.filter(isFill)) {
          expect(e.itemKey).toBe(`${s.slotKey}:fill:0`);
          expect(["push", "pull"]).toContain(s.slotKey);
          expect(exerciseById(e.exerciseId)?.pattern).toBe("core");
          expect(e.sets.length).toBeLessThanOrEqual(3);
        }
      });
    }
  });
});

describe("75, 90 and 45 minutes (§14.3)", () => {
  const orders: Muscle[][] = [
    ["chest", "triceps", "biceps"],
    ["chest", "biceps", "triceps"],
    ["triceps", "chest", "biceps"],
    ["triceps", "biceps", "chest"],
    ["biceps", "chest", "triceps"],
    ["biceps", "triceps", "chest"],
  ];
  for (const minutes of [75, 90])
    it(`places the three the same way in every order at ${minutes} minutes`, () => {
      const input = base({ minutesAvailable: minutes, noFill: true });
      for (const order of orders) {
        const r = focusFor(input, order);
        const week = projectWeek({ ...input, focus: r.focus }, KEYS);
        const x = extras(week);
        expect(x.push).toEqual({ minutes: 56, added: ["incline-dumbbell-curl ×4"] });
        expect(x.pull?.minutes).toBe(63);
        expect([...(x.pull?.added ?? [])].sort()).toEqual([
          "cable-fly ×4",
          "overhead-cable-triceps-extension ×4",
        ]);
        expect(Object.keys(x).sort()).toEqual(["pull", "push"]);
        const pull = week.find((s) => s.slotKey === "pull");
        expect(pull?.exercises.reduce((n, e) => n + e.sets.length, 0)).toBe(FOCUS.sessionSets);
        expect(volume(week)).toMatchObject({ chest: 14, triceps: 13.5, biceps: 15 });
      }
    });

  it("finds no room at 45 minutes and says how many sets are short", () => {
    const input = base({ minutesAvailable: 45 });
    const r = focusFor(input, ["chest", "triceps", "biceps"]);
    expect(r.placements).toEqual([]);
    // Biceps 8.5 -> 8 since audit W2: the 45-minute upper day drops its pulldown (lats have sets to
    // spare from the pull day; half a biceps set each) and keeps a third row set and lateral raise.
    expect(rows(r)).toEqual({ chest: [10, 4], triceps: [8.5, 6], biceps: [8, 6] });
    // Nothing placed, yet every session the muscle may use says what the week is short.
    const week = projectWeek({ ...input, focus: r.focus }, KEYS);
    expect(Object.fromEntries(week.map((s) => [s.slotKey, noTime(s)]))).toEqual({
      upper: { chest: 4, triceps: 6, biceps: 6 },
      lower: { triceps: 6, biceps: 6 },
      push: { chest: 4, triceps: 6, biceps: 6 },
      pull: { chest: 4, triceps: 6, biceps: 6 },
      legs: { triceps: 6, biceps: 6 },
    });
  });

  it("says the chest's one short set at 60 minutes, once per session", () => {
    const input = base();
    const r = focusFor(input, ["triceps", "biceps", "chest"]);
    const week = projectWeek({ ...input, focus: r.focus }, KEYS);
    expect(Object.fromEntries(week.map((s) => [s.slotKey, noTime(s)]))).toEqual({
      upper: { chest: 1 },
      lower: {},
      push: { chest: 1 },
      pull: { chest: 1 },
      legs: {},
    });
    // Met at full dose: no card, also in a dose-2 week.
    const met = focusFor(input, ["triceps", "biceps"], 2);
    for (const s of projectWeek({ ...input, focus: met.focus }, KEYS))
      expect(noTime(s)).toEqual({});
  });

  it("says the equipment, not the time, when no focus exercise fits", () => {
    const input = base({ equipment: new Set(["dumbbells"]) });
    expect(focusExcluded(EXERCISES, input.equipment).has("quads")).toBe(true);
    const r = focusFor(input, ["quads"]);
    expect(r.placements).toEqual([]);
    expect(r.rows[0]?.unmet).toBeGreaterThan(0);
    const week = projectWeek({ ...input, focus: r.focus }, KEYS);
    const plain = projectWeek(input, KEYS);
    week.forEach((s, i) => {
      expect(noTime(s)).toEqual({});
      const lower = TEMPLATES.ulppl5.slots[i]?.lowerBody;
      const had = plain[i]?.reasons.some((x) => x.ruleId === "equipment.missing");
      expect(s.reasons.some((x) => x.ruleId === "equipment.missing")).toBe(Boolean(lower || had));
    });
  });
});

/**
 * Focus outranks the lower plyo block (spec §4.4): against the plain session the block may only
 * lose sets or exercises, never change one, and then the session may also say time.boxed. Returns
 * the filter that leaves that reason out when it may differ.
 */
function plyoOnlySteppedDown(s: PlannedSession, p: PlannedSession, label: string) {
  const plyo = (x: PlannedSession) => x.exercises.filter((e) => e.role === "plyo");
  for (const e of plyo(s)) {
    const was = plyo(p).find((q) => q.itemKey === e.itemKey);
    expect(
      was && {
        ...was,
        sets: was.sets.slice(0, e.sets.length),
        substitutes: e.substitutes, // an exercise the block let go is a swap choice now
      },
      label,
    ).toEqual(e);
  }
  const sets = (x: PlannedSession) => plyo(x).reduce((n, e) => n + e.sets.length, 0);
  return sets(s) < sets(p)
    ? (rs: Reason[]) => rs.filter((x) => x.ruleId !== "time.boxed")
    : (rs: Reason[]) => rs;
}

const sessionReasons = (rs: Reason[]) =>
  rs.filter(
    (x) =>
      !x.ruleId.startsWith("focus.") &&
      x.ruleId !== "pain.skip_muscle" &&
      x.ruleId !== "pain.skip_joint" &&
      x.ruleId !== "equipment.missing",
  );

/** §7.4 for one week: the focus week against the plain one, slot by slot. */
function checkInvariants(input: BuildSessionInput, plain: PlannedSession[], muscles: Muscle[]) {
  const keys = keysOf(input.templateKey);
  const r = focusFor(input, muscles);
  const week = projectWeek({ ...input, focus: r.focus }, keys);
  const label = `${input.templateKey} ${input.level} ${input.minutesAvailable}′ [${muscles}]`;
  const fields = (s: PlannedSession) =>
    s.exercises
      .filter((e) => !isFocus(e) && e.role !== "plyo")
      .map(({ itemKey, exerciseId, role, sets, restSec, reasons }) => ({
        itemKey,
        exerciseId,
        role,
        sets,
        restSec,
        reasons,
      }));
  const cap = FOCUS.cap[input.level];
  week.forEach((s, i) => {
    const p = plain[i] as PlannedSession;
    expect(fields(s), label).toEqual(fields(p));
    const boxed = plyoOnlySteppedDown(s, p, label);
    expect(boxed(sessionReasons(s.reasons)), label).toEqual(boxed(sessionReasons(p.reasons)));
    expect(s.estimatedMinutes, label).toBeLessThanOrEqual(input.minutesAvailable);
    expect(isPlannedSession(s), label).toBe(true);
    const ids = s.exercises.map((e) => e.exerciseId);
    expect(new Set(ids).size, label).toBe(ids.length);
    const added = s.exercises.filter(isFocus);
    if (added.length === 0) return;
    for (const e of added) {
      const muscle = e.itemKey.split(":focus:")[1] as Muscle;
      expect(muscles, label).toContain(muscle);
      expect(e.itemKey, label).toBe(`${s.slotKey}:focus:${muscle}`);
      expect(e.role, label).toBe("accessory");
      expect(exerciseById(e.exerciseId)?.riskClass, label).not.toBe("A");
      expect(exerciseById(e.exerciseId)?.primary, label).toContain(muscle);
    }
    for (const n of Object.values(volume([s]))) expect(n, label).toBeLessThanOrEqual(10);
    const work = s.exercises.filter((e) => e.role !== "plyo");
    expect(
      work.reduce((n, e) => n + e.sets.length, 0),
      label,
    ).toBeLessThanOrEqual(FOCUS.sessionSets);
  });
  const before = volume(plain);
  const after = volume(week);
  // What the extra exercises credit, primary 1 and secondary 0.5: the only change allowed.
  const credit: Partial<Record<Muscle, number>> = {};
  for (const s of week)
    for (const e of s.exercises.filter(isFocus)) {
      const ex = exerciseById(e.exerciseId);
      for (const m of ex?.primary ?? []) credit[m] = (credit[m] ?? 0) + e.sets.length;
      for (const m of ex?.secondary ?? []) credit[m] = (credit[m] ?? 0) + e.sets.length / 2;
    }
  for (const m of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<Muscle>) {
    expect(after[m] ?? 0, `${label} ${m}`).toBe((before[m] ?? 0) + (credit[m] ?? 0));
    expect(after[m] ?? 0, `${label} ${m}`).toBeLessThanOrEqual(VOLUME_HARD_CAP);
    if (muscles.includes(m) && (credit[m] ?? 0) > 0)
      expect(after[m] ?? 0, `${label} ${m}`).toBeLessThanOrEqual(cap);
  }
  // `planned` is the week as scheduled, its core fill on (neutralInput drops the fill only for the
  // focus's minutes, spec §4.4): the abs the fill schedules count, and stay within the cap.
  const scheduled = volume(projectWeek({ ...input, noFill: false, focus: r.focus }, keys));
  for (const row of r.rows) {
    expect(row.planned, label).toBe(scheduled[row.muscle] ?? 0);
    if ((credit[row.muscle] ?? 0) > 0) expect(row.planned, label).toBeLessThanOrEqual(cap);
  }
}

const SETS_1_2: Muscle[][] = FOCUSABLE.flatMap((a, i) => [
  [a],
  ...FOCUSABLE.slice(i + 1).map((b) => [a, b]),
]);
const SETS_3: Muscle[][] = FOCUSABLE.flatMap((a, i) =>
  FOCUSABLE.slice(i + 1).flatMap((b, j) => FOCUSABLE.slice(i + j + 2).map((c) => [a, b, c])),
);

describe("the §7.4 invariants on every template, level and length", () => {
  it("counts 78 sets of one or two muscles and 220 of three", () => {
    expect(SETS_1_2).toHaveLength(78);
    expect(SETS_3).toHaveLength(220);
  });
  for (const templateKey of ["ul4", "ulppl5"] as const)
    for (const level of ["novice", "intermediate", "advanced"] as Level[])
      it(`holds for ${templateKey} ${level}`, () => {
        for (const minutes of [45, 60, 75, 90]) {
          const input = neutralInput(base({ templateKey, level }), minutes);
          const plain = projectWeek(input, keysOf(templateKey));
          for (const muscles of minutes === 60 ? [...SETS_1_2, ...SETS_3] : SETS_1_2)
            checkInvariants(input, plain, muscles);
        }
      }, 120_000);
});

describe("a joint's week is not part of the neutral week (§7.1)", () => {
  const NOW = new Date("2026-11-04T12:00:00.000Z");
  const pain = (painSite: Joint) =>
    painBlocks(
      [
        {
          exerciseId: "barbell-bench-press",
          pain: 7,
          painKind: "acute" as const,
          painSite,
          isWarmup: true,
          completedAt: NOW.toISOString(),
        },
      ],
      NOW,
    );

  for (const templateKey of ["ul4", "ulppl5"] as const)
    it.each(["shoulder", "knee", "elbow"] as const)(`${templateKey}, %s`, (joint) => {
      const clean = neutralInput(base({ templateKey }), 75);
      const neutral = neutralInput(base({ templateKey, ...pain(joint) }), 75);
      expect(neutral.painJoints?.size).toBe(0);
      expect(neutral.painFlags.size).toBe(0);
      expect(neutral.painReturn).toBeUndefined();
      const keys = keysOf(templateKey);
      expect(volume(projectWeek(neutral, keys))).toEqual(volume(projectWeek(clean, keys)));
      for (const muscles of [["chest"], ["triceps"], ["calves"]] as Muscle[][]) {
        const a = focusFor(neutral, muscles);
        const b = focusFor(clean, muscles);
        expect(a.placements).toEqual(b.placements);
        expect(a.rows).toEqual(b.rows);
      }
    });

  it("§7.4 holds while a joint blocks the real week: its own cards stay out of the comparison", () => {
    const neutral = neutralInput(base(), 60);
    const real = { ...neutral, ...pain("ankle") };
    const plain = projectWeek(real, KEYS);
    const r = focusFor(neutral, ["calves"]);
    expect(r.placements.some((x) => x.slotKey === "pull")).toBe(true);
    const week = projectWeek({ ...real, focus: r.focus }, KEYS);
    const fields = (x: PlannedSession) =>
      x.exercises
        .filter((e) => !isFocus(e))
        .map(({ itemKey, exerciseId, role, sets, restSec }) => ({
          itemKey,
          exerciseId,
          role,
          sets,
          restSec,
        }));
    let placementCard = false;
    week.forEach((s, i) => {
      const p = plain[i] as PlannedSession;
      expect(fields(s)).toEqual(fields(p));
      expect(sessionReasons(s.reasons)).toEqual(sessionReasons(p.reasons));
      placementCard ||=
        s.reasons.some((x) => x.ruleId === "pain.skip_joint") &&
        !p.reasons.some((x) => x.ruleId === "pain.skip_joint");
      for (const e of s.exercises.filter(isFocus))
        expect(exerciseById(e.exerciseId)?.primary).not.toContain("calves");
    });
    // The filter is what lets this pass: a placement on a slot the joint left alone adds the card.
    expect(placementCard).toBe(true);
  });
});

describe("special cases (§14.3)", () => {
  const input = base();

  it("keeps the focus muscle's own accessory in a short session and adds nothing", () => {
    const r = focusFor(input, ["triceps"]);
    const short = { ...input, slotKey: "push", minutesAvailable: 25, shortSession: true };
    const plain = buildSession(short);
    const kept = buildSession({ ...short, focus: r.focus });
    expect(kept.exercises.some(isFocus)).toBe(false);
    const pushdown = kept.exercises.find((e) => e.exerciseId === "cable-triceps-pushdown");
    expect(pushdown?.sets.length).toBeGreaterThanOrEqual(1);
    expect(kept.estimatedMinutes).toBeLessThanOrEqual(25);
    // Keeping the pushdown costs the lateral raise its last set: the only other difference. (The
    // plain session keeps the raise over the pec deck since audit W2: the bench already gives the
    // chest its sets, the raise is the side delts' only direct work.)
    expect(plain.exercises.map((e) => e.exerciseId)).toEqual([
      "overhead-press",
      "barbell-bench-press",
      "dumbbell-lateral-raise",
    ]);
    expect(kept.exercises.map((e) => e.exerciseId)).toEqual([
      "overhead-press",
      "barbell-bench-press",
      "cable-triceps-pushdown",
    ]);
    // Without the shortSession flag, the same 25 minutes drop the pushdown as before.
    expect(
      buildSession({ ...short, shortSession: false, focus: r.focus }).exercises.map(
        (e) => e.exerciseId,
      ),
    ).not.toContain("cable-triceps-pushdown");
  });

  it("drops the extra exercise, never a base set, when a stall swap lengthens the session", () => {
    // At 60 minutes the extra sets now take the plyo block's minutes (spec §4.4), which leaves room
    // for the swap; with the week's jumps done and 54 minutes the session is as tight as it was.
    const tight = { ...input, minutesAvailable: 54, plyoSessionsThisWeek: 2 };
    const r = focusFor(tight, ["hamstrings"]);
    expect(r.placements).toEqual([{ slotKey: "lower", muscle: "hamstrings", sets: 2 }]);
    const swap = {
      ...tight,
      slotKey: "lower",
      stallActions: new Map([["lower:2", "swap" as const]]),
    };
    const plain = buildSession(swap);
    const s = buildSession({ ...swap, focus: r.focus });
    expect(s.exercises.some(isFocus)).toBe(false);
    expect(s.exercises).toEqual(plain.exercises);
    expect(s.reasons).toContainEqual({
      ruleId: "focus.no_time",
      params: { muscle: "hamstrings", sets: 4 },
    });
  });

  it("trims the extra exercise to 2 sets before it drops it", () => {
    const r = focusFor(input, ["chest"]);
    const pull = (minutesAvailable: number) =>
      buildSession({ ...input, slotKey: "pull", minutesAvailable, focus: r.focus });
    const fly = (s: PlannedSession) => s.exercises.find(isFocus)?.sets.length;
    expect(fly(pull(60))).toBe(4);
    expect(fly(pull(51))).toBe(3);
    expect(fly(pull(49))).toBe(2);
    expect(fly(pull(48))).toBeUndefined();
    expect(pull(48).reasons).toContainEqual({
      ruleId: "focus.no_time",
      params: { muscle: "chest", sets: 4 },
    });
    expect(pull(48).exercises).toEqual(
      buildSession({ ...input, slotKey: "pull", minutesAvailable: 48 }).exercises,
    );
  });

  it("eases the extra exercise in a deload week like any other", () => {
    const r = focusFor(input, ["triceps"]);
    const s = buildSession({
      ...input,
      slotKey: "pull",
      deloadReason: "deload.scheduled",
      focus: r.focus,
    });
    const extra = s.exercises.find(isFocus);
    expect(extra?.sets.length).toBe(2);
    for (const set of extra?.sets ?? []) expect(set.targetRir).toBeGreaterThanOrEqual(3);
  });

  it("adds nothing for a sore triceps and keeps it a focus muscle", () => {
    const r = focusFor(input, ["triceps"]);
    const sore = { ...input, slotKey: "pull", painFlags: new Set<Muscle>(["triceps"]) };
    const s = buildSession({ ...sore, focus: r.focus });
    expect(s.exercises.some(isFocus)).toBe(false);
    expect(s.reasons).toContainEqual({ ruleId: "pain.skip_muscle", params: { muscle: "triceps" } });
    // Every focus muscle sore: the plan is the base plan.
    expect(s.exercises).toEqual(buildSession(sore).exercises);
    // Pain is not equipment: Forge keeps the muscle in its list.
    expect(focusExcluded(EXERCISES, FULL_GYM)).toEqual(new Set());
    const week = {
      monday: "2026-11-16",
      points: new Map<Muscle, number>(),
      basePlanned: {},
      measuredSince: () => true,
      excluded: focusExcluded(EXERCISES, FULL_GYM),
    };
    expect(chooseFocus({ muscles: [{ muscle: "triceps", since: "2026-11-09" }] }, week)).toEqual({
      muscles: [{ muscle: "triceps", since: "2026-11-09" }],
    });
  });

  it("picks the dumbbell overhead extension without a cable", () => {
    const equipment = new Set([...FULL_GYM].filter((q) => q !== "cable"));
    const noCable = { ...input, equipment };
    const r = focusFor(noCable, ["triceps"]);
    const s = buildSession({ ...noCable, slotKey: "pull", focus: r.focus });
    expect(s.exercises.find(isFocus)?.exerciseId).toBe("dumbbell-overhead-triceps-extension");
    expect(exerciseById("dumbbell-overhead-triceps-extension")).toMatchObject({
      longLengthBias: true,
      defaultRank: 53,
    });
  });

  it("keeps the same exercise for a slot and muscle across weeks", () => {
    const r = focusFor(input, ["triceps"]);
    const last = new Map([["pull:focus:triceps", "dumbbell-skull-crusher"]]);
    const s = buildSession({
      ...input,
      slotKey: "pull",
      lastExerciseForItem: last,
      focus: r.focus,
    });
    expect(s.exercises.find(isFocus)?.exerciseId).toBe("dumbbell-skull-crusher");
    expect(
      allocateFocus({
        input: { ...input, lastExerciseForItem: last },
        focus: ["triceps"],
        dose: new Map(),
      }).placements,
    ).toEqual(r.placements);
  });

  it("raises a target by the ladder's extra sets, never past the cap (§8)", () => {
    const at = (extra: number) =>
      allocateFocus({
        input: { ...input, minutesAvailable: 90 },
        focus: ["triceps"],
        dose: new Map(),
        extra: new Map([["triceps", extra]]),
      }).rows[0];
    const plain = at(0);
    expect(at(2)?.target).toBe((plain?.target ?? 0) + 2);
    expect(at(2)?.planned).toBeGreaterThan(plain?.planned ?? 0);
    expect(at(40)?.target).toBe(FOCUS.cap.intermediate);
  });
});

describe("the focus cards (§9, §14.2)", () => {
  const cards = CARDS.filter((c) => c.ruleId.startsWith("focus."));
  const holes = (t = "") => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

  it("uses plain words, no digits in titles, and the same params in both languages", () => {
    expect(cards.map((c) => c.ruleId).sort()).toEqual([
      "focus.choose",
      "focus.extra",
      "focus.ladder",
      "focus.no_time",
    ]);
    for (const c of cards) {
      for (const t of [c.titleVi, c.bodyVi, c.detailVi, c.titleEn, c.bodyEn, c.detailEn])
        expect(JARGON_PATTERN.test(t ?? ""), c.ruleId).toBe(false);
      expect(`${c.titleVi}${c.titleEn}`, c.ruleId).not.toMatch(/\d/);
      expect(holes(c.bodyEn), c.ruleId).toEqual(holes(c.bodyVi));
      expect(holes(c.detailEn), c.ruleId).toEqual(holes(c.detailVi));
    }
  });

  it("reads the builder's params", () => {
    const extra = explain({
      ruleId: "focus.extra",
      params: { muscle: "triceps", sets: 13.5, target: 14 },
    });
    expect(extra.bodyVi).toContain(MUSCLE_VI.triceps);
    expect(extra.bodyVi).toContain("13,5");
    expect(extra.bodyVi).not.toMatch(/[{}]|triceps/);
    const short = explain({ ruleId: "focus.no_time", params: { muscle: "chest", sets: 1 } });
    expect(short.bodyVi).toContain(MUSCLE_VI.chest);
    // A sentence never opens on the lower-case muscle.
    expect(short.bodyVi).toContain(". Nhóm ngực còn thiếu 1 hiệp so với mục tiêu.");
    expect(short.bodyVi).not.toMatch(/[{}]/);
  });
});
