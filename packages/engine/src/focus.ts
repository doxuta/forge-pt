import {
  type BuildSessionInput,
  estimateMinutes,
  type FocusPlacement,
  focusMatches,
  focusMatchesIn,
  focusRank,
  focusSlotAllows,
  restSecFor,
} from "./builder.ts";
import {
  FOCUS,
  MAX_SETS_PER_MUSCLE_PER_SESSION,
  VOLUME_BAND,
  VOLUME_HARD_CAP,
} from "./constants.ts";
import {
  type Exercise,
  type Level,
  MAJOR_MUSCLES,
  MINOR_MUSCLES,
  type Muscle,
  type PlannedSession,
  type SetLog,
} from "./domain.ts";
import type { Sex } from "./energy.ts";
import type { FollowUp } from "./followup.ts";
import { buttMaxGirths, FRAME, LAG, LAG_SITES, type LagSite, lagGaps } from "./frame.ts";
import type { GirthLog, Site } from "./girth.ts";
import { INBODY_SEGMENTS, type InBodyScan, limbGap, morningScan } from "./inbody.ts";
import { TEMPLATES } from "./templates.ts";
import { addDays, daysBetween, localDate } from "./time.ts";
import { fractionalSetsFromPlans } from "./volume.ts";
import { projectWeek } from "./week.ts";

// Priority muscles (body-analysis addendum §6–§7): the lag signals, Forge's choice, the dose and
// where the extra sets go.

export const FOCUSABLE = [...MAJOR_MUSCLES, ...MINOR_MUSCLES] as const;

export type Confidence = "high" | "medium" | "low"; // copy: "chắc" / "khá chắc" / "có thể"

export interface LagSignal {
  muscle: Muscle;
  source: "tape" | "inbody";
  level: "clear" | "possible";
  confidence: Confidence;
  site?: Site; // tape only
  value: number; // tape: gap, pairwise d or shoulder ÷ chest; inbody: legs − arms (or arms − legs), points
  asOf: string; // newest day of the data used
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const round1 = (x: number) => Math.round(Number((x * 10).toPrecision(12))) / 10;

/** The median of a set of readings (wrist and ankle use every session, §5.2). */
export function median(xs: readonly number[]): number | null {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  if (s.length === 0) return null;
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

/**
 * Wrist or ankle (§5.2): the median of every session; while the newest reading is more than
 * FRAME.remeasureCm off the earlier median, that reading waits for a re-measure and the earlier
 * median stands. Shared by the analysis and lagSignals so the two never read different bones.
 */
export function boneCm(logs: readonly GirthLog[] | undefined): {
  cm: number | null;
  off: { newest: GirthLog; earlier: number } | null;
} {
  const all = [...(logs ?? [])].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const newest = all.at(-1);
  const earlier = median(all.slice(0, -1).map((l) => l.cm));
  const gap = newest && earlier !== null ? Math.abs(newest.cm - earlier) : 0;
  if (newest && earlier !== null && Number(gap.toPrecision(12)) > FRAME.remeasureCm)
    return { cm: earlier, off: { newest, earlier } };
  return { cm: median(all.map((l) => l.cm)), off: null };
}

/** The local day of a scan. */
export const scanDay = (scan: InBodyScan) => localDate(new Date(scan.measuredAt));

/** Per site: the mean of its own sessions in [L − 13, L], L = its newest session day; the
 * earlier window [L − 41, L − 28] for the "two windows" check; null when L < today − 35. */
export function siteWindow(
  logs: readonly GirthLog[],
  today: string,
): { last: string; now: number; before: number | null } | null {
  const last = logs.reduce<string | null>((m, l) => (m === null || l.day > m ? l.day : m), null);
  if (last === null || daysBetween(last, today) > FOCUS.tapeMaxAgeDays) return null;
  const within = (from: number, to: number) =>
    logs
      .filter((l) => l.day >= addDays(last, -to) && l.day <= addDays(last, -from))
      .map((l) => l.cm);
  const before = within(28, 41);
  return {
    last,
    now: round1(mean(within(0, 13))),
    before: before.length > 0 ? round1(mean(before)) : null,
  };
}

/** The newest scan with all five segments, if it is at most FOCUS.scanMaxAgeDays old. */
export function segmentScan(scans: readonly InBodyScan[], today: string): InBodyScan | null {
  const full = scans
    .filter((s) => s.lean && INBODY_SEGMENTS.every((k) => (s.lean?.[k].pct ?? 0) > 0))
    .sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt))[0];
  return full && daysBetween(scanDay(full), today) <= FOCUS.scanMaxAgeDays ? full : null;
}

