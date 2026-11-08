import {
  type BodyAnalysisInput,
  type BodyFinding,
  type Check,
  type GainReading,
  gainBasis,
} from "./analysis.ts";
import { focusMatches, focusRank } from "./builder.ts";
import type { TargetsView } from "./checkin.ts";
import { E1RM_GAIN_PCT_4W, FOCUS, MACROS, STALL } from "./constants.ts";
import { type Exercise, type Level, MUSCLE_EN, MUSCLE_VI, type Muscle } from "./domain.ts";
import { estimateE1rm } from "./e1rm.ts";
import { detectStall } from "./fatigue.ts";
import { scanDay } from "./focus.ts";
import { type GirthLog, readGirths, type Site } from "./girth.ts";
import type { InBodyScan } from "./inbody.ts";
import type { FoodDay, SleepLog } from "./progress.ts";
import { addDays, daysBetween } from "./time.ts";
import { liftChange } from "./verdict.ts";
import type { WeighIn } from "./weight.ts";

// Following a priority muscle up (addendum §8): the weekly input check, the judgment after 8
// weeks of a block and the escalation ladder. Pure; followFocus replays it from stored data.

export const FOLLOW = {
  judgeDays: 56, // a block is judged from 8 weeks on (Hubal 2005)
  swellingDays: 21, // the tape skips the first 3 weeks of a block and of each dose step (Damas 2016)
  effort: { rir: 3, share: 0.8 }, // ≥ 80 % of the focus sets with 3 reps or fewer left
  proteinDays: 5, // of the last 7 with enough protein
  stepDays: 28, // one ladder step per 4-week block
  stepSets: 2,
  stepShare: 0.3, // a step adds at most 30 % of the sets before it
} as const;

export type FocusInput = keyof GainReading["checklist"] | "effort" | "proteinDays";
export type FocusVerdict = "working" | "inputs_missing" | "not_working" | "too_early";

/**
 * §8's weekly input check: the §5.7 checklist, plus effort (≥ 80 % of the focus muscle's logged
 * working sets at 3 reps or fewer left) and enough protein (step 2's 1.6 g/kg, as a share of the
 * day's target) on ≥ 5 of the last 7 days. A kidney target is a ceiling: no logged day falls short
 * of it. Unknown while the logs cannot tell either way.
 */
export function focusInputs(x: {
  checklist: GainReading["checklist"];
  focusRir: ReadonlyArray<number | null>; // the focus muscle's working sets, last 7 days
  week: readonly FoodDay[]; // the last 7 days
  proteinGPerKg: number; // the target the days' grams were set by
}): Record<FocusInput, Check> {
  const rir = x.focusRir.filter((r): r is number => r !== null);
  const hard = rir.filter((r) => r <= FOLLOW.effort.rir).length;
  const logged = x.week.filter((d) => d.proteinG !== null);
  const { base, kidney } = MACROS.proteinGPerKg;
  const share = x.proteinGPerKg === kidney ? 0 : base / x.proteinGPerKg;
  const met = logged.filter((d) => (d.proteinG as number) >= share * d.targetProteinG).length;
  return {
    ...x.checklist,
    effort: rir.length === 0 ? "unknown" : hard >= FOLLOW.effort.share * rir.length ? "ok" : "no",
    proteinDays:
      met >= FOLLOW.proteinDays
        ? "ok"
        : logged.length - met > 7 - FOLLOW.proteinDays
          ? "no"
          : "unknown",
  };
}

/** The tape site that grows with a muscle; null for one the tape cannot see. */
export function focusSite(m: Muscle): Site | null {
  if (m === "biceps" || m === "triceps") return "arm";
  if (m === "chest" || m === "lats" || m === "upper_back") return "chest";
  if (m === "calves") return "calf";
  if (m === "quads" || m === "hamstrings" || m === "glutes" || m === "adductors") return "thigh";
  return null;
}

type FocusLift = { points: ReadonlyArray<{ day: string; e1rm: number }> };

