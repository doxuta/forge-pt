import { SINGLE_JOINT_PATTERNS, targetRirFor } from "./autoreg.ts";
import {
  AFTER_SPORT_NO_HEAVY_LOWER_HOURS,
  FOCUS,
  JUNK_SET_RIR,
  MAX_SETS_PER_MUSCLE_PER_SESSION,
  PLYO_MAX_PER_WEEK,
  PLYO_MIN_GAP_HOURS,
  PLYO_SKILL,
  PREGNANCY_NO_AUTO_CORE,
  REST_SEC,
  SESSION_TIME,
  STALL,
} from "./constants.ts";
import {
  type BlockRole,
  type Exercise,
  type Goal,
  type Joint,
  type Level,
  MAJOR_MUSCLES,
  MINOR_MUSCLES,
  type MovementPattern,
  type Muscle,
  type PlannedExercise,
  type PlannedSession,
  type Reason,
  type TemplateKey,
} from "./domain.ts";
import {
  applyDeload,
  breakAdjustment,
  ILLNESS_RETURN,
  LIFT_AWAY_DAYS,
  READINESS_EASY,
  type StallAction,
} from "./fatigue.ts";
import { type LastPerformance, nextPrescription } from "./progression.ts";
import { isLowerPlyo, rankSubstitutes, type SubstitutionContext } from "./substitution.ts";
import { type SessionSlot, type SlotItem, TEMPLATES } from "./templates.ts";
import { cutLoad } from "./units.ts";
import { fractionalSetsFromPlans, volumeBand } from "./volume.ts";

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
  /** Keyed by exerciseId: lifts ruled out by a painful joint (painBlocks); absent = none. */
  painJoints?: ReadonlyMap<string, Joint>;
  /** Keyed by exerciseId: lifts just back from a joint's week off, first session holds its load. */
  painReturn?: ReadonlyMap<string, Joint>;
  /** Plyometrics long-standing pain above 5 keeps away (plyoPainBlocks); absent = none. */
  painPlyo?: ReadonlySet<string>;
  plyoSessionsThisWeek: number;
  /** Hours since the start of the last session with a plyo block; absent or null = none. */
  hoursSinceLastPlyo?: number | null;
  /** Highest plyometric skill, gates included (plyoSkillCap); 0 = no block; absent = by level. */
  plyoMaxSkill?: 0 | 1 | 2 | 3;
  hoursSinceLastSport: number | null;
  deloadReason: "deload.scheduled" | "deload.reactive" | null;
  /** The training break whose ramp is on: days with no session at all (14+); null = none. */
  breakDays: number | null;
  /**
   * Per exercise id, the break that lift itself is back from. `days`: since it was last trained.
   * `off`: no session at all was done for 14+ days inside it, a real break: from 14 days its own
   * ramp (breakAdjustment), which runs from its first session back whatever the other lifts did
   * meanwhile, the sets cut too, and 90+ days calibrate again. Without it the lift was only out of
   * the plan while training went on (a rotation, a swap, a slot that came up late): eased from
   * LIFT_AWAY_DAYS, and then just its load and RIR. Any entry short of its ramp holds the lift
   * (no step): its first session after a week with no training.
   * A lift absent here follows `breakDays`.
   */
  liftBreaks?: ReadonlyMap<string, { days: number; off: boolean }>;
  /** The first session after a day marked ill (a break of 14+ days wins over it). */
  afterIllness?: boolean;
  /** "Tập nhẹ hơn", chosen by the lifter after a short night or on a sick day (readiness.easy). */
  easy?: boolean;
  moderateOnly: boolean;
  /** Screening: lying, hanging and rollout core lifts are never picked, only swapped in. */
  pregnantOrBreastfeeding?: boolean;
  /** Keyed by itemKey; ignored in a deload week. */
  stallActions: ReadonlyMap<string, StallAction>;
  /** The week's focus (addendum §7.3): placements of every slot, and the muscles; absent = none. */
  focus?: {
    muscles: readonly Muscle[];
    placements: readonly FocusPlacement[];
    /** `unmet`: whole sets short of the target at full dose (absent = 0). */
    rows: ReadonlyArray<{ muscle: Muscle; target: number; planned: number; unmet?: number }>;
  };
  /** Asked for fewer minutes than the profile ("Buổi ngắn 25 phút"). */
  shortSession?: boolean;
  /** No core fill (neutralInput): the focus sees the minutes the base week truly leaves. */
  noFill?: boolean;
}

/** Extra sets of a focus muscle in one slot of the week (addendum §7.2). */
export interface FocusPlacement {
  slotKey: string;
  muscle: Muscle;
  sets: number;
}

/**
 * Whether "Tập nhẹ hơn" changes anything. A deload week or a break ramp already eases more than it
 * would, so on top of one it changes nothing more (and is not offered).
 */
export const easyApplies = (x: Pick<BuildSessionInput, "deloadReason" | "breakDays">): boolean =>
  x.deloadReason === null && x.breakDays === null;

const PLYO = { exercises: 2, sets: 3 };
const CALIBRATION_RIR = 3;
const MODERATE_MIN_RIR = 3;
const TIME_BOX = {
  plyoSets: 2,
  accessorySets: 2,
  secondarySets: 2,
  secondaryMinSets: 1,
  accessoryMinSets: 1,
  mainSets: 3,
  /** Minutes that never box a session: the week the time box reads its shares from. */
  unboxedMinutes: 10_000,
};

/**
 * How badly a muscle's weekly sets (fractional) fall short of its floor, for the time box (audit
 * W2). Each set under the floor costs more the further under it is (squared, so a cut spreads the
 * shortfall over muscles instead of starving one); above it a set still counts, less for each one
 * (diminishing returns, Pelland 2026).
 */
function sparePenalty(sets: number, floor: number): number {
  return Math.max(0, floor - sets) ** 2 + floor / Math.max(sets, 0.5);
}

interface Draft {
  itemKey: string;
  role: PlannedExercise["role"];
  ex: Exercise;
  setCount: number;
  swapped: boolean;
}

const byRank = (a: Exercise, b: Exercise) =>
  a.defaultRank - b.defaultRank || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function restSecFor(ex: Exercise): number {
  if (ex.pattern === "plyometric") return REST_SEC.plyometric;
  return SINGLE_JOINT_PATTERNS.includes(ex.pattern) ? REST_SEC.isolation : REST_SEC.compound;
}

