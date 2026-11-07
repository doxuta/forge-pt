import {
  addDays,
  allocateFocus,
  type BuildSessionInput,
  buildSession,
  FOCUS,
  focusDose,
  fractionalSetsFromPlans,
  type GirthLog,
  isPlannedSession,
  type LastPerformance,
  lagSignals,
  MAX_SETS_PER_MUSCLE_PER_SESSION,
  type Muscle,
  neutralInput,
  type PlannedSession,
  placementOrder,
  projectWeek,
  type Reason,
  type SetLog,
  type Site,
  TEMPLATES,
  VOLUME_HARD_CAP,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import { APR, NOV } from "../../engine/test/fixtures.ts";
import { EXERCISES, exerciseById, FULL_GYM } from "../src/index.ts";

// Addendum §14.4: twelve weeks of the owner's ulppl5 at 60 minutes, priorities [chest, triceps,
// biceps] picked in week 1, every session done with every set at the top of its range. Week 3 has
// one "Tập nhẹ hơn" session, week 5 one 25-minute session, the ankle (21) is measured before week 6
// with the arm (31) and chest (82) as on every measuring day, week 7 is the scheduled deload, a
// sick day opens week 8, and the triceps hurt in week 9.
const PICKED: Muscle[] = ["chest", "triceps", "biceps"];
const START = "2026-11-09"; // week 1's Monday
const SLOTS = TEMPLATES.ulppl5.slots.map((s) => s.key);
const mondayOf = (week: number) => addDays(START, (week - 1) * 7);
const isFocus = (e: { itemKey: string }) => e.itemKey.includes(":focus:");
// The core fill (spec §4.4) takes the minutes the focus leaves, so it is extra like the focus.
const isFill = (e: { itemKey: string }) => e.itemKey.includes(":fill:");
const volume = (plans: PlannedSession[]) => fractionalSetsFromPlans(plans, exerciseById);

const BASE_INPUT: BuildSessionInput = {
  templateKey: "ulppl5",
  slotKey: "upper",
  level: "intermediate",
  goal: "gain",
  minutesAvailable: 60,
  equipment: FULL_GYM,
  catalog: EXERCISES,
  lastPerformance: new Map(),
  lastExerciseForItem: new Map(),
  // Every lift declared once at onboarding, so the first week has loads to log.
  declaredLoads: new Map(EXERCISES.map((e) => [e.id, { loadKg: 20, reps: 10 }])),
  painFlags: new Set(),
  plyoSessionsThisWeek: 0,
  hoursSinceLastSport: null,
  deloadReason: null,
  breakDays: null,
  moderateOnly: false,
  stallActions: new Map(),
};

/** The tape: wrist 15 once, then arm 31, chest 82 and waist 73 on the Sunday before every other
 * week; the ankle (21) joins on the Sunday before week 6. */
function girthsBefore(monday: string): Partial<Record<Site, GirthLog[]>> {
  const days = [1, 2, 4, 6, 8, 10, 12]
    .map((w) => addDays(mondayOf(w), -1))
    .filter((d) => d < monday);
  const of = (cm: number, from = "") => days.filter((d) => d >= from).map((day) => ({ day, cm }));
  return {
    wrist: of(15).slice(0, 1),
    arm: of(31),
    chest: of(82),
    waist: of(73),
    ankle: of(21, addDays(mondayOf(6), -1)),
  };
}

interface Done {
  day: string;
  plan: PlannedSession;
  logs: SetLog[];
  deload: boolean;
}

/** Every planned working set logged at the top of its range, at the planned load and RIR. */
function logsOf(plan: PlannedSession, day: string): SetLog[] {
  return plan.exercises.flatMap((e) =>
    e.sets.map((s, i) => ({
      id: `${day}:${e.itemKey}:${i}`,
      sessionId: `${day}:${plan.slotKey}`,
      exerciseId: e.exerciseId,
      setIndex: i,
      loadKg: s.loadKg,
      reps: s.targetReps[1],
      rir: s.targetRir,
      pain: null,
      isWarmup: false,
      completedAt: `${day}T10:00:00+07:00`,
    })),
  );
}

/** The history as the API reads it: last exercise per item, last performance per exercise. */
function history(done: readonly Done[]) {
  const lastExerciseForItem = new Map<string, string>();
  for (const slot of SLOTS)
    for (const e of done.findLast((d) => d.plan.slotKey === slot)?.plan.exercises ?? [])
      lastExerciseForItem.set(e.itemKey, e.exerciseId);
  const lastPerformance = new Map<string, LastPerformance>();
  for (const d of done.filter((x) => !x.deload))
    for (const e of d.plan.exercises) {
      const sets = d.logs.filter((l) => l.exerciseId === e.exerciseId);
      const first = e.sets[0];
      if (!first || sets.length === 0) continue;
      const from = e.reasons.find(
        (r) => r.ruleId === "illness.return" || r.ruleId === "readiness.easy",
      )?.params?.from;
      lastPerformance.set(e.exerciseId, {
        loadKg: sets.at(-1)?.loadKg ?? null,
        repRange: first.targetReps,
        targetRir: first.targetRir ?? 0,
        sets,
        calibration: e.reasons.some((r) => r.ruleId === "calibration.first_set"),
        missStreak: 0,
        afterBreak: false,
        easedFrom: typeof from === "number" ? from : null,
      });
    }
  return { lastExerciseForItem, lastPerformance };
}

/**
 * §7.4 for one session: the focus plan against the same input without focus. Focus outranks the
 * lower plyo block (spec §4.4), so the block may only lose sets or exercises for it, and then the
 * session may also say time.boxed.
 */
function sameBase(withFocus: PlannedSession, plain: PlannedSession, label: string) {
  const plyo = (x: PlannedSession) => x.exercises.filter((e) => e.role === "plyo");
  for (const e of plyo(withFocus)) {
    const was = plyo(plain).find((q) => q.itemKey === e.itemKey);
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
  const stepped = sets(withFocus) < sets(plain);
  const fields = (s: PlannedSession) =>
    s.exercises
      .filter((e) => !isFocus(e) && !isFill(e) && e.role !== "plyo")
      .map(({ itemKey, exerciseId, role, sets, restSec, reasons }) => ({
        itemKey,
        exerciseId,
        role,
        sets,
        restSec,
        reasons,
      }));
  const session = (rs: Reason[]) =>
    rs.filter(
      (x) =>
        !x.ruleId.startsWith("focus.") &&
        x.ruleId !== "pain.skip_muscle" &&
        x.ruleId !== "equipment.missing" &&
        !(stepped && x.ruleId === "time.boxed"),
    );
  expect(fields(withFocus), label).toEqual(fields(plain));
  expect(session(withFocus.reasons), label).toEqual(session(plain.reasons));
}

interface Week {
  week: number;
  dose: Record<string, 2 | 4>;
  order: Muscle[];
  points: Partial<Record<Muscle, number>>;
  placements: string[];
  sessions: PlannedSession[];
  plain: PlannedSession[];
}

/** Runs the twelve weeks, checking §7.4 on every session as it goes. */
function simulate(): Week[] {
  const neutral = neutralInput(BASE_INPUT, 60);
  const basePlanned = volume(projectWeek(neutral, SLOTS));
  const done: Done[] = [];
  const weeks: Week[] = [];
  for (let week = 1; week <= 12; week++) {
    const monday = mondayOf(week);
    const sickDay = week === 8 ? addDays(monday, -1) : null;
    const lag = lagSignals({
      today: monday,
      sex: "male",
      heightCm: 172,
      scans: [NOV, APR],
      girths: girthsBefore(monday),
      basePlanned,
    });
    const order = [...PICKED].sort(placementOrder(lag.points, basePlanned));
    const recent = done
      .filter((d) => d.day >= addDays(monday, -FOCUS.rampLookbackDays))
      .map(({ plan, logs }) => ({ plan, logs }));
    const dose = new Map(
      order.map((muscle) => [
        muscle,
        focusDose({
          muscle,
          monday,
          recent,
          sickWithin7: sickDay !== null,
          hardTwoOfThree: false,
          sleepMean7: 420,
        }),
      ]),
    );
    const { lastExerciseForItem } = history(done);
    const r = allocateFocus({
      input: { ...neutral, lastExerciseForItem },
      focus: order,
      dose,
    });
    const focus = { muscles: order, placements: r.placements, rows: r.rows };
    const sessions: PlannedSession[] = [];
    const plain: PlannedSession[] = [];
    for (const [i, slotKey] of SLOTS.entries()) {
      const day = addDays(monday, i);
      const label = `week ${week} ${slotKey}`;
      const short = week === 5 && slotKey === "push";
      const input: BuildSessionInput = {
        ...BASE_INPUT,
        ...history(done),
        slotKey,
        deloadReason: week === 7 ? "deload.scheduled" : null,
        easy: week === 3 && slotKey === "push",
        afterIllness: week === 8 && i === 0,
        painFlags: new Set(week === 9 ? (["triceps"] as Muscle[]) : []),
        ...(short && { minutesAvailable: 25, shortSession: true }),
      };
      const s = buildSession({ ...input, focus });
      const p = buildSession(input);
      expect(isPlannedSession(s), label).toBe(true);
      expect(s.estimatedMinutes, label).toBeLessThanOrEqual(input.minutesAvailable);
      const ids = s.exercises.map((e) => e.exerciseId);
      expect(new Set(ids).size, label).toBe(ids.length);
      for (const n of Object.values(volume([s])))
        expect(n, label).toBeLessThanOrEqual(MAX_SETS_PER_MUSCLE_PER_SESSION);
      const work = s.exercises.filter((e) => e.role !== "plyo");
      expect(
        work.reduce((n, e) => n + e.sets.length, 0),
        label,
      ).toBeLessThanOrEqual(FOCUS.sessionSets);
      for (const e of s.exercises.filter(isFocus))
        expect(exerciseById(e.exerciseId)?.riskClass, label).not.toBe("A");
      if (!short) sameBase(s, p, label);
      sessions.push(s);
      plain.push(p);
      done.push({ day, plan: s, logs: logsOf(s, day), deload: week === 7 });
    }
    // The week: only the extra exercises (the focus, and the fill on both sides) change any
    // muscle, the focus muscles stay under the cap.
    if (week !== 5) {
      const before = volume(plain);
      const after = volume(sessions);
      const credit: Partial<Record<Muscle, number>> = {};
      const add = (e: PlannedSession["exercises"][number], k: 1 | -1) => {
        const ex = exerciseById(e.exerciseId);
        for (const m of ex?.primary ?? []) credit[m] = (credit[m] ?? 0) + k * e.sets.length;
        for (const m of ex?.secondary ?? []) credit[m] = (credit[m] ?? 0) + (k * e.sets.length) / 2;
      };
      for (const e of sessions.flatMap((s) => s.exercises.filter((x) => isFocus(x) || isFill(x))))
        add(e, 1);
      for (const e of plain.flatMap((s) => s.exercises.filter(isFill))) add(e, -1);
      for (const m of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<Muscle>) {
        expect(after[m] ?? 0, `week ${week} ${m}`).toBe((before[m] ?? 0) + (credit[m] ?? 0));
        expect(after[m] ?? 0, `week ${week} ${m}`).toBeLessThanOrEqual(VOLUME_HARD_CAP);
        if (PICKED.includes(m))
          expect(after[m] ?? 0, `week ${week} ${m}`).toBeLessThanOrEqual(FOCUS.cap.intermediate);
      }
    }
    weeks.push({
      week,
      dose: Object.fromEntries(dose),
      order,
      points: Object.fromEntries(lag.points),
      placements: r.placements.map((p) => `${p.slotKey} ${p.muscle} ×${p.sets}`),
      sessions,
      plain,
    });
  }
  return weeks;
}

describe("twelve weeks of the owner's picks (§14.4)", () => {
  const weeks = simulate();
  const at = (w: number) => weeks[w - 1] as Week;
  const added = (s: PlannedSession) =>
    s.exercises.filter(isFocus).map((e) => `${e.itemKey} ${e.exerciseId} ×${e.sets.length}`);
  const of = (w: number, slot: string) =>
    at(w).sessions.find((s) => s.slotKey === slot) as PlannedSession;

  it("ramps at 2 sets in week 1, gives the full dose after, and 2 again after the sick day", () => {
    expect(weeks.map((w) => [...new Set(Object.values(w.dose))])).toEqual([
      [2],
      [4],
      [4],
      [4],
      [4],
      [4],
      [4],
      [2],
      [4],
      [4],
      [4],
      [4],
    ]);
    expect(at(1).placements).toEqual(["pull triceps ×2", "push biceps ×2", "pull chest ×2"]);
    expect(at(8).placements).toEqual(["pull chest ×2", "pull triceps ×2", "push biceps ×2"]);
  });

  it("orders the arms first until the ankle gives the chest its two points in week 6", () => {
    expect(at(5).points).toEqual({ biceps: 1, triceps: 1 });
    expect(at(6).points).toEqual({ biceps: 1, triceps: 1, chest: 2 });
    for (const w of [2, 3, 4, 5]) {
      expect(at(w).order).toEqual(["triceps", "biceps", "chest"]);
      // §14.3's 60-minute row for that order, the chest a set short.
      expect(at(w).placements).toEqual(["pull triceps ×4", "push biceps ×4", "pull chest ×3"]);
      expect(of(w, "upper").reasons).toContainEqual({
        ruleId: "focus.no_time",
        params: { muscle: "chest", sets: 1 },
      });
    }
    for (const w of [6, 7, 9, 10, 11, 12]) {
      expect(at(w).order).toEqual(["chest", "triceps", "biceps"]);
      expect(at(w).placements).toEqual([
        "pull chest ×4",
        "pull triceps ×3",
        "lower triceps ×2",
        "push biceps ×4",
      ]);
    }
  });

  it("builds §14.3's sessions in a full week, after the reorder too", () => {
    expect(added(of(2, "pull"))).toEqual([
      "pull:focus:triceps overhead-cable-triceps-extension ×4",
      "pull:focus:chest cable-fly ×3",
    ]);
    expect(added(of(2, "push"))).toEqual(["push:focus:biceps incline-dumbbell-curl ×4"]);
    expect(added(of(6, "pull"))).toEqual([
      "pull:focus:chest cable-fly ×4",
      "pull:focus:triceps overhead-cable-triceps-extension ×3",
    ]);
    expect(added(of(6, "lower"))).toEqual([
      "lower:focus:triceps overhead-cable-triceps-extension ×2",
    ]);
    expect(of(6, "pull").estimatedMinutes).toBe(60);
    // The jump block keeps box-jump 1x2 beside the extra sets, at 20 s work and 60 s rest a set.
    expect(of(6, "lower").estimatedMinutes).toBe(58);
  });

  it("eases the extra exercise on the easy day and in the deload week like every other", () => {
    expect(added(of(3, "push"))).toEqual(["push:focus:biceps incline-dumbbell-curl ×3"]);
    expect(of(3, "push").reasons).toContainEqual({ ruleId: "readiness.easy" });
    // Week 6's 4, 3, 2 and 4 sets, eased as the base sets are (4 → round(2.4) = 2).
    expect(at(7).sessions.flatMap(added)).toEqual([
      "lower:focus:triceps overhead-cable-triceps-extension ×1",
      "push:focus:biceps incline-dumbbell-curl ×2",
      "pull:focus:chest cable-fly ×2",
      "pull:focus:triceps overhead-cable-triceps-extension ×2",
    ]);
    for (const e of at(7).sessions.flatMap((s) => s.exercises.filter(isFocus)))
      expect(e.sets.every((x) => (x.targetRir ?? 0) >= 3)).toBe(true);
  });

  it("adds nothing to the 25-minute session and keeps the focus muscle's own accessory", () => {
    const short = of(5, "push");
    expect(short.exercises.some(isFocus)).toBe(false);
    // The week's short chest set is said in the full sessions, not in this one.
    expect(short.reasons.filter((r) => r.ruleId.startsWith("focus."))).toEqual([]);
    expect(of(5, "pull").reasons).toContainEqual({
      ruleId: "focus.no_time",
      params: { muscle: "chest", sets: 1 },
    });
    expect(short.estimatedMinutes).toBeLessThanOrEqual(25);
    expect(
      short.exercises.find((e) => e.exerciseId === "cable-triceps-pushdown")?.sets.length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("skips the sore triceps in week 9 and keeps it a priority", () => {
    expect(at(9).order).toContain("triceps");
    for (const s of at(9).sessions) {
      expect(s.exercises.some((e) => e.itemKey.endsWith(":focus:triceps"))).toBe(false);
      if (at(9).placements.some((p) => p.startsWith(`${s.slotKey} triceps`)))
        expect(s.reasons).toContainEqual({
          ruleId: "pain.skip_muscle",
          params: { muscle: "triceps" },
        });
    }
    expect(added(of(9, "pull"))).toEqual(["pull:focus:chest cable-fly ×4"]);
    expect(added(of(10, "pull"))).toContain(
      "pull:focus:triceps overhead-cable-triceps-extension ×3",
    );
  });

  it("keeps one exercise per slot and muscle, and its load rises", () => {
    const byPair = new Map<string, Array<{ week: number; id: string; kg: number | null }>>();
    for (const w of weeks)
      for (const s of w.sessions)
        for (const e of s.exercises.filter(isFocus))
          byPair.set(e.itemKey, [
            ...(byPair.get(e.itemKey) ?? []),
            { week: w.week, id: e.exerciseId, kg: e.sets[0]?.loadKg ?? null },
          ]);
    expect([...byPair.keys()].sort()).toEqual([
      "lower:focus:triceps",
      "pull:focus:chest",
      "pull:focus:triceps",
      "push:focus:biceps",
    ]);
    for (const [pair, list] of byPair) {
      expect(new Set(list.map((x) => x.id)).size, pair).toBe(1);
      // Loads outside the deload week and the easy day (the session after the sick day has no extra
      // exercise: it is Thân trên).
      const plain = list.filter((x) => x.week !== 7 && !(x.week === 3 && pair.startsWith("push")));
      const kg = plain.map((x) => x.kg as number);
      expect(
        kg.every((k) => typeof k === "number"),
        pair,
      ).toBe(true);
      for (let i = 1; i < kg.length; i++)
        expect(kg[i], `${pair} ${plain[i]?.week}`).toBeGreaterThanOrEqual(kg[i - 1] as number);
      expect(kg.at(-1), pair).toBeGreaterThan(kg[0] as number);
    }
  });
});