/**
 * The "lean enough" gate of §5.3: the newest scan of the last FOCUS.scanMaxAgeDays at PBF ≤
 * FOCUS.tapeGatePbf, or with no such scan, waist/height < FOCUS.tapeGateWhtr. No data fails.
 */
export function leanForTape(x: {
  today: string;
  heightCm: number;
  scans: readonly InBodyScan[];
  girths: Partial<Record<Site, readonly GirthLog[]>>;
}): boolean {
  const recent = x.scans
    .filter((s) => daysBetween(scanDay(s), x.today) <= FOCUS.scanMaxAgeDays)
    .sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt))[0];
  if (recent) return recent.pbf <= FOCUS.tapeGatePbf;
  const waist = siteWindow(x.girths.waist ?? [], x.today);
  return waist !== null && waist.now / x.heightCm < FOCUS.tapeGateWhtr;
}

/** The muscle of a group with the fewest planned sets; ties go to the first listed. */
const leastPlanned = (group: Muscle[], planned: Partial<Record<Muscle, number>>): Muscle =>
  group.reduce((best, m) => ((planned[m] ?? 0) < (planned[best] ?? 0) ? m : best));

/** Muscles a tape site speaks for: the arm both arm muscles, the chest tape chest or back. */
function siteMuscles(site: LagSite, planned: Partial<Record<Muscle, number>>): Muscle[] {
  if (site === "arm") return ["biceps", "triceps"];
  if (site === "chest") return [leastPlanned(["chest", "lats", "upper_back"], planned)];
  if (site === "calf") return ["calves"];
  return []; // the neck never earns exercises
}

const LEGS: Muscle[] = ["quads", "hamstrings", "glutes"];
const TAPE_POINTS = { clear: 2, possible: 1 } as const;
const INBODY_POINTS = 1; // InBody alone never reaches FOCUS.enterPoints

/**
 * Which muscles lag, from the tape against the frame (men, lean, wrist measured) and from the
 * InBody limbs (§6.1). Points: clear tape 2, possible tape 1, InBody 1, summed per muscle.
 */
