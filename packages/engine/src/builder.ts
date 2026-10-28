import { SINGLE_JOINT_PATTERNS, targetRirFor } from "./autoreg.ts";
import {
  AFTER_SPORT_NO_HEAVY_LOWER_HOURS,
  PLYO_MAX_PER_WEEK,
  REST_SEC,
  SESSION_TIME,
} from "./constants.ts";
import type {
  Exercise,
  Goal,
  Level,
  Muscle,
  PlannedExercise,
  PlannedSession,
  Readiness,
  Reason,
  TemplateKey,
} from "./domain.ts";
import { applyDeload, breakAdjustment, type StallAction } from "./fatigue.ts";
import { type LastPerformance, nextPrescription } from "./progression.ts";
import { rankSubstitutes, type SubstitutionContext } from "./substitution.ts";
import { TEMPLATES } from "./templates.ts";
import { roundToIncrement } from "./units.ts";
import { fractionalSetsFromPlans } from "./volume.ts";

export interface BuildSessionInput {
  templateKey: TemplateKey;
  slotKey: string;
  level: Level;
  goal: Goal;
  minutesAvailable: number;
  equipment: ReadonlySet<string>;
  catalog: readonly Exercise[];
  /** Keyed by exerciseId. */
  lastPerformance: ReadonlyMap<string, LastPerformance>;
  /** Keyed by itemKey (`${slotKey}:${index}` or `${slotKey}:plyo:${i}`). */
  lastExerciseForItem: ReadonlyMap<string, string>;
  /** Keyed by exerciseId. */
  declaredLoads: ReadonlyMap<string, { loadKg: number; reps: number }>;
  painFlags: ReadonlySet<Muscle>;
  plyoSessionsThisWeek: number;
  hoursSinceLastSport: number | null;
  readiness: Readiness;
  deloadReason: "deload.scheduled" | "deload.reactive" | null;
  breakDays: number | null;
  moderateOnly: boolean;
  /** Keyed by itemKey; ignored in a deload week. */
  stallActions: ReadonlyMap<string, StallAction>;
}

const PLYO = { exercises: 2, sets: 3, reps: [3, 5] as [number, number] };
const AMBER_SET_FACTOR = 0.8;
const CALIBRATION_RIR = 3;
const MODERATE_MIN_RIR = 3;
const STALL_REDUCE_FACTOR = 0.9;
const TIME_BOX = {
  plyoSets: 2,
  accessorySets: 2,
  secondarySets: 2,
  accessoryMinSets: 1,
  mainSets: 3,
};

interface Draft {
  itemKey: string;
  role: PlannedExercise["role"];
  ex: Exercise;
  setCount: number;
  swapped: boolean;
}

const byRank = (a: Exercise, b: Exercise) =>
  a.defaultRank - b.defaultRank || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function restSecFor(ex: Exercise): number {
  if (ex.pattern === "plyometric") return REST_SEC.plyometric;
  return SINGLE_JOINT_PATTERNS.includes(ex.pattern) ? REST_SEC.isolation : REST_SEC.compound;
}

function estimateMinutes(exercises: readonly PlannedExercise[]): number {
  let min = SESSION_TIME.warmupMin;
  for (const e of exercises)
    min += SESSION_TIME.transitionMin + (e.sets.length * (SESSION_TIME.workSec + e.restSec)) / 60;
  return Math.ceil(min - 1e-9); // whole minutes, never under the raw estimate; 1e-9 absorbs float noise
}

function pushUnique(reasons: Reason[], r: Reason): void {
  const key = JSON.stringify(r);
  if (!reasons.some((x) => JSON.stringify(x) === key)) reasons.push(r);
}

const trimTo = (n: number) => (e: PlannedExercise) =>
  e.sets.length > n ? { ...e, sets: e.sets.slice(0, n) } : e;