/**
 * §8 at the Monday `today`, from 8 weeks after `since`. Weight on pace and the muscle's site `up`
 * or a focus lift up ≥ E1RM_GAIN_PCT_4W's low end over 4 weeks: working. An input not met this
 * week: inputs_missing (the plan stays). A site that cannot be read asks for the tape. Every input
 * met in each of the 8 weeks, the site `same` and every focus lift stalled over the last 4 weeks
 * (since the last step): not_working. Anything else waits (too_early).
 * The tape leaves out the 3 weeks after the block's start and after each dose step (swelling,
 * Damas 2016) and keeps the readings before them, so a judgment 4 weeks after a step still has
 * the reading before that step to compare with.
 */
export function judgeFocus(x: {
  today: string;
  since: string; // the block's first Monday
  steps: readonly string[]; // Mondays a dose step began (full dose, each ladder step)
  level: Level;
  muscle: Muscle;
  weekly: ReadonlyArray<Record<FocusInput, Check>>; // the inputs of the 8 Mondays up to today
  girths: Partial<Record<Site, readonly GirthLog[]>>;
  lifts: readonly FocusLift[]; // focus exercises
}): { verdict: FocusVerdict; missing: Array<FocusInput | "tape"> } {
  if (daysBetween(x.since, x.today) < FOLLOW.judgeDays)
    return { verdict: "too_early", missing: [] };
  const inputs = x.weekly.at(-1);
  if (!inputs) return { verdict: "too_early", missing: [] };
  const missing = (Object.keys(inputs) as FocusInput[]).filter((k) => inputs[k] !== "ok");
  const site = focusSite(x.muscle);
  const starts = [x.since, ...x.steps].filter((d) => d <= x.today).sort();
  const lastStep = starts.at(-1) as string;
  const swollen = (day: string) =>
    starts.some((d) => day >= d && day < addDays(d, FOLLOW.swellingDays));
  const logs = site ? (x.girths[site] ?? []).filter((l) => l.day < x.today && !swollen(l.day)) : [];
  // A site whose newest session is older than FOCUS.tapeMaxAgeDays says nothing about now (§3).
  const fresh = logs.some((l) => daysBetween(l.day, x.today) <= FOCUS.tapeMaxAgeDays);
  // Read from its newest session: the gate above decides if that is recent enough, not 14 days.
  const newest = logs
    .map((l) => l.day)
    .sort()
    .at(-1) as string;
  const state =
    site && fresh ? readGirths({ [site]: logs }, newest).find((r) => r.site === site)?.state : null;
  const low = E1RM_GAIN_PCT_4W[x.level][0] / 100;
  const liftUp = x.lifts.some((l) => (liftChange(l.points, x.today, x.since) ?? -1) >= low);
  // Growth with the weight on pace is working even while another input goes unlogged.
  if (inputs.weight === "ok" && (state === "up" || liftUp))
    return { verdict: "working", missing: [] };
  if (missing.length > 0) return { verdict: "inputs_missing", missing };
  if (site && state !== "same" && state !== "down" && state !== "up")
    return { verdict: "inputs_missing", missing: ["tape"] };
  // "Đầu vào đạt ≥ 8 tuần": one good week after weeks of missed inputs is not enough.
  const weeks = FOLLOW.judgeDays / 7;
  const metLong =
    x.weekly.length >= weeks &&
    x.weekly.slice(-weeks).every((w) => Object.values(w).every((c) => c === "ok"));
  const from = [lastStep, addDays(x.today, -FOLLOW.stepDays)].sort().at(-1) as string;
  const stalled =
    x.lifts.length > 0 &&
    x.lifts.every((l) =>
      detectStall(
        l.points.filter((p) => p.day >= from).map((p) => ({ date: p.day, e1rm: p.e1rm })),
        1, // sessions are an input already met
        // The 14-day rule at every level: this reads a 28-day window, where the trained levels'
        // 28-day span could almost never fit, and the ladder would never step (audit W1 left it).
        STALL.novice,
      ),
    );
  // §8: the site `same`; a site going down is not read as "not working" (more sets never chase it).
  const flat = site === null || state === "same";
  return { verdict: metLong && flat && stalled ? "not_working" : "too_early", missing: [] };
}

