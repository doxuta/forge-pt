import { slopePoints } from "./checkin.ts";
import { CHECKIN, ENERGY } from "./constants.ts";
import type { Goal } from "./domain.ts";
import type { GirthReading, Site } from "./girth.ts";
import { addDays, daysBetween } from "./time.ts";
import type { WeighIn } from "./weight.ts";

/**
 * "Lên cơ hay lên mỡ": the last four weeks of weight, waist, limb girths and strength read
 * together. Each signal alone is noisy (water, the tape, one good day under the bar); together
 * they say which way the body is going. A Forge reading, not a body-fat measurement: it is shown
 * with what it rests on, and changes nothing by itself — the owner decides (e.g. a slower rate).
 */
export type VerdictKind =
  | "unclear" // under 3 weeks of weigh-ins (since any jump, gap or a goal switch's settling week)
  | "lean_gain" // weight up, muscle signs up, fat not rising above its healthy level
  | "mixed_gain" // weight up, muscle signs up, waist rising with fat above its healthy level
  | "fat_gain" // weight up, waist rising with fat above its healthy level, no muscle sign
  | "gain_unknown" // weight up, no muscle sign, fat not rising above its healthy level
  | "held" // gain or lose goal held at maintenance: no direction to judge (health answers, BMI < 20)
  | "not_gaining" // gain goal, weight flat, down, or up by under half the expected change
  | "fat_loss" // lose goal, weight down, strength held
  | "muscle_risk" // lose goal, weight down, a main lift down
  | "not_losing" // lose goal, weight flat, up, or down by under half the expected change
  | "recomp_on_track" // recomp, muscle up, fat not rising above its healthy level
  | "recomp_fat" // recomp, waist rising with fat above its healthy level
  | "recomp_slow"; // recomp, no change seen yet

export interface BodyVerdict {
  kind: VerdictKind;
  /**
   * The weight now against four weeks ago, kg: the median weigh-in of the latest weeks minus that of
   * the same weeks four weeks back; null under 3 weeks of weigh-ins since the last confirmed jump,
   * gap or goal switch's settling week, or with the newest over a week old.
   */
  weightChange: number | null;
  /** The change the goal's rate expects over the same span, kg (0 for recomp). */
  expectedChange: number;
  /** Waist now minus four weeks before, cm; null unless measured both times. */
  waistChange: number | null;
  /** Limb sites that grew past the tape's error. */
  sitesUp: Site[];
  /** Main lifts whose estimated max rose at least LIFT_UP, or fell at least LIFT_DOWN. */
  liftsUp: string[];
  liftsDown: string[];
}

/** Sites that grow with muscle (the waist and neck read fat, the wrist and ankle neither). */
const MUSCLE_SITES: readonly Site[] = ["chest", "shoulder", "arm", "forearm", "thigh", "calf"];
/** A rise of the estimated max that counts: about one rep at the same load. A Forge choice. */
export const LIFT_UP = 0.025;
/** A fall that counts as losing strength: the stall rules' cut drop. */
export const LIFT_DOWN = 0.05;
const SPAN_DAYS = 28;
const MIN_DAYS = 21;
const MIN_BUCKET_DAYS = 7;
const MAX_BUCKET_DAYS = 21;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round1 = (x: number) => Math.round(x * 10) / 10;
const median = (pts: readonly WeighIn[]) => {
  const kg = pts.map((p) => p.kg).sort((a, b) => a - b);
  return mean(kg.slice((kg.length - 1) >> 1, (kg.length >> 1) + 1));
};

/**
 * The median weigh-in of the last 3 weeks minus that of the same 3 weeks 28 days earlier, with the
 * days between them; with under 7 weeks of weigh-ins (after a restart, gap or goal switch) the
 * weeks shrink, 1 at the least, and under 5 they only sit as far apart as the weigh-ins reach.
 * Same-phase weeks, so a 28-day water wave cancels: a line through 21-28 days moved 1.7 kg in a week
 * with the cycle's phase (cutter-woman). Three weeks and a median, so one high week at either end
 * stays water: the smoothed average gave +0.2 kg where the weight rose 0.7 (gainer-undereats).
 * A switch's first days are water and glycogen, so it starts after them, as the check-in does. Null
 * unless the weigh-ins cover three weeks and the newest is at most a week old (inconsistent: "losing
 * fat" read off 12 days, 11 days stale).
 */
function weightChange(weighIns: readonly WeighIn[], today: string, since: string) {
  const back = addDays(today, -SPAN_DAYS - MAX_BUCKET_DAYS);
  const settled = since && addDays(since, CHECKIN.transitionDays);
  const pts = slopePoints(weighIns, settled > back ? settled : back, addDays(today, 1));
  const first = pts[0];
  const last = pts.at(-1);
  if (!first || !last || pts.length < 3 || last.day < addDays(today, -CHECKIN.gapDays)) return null;
  const covered = daysBetween(first.day, last.day);
  if (covered < MIN_DAYS) return null;
  const bucket = Math.max(MIN_BUCKET_DAYS, Math.min(MAX_BUCKET_DAYS, covered - SPAN_DAYS + 1));
  const old = pts.filter((p) => p.day < addDays(first.day, bucket));
  const now = pts.filter((p) => p.day > addDays(last.day, -bucket));
  const dayOf = (xs: WeighIn[]) => mean(xs.map((p) => daysBetween(first.day, p.day)));
  return { kg: round1(median(now) - median(old)), days: dayOf(now) - dayOf(old) };
}