export function lagSignals(x: {
  today: string; // only data dated before `today` is used (the caller filters for a replay)
  sex: Sex;
  heightCm: number;
  scans: readonly InBodyScan[];
  girths: Partial<Record<Site, readonly GirthLog[]>>;
  basePlanned: Partial<Record<Muscle, number>>;
}): {
  signals: LagSignal[];
  points: ReadonlyMap<Muscle, number>;
  pending: Array<{ muscle: Muscle; needs: Site[] }>;
  lastMeasured: string | null; // newest scan or comparable-site session day
  /** Muscles a source could judge now, lagging or not: a 0 here is a reading, not a blind spot. */
  read: ReadonlySet<Muscle>;
} {
  const signals: LagSignal[] = [];
  const read = new Set<Muscle>();
  const pending: Array<{ muscle: Muscle; needs: Site[] }> = [];
  const days: string[] = x.scans.map(scanDay);

  // Source 2, InBody: arms against legs on the newest full scan; the trunk never signals.
  const scan = segmentScan(x.scans, x.today);
  if (scan?.lean) {
    const { gap } = limbGap(scan.lean);
    const muscles: Muscle[] =
      gap >= FOCUS.limbGapPct
        ? ["biceps", "triceps"]
        : -gap >= FOCUS.limbGapPct
          ? [leastPlanned(LEGS, x.basePlanned)]
          : [];
    for (const m of ["biceps", "triceps", leastPlanned(LEGS, x.basePlanned)] as const) read.add(m);
    const morning = morningScan(scan);
    for (const muscle of muscles)
      signals.push({
        muscle,
        source: "inbody",
        level: morning ? "clear" : "possible",
        confidence: morning ? "medium" : "low",
        value: Math.abs(gap),
        asOf: scanDay(scan),
      });
  }

  // Source 1, the tape: men only, lean enough, wrist measured; chest and calf need a real ankle.
  const wrist = boneCm(x.girths.wrist).cm;
  const ankle = boneCm(x.girths.ankle).cm;
  const windows = new Map(
    LAG_SITES.map((s) => [s, siteWindow(x.girths[s] ?? [], x.today)] as const),
  );
  for (const w of windows.values()) if (w) days.push(w.last);
  if (x.sex === "male" && wrist !== null && leanForTape(x)) {
    const max = buttMaxGirths({ heightCm: x.heightCm, wristCm: wrist, ankleCm: ankle });
    const now: Partial<Record<LagSite, number>> = {};
    const before: Partial<Record<LagSite, number>> = {};
    for (const [site, w] of windows) {
      const m = max[site];
      if (!w || m === null) continue;
      now[site] = (w.now / m) * 100;
      if (w.before !== null) before[site] = (w.before / m) * 100;
    }
    const inbody = new Set(signals.map((s) => s.muscle));
    const tape = (site: LagSite, level: "clear" | "possible", value: number, sure: boolean) => {
      for (const muscle of siteMuscles(site, x.basePlanned))
        signals.push({
          muscle,
          source: "tape",
          level,
          confidence: level === "possible" ? "low" : sure && inbody.has(muscle) ? "high" : "medium",
          site,
          value,
          asOf: windows.get(site)?.last ?? x.today,
        });
    };
    const gaps = lagGaps(now);
    const earlier = lagGaps(before);
    const judged =
      gaps?.kind === "sites"
        ? LAG_SITES.filter((s) => s in gaps.gap)
        : gaps
          ? (["arm", "chest"] as const)
          : [];
    for (const site of judged) for (const m of siteMuscles(site, x.basePlanned)) read.add(m);
    if (gaps?.kind === "sites") {
      for (const site of LAG_SITES) {
        const g = gaps.gap[site];
        if (g === undefined || g > LAG.possible) continue;
        const b = earlier?.kind === "sites" ? earlier.gap[site] : undefined;
        tape(site, g <= LAG.behind ? "clear" : "possible", g, b !== undefined && b <= LAG.behind);
      }
    } else if (gaps?.kind === "pair") {
      if (gaps.d > LAG.pairP95) tape("chest", "clear", gaps.d, false);
      else if (gaps.d < LAG.pairP5) tape("arm", "clear", gaps.d, false);
    }

    const usable = LAG_SITES.filter((s) => now[s] !== undefined);
    if (windows.get("chest") && ankle === null)
      pending.push({ muscle: siteMuscles("chest", x.basePlanned)[0] as Muscle, needs: ["ankle"] });
    else if (usable.length === 1) {
      const only = usable[0] as LagSite;
      const needs = LAG_SITES.filter((s) => s !== only);
      for (const muscle of siteMuscles(only, x.basePlanned)) pending.push({ muscle, needs });
    }
  }

  // The shoulder against the chest: men, lean enough, no frame involved so no wrist. Never in
  // `pending`: an empty shoulder asks for nothing, and the focus sheet preselects what is pending.
  const shoulder = siteWindow(x.girths.shoulder ?? [], x.today);
  if (shoulder) days.push(shoulder.last);
  const chest = windows.get("chest");
  if (x.sex === "male" && shoulder && chest && leanForTape(x)) {
    read.add("side_delts");
    const ratio = Number((shoulder.now / chest.now).toPrecision(12));
    const level = ratio <= LAG.shoulderP5 ? "clear" : ratio <= LAG.shoulderP10 ? "possible" : null;
    if (level)
      signals.push({
        muscle: "side_delts",
        source: "tape",
        level,
        confidence: level === "clear" ? "medium" : "low",
        site: "shoulder",
        value: Math.round(ratio * 1000) / 1000,
        asOf: [shoulder.last, chest.last].sort().at(-1) as string,
      });
  }

  const points = new Map<Muscle, number>();
  for (const s of signals) {
    const p = s.source === "inbody" ? INBODY_POINTS : TAPE_POINTS[s.level];
    points.set(s.muscle, (points.get(s.muscle) ?? 0) + p);
  }
  const lastMeasured = days.reduce<string | null>((m, d) => (m === null || d > m ? d : m), null);
  return { signals, points, pending, lastMeasured, read };
}

