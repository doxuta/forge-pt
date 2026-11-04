import type { BodyFinding, Check, GainReading } from "./analysis.ts";
import { focusMatches, focusRank } from "./builder.ts";
import { E1RM_GAIN_PCT_4W, FOCUS } from "./constants.ts";
import { type Exercise, type Level, MUSCLE_EN, MUSCLE_VI, type Muscle } from "./domain.ts";
import { detectStall } from "./fatigue.ts";
import { type GirthLog, readGirths, type Site } from "./girth.ts";
import type { FoodDay } from "./progress.ts";
import { addDays, daysBetween } from "./time.ts";
import { liftChange } from "./verdict.ts";

// Following a priority muscle up (addendum §8): the weekly input check, the judgment after 8
// weeks of a block and the escalation ladder. Pure; the caller replays it from stored data.

export const FOLLOW = {
  judgeDays: 56, // a block is judged from 8 weeks on (Hubal 2005)
  swellingDays: 21, // the tape skips the first 3 weeks of a block and of each dose step (Damas 2016)
  effort: { rir: 3, share: 0.8 }, // ≥ 80 % of the focus sets with 3 reps or fewer left
  proteinDays: 5, // of the last 7 at the floor
  stepDays: 28, // one ladder step per 4-week block
  stepSets: 2,
  stepShare: 0.3, // a step adds at most 30 % of the sets before it
} as const;

export type FocusInput = keyof GainReading["checklist"] | "effort" | "proteinDays";
export type FocusVerdict = "working" | "inputs_missing" | "not_working" | "too_early";

/**
 * §8's weekly input check: the §5.7 checklist, plus effort (≥ 80 % of the focus muscle's logged
 * working sets at 3 reps or fewer left) and protein at the floor on ≥ 5 of the last 7 days.
 * Unknown while the logs cannot tell either way.
 */
