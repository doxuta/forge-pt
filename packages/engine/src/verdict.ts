import { CHECKIN, ENERGY } from "./constants.ts";
import type { Goal } from "./domain.ts";
import type { GirthReading, Site } from "./girth.ts";
import { addDays, daysBetween } from "./time.ts";
import type { TrendPoint } from "./weight.ts";

/**
 * "Lên cơ hay lên mỡ": the last four weeks of weight, waist, limb girths and strength read
 * together. Each signal alone is noisy (water, the tape, one good day under the bar); together
 * they say which way the body is going. A Forge reading, not a body-fat measurement: it is shown
 * with what it rests on, and changes nothing by itself — the owner decides (e.g. a slower rate).
 */
export type VerdictKind =
  | "unclear" // under 3 weeks of weigh-ins (since any jump, gap or goal switch)
  | "lean_gain" // weight up, muscle signs up, fat not rising above its healthy level
  | "mixed_gain" // weight up, muscle signs up, waist rising with fat above its healthy level
  | "fat_gain" // weight up, waist rising with fat above its healthy level, no muscle sign
  | "gain_unknown" // weight up, no muscle sign, fat not rising above its healthy level
  | "held" // gain or lose goal held at maintenance: no direction to judge (health answers, BMI < 20)
  | "not_gaining" // gain goal, weight flat or down
  | "fat_loss" // lose goal, weight down, strength held
  | "muscle_risk" // lose goal, weight down, a main lift down
  | "not_losing" // lose goal, weight flat or up
  | "recomp_on_track" // recomp, muscle up, fat not rising above its healthy level
  | "recomp_fat" // recomp, waist rising with fat above its healthy level
  | "recomp_slow"; // recomp, no change seen yet

export interface BodyVerdict {
  kind: VerdictKind;
  /**
   * Average weight now minus four weeks ago, kg; null under 3 weeks of weigh-ins since the last
   * confirmed jump, gap or goal switch.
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
const MUSCLE_SITES: readonly Site[] = ["chest", "arm", "forearm", "thigh", "calf"];
/** A rise of the estimated max that counts: about one rep at the same load. A Forge choice. */
export const LIFT_UP = 0.025;
/** A fall that counts as losing strength: the stall rules' cut drop. */
export const LIFT_DOWN = 0.05;
const SPAN_DAYS = 28;
const MIN_DAYS = 21;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Trend kg now minus the trend nearest four weeks back (3–5 weeks, after any restart, gap or goal
 * switch), with the days between them; null when the weigh-ins do not span three weeks, or have
 * stopped for more than CHECKIN.gapDays (the last one then is no longer "now").
 */
function weightChange(trend: readonly TrendPoint[], today: string, since: string) {
  const last = trend.at(-1);
  if (!last) return null;
  const restart = trend.findLast((p) => p.restart || p.gap)?.day ?? "";
  const from = restart > since ? restart : since;
  const target = addDays(today, -SPAN_DAYS);
  let start: TrendPoint | null = null;
  for (const p of trend) {
    if (p.day < from || p.day > addDays(today, -MIN_DAYS) || p.day < addDays(today, -SPAN_DAYS - 7))
      continue;
    if (!start || Math.abs(daysBetween(p.day, target)) < Math.abs(daysBetween(start.day, target)))
      start = p;
  }
  // Both ends must be real: three weeks between them, and the last no older than a gap.
  if (
    !start ||
    daysBetween(start.day, last.day) < MIN_DAYS ||
    daysBetween(last.day, today) > CHECKIN.gapDays
  )
    return null;
  return { kg: round1(last.kg - start.kg), days: daysBetween(start.day, last.day) };
}

/**
 * Mean estimated max of the last 2 weeks against the points 3 to 6 weeks back (none before
 * `since`): a lifter in their first month still has a start to compare with.
 */
function liftChange(
  points: ReadonlyArray<{ day: string; e1rm: number }>,
  today: string,
  since: string,
) {
  const within = (from: number, to: number) =>
    points
      .filter(
        (p) => p.day >= since && p.day >= addDays(today, -to) && p.day <= addDays(today, -from),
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
  trend: readonly TrendPoint[];
  girths: readonly GirthReading[];
  lifts: ReadonlyArray<{ nameVi: string; points: ReadonlyArray<{ day: string; e1rm: number }> }>;
  /** The day the goal last switched: weeks before it are never judged by the new goal. */
  since?: string | null;
}): BodyVerdict {
  const since = x.since ?? "";
  const w = weightChange(x.trend, x.today, since);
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
    if (c >= LIFT_UP) liftsUp.push(l.nameVi);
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