/**
 * The escalation ladder (§8), replayed at each 4-week boundary from 8 weeks after `since` up to
 * `monday`: at a not_working boundary, +2 sets a week (≤ 30 % of the sets before, ≤ the cap); at
 * the cap, the next focus exercise instead. Never a set while the weight is below pace or losing.
 * `at` judges a boundary knowing the steps taken before it.
 */
export function focusLadder(x: {
  since: string;
  monday: string; // this week's
  level: Level;
  target: number; // the muscle's target without the ladder (allocateFocus)
  at: (
    boundary: string,
    steps: readonly string[],
  ) => { verdict: FocusVerdict; status: GainReading["status"] };
}): {
  extra: number;
  swaps: number;
  steps: string[];
  stepAt: string | null;
  swapped: boolean; // the last step was a swap
  swapNow: boolean; // …taken this Monday
} {
  const cap = FOCUS.cap[x.level];
  let extra = 0;
  let swaps = 0;
  const steps: string[] = [];
  let swapped = false;
  for (let b = addDays(x.since, FOLLOW.judgeDays); b <= x.monday; b = addDays(b, FOLLOW.stepDays)) {
    const { verdict, status } = x.at(b, steps);
    if (verdict !== "not_working" || status === "not_gaining" || status === "losing") continue;
    const now = x.target + extra;
    const add = Math.min(FOLLOW.stepSets, cap - now, Math.floor(FOLLOW.stepShare * now));
    if (add > 0) extra += add;
    else swaps++;
    steps.push(b);
    swapped = add <= 0;
  }
  const stepAt = steps.at(-1) ?? null;
  return { extra, swaps, steps, stepAt, swapped, swapNow: swapped && stepAt === x.monday };
}

/** What followFocus replays: the stored history, every source before each Monday it reads. */
export interface FollowHistory {
  profile: Pick<BodyAnalysisInput["profile"], "goal" | "level" | "ratePctPerWeek" | "daysPerWeek">;
  programStart: string;
  proteinGPerKg: number; // this week's target per kg (MACROS)
  rateSwitch?: TargetsView["rateSwitch"];
  goalSwitch?: TargetsView["goalSwitch"];
  scans: readonly InBodyScan[];
  weighIns: readonly WeighIn[];
  foodDays: readonly FoodDay[];
  sleep: readonly SleepLog[];
  girths: Partial<Record<Site, readonly GirthLog[]>>;
  trainedDays: readonly string[]; // days with a done session
  flaggedDays: readonly string[]; // days marked ill, away or off
  /** Working sets logged in each muscle's focus items (`${slot}:focus:${m}`). */
  focusSets: Partial<
    Record<
      Muscle,
      ReadonlyArray<{
        day: string;
        exerciseId: string;
        loadKg: number | null;
        reps: number;
        rir: number | null;
        deload: boolean; // a light week's session: lighter and easier by plan
      }>
    >
  >;
}

export type FollowUp = {
  judged: ReturnType<typeof judgeFocus>;
  ladder: ReturnType<typeof focusLadder>;
};

/**
 * §8 for each priority muscle, replayed from the history: the inputs of each Monday from the data
 * before it, the ladder at every 4-week boundary, and the judgment of the latest boundary, which
 * holds until the next one (too_early before the first).
 */