/** The highest plyometric skill a lifter gets (spec §4.4); 0 = no plyo block. */
export function plyoSkillCap(x: {
  level: Level;
  /** Done sessions with a logged jump set; since the return when `sinceLongBreak`. */
  jumpSessions: number;
  pregnantOrBreastfeeding: boolean;
  bmi: number;
  weightKg: number;
  age: number;
  /** The break whose ramp is on (BuildSessionInput.breakDays); absent or null = none. */
  breakDays?: number | null;
  /** A break of PLYO_SKILL.relearnDays or more lies behind `jumpSessions`. */
  sinceLongBreak?: boolean;
}): 0 | 1 | 2 | 3 {
  if (x.pregnantOrBreastfeeding) return 0;
  if (x.bmi >= PLYO_SKILL.heavyBmi || x.weightKg >= PLYO_SKILL.heavyKg) return 1;
  if ((x.breakDays ?? 0) >= PLYO_SKILL.breakCapDays) return 1;
  const unlocks =
    x.level === "intermediate" || (x.level === "advanced" && x.sinceLongBreak === true);
  const byLevel = unlocks
    ? x.jumpSessions >= PLYO_SKILL.unlockSessions
      ? 3
      : 2
    : PLYO_SKILL.byLevel[x.level];
  return x.age >= PLYO_SKILL.olderAge ? (Math.min(byLevel, 2) as 1 | 2) : byLevel;
}

/** A real jump rather than a prep drill: the item a cut plyo block keeps (spec §4.4). */
export const isRealJump = (e: Exercise | undefined): boolean => e?.blockRole === "jump";

export function estimateMinutes(
  exercises: ReadonlyArray<{
    sets: { length: number };
    restSec: number;
    role?: PlannedExercise["role"];
  }>,
): number {
  return Math.ceil(rawMinutes(exercises) - 1e-9); // whole minutes, never under the raw estimate; 1e-9 absorbs float noise
}

function rawMinutes(exercises: Parameters<typeof estimateMinutes>[0]): number {
  let min = SESSION_TIME.warmupMin;
  let inPlyo = false;
  for (const e of exercises) {
    const plyo = e.role === "plyo";
    // The plyo block is one station: one transition for all its exercises.
    if (!(plyo && inPlyo)) min += SESSION_TIME.transitionMin;
    inPlyo = plyo;
    const work = plyo ? SESSION_TIME.plyoWorkSec : SESSION_TIME.workSec;
    min += (e.sets.length * (work + e.restSec)) / 60;
  }
  return min;
}

/**
 * Exercises that can carry a focus muscle's extra sets (addendum §7.3): one joint (abs: core; lats
 * and upper back also their pulls) with the muscle as a primary, never risk class A. The equipment
 * is checked where the exercise is picked.
 */
export const focusMatches =
  (m: Muscle) =>
  (e: Exercise): boolean =>
    (m === "abs"
      ? e.pattern === "core" &&
        e.coreType !== undefined && // swap-only lifts are never scheduled
        // A hold or carry logs no RIR, so the focus follow-up could never judge its effort.
        e.measure !== "seconds"
      : e.pattern === "isolation" ||
        (m === "lats" && e.pattern === "vertical_pull") ||
        (m === "upper_back" && e.pattern === "horizontal_pull")) &&
    e.primary.includes(m) &&
    e.riskClass !== "A";

/**
 * focusMatches in a slot: off the lower-body days abs takes no flexion lift, so the week's flexion
 * stays on those days, two sessions apart (spec §4.4: two flexion lifts more than 48 h apart).
 * ponytail: on a lower-body day within 48 h of the last flexion set the placement may still be one
 * (ul4's lower days sit 48 h apart at the closest). Upgrade path: the builder takes the gap.
 * A full-body session takes none either: every session is one, and two can sit a day apart.
 */
export const focusMatchesIn =
  (m: Muscle, slot: Pick<SessionSlot, "lowerBody" | "fullBody">) =>
  (e: Exercise): boolean =>
    focusMatches(m)(e) && ((slot.lowerBody && !slot.fullBody) || !isFlexion(e));

const LEG_MUSCLES: readonly Muscle[] = ["quads", "hamstrings", "glutes"];
const ANY_DAY_MUSCLES: readonly Muscle[] = ["biceps", "triceps", "calves", "abs"];

/** The sessions a focus muscle's extra sets may go in (addendum §7.2): legs on lower-body days only,
 * arms, calves and abs on any day, the rest of the upper body on the other days; any muscle in a
 * full-body session, which is both. */
export const focusSlotAllows = (
  m: Muscle,
  slot: Pick<SessionSlot, "lowerBody" | "fullBody">,
): boolean =>
  slot.fullBody === true ||
  (LEG_MUSCLES.includes(m) ? slot.lowerBody : ANY_DAY_MUSCLES.includes(m) || !slot.lowerBody);

const LEG_PATTERNS: readonly MovementPattern[] = ["squat", "hinge", "lunge"];
/**
 * A full-body session within 24 h of a hard sports session (spec §8.2: no heavy leg work then):
 * its leg lifts are left out, calves too (a match or a long run is theirs), since the programme
 * has no upper-body day to offer in its place as nextSlotKey does on a split.
 */
const legsRest = (slot: SessionSlot, hoursSinceLastSport: number | null): boolean =>
  slot.fullBody === true &&
  hoursSinceLastSport !== null &&
  hoursSinceLastSport < AFTER_SPORT_NO_HEAVY_LOWER_HOURS;
const isLegItem = (item: SlotItem): boolean =>
  (item.pattern !== undefined && LEG_PATTERNS.includes(item.pattern)) ||
  (item.muscle !== undefined && (LEG_MUSCLES.includes(item.muscle) || item.muscle === "calves"));

/** Focus exercises: a long-length bias first, then the catalog's rank. */
export const focusRank = (a: Exercise, b: Exercise): number =>
  Number(b.longLengthBias) - Number(a.longLengthBias) || byRank(a, b);

const FOCUS_MIN_SETS = 2;

/**
 * Core fill (spec §4.4): one core lift in the minutes left on push and pull days, and on the other
 * upper-body days (ulppl5 upper, ul4 upper_a and upper_b) from 75 minutes. 3 sets, as every abs item
 * of the templates: at 60 minutes ulppl5 then schedules 3 + 3 on lower and legs plus 3 + 3 here,
 * 12 abs sets, 10 once both fills step down to 2. Never a flexion lift, nor an abs focus lift there
 * (focusMatchesIn), so the week's flexion stays on the lower-body days, two sessions apart.
 * A full-body session (fb2, fb3) is a lower-body day here: it has its own abs item and no fill.
 */
const CORE_FILL = { sets: 3, upperMinutes: 75 };
/** Whether a slot gets the core fill at these minutes (spec §4.4). */
export const coreFillSlot = (slot: SessionSlot, minutes: number): boolean =>
  !slot.lowerBody &&
  (slot.key === "push" || slot.key === "pull" || minutes >= CORE_FILL.upperMinutes);
/**
 * The upper-body plyo drills a slot takes in its spare minutes (spec §4.10): push drills on push day,
 * throws on pull day, either on ul4's upper days from 75 minutes; none elsewhere (ulppl5's upper day
 * is not named by the spec, and a full-body session opens on its jump block).
 */