/**
 * Mean estimated max of the last 2 weeks against the points 3 to 6 weeks back (none before
 * `since`): a lifter in their first month still has a start to compare with. An eased session
 * (lighter on purpose) is no test of strength in either span, as it restarts the stall window.
 */
export function liftChange(
  points: ReadonlyArray<{ day: string; e1rm: number; eased?: boolean }>,
  today: string,
  since: string,
) {
  const within = (from: number, to: number) =>
    points
      .filter(
        (p) =>
          !p.eased &&
          p.day >= since &&
          p.day >= addDays(today, -to) &&
          p.day <= addDays(today, -from),
      )
      .map((p) => p.e1rm);
  const now = within(0, 13);
  const before = within(MIN_DAYS, SPAN_DAYS + 13);
  if (now.length === 0 || before.length === 0) return null;
  return mean(now) / mean(before) - 1;
}

export function bodyVerdict(x: {
  goal: Goal;
  /** The rate the targets use after the safety caps, never the one picked: 0 when held at maintenance. */
  ratePctPerWeek: number;
  weightKg: number;
  /** With the newest waist, the fat level: waist / height from ENERGY.leanWhtr is above healthy. */
  heightCm: number | null;
  today: string;
  /** Every weigh-in, any status: the verdict reads the accepted ones, as the check-in does. */
  weighIns: readonly WeighIn[];
  girths: readonly GirthReading[];
  lifts: ReadonlyArray<{
    nameVi: string;
    points: ReadonlyArray<{ day: string; e1rm: number; eased?: boolean }>;
    /** Tuần calls it stalled right now: flat since its last step, so no sign of muscle now. */
    stalled?: boolean;
  }>;
  /**
   * The day the goal last switched: weeks before it are never judged by the new goal, and the
   * weight only from CHECKIN.transitionDays after it.
   */
  since?: string | null;
}): BodyVerdict {
  const since = x.since ?? "";
  const w = weightChange(x.weighIns, x.today, since);
  const dw = w?.kg ?? null;
  const weeks = (w?.days ?? SPAN_DAYS) / 7;
  const sign = x.goal === "lose" ? -1 : x.goal === "gain" ? 1 : 0;
  const expectedChange = round1((sign * x.ratePctPerWeek * x.weightKg * weeks) / 100);
  const waist = x.girths.find((g) => g.site === "waist");
  const waistChange = waist && waist.d4w !== null ? waist.d4w : null;
  const sitesUp = x.girths
    .filter((g) => MUSCLE_SITES.includes(g.site) && g.state === "up")
    .map((g) => g.site);
  const liftsUp: string[] = [];
  const liftsDown: string[] = [];
  for (const l of x.lifts) {
    const c = liftChange(l.points, x.today, since);
    if (c === null) continue;
    if (c >= LIFT_UP && !l.stalled) liftsUp.push(l.nameVi);
    else if (c <= -LIFT_DOWN) liftsDown.push(l.nameVi);
  }
  const base = { weightChange: dw, expectedChange, waistChange, sitesUp, liftsUp, liftsDown };
  if (dw === null) return { kind: "unclear", ...base };

  // Some fat comes with any gain: Forge speaks of it only once its level is above healthy (the
  // newest waist at least ENERGY.leanWhtr of the height; no waist or no height is not high) and
  // the waist still rises. Any rise counts there, under the tape's error too: at that level a
  // gainer is better told early.
  const fatHigh = !!waist?.last && !!x.heightCm && waist.last.cm / x.heightCm >= ENERGY.leanWhtr;
  const fatUp = fatHigh && waistChange !== null && waistChange > 0;
  const muscleUp = sitesUp.length > 0 || liftsUp.length > 0;
  // Moving the goal's way: at least half the expected change (water hides the rest).
  const half = Math.abs(expectedChange) / 2;
  let kind: VerdictKind;
  if (sign !== 0 && x.ratePctPerWeek === 0) {
    kind = "held";
  } else if (x.goal === "gain") {
    if (dw >= Math.max(0.2, half))
      kind = muscleUp ? (fatUp ? "mixed_gain" : "lean_gain") : fatUp ? "fat_gain" : "gain_unknown";
    else kind = "not_gaining";
  } else if (x.goal === "lose") {
    if (dw <= -Math.max(0.2, half)) kind = liftsDown.length > 0 ? "muscle_risk" : "fat_loss";
    else kind = "not_losing";
  } else {
    kind = fatUp ? "recomp_fat" : muscleUp ? "recomp_on_track" : "recomp_slow";
  }
  return { kind, ...base };
}