/** Builds one session of the program: picks exercises, loads, RIR, rest and fits it to the time. */
export function buildSession(input: BuildSessionInput): PlannedSession {
  const { slotKey, level, deloadReason, breakDays, readiness } = input;
  const slot = TEMPLATES[input.templateKey].slots.find((s) => s.key === slotKey);
  if (!slot) throw new Error(`unknown slot ${input.templateKey}/${slotKey}`);

  const byId = new Map(input.catalog.map((e) => [e.id, e]));
  const ctx: SubstitutionContext = {
    equipment: input.equipment,
    painFlags: input.painFlags,
    goal: input.goal,
  };
  const b = breakDays === null ? null : breakAdjustment(breakDays);
  const reasons: Reason[] = [];
  const used = new Set<string>();

  const fits = (e: Exercise) => e.equipment.every((q) => input.equipment.has(q));
  const painedMuscle = (e: Exercise) => e.primary.find((m) => input.painFlags.has(m));

  // Step 1: last time's exercise for this item if still usable, else the best-ranked match.
  const pick = (itemKey: string, matches: (e: Exercise) => boolean): Exercise | Reason => {
    const last = byId.get(input.lastExerciseForItem.get(itemKey) ?? "");
    if (last && fits(last) && !painedMuscle(last) && !used.has(last.id)) return last;
    const candidates = input.catalog.filter((e) => matches(e) && fits(e)).sort(byRank);
    const best = candidates.find((e) => !painedMuscle(e) && !used.has(e.id));
    if (best) return best;
    const muscle = candidates.map(painedMuscle).find((m) => m !== undefined);
    return muscle ? { ruleId: "pain.light", params: { muscle } } : { ruleId: "equipment.missing" };
  };

  // Steps 1–2: one exercise per template item, sets by level (novice while restarting after 90+ days).
  const setLevel: Level = b?.restartNovice ? "novice" : level;
  const drafts: Draft[] = [];
  for (const [i, item] of slot.items.entries()) {
    // 0 sets = item not used at this level. Skip before pick (no `used`, no drop reason) and before
    // the amber floor, which would otherwise bring it back as 1 set.
    if (item.sets[setLevel] === 0) continue;
    const itemKey = `${slotKey}:${i}`;
    const picked = pick(
      itemKey,
      (e) =>
        e.pattern !== "plyometric" &&
        (item.pattern === undefined || e.pattern === item.pattern) &&
        (item.muscle === undefined || e.primary.includes(item.muscle)),
    );
    if (!("id" in picked)) {
      pushUnique(reasons, picked);
      continue;
    }
    let ex = picked;
    let swapped = false;
    if (deloadReason === null && input.stallActions.get(itemKey) === "swap") {
      const sub = rankSubstitutes(ex, input.catalog, ctx, input.catalog.length)
        .map((s) => byId.get(s.exerciseId))
        .find((s) => s !== undefined && !used.has(s.id));
      if (sub) {
        ex = sub;
        swapped = true;
      }
    }
    used.add(ex.id);
    let setCount = item.sets[setLevel];
    if (readiness === "amber")
      setCount = Math.max(item.role === "main" ? 2 : 1, Math.round(setCount * AMBER_SET_FACTOR));
    drafts.push({ itemKey, role: item.role, ex, setCount, swapped });
  }
  if (readiness === "amber") pushUnique(reasons, { ruleId: "readiness.adjusted" });

  // Step 3: plyometric block at the start of a lower-body day.
  if (slot.lowerBody) {
    const allowed =
      input.plyoSessionsThisWeek < PLYO_MAX_PER_WEEK &&
      readiness !== "red" &&
      (input.hoursSinceLastSport === null ||
        input.hoursSinceLastSport >= AFTER_SPORT_NO_HEAVY_LOWER_HOURS) &&
      !input.moderateOnly;
    const plyos: Draft[] = [];
    for (let i = 0; allowed && i < PLYO.exercises; i++) {
      const itemKey = `${slotKey}:plyo:${i}`;
      const picked = pick(itemKey, (e) => e.pattern === "plyometric");
      if (!("id" in picked)) break;
      used.add(picked.id);
      plyos.push({ itemKey, role: "plyo", ex: picked, setCount: PLYO.sets, swapped: false });
    }
    if (plyos.length === 0) pushUnique(reasons, { ruleId: "plyo.skipped" });
    drafts.unshift(...plyos);
  }

  // Step 4: loads, rep ranges and target RIR.
  const plan = (d: Draft): PlannedExercise => {
    const { ex, itemKey } = d;
    const shell = { itemKey, exerciseId: ex.id, role: d.role, restSec: restSecFor(ex) };
    const repeat = (
      targetReps: [number, number],
      targetRir: number | null,
      loadKg: number | null,
    ) =>
      Array.from({ length: d.setCount }, () => ({
        targetReps: [targetReps[0], targetReps[1]] as [number, number],
        targetRir,
        loadKg,
      }));
    const swapReasons: Reason[] = d.swapped
      ? [{ ruleId: "stall.detected", params: { step: "swap" } }]
      : [];

    if (d.role === "plyo")
      return {
        ...shell,
        sets: repeat(PLYO.reps, null, null),
        substitutes: [],
        reasons: [{ ruleId: "plyo.block" }],
      };
    if (ex.loadType === "bodyweight")
      return {
        ...shell,
        sets: repeat(ex.repRange, targetRirFor(ex), null),
        substitutes: [],
        reasons: swapReasons,
      };

    const last = input.lastPerformance.get(ex.id) ?? null;
    // The RIR step 4b ends up asking for (break ramp, then moderate-only), so a load calibrated
    // from an e1RM is one the lifter can move for the bottom of the range at that RIR. Deload and
    // red readiness keep the same loads on purpose and are left out.
    const sessionRir = Math.max(
      targetRirFor(ex) + (b?.rirDelta ?? 0),
      input.moderateOnly ? MODERATE_MIN_RIR : 0,
    );
    const p = nextPrescription(last, ex, input.declaredLoads.get(ex.id) ?? null, sessionRir);
    let { loadKg, repRange } = p;
    // Reasons of the branch that overrode the prescription; null keeps the prescription's reason.
    let override: Reason[] | null = null;
    const notBackYet = last !== null && !last.afterBreak;
    const stall = deloadReason === null ? input.stallActions.get(itemKey) : undefined;
    if (d.swapped || (b?.restartNovice && notBackYet)) {
      loadKg = null;
      repRange = ex.repRange;
      override = [{ ruleId: "calibration.first_set" }, ...swapReasons];
    } else if (deloadReason !== null && last) {
      loadKg = last.loadKg;
      repRange = last.repRange;
      override = [{ ruleId: deloadReason }];
    } else if (stall === "reduce" && last && last.loadKg !== null) {
      loadKg = roundToIncrement(last.loadKg * STALL_REDUCE_FACTOR, ex.incrementKg, "down");
      repRange = last.repRange;
      override = [{ ruleId: "stall.detected", params: { step: "reduce" } }];
    }
    if (b && loadKg !== null && notBackYet) {
      const eased = roundToIncrement(loadKg * b.loadFactor, ex.incrementKg, "down");
      if (eased !== loadKg) {
        loadKg = eased;
        override = [
          ...(override ?? []),
          { ruleId: "break.return", params: { days: breakDays ?? 0, loadFactor: b.loadFactor } },
        ];
      }
    }
    const kept =
      p.reason && (override === null || p.reason.ruleId === "pain.light") ? [p.reason] : [];
    // An external lift without a load is a calibration set: start at RIR 3 (spec §8.2).
    const rir = loadKg === null ? Math.max(targetRirFor(ex), CALIBRATION_RIR) : targetRirFor(ex);
    return {
      ...shell,
      sets: repeat(repRange, rir, loadKg),
      substitutes: [],
      reasons: [
        ...kept,
        ...(override ?? []),
        // A flat lift on a cut keeps its prescription; the card says why it is not a stall.
        ...(stall === "keep" ? [{ ruleId: "progress.cut_expectation" } as const] : []),
      ],
    };
  };
  let exercises = drafts.map(plan);

  // Step 4b: deload / red readiness, then the return-from-break ramp, then moderate-only, then rir.target.
  const shellSession = (xs: PlannedExercise[]): PlannedSession => ({
    templateKey: input.templateKey,
    slotKey,
    nameVi: slot.nameVi,
    exercises: xs,
    estimatedMinutes: estimateMinutes(xs),
    deload: deloadReason !== null,
    reasons,
  });
  if (deloadReason !== null) {
    exercises = applyDeload(shellSession(exercises)).exercises;
    pushUnique(reasons, { ruleId: deloadReason });
  } else if (readiness === "red") {
    exercises = applyDeload(shellSession(exercises)).exercises;
    pushUnique(reasons, { ruleId: "readiness.adjusted" });
  }
  if (b && breakDays !== null) {
    exercises = exercises.map((e) => ({
      ...e,
      sets: e.sets
        .slice(0, Math.max(1, Math.round(e.sets.length * b.volumeFactor)))
        .map((s) => ({ ...s, targetRir: s.targetRir === null ? null : s.targetRir + b.rirDelta })),
    }));
    pushUnique(reasons, {
      ruleId: "break.return",
      params: { days: breakDays, loadFactor: b.loadFactor },
    });
  }
  if (input.moderateOnly)
    exercises = exercises.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({
        ...s,
        targetRir: s.targetRir === null ? null : Math.max(s.targetRir, MODERATE_MIN_RIR),
      })),
    }));
  exercises = exercises.map((e) => {
    const rir = e.sets[0]?.targetRir ?? null;
    return rir === null
      ? e
      : { ...e, reasons: [...e.reasons, { ruleId: "rir.target", params: { rir } }] };
  });

  // Step 6: trim to the available minutes, one change at a time, in the template's cut order.
  const keysOf = (role: PlannedExercise["role"]) =>
    exercises
      .filter((e) => e.role === role)
      .map((e) => e.itemKey)
      .reverse();
  const onItem =
    (key: string, f: (e: PlannedExercise) => PlannedExercise) => (xs: PlannedExercise[]) =>
      xs.map((e) => (e.itemKey === key ? f(e) : e));
  const accessories = keysOf("accessory");
  // Short sessions (45 min) keep a minimum dose: every accessory goes down to 1 set before any is
  // dropped, and core work is never dropped. It is the week's only direct abs volume and sits last
  // in every lower slot, so it would otherwise be the first item to go.
  const coreKeys = new Set(
    exercises.filter((e) => byId.get(e.exerciseId)?.pattern === "core").map((e) => e.itemKey),
  );
  const cuts: Array<(xs: PlannedExercise[]) => PlannedExercise[]> = [
    (xs) => {
      const firstPlyo = xs.find((e) => e.role === "plyo");
      return xs
        .filter((e) => e.role !== "plyo" || e === firstPlyo)
        .map((e) => (e.role === "plyo" ? trimTo(TIME_BOX.plyoSets)(e) : e));
    },
    ...accessories.map((k) => onItem(k, trimTo(TIME_BOX.accessorySets))),
    ...keysOf("secondary").map((k) => onItem(k, trimTo(TIME_BOX.secondarySets))),
    ...accessories.map((k) => onItem(k, trimTo(TIME_BOX.accessoryMinSets))),
    ...accessories
      .filter((k) => !coreKeys.has(k))
      .map((k) => (xs: PlannedExercise[]) => xs.filter((e) => e.itemKey !== k)),
    ...keysOf("main").map((k) => onItem(k, trimTo(TIME_BOX.mainSets))),
    (xs) => xs.filter((e) => e.role !== "plyo"),
  ];
  const before = exercises;
  // ponytail: if every cut still overruns, the session is returned as short as the rules allow.
  for (const cut of cuts) {
    if (estimateMinutes(exercises) <= input.minutesAvailable) break;
    exercises = cut(exercises);
  }
  const countSets = (xs: PlannedExercise[]) => xs.reduce((n, e) => n + e.sets.length, 0);
  if (countSets(exercises) !== countSets(before)) {
    pushUnique(reasons, { ruleId: "time.boxed" });
    const lookup = (id: string) => byId.get(id);
    const was = fractionalSetsFromPlans([shellSession(before)], lookup);
    const now = fractionalSetsFromPlans([shellSession(exercises)], lookup);
    for (const [muscle, n] of Object.entries(was))
      if (n - (now[muscle as Muscle] ?? 0) >= 1)
        pushUnique(reasons, { ruleId: "volume.band", params: { muscle } });
  }

  // Step 7: up to 3 ranked substitutes per exercise, never one already in the session.
  const ids = new Set(exercises.map((e) => e.exerciseId));
  exercises = exercises.map((e) => {
    const ex = byId.get(e.exerciseId) as Exercise;
    const substitutes = rankSubstitutes(ex, input.catalog, ctx, input.catalog.length)
      .map((x) => x.exerciseId)
      .filter((id) => !ids.has(id))
      .slice(0, 3);
    return { ...e, substitutes };
  });

  return shellSession(exercises);
}