export const upperPlyoRoles = (
  templateKey: TemplateKey,
  slot: SessionSlot,
  minutes: number,
): readonly BlockRole[] =>
  slot.key === "push"
    ? ["push"]
    : slot.key === "pull"
      ? ["throw"]
      : templateKey === "ul4" && !slot.lowerBody && minutes >= CORE_FILL.upperMinutes
        ? ["push", "throw"]
        : [];
// ponytail: a swap-only core lift counts as flexion, as both of them (bicycle crunch, Russian
// twist) twist and flex alike (spec §3), so the 48 h gap sees one swapped in. Upgrade path: a
// swapOnly field beside a real coreType, if a swap-only lift ever is not flexion.
export const isFlexion = (e: Exercise): boolean =>
  e.coreType === "spinal_flexion" ||
  e.coreType === "hip_flexion" ||
  (e.pattern === "core" && e.coreType === undefined);
// ponytail: the light core lifts by id (spec §4.4: for novices and whoever wants it light, so not in
// an intermediate's rotation, and an above-novice fill takes one last; still a swap choice).
// Upgrade path: a catalog field if the list grows.
export const LIGHT_CORE: ReadonlySet<string> = new Set(["dead-bug", "bird-dog"]);
/** A swap-only core lift (spec §4.4: bicycle crunch, Russian twist): never scheduled, 3x20 at most. */
const swapOnly = (e: Exercise) => e.pattern === "core" && e.coreType === undefined;
const SWAP_ONLY_MAX_SETS = 3;

function pushUnique(reasons: Reason[], r: Reason): void {
  const key = JSON.stringify(r);
  if (!reasons.some((x) => JSON.stringify(x) === key)) reasons.push(r);
}

const trimTo = (n: number) => (e: PlannedExercise) =>
  e.sets.length > n ? { ...e, sets: e.sets.slice(0, n) } : e;

/** Builds one session of the program: picks exercises, loads, RIR, rest and fits it to the time. */
export function buildSession(input: BuildSessionInput): PlannedSession {
  return build(input, "boxed");
}

/**
 * How the time box models the week's other sessions (audit W2): `free` with no time limit;
 * `boxed` the earlier slots cut at the same minutes (see `weekOthers`); or the given sessions.
 * The free week alone let upper_a and upper_b each drop the reverse pec deck, counting on the
 * other's (ul4 advanced 60: rear delts 10 -> 4, floor 6).
 */
type OtherSessions = "free" | "boxed" | readonly PlannedSession[];