export function followFocus(
  h: FollowHistory,
  x: {
    monday: string;
    muscles: ReadonlyArray<{ muscle: Muscle; since: string; target: number }>;
  },
): Map<Muscle, FollowUp> {
  const bases = new Map<string, ReturnType<typeof gainBasis>>();
  const basisAt = (monday: string) => {
    const hit = bases.get(monday);
    if (hit) return hit;
    const before = <T extends { day: string }>(xs: readonly T[]) =>
      xs.filter((d) => d.day < monday);
    const weeks = [4, 3, 2, 1].map((k) => {
      const weekStart = addDays(monday, -7 * k);
      const inWeek = (d: string) => d >= weekStart && d < addDays(weekStart, 7);
      return {
        weekStart,
        done: new Set(h.trainedDays.filter(inWeek)).size,
        target: h.profile.daysPerWeek,
        flaggedDays: h.flaggedDays.filter(inWeek).length,
      };
    });
    const b = gainBasis({
      today: monday,
      profile: h.profile,
      scans: h.scans.filter((s) => scanDay(s) < monday),
      weighIns: before(h.weighIns),
      foodDays: before(h.foodDays),
      sleep: before(h.sleep),
      targets: {
        weekChange: null,
        rateSwitch: h.rateSwitch,
        goalSwitch: h.goalSwitch,
        macros: { proteinGPerKg: h.proteinGPerKg },
      },
      training: { programStart: h.programStart, weeks },
    });
    bases.set(monday, b);
    return b;
  };
  const out = new Map<Muscle, FollowUp>();
  for (const { muscle, since, target } of x.muscles) {
    // A light week's sets are lighter and easier by plan: no lift point, and effort is read from
    // the hard week before it instead.
    const sets = (h.focusSets[muscle] ?? []).filter((t) => !t.deload);
    const lifts = [...new Set(sets.map((t) => t.exerciseId))].map((id) => {
      const best = new Map<string, number>();
      for (const t of sets)
        if (t.exerciseId === id && t.loadKg !== null && t.reps >= 1) {
          const e = estimateE1rm(t.loadKg, t.reps, t.rir ?? 0);
          if (e !== null && e > (best.get(t.day) ?? 0)) best.set(t.day, e);
        }
      return {
        points: [...best]
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([day, e1rm]) => ({ day, e1rm: Math.round(e1rm * 10) / 10 })),
      };
    });
    const within = (monday: string, back: number) =>
      sets.filter((t) => t.day < addDays(monday, -back) && t.day >= addDays(monday, -back - 7));
    const light = (monday: string) =>
      (h.focusSets[muscle] ?? []).some(
        (t) => t.deload && t.day < monday && t.day >= addDays(monday, -7),
      );
    const inputsAt = (monday: string) =>
      focusInputs({
        checklist: { ...basisAt(monday).checklist, protein: basisAt(monday).proteinFloor },
        focusRir: (light(monday) ? within(monday, 7) : within(monday, 0)).map((t) => t.rir),
        week: h.foodDays.filter((d) => d.day < monday && d.day >= addDays(monday, -7)),
        proteinGPerKg: h.proteinGPerKg,
      });
    const judge = (monday: string, steps: readonly string[]) =>
      judgeFocus({
        today: monday,
        since,
        // The full dose from the second week falls inside the block's own 3 swollen weeks.
        steps,
        level: h.profile.level,
        muscle,
        weekly: Array.from({ length: FOLLOW.judgeDays / 7 }, (_, i) =>
          addDays(monday, -7 * (FOLLOW.judgeDays / 7 - 1 - i)),
        )
          .filter((d) => d >= since)
          .map(inputsAt),
        girths: h.girths,
        lifts: lifts.map((l) => ({ points: l.points.filter((p) => p.day < monday) })),
      });
    let judged: FollowUp["judged"] = { verdict: "too_early", missing: [] };
    const ladder = focusLadder({
      since,
      monday: x.monday,
      level: h.profile.level,
      target,
      at: (b, steps) => {
        judged = judge(b, steps);
        return { verdict: judged.verdict, status: basisAt(b).status };
      },
    });
    out.set(muscle, { judged, ladder });
  }
  return out;
}

/**
 * The next focus exercise after `current` in focusRank order for this equipment (§8 step 6),
 * skipping `avoid` (the exercises the week already has, which a focus item never takes).
 */
export function nextFocusExercise(
  catalog: readonly Exercise[],
  equipment: ReadonlySet<string>,
  muscle: Muscle,
  current: string | null,
  avoid: ReadonlySet<string> = new Set(),
): string | null {
  const usable = catalog
    .filter((e) => focusMatches(muscle)(e) && e.equipment.every((q) => equipment.has(q)))
    .sort(focusRank);
  const i = usable.findIndex((e) => e.id === current);
  const after = [...usable.slice(i + 1), ...usable.slice(0, i + 1)];
  return (after.find((e) => !avoid.has(e.id)) ?? after[0])?.id ?? null;
}