/**
 * Muscles with at least one point, in placement order (§6.3): points down, then the fewest
 * planned sets, then FOCUSABLE order. The suggestions shown before anything is applied.
 */
export function focusCandidates(
  lag: Pick<ReturnType<typeof lagSignals>, "signals" | "points">,
  basePlanned: Partial<Record<Muscle, number>>,
): Array<{ muscle: Muscle; points: number; signals: LagSignal[] }> {
  const order = placementOrder(lag.points, basePlanned);
  return [...lag.points]
    .filter(([, p]) => p >= 1)
    .sort(([a], [b]) => order(a, b))
    .map(([muscle, points]) => ({
      muscle,
      points,
      signals: lag.signals.filter((s) => s.muscle === muscle),
    }));
}

/** Placement order (§6.3): points down, then the fewest planned sets, then FOCUSABLE order. */
export function placementOrder(
  points: ReadonlyMap<Muscle, number>,
  basePlanned: Partial<Record<Muscle, number>>,
): (a: Muscle, b: Muscle) => number {
  const order = FOCUSABLE as readonly Muscle[];
  const at = (m: Muscle) => (order.includes(m) ? order.indexOf(m) : order.length);
  return (a, b) =>
    (points.get(b) ?? 0) - (points.get(a) ?? 0) ||
    (basePlanned[a] ?? 0) - (basePlanned[b] ?? 0) ||
    at(a) - at(b);
}

export interface FocusState {
  muscles: Array<{ muscle: Muscle; since: string }>; // since: the Monday it entered
}

export interface FocusWeek {
  monday: string;
  points: ReadonlyMap<Muscle, number>;
  basePlanned: Partial<Record<Muscle, number>>;
  /** A scan or a comparable-site tape session dated on/after `day` and before `monday`. */
  measuredSince: (day: string) => boolean;
  /** No focus exercise exists for the user's equipment. */
  excluded: ReadonlySet<Muscle>;
}

/**
 * One Monday of the automatic mode (§6.2): a muscle leaves at 0 points after a block of at least
 * FOCUS.minBlockWeeks with a measurement since it entered (1 point holds it), or at once when no
 * exercise fits; muscles at 2+ points enter up to FOCUS.maxMuscles; with the list full, the best
 * one waiting replaces the weakest (the last in placement order) when it has more points and the
 * weakest has served its block. Pain is not an input: a sore muscle stays, it only has no exercise.
 */
export function chooseFocus(prev: FocusState, x: FocusWeek): FocusState {
  const pts = (m: Muscle) => x.points.get(m) ?? 0;
  const served = (f: { since: string }) =>
    daysBetween(f.since, x.monday) >= FOCUS.minBlockWeeks * 7 && x.measuredSince(f.since);
  const muscles = prev.muscles.filter(
    (f) => !x.excluded.has(f.muscle) && !(pts(f.muscle) <= FOCUS.exitPoints && served(f)),
  );
  const order = placementOrder(x.points, x.basePlanned);
  const waiting = (FOCUSABLE as readonly Muscle[])
    .filter(
      (m) =>
        pts(m) >= FOCUS.enterPoints && !x.excluded.has(m) && !muscles.some((f) => f.muscle === m),
    )
    .sort(order);
  while (muscles.length < FOCUS.maxMuscles && waiting.length > 0)
    muscles.push({ muscle: waiting.shift() as Muscle, since: x.monday });
  const best = waiting[0];
  const weakest = [...muscles].sort((a, b) => order(a.muscle, b.muscle)).at(-1);
  if (best && weakest && pts(best) > pts(weakest.muscle) && served(weakest))
    muscles.splice(muscles.indexOf(weakest), 1, { muscle: best, since: x.monday });
  return { muscles };
}

/** Every Monday from the program start to this week's, oldest first; data before each Monday only. */
export function replayFocus(
  mondays: readonly string[],
  at: (monday: string) => FocusWeek,
): FocusState {
  return mondays.reduce<FocusState>((state, monday) => chooseFocus(state, at(monday)), {
    muscles: [],
  });
}

/** Focusable muscles without a single focus exercise for this equipment (pain plays no part). */
export function focusExcluded(
  catalog: readonly Exercise[],
  equipment: ReadonlySet<string>,
): Set<Muscle> {
  return new Set(
    FOCUSABLE.filter(
      (m) => !catalog.some((e) => focusMatches(m)(e) && e.equipment.every((q) => equipment.has(q))),
    ),
  );
}