function build(input: BuildSessionInput, others: OtherSessions): PlannedSession {
  const { slotKey, level, deloadReason, breakDays } = input;
  const slot = TEMPLATES[input.templateKey].slots.find((s) => s.key === slotKey);
  if (!slot) throw new Error(`unknown slot ${input.templateKey}/${slotKey}`);

  const byId = new Map(input.catalog.map((e) => [e.id, e]));
  const ctx: SubstitutionContext = {
    equipment: input.equipment,
    painFlags: input.painFlags,
    ...(input.painJoints && { painJoints: input.painJoints }),
    goal: input.goal,
  };
  // After a sick day the loads and RIR are already eased, so "Tập nhẹ hơn" only takes the set off.
  const easy = input.easy === true && easyApplies(input);
  const b =
    breakDays !== null
      ? breakAdjustment(breakDays)
      : input.afterIllness
        ? ILLNESS_RETURN
        : easy
          ? READINESS_EASY
          : null;
  const easeReason: Reason =
    breakDays !== null
      ? { ruleId: "break.return", params: { days: breakDays, loadFactor: b?.loadFactor ?? 1 } }
      : input.afterIllness
        ? { ruleId: "illness.return" }
        : { ruleId: "readiness.easy" };
  // A lift's own break (liftBreaks) wins over the session's ease: its ramp when it has one (14+
  // days), else the session's (the training break, a sick day, "Tập nhẹ hơn").
  const ownDays = (id: string) => input.liftBreaks?.get(id)?.days ?? null;
  /** The lift's own ramp after a real break: what the session's headline is about. */
  const ownRampDays = (id: string) => {
    const own = input.liftBreaks?.get(id);
    return own?.off && breakAdjustment(own.days).weeks > 0 ? own.days : null;
  };
  const easeOf = (id: string) => {
    const own = input.liftBreaks?.get(id);
    const adj = own && breakAdjustment(own.days);
    if (own && adj && adj.weeks > 0 && (own.off || own.days >= LIFT_AWAY_DAYS)) {
      const reason: Reason = {
        ruleId: "break.return",
        params: { days: own.days, loadFactor: adj.loadFactor },
      };
      return own.off
        ? { ...adj, reason }
        : { ...adj, volumeFactor: 1, restartNovice: false, reason };
    }
    return b && { ...b, reason: easeReason };
  };
  const reasons: Reason[] = [];
  const used = new Set<string>();

  // A plyometric over the lifter's skill cap, or on a joint with long-standing pain above 5, is out
  // like a missing machine, a kept swap included (plyo.skipped says why when the block goes).
  const plyoSkill = input.plyoMaxSkill ?? PLYO_SKILL.byLevel[level];
  // Lifts Forge may pick by itself; a kept one (a hand swap) and the swap list are not limited.
  const auto = (e: Exercise) =>
    !(input.pregnantOrBreastfeeding === true && PREGNANCY_NO_AUTO_CORE.has(e.id));
  const fits = (e: Exercise) =>
    e.equipment.every((q) => input.equipment.has(q)) &&
    (e.pattern !== "plyometric" || (e.skill <= plyoSkill && !input.painPlyo?.has(e.id)));
  // Why pain rules this lift out; the joint first, since it is what the lifter said hurts.
  const painReason = (e: Exercise): Reason | undefined => {
    const joint = input.painJoints?.get(e.id);
    if (joint) return { ruleId: "pain.skip_joint", params: { joint } };
    const muscle = e.primary.find((m) => input.painFlags.has(m));
    return muscle ? { ruleId: "pain.skip_muscle", params: { muscle } } : undefined;
  };

  // Step 1: last time's exercise for this item if still usable, else the best-ranked match. A step
  // that then leaves the lift out for time takes back the pain reason pushed here (reasons.length).
  const pick = (
    itemKey: string,
    matches: (e: Exercise) => boolean,
    order: (a: Exercise, b: Exercise) => number = byRank,
  ): Exercise | Reason => {
    const last = byId.get(input.lastExerciseForItem.get(itemKey) ?? "");
    if (last && fits(last) && !painReason(last) && !used.has(last.id)) return last;
    const candidates = input.catalog.filter((e) => matches(e) && fits(e) && auto(e)).sort(order);
    const best = candidates.find((e) => !painReason(e) && !used.has(e.id));
    if (best) {
      // The lift it would have been left for pain: the change says why.
      const passed =
        (last && fits(last) ? painReason(last) : undefined) ??
        painReason(candidates[0] as Exercise);
      if (passed) pushUnique(reasons, passed);
      return best;
    }
    return (
      candidates.map(painReason).find((r) => r !== undefined) ?? { ruleId: "equipment.missing" }
    );
  };

  // Steps 1–2: one exercise per template item, sets by level (novice while restarting after 90+ days).
  const setLevel: Level = b?.restartNovice ? "novice" : level;
  // By item index, so an item filled after the others still sits in template order.
  const byItem: Array<Draft | undefined> = [];
  const place = (i: number, picked: Exercise) => {
    const item = slot.items[i];
    const itemKey = `${slotKey}:${i}`;
    let ex = picked;
    let swapped = false;
    if (deloadReason === null && input.stallActions.get(itemKey) === "swap") {
      // The stalled lift leaves the session (audit CODE-4), and a substitute that is a later item's
      // own exercise is taken only when nothing else is left, so the swap does not just trade places.
      used.add(picked.id);
      const reserved = new Set(
        slot.items.map((_, j) => input.lastExerciseForItem.get(`${slotKey}:${j}`)).slice(i + 1),
      );
      const subs = rankSubstitutes(ex, input.catalog, ctx, input.catalog.length)
        .map((s) => byId.get(s.exerciseId))
        .filter((s): s is Exercise => s !== undefined && !used.has(s.id) && auto(s));
      const sub = subs.find((s) => !reserved.has(s.id)) ?? subs[0];
      if (sub) {
        ex = sub;
        swapped = true;
      }
    }
    used.add(ex.id);
    byItem[i] = { itemKey, role: item.role, ex, setCount: item.sets[setLevel], swapped };
  };
  const matching = (item: SlotItem) => (e: Exercise) =>
    e.pattern !== "plyometric" &&
    (e.pattern !== "core" || e.coreType !== undefined) && // a swap-only core lift (spec §4.4)
    (item.pattern === undefined || e.pattern === item.pattern) &&
    (item.muscle === undefined || e.primary.includes(item.muscle));
  const missing: number[] = [];
  // The same reason the queue gives a split's moved lower day, so this session too keeps its turn
  // (the cycle steps over a session that carries it) and the legs come back with it next time.
  const noLegs = legsRest(slot, input.hoursSinceLastSport);
  if (noLegs)
    pushUnique(reasons, {
      ruleId: "sport.no_heavy_lower",
      params: { skipped: slotKey, hours: Math.floor(input.hoursSinceLastSport ?? 0) },
    });
  for (const [i, item] of slot.items.entries()) {
    // 0 sets = item not used at this level. Skip before pick (no `used`, no drop reason).
    if (item.sets[setLevel] === 0 || (noLegs && isLegItem(item))) continue;
    const picked = pick(`${slotKey}:${i}`, matching(item));
    if ("id" in picked) place(i, picked);
    else if (picked.ruleId === "equipment.missing") missing.push(i);
    else pushUnique(reasons, picked);
  }
  // A missing machine (leg extension, leg curl, lat pulldown): once every other item has its own
  // lift, the closest one left to the item's first choice takes its place, role and sets, on its
  // own rep range (loads and progression are kept per lift). Filled last, it never takes the lift
  // a later item would pick, which would only move the gap there. Muscles that still lose a set
  // say so.
  for (const i of missing) {
    const item = slot.items[i];
    const first = input.catalog.filter(matching(item)).sort(byRank)[0];
    const sub =
      first &&
      rankSubstitutes(first, input.catalog, ctx, input.catalog.length)
        .map((s) => byId.get(s.exerciseId))
        .find((s): s is Exercise => s !== undefined && !used.has(s.id) && auto(s));
    // Fractional sets of `m` the item's sets give through `e` (primary 1, secondary 0.5).
    const n = item.sets[setLevel];
    const credit = (e: Exercise | undefined, m: Muscle) =>
      e?.primary.includes(m) ? n : e?.secondary.includes(m) ? n / 2 : 0;
    for (const muscle of first ? [...first.primary, ...first.secondary] : [])
      if (credit(first, muscle) - credit(sub, muscle) >= 1)
        pushUnique(reasons, { ruleId: "volume.band", params: { muscle } });
    if (sub) place(i, sub);
    else pushUnique(reasons, { ruleId: "equipment.missing" });
  }
  const drafts = byItem.filter((d): d is Draft => d !== undefined);

  // Step 3: plyometric block at the start of a lower-body day.
  if (slot.lowerBody) {
    const allowed =
      input.plyoSessionsThisWeek < PLYO_MAX_PER_WEEK &&
      (input.hoursSinceLastSport === null ||
        input.hoursSinceLastSport >= AFTER_SPORT_NO_HEAVY_LOWER_HOURS) &&
      (input.hoursSinceLastPlyo ?? PLYO_MIN_GAP_HOURS) >= PLYO_MIN_GAP_HOURS &&
      !input.moderateOnly;
    const plyos: Draft[] = [];
    for (let i = 0; allowed && i < PLYO.exercises; i++) {
      const itemKey = `${slotKey}:plyo:${i}`;
      // Two real jumps when there are; a prep drill only fills in.
      const picked = pick(
        itemKey,
        isLowerPlyo,
        (a, b) => Number(isRealJump(b)) - Number(isRealJump(a)) || byRank(a, b),
      );
      if (!("id" in picked)) {
        if (picked.ruleId !== "equipment.missing") pushUnique(reasons, picked);
        break;
      }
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
    const setCount = swapOnly(ex) ? Math.min(d.setCount, SWAP_ONLY_MAX_SETS) : d.setCount;
    const repeat = (
      targetReps: [number, number],
      targetRir: number | null,
      loadKg: number | null,
    ) =>
      Array.from({ length: setCount }, () => ({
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
        sets: repeat(ex.repRange, null, null),
        substitutes: [],
        reasons: [{ ruleId: isLowerPlyo(ex) ? "plyo.block" : "plyo.upper" }],
      };
    const last = input.lastPerformance.get(ex.id) ?? null;
    if (ex.measure === "seconds") {
      // A hold or a carry (spec §4.7): no RIR, no calibration. A swapped-in one starts on its own
      // range with no load; a deload keeps last time's.
      // ponytail: the break ramp and "Tập nhẹ hơn" do not lighten a carry. Upgrade path: the
      // external branch's ease.
      const p = d.swapped
        ? { loadKg: null, repRange: ex.repRange, reason: null }
        : deloadReason !== null && last
          ? {
              loadKg: ex.loadType === "bodyweight" ? null : last.loadKg,
              repRange: ex.repRange,
              reason: { ruleId: deloadReason },
            }
          : nextPrescription(last, ex, null, 0, input.painReturn?.get(ex.id));
      return {
        ...shell,
        sets: repeat(p.repRange, null, p.loadKg),
        substitutes: [],
        reasons: [...(p.reason ? [p.reason] : []), ...swapReasons],
      };
    }
    if (ex.loadType === "bodyweight") {
      // No load to calibrate or ease: only the rep range moves, its bottom a rep lower each session
      // the lift keeps falling short and back once the reps reach it. A deload keeps last time's
      // range; a swapped-in lift starts on its own.
      const fresh = d.swapped || last === null;
      const p = fresh || deloadReason !== null ? null : nextPrescription(last, ex, null);
      const repRange = fresh ? ex.repRange : (p?.repRange ?? last.repRange);
      const decrease = p?.reason?.ruleId === "progression.decrease" ? [p.reason] : [];
      return {
        ...shell,
        sets: repeat(repRange, targetRirFor(ex), null),
        substitutes: [],
        reasons: [...decrease, ...swapReasons],
      };
    }

    // The RIR step 6b ends up asking for (break ramp, then moderate-only), so a load calibrated
    // from an e1RM is one the lifter can move for the bottom of the range at that RIR. A deload
    // keeps the same loads on purpose and is left out.
    const ease = easeOf(ex.id);
    const sessionRir = Math.max(
      targetRirFor(ex) + (ease?.rirDelta ?? 0),
      input.moderateOnly ? MODERATE_MIN_RIR : 0,
    );
    const p = nextPrescription(
      last,
      ex,
      input.declaredLoads.get(ex.id) ?? null,
      sessionRir,
      input.painReturn?.get(ex.id),
    );
    let { loadKg, repRange } = p;
    // Reasons of the branch that overrode the prescription; null keeps the prescription's reason.
    let override: Reason[] | null = null;
    const notBackYet = last !== null && !last.afterBreak;
    const stall = deloadReason === null ? input.stallActions.get(itemKey) : undefined;
    // What a long-standing pain asked for (a lighter load, or a rep lower) stands through a deload
    // and a stall reduce, as its card says.
    const chronic = p.reason?.ruleId === "pain.chronic";
    if (d.swapped || (ease?.restartNovice && notBackYet)) {
      loadKg = null;
      repRange = ex.repRange;
      override = [{ ruleId: "calibration.first_set" }, ...swapReasons];
    } else if (deloadReason !== null && last) {
      // A deload keeps last time's load and range, except what a long-standing pain asked for.
      loadKg = chronic ? p.loadKg : last.loadKg;
      repRange = chronic ? p.repRange : last.repRange;
      override = [{ ruleId: deloadReason }];
    } else if (stall === "reduce" && last && last.loadKg !== null) {
      // The level's cut (STALL): 10 %, an advanced lifter 5 %.
      loadKg = cutLoad(last.loadKg, STALL[input.level].reduceCut, ex);
      repRange = chronic ? p.repRange : last.repRange;
      // A step too coarse for the cut keeps the load (`held`), and the card says so.
      const params: Reason["params"] =
        loadKg === last.loadKg ? { step: "reduce", held: loadKg } : { step: "reduce" };
      override = [{ ruleId: "stall.detected", params }];
    }
    // The first session back from a break (the lift's own, or the session's) takes no step: it
    // starts from the load and the range last lifted, never from one the lifter has yet to lift.
    // Off again before a ramp was over, the load from before that ramp (the restore) is the one to
    // cut from, so a lift that comes up every few weeks is not cut lower each time.
    const breakDaysOf = ownDays(ex.id) ?? breakDays;
    const lifted = last?.loadKg ?? null;
    let withheld = false;
    if (breakDaysOf !== null && last && notBackYet && loadKg !== null && lifted !== null) {
      const step = p.reason?.ruleId === "progression.reps_first" || loadKg > lifted;
      if (step && p.reason?.ruleId !== "progression.restore") {
        loadKg = lifted;
        repRange = last.repRange;
        withheld = true;
      }
    }
    // "Tập nhẹ hơn" leaves accessories alone: 10 % of a small weight is a whole step or more.
    const easesLoad = ease?.reason.ruleId !== "readiness.easy" || d.role !== "accessory";
    if (ease && loadKg !== null && notBackYet && easesLoad) {
      // A step too coarse for the cut keeps the load: the session's raised RIR still eases it.
      // Back from a break the lift is never heavier than the last time it was lifted.
      const cut = cutLoad(loadKg, 1 - ease.loadFactor, ex);
      const eased = breakDaysOf !== null && lifted !== null ? Math.min(cut, lifted) : cut;
      if (eased !== loadKg) {
        const from = loadKg;
        loadKg = eased;
        withheld = false;
        override = [
          ...(override ?? []),
          // The load it eased from, so a later session can go straight back to it.
          { ruleId: ease.reason.ruleId, params: { ...ease.reason.params, from } },
        ];
      }
    }
    // A step held back with no cut to explain it says so (`held`, the load it stays at).
    if (withheld && breakDaysOf !== null && loadKg !== null)
      override = [
        ...(override ?? []),
        { ruleId: "break.return", params: { days: breakDaysOf, held: loadKg } },
      ];
    const painKept =
      p.reason?.ruleId === "pain.light" ||
      p.reason?.ruleId === "pain.chronic" ||
      p.reason?.ruleId === "pain.return";
    const kept = p.reason && (override === null || painKept) ? [p.reason] : [];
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

  const shellSession = (xs: PlannedExercise[]): PlannedSession => ({
    templateKey: input.templateKey,
    slotKey,
    nameVi: slot.nameVi,
    exercises: xs,
    estimatedMinutes: estimateMinutes(xs),
    deload: deloadReason !== null,
    reasons,
  });
  // The deload and the return-from-break ramp (or "Tập nhẹ hơn") ease the session after the time
  // box (Step 6b); their reasons lead the session's.
  if (deloadReason !== null) pushUnique(reasons, { ruleId: deloadReason });
  if (b) pushUnique(reasons, easeReason);
  // With no training break on, a lift in its own ramp after one still makes the session lighter:
  // the longest of them says so.
  const ownRamp = Math.max(0, ...drafts.flatMap((d) => ownRampDays(d.ex.id) ?? []));
  if (breakDays === null && ownRamp > 0)
    pushUnique(reasons, {
      ruleId: "break.return",
      params: { days: ownRamp, loadFactor: breakAdjustment(ownRamp).loadFactor },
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
  const secondaries = keysOf("secondary"); // last item first
  // Short sessions (45 min) keep a minimum dose: every accessory goes down to 1 set before any is
  // dropped, and core work is never dropped. It is the week's only direct abs volume and sits last
  // in every lower slot, so it would otherwise be the first item to go.
  // A short session the lifter asked for treats the focus muscles' own accessories the same way.
  const shortFocus = (e: PlannedExercise) =>
    input.shortSession === true &&
    e.role === "accessory" &&
    (byId.get(e.exerciseId)?.primary.some((m) => input.focus?.muscles.includes(m)) ?? false);
  const coreKeys = new Set(
    exercises
      .filter((e) => byId.get(e.exerciseId)?.pattern === "core" || shortFocus(e))
      .map((e) => e.itemKey),
  );
  const dropFirst = slot.items
    .flatMap((item, i) => (item.dropFirst ? [`${slotKey}:${i}`] : []))
    .filter((k) => !coreKeys.has(k));
  type Cut = (xs: PlannedExercise[]) => PlannedExercise[];
  // The plyo block steps down 2x3, 2x2, then 1x2 of its jump (spec §4.4), then goes.
  const plyoLadder: Cut[] = [
    (xs) => xs.map((e) => (e.role === "plyo" ? trimTo(TIME_BOX.plyoSets)(e) : e)),
    (xs) => {
      const plyos = xs.filter((e) => e.role === "plyo");
      const kept = plyos.find((e) => isRealJump(byId.get(e.exerciseId))) ?? plyos[0];
      return xs.filter((e) => e.role !== "plyo" || e === kept);
    },
  ];
  const noPlyo: Cut = (xs) => xs.filter((e) => e.role !== "plyo");
  const before = exercises;
  const over = (xs: PlannedExercise[]) => estimateMinutes(xs) > input.minutesAvailable;
  const drop =
    (k: string): Cut =>
    (xs) =>
      xs.filter((e) => e.itemKey !== k);
  const oneLess = (k: string, min: number): Cut | null => {
    const n = exercises.find((e) => e.itemKey === k)?.sets.length ?? 0;
    return n > min ? onItem(k, trimTo(n - 1)) : null;
  };
  const lookup = (id: string) => byId.get(id);
  // What a set of this slot is worth to the week (audit W2): the other sessions' weekly sets
  // (same lifts, no focus, fill or eases, which all come after the box). Built once, only for a
  // session the box cuts.
  // - `free`, or a short session the lifter asked for (its other sessions keep the profile's
  //   minutes, unknown here): the week with no time limit, which never boxes.
  // - `boxed`: the free week, then in template order each slot before this one cut at these
  //   minutes against the week so far, as its own build cuts it. A later slot so sees an earlier
  //   one as it is really cut and makes up what it dropped (the first slot cuts as before). Cutting
  //   every slot against the others' cuts instead would move the same sets twice the other way
  //   (ul4 45: side delts 8 -> 7).
  // - given sessions: those (one step of `boxed`).
  let othersShare: Partial<Record<Muscle, number>> | undefined;
  const weekOthers = () => {
    if (othersShare) return othersShare;
    const slots = TEMPLATES[input.templateKey].slots;
    const boxedWeek = others !== "free" && input.shortSession !== true;
    const model = (key: string, minutesAvailable: number, o: OtherSessions) =>
      build(
        {
          ...input,
          slotKey: key,
          level: setLevel,
          minutesAvailable,
          noFill: true,
          focus: undefined,
          shortSession: false,
          deloadReason: null,
          breakDays: null,
          liftBreaks: undefined,
          afterIllness: false,
          easy: false,
        },
        o,
      );
    let week: readonly PlannedSession[];
    if (typeof others !== "string") week = others;
    else {
      week = slots.map((s) => model(s.key, TIME_BOX.unboxedMinutes, "free"));
      const at = slots.findIndex((x) => x.key === slotKey);
      if (boxedWeek)
        for (const s of slots.slice(0, at)) {
          const w = week;
          week = w.map((p) => (p.slotKey === s.key ? model(s.key, input.minutesAvailable, w) : p));
        }
    }
    othersShare = fractionalSetsFromPlans(
      week.filter((p) => p.slotKey !== slotKey),
      lookup,
    );
    return othersShare;
  };
  const floorOf = (m: Muscle): number | null =>
    (MAJOR_MUSCLES as readonly Muscle[]).includes(m)
      ? volumeBand(level, "major").min
      : (MINOR_MUSCLES as readonly Muscle[]).includes(m)
        ? volumeBand(level, "minor").min
        : null; // front delts, forearms, adductors, lower back: no weekly band, nothing to protect
  // The week's loss from a cut: each muscle's weekly sets before and after it (the other sessions
  // as `weekOthers` models them), scored by `sparePenalty`. So a set comes from where the week has
  // the most to spare, not by role: lats over their floor go first, and an overhead press (side
  // delts half a set) before a lateral raise drops a set.
  const loss = (xs: PlannedExercise[], ys: PlannedExercise[]): number => {
    const share = weekOthers();
    const was = fractionalSetsFromPlans([shellSession(xs)], lookup);
    const now = fractionalSetsFromPlans([shellSession(ys)], lookup);
    let sum = 0;
    for (const [m, n] of Object.entries(was) as Array<[Muscle, number]>) {
      const floor = floorOf(m);
      if (floor === null || (now[m] ?? 0) >= n) continue;
      const rest = share[m] ?? 0;
      sum += sparePenalty(rest + (now[m] ?? 0), floor) - sparePenalty(rest + n, floor);
    }
    return sum;
  };
  // One stage: while over the minutes, the cut that loses the week least per minute it saves; but a
  // cut that alone is enough and loses no more than that one ends it (so the last minutes do not
  // take a whole lift when one more set would do, nor a set when a lift that fits costs less).
  const cheapest = (stage: () => Array<Cut | null>) => {
    while (over(exercises)) {
      type Pick = { ys: PlannedExercise[]; lost: number; perMinute: number };
      let step: Pick | null = null;
      let last: Pick | null = null;
      for (const cut of stage()) {
        if (!cut) continue;
        const ys = cut(exercises);
        const saved = rawMinutes(exercises) - rawMinutes(ys);
        if (saved <= 0) continue;
        const lost = loss(exercises, ys);
        const p = { ys, lost, perMinute: lost / saved };
        if (!step || p.perMinute < step.perMinute - 1e-12) step = p;
        if (!over(ys) && (!last || p.lost < last.lost - 1e-12)) last = p;
      }
      if (!step) return;
      const best = last && last.lost <= step.lost + 1e-12 ? last : step;
      exercises = best.ys;
    }
  };
  const setsOf = (k: string) => exercises.find((e) => e.itemKey === k)?.sets.length ?? 0;
  const otherSecondaries = secondaries.slice(0, -1); // the slot's first secondary always stays
  // ponytail: if every cut still overruns, the session is returned as short as the rules allow.
  for (const cut of [...plyoLadder, ...dropFirst.map(drop)]) {
    if (!over(exercises)) break;
    exercises = cut(exercises);
  }
  // Accessories down to 1 set, then out (core work never); secondaries down to 2, or out whole
  // (the first stays), wherever the week loses least. The plyo block counts 0 toward volume, and
  // accessories are the only direct abs, calf and delt work, so while it is in, no accessory goes
  // under 2 sets: plyo goes first (audit COMPUTED-2). Nor is a whole secondary lift dropped while
  // it is in: a full-body session at 45 minutes gave up its row and its overhead press to keep two
  // jump sets (no split's jump day has a secondary to drop, so theirs are as before).
  const trims = () => {
    const plyoIn = exercises.some((e) => e.role === "plyo");
    const accMin = plyoIn ? TIME_BOX.accessorySets : TIME_BOX.accessoryMinSets;
    return [
      ...accessories.map((k) => oneLess(k, accMin)),
      ...accessories
        .filter((k) => accMin === TIME_BOX.accessoryMinSets && !coreKeys.has(k) && setsOf(k) === 1)
        .map(drop),
      ...secondaries.map((k) => oneLess(k, TIME_BOX.secondarySets)),
      ...(plyoIn ? [] : otherSecondaries.filter((k) => setsOf(k) > 0).map(drop)),
    ];
  };
  cheapest(trims);
  if (over(exercises)) exercises = noPlyo(exercises);
  cheapest(trims);
  // Main lifts to 3 sets; below 45 min (the "Buổi ngắn 25 phút" button): one set per secondary,
  // then drop secondaries from the end, keeping the first. The main lift always stays.
  for (const cut of [
    ...keysOf("main").map((k) => onItem(k, trimTo(TIME_BOX.mainSets))),
    ...secondaries.map((k) => onItem(k, trimTo(TIME_BOX.secondaryMinSets))),
    ...otherSecondaries.map(drop),
  ]) {
    if (!over(exercises)) break;
    exercises = cut(exercises);
  }
  const countSets = (xs: PlannedExercise[]) => xs.reduce((n, e) => n + e.sets.length, 0);
  if (countSets(exercises) !== countSets(before)) {
    pushUnique(reasons, { ruleId: "time.boxed" });
    const was = fractionalSetsFromPlans([shellSession(before)], lookup);
    const now = fractionalSetsFromPlans([shellSession(exercises)], lookup);
    for (const [muscle, n] of Object.entries(was))
      if (n - (now[muscle as Muscle] ?? 0) >= 1)
        pushUnique(reasons, { ruleId: "volume.band", params: { muscle } });
  }

  // Step 6a: the week's focus placements of this slot fill the minutes the time box left, after
  // it, so no base exercise loses a set. Each goes before the first base accessory; over time the
  // plyo block steps down its ladder first (focus outranks it, spec §4.4), then the placement
  // shrinks to 2 sets, then goes. A short session the lifter asked for adds none.
  if (input.focus && !input.shortSession)
    for (const p of input.focus.placements.filter((x) => x.slotKey === slotKey)) {
      const itemKey = `${slotKey}:focus:${p.muscle}`;
      const said = reasons.length;
      const picked = pick(itemKey, focusMatchesIn(p.muscle, slot), focusRank);
      if (!("id" in picked)) {
        pushUnique(reasons, picked);
        continue;
      }
      used.add(picked.id);
      const row = input.focus.rows.find((r) => r.muscle === p.muscle);
      const target = row?.target ?? p.sets;
      const planned = row?.planned ?? p.sets;
      const draft = plan({
        itemKey,
        role: "accessory",
        ex: picked,
        setCount: p.sets,
        swapped: false,
      });
      let added: PlannedExercise = {
        ...draft,
        reasons: [
          { ruleId: "focus.extra", params: { muscle: p.muscle, sets: planned, target } },
          ...draft.reasons,
        ],
      };
      let xs = exercises;
      const withIt = (x: PlannedExercise) => {
        const at = xs.findIndex((e) => e.role === "accessory" && !e.itemKey.includes(":focus:"));
        return at < 0 ? [...xs, x] : [...xs.slice(0, at), x, ...xs.slice(at)];
      };
      for (const cut of [...plyoLadder, noPlyo]) {
        if (estimateMinutes(withIt(added)) <= input.minutesAvailable) break;
        xs = cut(xs);
      }
      while (
        estimateMinutes(withIt(added)) > input.minutesAvailable &&
        added.sets.length > FOCUS_MIN_SETS
      )
        added = trimTo(added.sets.length - 1)(added);
      if (estimateMinutes(withIt(added)) > input.minutesAvailable) {
        // Sets short of the target once this placement is gone.
        const sets = Math.ceil(target - planned + p.sets - 1e-9);
        reasons.length = said; // pick()'s pain reason went with the placement left out
        pushUnique(reasons, { ruleId: "focus.no_time", params: { muscle: p.muscle, sets } });
        continue;
      }
      if (countSets(xs) !== countSets(exercises)) pushUnique(reasons, { ruleId: "time.boxed" });
      exercises = withIt(added);
    }
  // What the week could not place reaches every session the muscle may use, once per muscle: no
  // exercise fits the equipment, or (when no placement here was dropped) the minutes ran out. A
  // short session the lifter asked for is about today, not the week, and says neither.
  if (input.focus && !input.shortSession)
    for (const r of input.focus.rows) {
      if (!focusSlotAllows(r.muscle, slot) || !r.unmet) continue;
      if (!input.catalog.some((e) => focusMatches(r.muscle)(e) && fits(e)))
        pushUnique(reasons, { ruleId: "equipment.missing" });
      else if (!reasons.some((x) => x.ruleId === "focus.no_time" && x.params?.muscle === r.muscle))
        pushUnique(reasons, {
          ruleId: "focus.no_time",
          params: { muscle: r.muscle, sets: r.unmet },
        });
    }

  // Step 6a': the core fill takes what the focus left (spec §4.4: main lifts, focus, the lower plyo
  // block, then the fill). It never cuts anything else: it steps down to 1 set, then is not added,
  // and says nothing (no time.boxed). A session with no lift of its own gets none.
  if (
    !input.noFill &&
    !input.shortSession &&
    coreFillSlot(slot, input.minutesAvailable) &&
    exercises.some((e) => e.role !== "plyo")
  ) {
    const itemKey = `${slotKey}:fill:0`;
    const light = (e: Exercise) => Number(level !== "novice" && LIGHT_CORE.has(e.id));
    const said = reasons.length;
    const picked = pick(
      itemKey,
      (e) => e.pattern === "core" && e.coreType !== undefined && !isFlexion(e),
      (a, b) => light(a) - light(b) || byRank(a, b),
    );
    if ("id" in picked) {
      let added = plan({
        itemKey,
        role: "accessory",
        ex: picked,
        setCount: CORE_FILL.sets,
        swapped: false,
      });
      const work = (xs: PlannedExercise[]) => countSets(xs.filter((e) => e.role !== "plyo"));
      const fitsIn = (x: PlannedExercise) =>
        estimateMinutes([...exercises, x]) <= input.minutesAvailable &&
        work([...exercises, x]) <= FOCUS.sessionSets &&
        Object.values(
          fractionalSetsFromPlans([shellSession([...exercises, x])], (id) => byId.get(id)),
        ).every((n) => n <= MAX_SETS_PER_MUSCLE_PER_SESSION);
      while (!fitsIn(added) && added.sets.length > 1) added = trimTo(added.sets.length - 1)(added);
      if (fitsIn(added)) {
        used.add(picked.id);
        exercises = [...exercises, added];
      } else reasons.length = said; // pick()'s pain reason went with the lift left out
    }
  }

  // Step 6a'': one upper-body plyo drill, 1x3 at the start of the session, in what the fill left
  // (spec §4.10: main lifts, focus, lower plyo, core fill, then this). It cuts nothing and says
  // nothing when it does not fit. Not a jump block: no weekly cap, no 48 h gap, no post-sport guard;
  // moderate-only and the skill cap (pregnancy at 0) still rule it out.
  // ponytail: all 3 sets or none, no step down. Upgrade path: the fill's fitsIn loop.
  const upperRoles = upperPlyoRoles(input.templateKey, slot, input.minutesAvailable);
  if (
    upperRoles.length > 0 &&
    !input.noFill &&
    !input.shortSession &&
    !input.moderateOnly &&
    exercises.some((e) => e.role !== "plyo")
  ) {
    const itemKey = `${slotKey}:plyo:0`;
    const said = reasons.length;
    const picked = pick(
      itemKey,
      (e) => e.blockRole !== undefined && upperRoles.includes(e.blockRole),
    );
    if ("id" in picked) {
      const added = plan({
        itemKey,
        role: "plyo",
        ex: picked,
        setCount: PLYO.sets,
        swapped: false,
      });
      if (estimateMinutes([added, ...exercises]) <= input.minutesAvailable) {
        used.add(picked.id);
        exercises = [added, ...exercises];
      } else reasons.length = said; // pick()'s pain reason went with the drill left out
    }
  }

  // Step 6b: deload, then the return-from-break ramp (or "Tập nhẹ hơn"), then moderate-only, then
  // rir.target. The deload and the ramp cut sets from the session the time box kept, so a deload
  // week is the normal week's exercises with fewer sets (spec §8.2): the minutes they free never
  // bring back plyo or an item the box dropped.
  if (deloadReason !== null) exercises = applyDeload(shellSession(exercises)).exercises;
  exercises = exercises.map((e) => {
    const ease = easeOf(e.exerciseId);
    if (!ease) return e;
    return {
      ...e,
      sets: e.sets
        .slice(0, Math.max(1, Math.round(e.sets.length * ease.volumeFactor)))
        .map((s) => ({
          ...s,
          targetRir: s.targetRir === null ? null : s.targetRir + ease.rirDelta,
        })),
    };
  });
  if (input.moderateOnly)
    exercises = exercises.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({
        ...s,
        targetRir: s.targetRir === null ? null : Math.max(s.targetRir, MODERATE_MIN_RIR),
      })),
    }));
  // The eases stack (a deload on a sick day's session, or on a calibration set), but never up to a
  // set the volume count would then throw away as junk.
  exercises = exercises.map((e) => ({
    ...e,
    sets: e.sets.map((s) => ({
      ...s,
      targetRir: s.targetRir === null ? null : Math.min(s.targetRir, JUNK_SET_RIR - 1),
    })),
  }));
  exercises = exercises.map((e) => {
    const rir = e.sets[0]?.targetRir ?? null;
    return rir === null
      ? e
      : { ...e, reasons: [...e.reasons, { ruleId: "rir.target", params: { rir } }] };
  });

  // Step 6c: "Tập nhẹ hơn" takes a set off after the time box, so the lighter plan is the same
  // exercises with fewer sets; before it, the freed minutes would keep an item the box drops.
  if (easy) {
    const { setsLess, minSetsToCut } = READINESS_EASY;
    exercises = exercises.map((e) =>
      e.sets.length >= minSetsToCut ? { ...e, sets: e.sets.slice(0, -setsLess) } : e,
    );
    pushUnique(reasons, { ruleId: "readiness.easy" });
  }

  // Step 7: up to 3 ranked substitutes per exercise, never one already in the session; a plyo or
  // core lift lists every valid one (spec §4.2), but a swap-only lift only on an item of 3 sets or
  // fewer, as the plan never changes its set count mid-session.
  const ids = new Set(exercises.map((e) => e.exerciseId));
  exercises = exercises.map((e) => {
    const ex = byId.get(e.exerciseId) as Exercise;
    const all = ex.pattern === "plyometric" || ex.pattern === "core";
    const substitutes = rankSubstitutes(ex, input.catalog, ctx, input.catalog.length)
      .map((x) => x.exerciseId)
      .filter((id) => !ids.has(id) && fits(byId.get(id) as Exercise))
      .filter((id) => e.sets.length <= SWAP_ONLY_MAX_SETS || !swapOnly(byId.get(id) as Exercise))
      .slice(0, all ? undefined : 3);
    return { ...e, substitutes };
  });

  return shellSession(exercises);
}

/**
 * The session to offer: `next`, or when nothing is left of it (pain on every lift, no machine for
 * any) the first slot after it with work to do, so an empty one never holds the rotation, carrying
 * why it was passed over. A lower-body slot stays out while the post-sport guard holds. With no
 * slot left, `next` stands and the card says to rest.
 */
export function offeredSlot<T extends { slotKey: string; reasons: Reason[] }>(
  next: T,
  input: BuildSessionInput,
): T {
  const planOf = (slotKey: string) => buildSession({ ...input, slotKey });
  const first = planOf(next.slotKey);
  if (first.exercises.length > 0) return next;
  const { slots } = TEMPLATES[input.templateKey];
  const at = slots.findIndex((s) => s.key === next.slotKey);
  const afterSport =
    input.hoursSinceLastSport !== null &&
    input.hoursSinceLastSport < AFTER_SPORT_NO_HEAVY_LOWER_HOURS;
  const reasons = [...next.reasons];
  const carry = (plan: PlannedSession) => {
    for (const r of plan.reasons) if (r.ruleId.startsWith("pain.skip")) pushUnique(reasons, r);
  };
  carry(first);
  for (let step = 1; step < slots.length; step++) {
    const slot = slots[(at + step) % slots.length];
    // A full-body slot still has its upper half to offer then (legsRest).
    if (!slot || (slot.lowerBody && !slot.fullBody && afterSport)) continue;
    const plan = planOf(slot.key);
    if (plan.exercises.length > 0) return { ...next, slotKey: slot.key, reasons };
    carry(plan);
  }
  return next;
}