const INPUT_NAME: Record<FocusInput | "tape", { vi: string; en: string }> = {
  weight: { vi: "cân tăng đúng nhịp", en: "weight on pace" },
  protein: { vi: "đạm đủ", en: "enough protein" },
  proteinDays: {
    vi: "đạm đủ ít nhất 5 ngày mỗi tuần",
    en: "enough protein at least 5 days a week",
  },
  sleep: { vi: "ngủ từ 7 giờ", en: "7+ hours of sleep" },
  sessions: { vi: "tập đủ buổi", en: "every workout" },
  effort: {
    vi: "hiệp ưu tiên dừng khi còn dư 1 đến 3 lần",
    en: "priority sets stopped 1 to 3 reps short",
  },
  tape: { vi: "đo lại vòng của nhóm này", en: "measuring this muscle's site again" },
};

/** The finding for one priority muscle's follow-up; null while too early. */
export function followFinding(x: {
  muscle: Muscle;
  judged: ReturnType<typeof judgeFocus>;
  ladder: ReturnType<typeof focusLadder>;
}): BodyFinding | null {
  const vi = MUSCLE_VI[x.muscle];
  const en = MUSCLE_EN[x.muscle];
  const Vi = vi.charAt(0).toLocaleUpperCase("vi") + vi.slice(1);
  const En = en.charAt(0).toUpperCase() + en.slice(1);
  const base = {
    id: `gain.focus.${x.muscle}`,
    area: "gain" as const,
    confidence: "medium" as const,
    evidence: [],
    reason: { ruleId: "focus.ladder" as const },
  };
  const { verdict, missing } = x.judged;
  if (verdict === "working")
    return {
      ...base,
      tone: "good",
      title: { vi: "Nhóm ưu tiên đang lên", en: "Your priority muscle is growing" },
      body: {
        vi: `${Vi} đang lớn hoặc mạnh lên sau khối ưu tiên: cứ tập như hiện tại.`,
        en: `${En} is growing or getting stronger in its priority block: keep training as you are.`,
      },
    };
  if (verdict === "inputs_missing") {
    const list = (lang: "vi" | "en") => missing.map((k) => INPUT_NAME[k][lang]).join(", ");
    return {
      ...base,
      tone: "watch",
      title: {
        vi: "Chưa đủ điều kiện để đánh giá nhóm ưu tiên",
        en: "Not enough in place to judge a priority muscle",
      },
      body: {
        vi: `Forge chưa đổi giáo án cho ${vi} vì còn thiếu điều kiện. Còn thiếu: ${list("vi")}.`,
        en: `Forge hasn't changed the plan for your ${en} as some things are still missing. Missing: ${list("en")}.`,
      },
      brief: {
        vi: `chưa đủ điều kiện để đánh giá ${vi}`,
        en: `not enough in place to judge your ${en}`,
      },
    };
  }
  if (verdict === "not_working") {
    const swap = x.ladder.swapped;
    return {
      ...base,
      tone: "watch",
      title: { vi: "Nhóm ưu tiên chưa lên", en: "A priority muscle isn't growing yet" },
      body: swap
        ? {
            vi: `Đủ điều kiện mà ${vi} chưa lớn và sức nâng đứng yên, trong khi số hiệp đã tới mức tối đa. Forge đã đổi bài ưu tiên sang bài khác, bắt đầu bằng hiệp thử tạ.`,
            en: `With everything in place your ${en} isn't growing and its lifts have stalled, while its sets are already at the most. Forge has switched the priority exercise, starting with a set to find the weight.`,
          }
        : x.ladder.extra > 0
          ? {
              vi: `Đủ điều kiện mà ${vi} chưa lớn và sức nâng đứng yên. Forge thêm cho ${vi} ${x.ladder.extra} hiệp mỗi tuần so với mục tiêu ban đầu.`,
              en: `With everything in place your ${en} isn't growing and its lifts have stalled. Forge adds ${x.ladder.extra} sets a week to your ${en} over its first goal.`,
            }
          : {
              vi: `Đủ điều kiện mà ${vi} chưa lớn và sức nâng đứng yên. Forge thêm hiệp ở mốc 4 tuần tiếp theo.`,
              en: `With everything in place your ${en} isn't growing and its lifts have stalled. Forge adds sets at the next 4-week mark.`,
            },
      brief: { vi: `${vi} chưa lên`, en: `your ${en} isn't growing yet` },
    };
  }
  return null;
}