/**
 * The week `replayFocus` reads at each Monday, from the user's whole history: only scans and tape
 * sessions dated before that Monday count, so a later measurement never rewrites an earlier week.
 */
export function focusWeekAt(x: {
  sex: Sex;
  heightCm: number;
  scans: readonly InBodyScan[];
  girths: Partial<Record<Site, readonly GirthLog[]>>;
  basePlanned: Partial<Record<Muscle, number>>;
  excluded: ReadonlySet<Muscle>;
}): (monday: string) => FocusWeek {
  return (monday) => {
    const scans = x.scans.filter((s) => scanDay(s) < monday);
    const girths: Partial<Record<Site, readonly GirthLog[]>> = {};
    for (const [site, logs] of Object.entries(x.girths) as Array<[Site, readonly GirthLog[]]>)
      girths[site] = logs.filter((l) => l.day < monday);
    const lag = lagSignals({ ...x, today: monday, scans, girths });
    const days = [
      ...scans.map(scanDay),
      ...[...LAG_SITES, "shoulder" as const].flatMap((site) =>
        (girths[site] ?? []).map((l) => l.day),
      ),
    ];
    return {
      monday,
      points: lag.points,
      basePlanned: x.basePlanned,
      measuredSince: (day) => days.some((d) => d >= day),
      excluded: x.excluded,
    };
  };
}

/** 2 in the first week of a muscle's focus work or a week with a flag, else FOCUS.bonus. */
export function focusDose(x: {
  muscle: Muscle;
  monday: string;
  /** Done sessions of the FOCUS.rampLookbackDays before `monday`, with their plans and logs. */
  recent: ReadonlyArray<{
    plan: PlannedSession;
    logs: ReadonlyArray<SetLog & { swappedFrom?: string | null }>;
  }>;
  sickWithin7: boolean; // a day marked ill in the 7 days before monday
  hardTwoOfThree: boolean; // 2 of the last 3 done sessions felt "hard" or sRPE ≥ 9 (as deloadDue)
  sleepMean7: number | null; // minutes, ≥ 3 nights logged, else null
}): 2 | 4 {
  const from = addDays(x.monday, -FOCUS.rampLookbackDays);
  const worked = x.recent.some(({ plan, logs }) =>
    plan.exercises.some(
      (e) =>
        e.itemKey.endsWith(`:focus:${x.muscle}`) &&
        logs.some((l) => {
          const day = localDate(new Date(l.completedAt));
          // A swap in the SwapSheet logs the new exercise with the planned one as swappedFrom.
          const done = l.exerciseId === e.exerciseId || l.swappedFrom === e.exerciseId;
          return done && !l.isWarmup && day >= from && day < x.monday;
        }),
    ),
  );
  const flagged =
    x.sickWithin7 ||
    x.hardTwoOfThree ||
    (x.sleepMean7 !== null && x.sleepMean7 < FOCUS.rampSleepMin);
  return worked && !flagged ? FOCUS.bonus : FOCUS.rampBonus;
}

export interface FocusView {
  mode: "auto" | "owner" | "off";
  muscles: Array<{
    muscle: Muscle;
    source: "auto" | "owner";
    since: string;
    dose: 2 | 4;
    base: number; // fractional sets/week of the plan without focus
    target: number; // clamp(base + 4, band floor + 4, FOCUS.cap[level])
    planned: number; // this week, focus placed (dose applied)
    unmet: number; // whole sets short of target at full dose, 0 when met
    points: number; // Forge's evidence now
    signals: LagSignal[]; // that evidence
    /** The owner's pick Forge once saw lag (a point at `since` or a Monday after) and now reads at 0
     * after a measurement since then: offer to drop it (§6.3). */
    caughtUp: boolean;
    /** §8 on a gain goal from 8 weeks on: the latest boundary's judgment, the ladder, and the
     * focus exercise a swap moved to. */
    follow?: (FollowUp & { exerciseId: string | null }) | null;
  }>;
  candidates: Array<{ muscle: Muscle; points: number; signals: LagSignal[] }>; // ≥ 1 point, not applied
  pending: Array<{ muscle: Muscle; needs: Site[] }>;
  placements: FocusPlacement[]; // this week, every slot of the template
  /** Muscles without a focus exercise for the user's equipment: picking one adds nothing. */
  excluded: Muscle[];
}