export function focusInputs(x: {
  checklist: GainReading["checklist"];
  focusRir: ReadonlyArray<number | null>; // the focus muscle's working sets, last 7 days
  week: readonly FoodDay[]; // the last 7 days
}): Record<FocusInput, Check> {
  const rir = x.focusRir.filter((r): r is number => r !== null);
  const hard = rir.filter((r) => r <= FOLLOW.effort.rir).length;
  const logged = x.week.filter((d) => d.proteinG !== null);
  const met = logged.filter((d) => (d.proteinG as number) >= d.targetProteinG).length;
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

/**
 * §8: a block is judged from 8 weeks after `since`. Weight on pace and the muscle's site `up`
 * (tape read from 3 weeks after the block's or the latest dose step's start, newest session within
 * FOCUS.tapeMaxAgeDays) or a focus lift up ≥ E1RM_GAIN_PCT_4W's low end: working. Otherwise any
 * input not met: inputs_missing (the plan stays). Site same or down and every focus lift stalled:
 * not_working. A site that cannot be read asks for the tape (inputs_missing, "tape"); mixed
 * evidence waits (too_early).
 */
export function judgeFocus(x: {
  today: string;
  since: string; // the block's first Monday
  steps: readonly string[]; // Mondays a dose step began (full dose, each ladder step)
  level: Level;
  muscle: Muscle;
  inputs: Record<FocusInput, Check>;
  girths: Partial<Record<Site, readonly GirthLog[]>>;
  lifts: ReadonlyArray<{ points: ReadonlyArray<{ day: string; e1rm: number }> }>; // focus exercises
}): { verdict: FocusVerdict; missing: Array<FocusInput | "tape"> } {
  if (daysBetween(x.since, x.today) < FOLLOW.judgeDays)
    return { verdict: "too_early", missing: [] };
  const missing = (Object.keys(x.inputs) as FocusInput[]).filter((k) => x.inputs[k] !== "ok");
  const site = focusSite(x.muscle);
  const lastStep = [x.since, ...x.steps].sort().at(-1) as string;
  const from = addDays(lastStep, FOLLOW.swellingDays);
  const logs = site ? (x.girths[site] ?? []).filter((l) => l.day >= from) : [];
  // A site whose newest session is older than FOCUS.tapeMaxAgeDays says nothing about now (§3).
  const fresh = logs.some((l) => daysBetween(l.day, x.today) <= FOCUS.tapeMaxAgeDays);
  const state =
    site && fresh ? readGirths({ [site]: logs }).find((r) => r.site === site)?.state : null;
  const low = E1RM_GAIN_PCT_4W[x.level][0] / 100;
  const liftUp = x.lifts.some((l) => (liftChange(l.points, x.today, x.since) ?? -1) >= low);
  // Growth with the weight on pace is working even while another input goes unlogged.
  if (x.inputs.weight === "ok" && (state === "up" || liftUp))
    return { verdict: "working", missing: [] };
  if (missing.length > 0) return { verdict: "inputs_missing", missing };
  const stalled =
    x.lifts.length > 0 &&
    x.lifts.every((l) =>
      detectStall(
        l.points.map((p) => ({ date: p.day, e1rm: p.e1rm })),
        1, // sessions are an input already met
      ),
    );
  if (site && state !== "same" && state !== "down")
    return { verdict: "inputs_missing", missing: ["tape"] };
  return { verdict: stalled ? "not_working" : "too_early", missing: [] };
}

/**
 * The escalation ladder (§8), replayed at each 4-week boundary from 8 weeks after `since` up to
 * `monday`: at a not_working boundary, +2 sets a week (≤ 30 % of the sets before, ≤ the cap); at
 * the cap, the next focus exercise instead. Never a set while the weight is below pace or losing.
 */
export function focusLadder(x: {
  since: string;
  monday: string; // this week's
  level: Level;
  target: number; // the muscle's target without the ladder (allocateFocus)
  at: (boundary: string) => { verdict: FocusVerdict; status: GainReading["status"] };
}): { extra: number; swaps: number; stepAt: string | null; swapNow: boolean } {
  const cap = FOCUS.cap[x.level];
  let extra = 0;
  let swaps = 0;
  let stepAt: string | null = null;
  let swapNow = false;
  for (let b = addDays(x.since, FOLLOW.judgeDays); b <= x.monday; b = addDays(b, FOLLOW.stepDays)) {
    const { verdict, status } = x.at(b);
    if (verdict !== "not_working" || status === "not_gaining" || status === "losing") continue;
    const now = x.target + extra;
    const add = Math.min(FOLLOW.stepSets, cap - now, Math.floor(FOLLOW.stepShare * now));
    if (add > 0) extra += add;
    else swaps++;
    stepAt = b;
    swapNow = add <= 0;
  }
  return { extra, swaps, stepAt, swapNow: swapNow && stepAt === x.monday };
}

/** The next focus exercise after `current` in focusRank order for this equipment (§8 step 6). */
export function nextFocusExercise(
  catalog: readonly Exercise[],
  equipment: ReadonlySet<string>,
  muscle: Muscle,
  current: string | null,
): string | null {
  const usable = catalog
    .filter((e) => focusMatches(muscle)(e) && e.equipment.every((q) => equipment.has(q)))
    .sort(focusRank);
  const i = usable.findIndex((e) => e.id === current);
  return (usable[i + 1] ?? usable[0])?.id ?? null;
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
    reason: { ruleId: "body.gain_cause" as const },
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
    const swap = x.ladder.swapNow;
    return {
      ...base,
      tone: "watch",
      title: { vi: "Nhóm ưu tiên chưa lên", en: "A priority muscle isn't growing yet" },
      body: swap
        ? {
            vi: `Đủ điều kiện mà ${vi} chưa lớn và sức nâng đứng yên, trong khi số hiệp đã tới mức tối đa. Forge đổi bài ưu tiên sang bài khác từ tuần này.`,
            en: `With everything in place your ${en} isn't growing and its lifts have stalled, while its sets are already at the most. Forge switches the priority exercise from this week.`,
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
