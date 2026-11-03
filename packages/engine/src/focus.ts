import { FOCUS } from "./constants.ts";
import { MAJOR_MUSCLES, MINOR_MUSCLES, type Muscle } from "./domain.ts";
import type { Sex } from "./energy.ts";
import { buttMaxGirths, FRAME, LAG, LAG_SITES, type LagSite, lagGaps } from "./frame.ts";
import type { GirthLog, Site } from "./girth.ts";
import { clockOf, INBODY_SEGMENTS, type InBodyScan } from "./inbody.ts";
import { addDays, daysBetween, localDate } from "./time.ts";

// Priority muscles (body-analysis addendum §6). Wave 1: the lag signals only (§6.1).

export const FOCUSABLE = [...MAJOR_MUSCLES, ...MINOR_MUSCLES] as const;

export type Confidence = "high" | "medium" | "low"; // copy: "chắc" / "khá chắc" / "có thể"

export interface LagSignal {
  muscle: Muscle;
  source: "tape" | "inbody";
  level: "clear" | "possible";
  confidence: Confidence;
  site?: Site; // tape only
  value: number; // tape: gap or pairwise d; inbody: legs − arms (or arms − legs), points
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

/** The local day and whether the scan was taken before FOCUS.morningBeforeHour. */
export const scanDay = (scan: InBodyScan) => localDate(new Date(scan.measuredAt));
export const morningScan = (scan: InBodyScan) =>
  Number(clockOf(scan).slice(0, 2)) < FOCUS.morningBeforeHour;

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
} {
  const signals: LagSignal[] = [];
  const pending: Array<{ muscle: Muscle; needs: Site[] }> = [];
  const days: string[] = x.scans.map(scanDay);

  // Source 2, InBody: arms against legs on the newest full scan; the trunk never signals.
  const scan = segmentScan(x.scans, x.today);
  if (scan?.lean) {
    const l = scan.lean;
    const gap = (l.leftLeg.pct + l.rightLeg.pct) / 2 - (l.leftArm.pct + l.rightArm.pct) / 2;
    const muscles: Muscle[] =
      gap >= FOCUS.limbGapPct
        ? ["biceps", "triceps"]
        : -gap >= FOCUS.limbGapPct
          ? [leastPlanned(["quads", "hamstrings", "glutes"], x.basePlanned)]
          : [];
    const morning = morningScan(scan);
    for (const muscle of muscles)
      signals.push({
        muscle,
        source: "inbody",
        level: morning ? "clear" : "possible",
        confidence: morning ? "medium" : "low",
        value: Math.round(Number((Math.abs(gap) * 100).toPrecision(12))) / 100,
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

  const points = new Map<Muscle, number>();
  for (const s of signals) {
    const p = s.source === "inbody" ? INBODY_POINTS : TAPE_POINTS[s.level];
    points.set(s.muscle, (points.get(s.muscle) ?? 0) + p);
  }
  const lastMeasured = days.reduce<string | null>((m, d) => (m === null || d > m ? d : m), null);
  return { signals, points, pending, lastMeasured };
}

/**
 * Muscles with at least one point, in placement order (§6.3): points down, then the fewest
 * planned sets, then FOCUSABLE order. The suggestions shown before anything is applied.
 */
export function focusCandidates(
  lag: Pick<ReturnType<typeof lagSignals>, "signals" | "points">,
  basePlanned: Partial<Record<Muscle, number>>,
): Array<{ muscle: Muscle; points: number; signals: LagSignal[] }> {
  const order = FOCUSABLE as readonly Muscle[];
  return [...lag.points]
    .filter(([, p]) => p >= 1)
    .sort(
      ([a, pa], [b, pb]) =>
        pb - pa ||
        (basePlanned[a] ?? 0) - (basePlanned[b] ?? 0) ||
        (order.includes(a) ? order.indexOf(a) : order.length) -
          (order.includes(b) ? order.indexOf(b) : order.length),
    )
    .map(([muscle, points]) => ({
      muscle,
      points,
      signals: lag.signals.filter((s) => s.muscle === muscle),
    }));
}