/**
 * The input the week's base and the focus placements are built from (§7.1): the user's own
 * equipment, exercises, catalog, level and moderate-only at the profile's minutes, with nothing
 * of this week (deload, break, illness, easy day, stalls, pain, plyo count, sport gap, focus).
 */
export function neutralInput(input: BuildSessionInput, minutes: number): BuildSessionInput {
  const {
    focus: _focus,
    shortSession: _short,
    painReturn: _return,
    liftBreaks: _breaks,
    ...rest
  } = input;
  return {
    ...rest,
    minutesAvailable: minutes,
    deloadReason: null,
    breakDays: null,
    afterIllness: false,
    easy: false,
    stallActions: new Map(),
    plyoSessionsThisWeek: 0,
    hoursSinceLastPlyo: null,
    hoursSinceLastSport: null,
    painFlags: new Set(),
    painJoints: new Map(),
    noFill: true,
  };
}

/** A focus muscle's weekly sets before the ladder (§2.5): clamp(B + 4, band floor + 4, cap). */
export function focusTarget(level: Level, base: number | undefined): number {
  return Math.min(
    FOCUS.cap[level],
    Math.max(VOLUME_BAND[level][0] + FOCUS.bonus, (base ?? 0) + FOCUS.bonus),
  );
}

/**
 * Where the focus muscles' extra sets go this week (§7.2): into the spare minutes of the template
 * week at the profile's minutes, the sessions with the fewest sets of the muscle first, then the
 * most spare minutes, then template order. Each placement is the exercise buildSession picks, at
 * 2–4 sets, within the minutes, 10 fractional sets per muscle and 22 working sets per session,
 * and the weekly cap. A dose-2 muscle keeps its first placement at 2 sets.
 */
export function allocateFocus(x: {
  input: BuildSessionInput; // neutral (§7.1)
  focus: readonly Muscle[]; // ordered (§6.3), ≤ 3
  dose: ReadonlyMap<Muscle, 2 | 4>;
  /** Sets a week the escalation ladder added (§8 focusLadder), within the cap. */
  extra?: ReadonlyMap<Muscle, number>;
}): {
  placements: FocusPlacement[];
  rows: Array<{ muscle: Muscle; base: number; target: number; planned: number; unmet: number }>;
} {
  // The focus outranks the core fill (spec §4.4): its minutes are the week's without the fill.
  const { focus: _focus, shortSession: _short, ...rest } = x.input;
  const input = { ...rest, noFill: true };
  const { level, minutesAvailable } = input;
  const byId = new Map(input.catalog.map((e) => [e.id, e]));
  const lookup = (id: string) => byId.get(id);
  const slots = TEMPLATES[input.templateKey].slots;
  const keys = slots.map((s) => s.key);
  const week = projectWeek(input, keys);
  // Exercises the time box dropped are still taken in buildSession, so they are never picked here.
  const whole = projectWeek({ ...input, minutesAvailable: Number.POSITIVE_INFINITY }, keys);
  // The week's sets do count the fill (abs): the base, the weekly cap and `planned`, which is the
  // week built with the placements, as the fill there steps down for them.
  const setsWithFill = (focus?: BuildSessionInput["focus"]) =>
    fractionalSetsFromPlans(projectWeek({ ...rest, noFill: false, focus }, keys), lookup);
  const base = setsWithFill();
  const volume = { ...base };
  const sessions = week.map((plan, i) => ({
    slot: slots[i] as (typeof slots)[number],
    index: i,
    items: plan.exercises.map((e) => ({
      sets: e.sets,
      restSec: e.restSec,
      role: e.role,
    })) as Array<{
      sets: { length: number };
      restSec: number;
      role?: (typeof plan.exercises)[number]["role"];
    }>,
    ids: new Set([...plan.exercises, ...(whole[i]?.exercises ?? [])].map((e) => e.exerciseId)),
    volume: fractionalSetsFromPlans([plan], lookup),
    work: plan.exercises.filter((e) => e.role !== "plyo").reduce((n, e) => n + e.sets.length, 0),
  }));
  const fits = (e: Exercise) => e.equipment.every((q) => input.equipment.has(q));
  // buildSession's pick for `${slot}:focus:${m}`: last time's exercise while usable, else the best.
  const choose = (s: (typeof sessions)[number], m: Muscle) => {
    const last = byId.get(input.lastExerciseForItem.get(`${s.slot.key}:focus:${m}`) ?? "");
    if (last && fits(last) && !s.ids.has(last.id)) return last;
    return input.catalog
      .filter((e) => focusMatchesIn(m, s.slot)(e) && fits(e))
      .sort(focusRank)
      .find((e) => !s.ids.has(e.id));
  };
  const credits = (e: Exercise, k: number): Array<[Muscle, number]> => [
    ...e.primary.map((m): [Muscle, number] => [m, k]),
    ...e.secondary.map((m): [Muscle, number] => [m, k / 2]),
  ];
  const free = (s: (typeof sessions)[number]) => minutesAvailable - estimateMinutes(s.items);

  const placed: Array<FocusPlacement & { ex: Exercise }> = [];
  const targets = new Map<Muscle, { target: number; unmet: number }>();
  for (const m of x.focus) {
    const target = Math.min(FOCUS.cap[level], focusTarget(level, base[m]) + (x.extra?.get(m) ?? 0));
    let need = target - (volume[m] ?? 0);
    const allowed = sessions.filter((s) => focusSlotAllows(m, s.slot));
    const order = allowed.sort(
      (a, b) => (a.volume[m] ?? 0) - (b.volume[m] ?? 0) || free(b) - free(a) || a.index - b.index,
    );
    for (const s of order) {
      if (need < 1) break;
      const ex = choose(s, m);
      if (!ex) continue;
      // A placement may take the plyo block's minutes: focus outranks it, and buildSession steps the
      // block down to make room (spec §4.4). Sessions with minutes truly spare still come first.
      const ok = (k: number) =>
        estimateMinutes([
          ...s.items.filter((e) => e.role !== "plyo"),
          { sets: { length: k }, restSec: restSecFor(ex) },
        ]) <= minutesAvailable &&
        credits(ex, k).every(
          ([mm, n]) =>
            (s.volume[mm] ?? 0) + n <= MAX_SETS_PER_MUSCLE_PER_SESSION &&
            (volume[mm] ?? 0) + n <= (x.focus.includes(mm) ? FOCUS.cap[level] : VOLUME_HARD_CAP),
        ) &&
        s.work + k <= FOCUS.sessionSets;
      let k = Math.min(FOCUS.maxSets, Math.max(FOCUS.minSets, Math.ceil(need)));
      while (k >= FOCUS.minSets && !ok(k)) k--;
      if (k < FOCUS.minSets) continue;
      s.items.push({ sets: { length: k }, restSec: restSecFor(ex) });
      s.ids.add(ex.id);
      s.work += k;
      for (const [mm, n] of credits(ex, k)) {
        s.volume[mm] = (s.volume[mm] ?? 0) + n;
        volume[mm] = (volume[mm] ?? 0) + n;
      }
      placed.push({ slotKey: s.slot.key, muscle: m, sets: k, ex });
      need -= k;
    }
    targets.set(m, { target, unmet: need >= 1 ? Math.ceil(need) : 0 });
  }

  // The dose (§7.1): a dose-2 muscle keeps its first placement only, at FOCUS.rampBonus sets.
  const kept = placed.flatMap((p) => {
    if (x.dose.get(p.muscle) !== FOCUS.rampBonus) return [p];
    const first = placed.find((q) => q.muscle === p.muscle);
    return first === p ? [{ ...p, sets: Math.min(p.sets, FOCUS.rampBonus) }] : [];
  });
  const placements = kept.map(({ slotKey, muscle, sets }) => ({ slotKey, muscle, sets }));
  const planned =
    placements.length > 0 ? setsWithFill({ muscles: x.focus, placements, rows: [] }) : base;
  return {
    placements,
    rows: x.focus.map((muscle) => ({
      muscle,
      base: base[muscle] ?? 0,
      target: targets.get(muscle)?.target ?? 0,
      planned: planned[muscle] ?? 0,
      unmet: targets.get(muscle)?.unmet ?? 0,
    })),
  };
}
