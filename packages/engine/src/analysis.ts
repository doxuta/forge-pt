import { huberSlope, type TargetsView } from "./checkin.ts";
import {
  CHECKIN,
  E1RM_GAIN_PCT_4W,
  ENERGY,
  FOCUS,
  GIRTH,
  MACROS,
  VOLUME_BAND,
} from "./constants.ts";
import {
  type Goal,
  type Level,
  MAJOR_MUSCLES,
  MUSCLE_EN,
  MUSCLE_VI,
  type Muscle,
  type Reason,
} from "./domain.ts";
import { balanceKcal, gainRateCap, type Sex } from "./energy.ts";
import { SHORT_SLEEP_MINUTES } from "./fatigue.ts";
import {
  boneCm,
  type Confidence,
  type LagSignal,
  lagSignals,
  leanForTape,
  median,
  scanDay,
  segmentScan,
  siteWindow,
} from "./focus.ts";
import {
  ankleEstimate,
  type ButtSite,
  buttMaxGirths,
  buttMaxLeanKg,
  FRAME,
  type FrameSize,
  frameSize,
  LAG,
  type LagSite,
  lagGaps,
} from "./frame.ts";
import type { GirthLog, Site } from "./girth.ts";
import {
  ALL_FINE,
  changeLevel,
  clockOf,
  clocksApart,
  fatKgOf,
  INBODY,
  type InBodyScan,
  leanKgOf,
  limbGap,
  limbLateNote,
  morningScan,
  nearBalanceShift,
  type Pctile,
  partOf,
  pbfBand,
  pctileOf,
  round,
  rowFor,
  sideGap,
  standardisedPair,
  TO_WATCH,
  tooSoonText,
} from "./inbody.ts";
import {
  type FoodDay,
  PROTEIN_OK,
  type ProgressLift,
  SLEEP_OK_MINUTES,
  type SleepLog,
  stepsKcal,
} from "./progress.ts";
import { addDays, daysBetween, localMidnight, weekStartLocal } from "./time.ts";
import { formatNumberVi } from "./units.ts";
import { liftChange } from "./verdict.ts";
import { accepted, type WeighIn } from "./weight.ts";

// The body analysis (addendum §5): every body source read together, in plain findings: frame,
// ceiling, muscle and fat, balance, the change between scans, why muscle is not coming yet, the
// targets shown and what to measure next (§5.2–§5.9).

export type Tone = "good" | "watch" | "act"; // same scale as InBodyAdviceLine
type Text = { vi: string; en: string };

export interface BodyAnalysisInput {
  today: string; // local day (Asia/Ho_Chi_Minh)
  profile: {
    sex: Sex;
    age: number;
    heightCm: number;
    goal: Goal;
    level: Level;
    ratePctPerWeek: number;
    daysPerWeek: number;
    minutesPerSession: number;
  };
  scans: readonly InBodyScan[];
  girths: Partial<Record<Site, readonly GirthLog[]>>; // seriesOf: every session, oldest first
  weighIns: readonly WeighIn[];
  foodDays: readonly FoodDay[]; // the last 28 days: the gates read 14, the log check 28 (§5.7)
  sleep: readonly SleepLog[]; // the last 14 nights
  steps: { avg: number | null; prevAvg: number | null };
  targets: Pick<
    TargetsView,
    | "targetKcal"
    | "maintenanceKcal"
    | "status"
    | "weekChange"
    | "rateSwitch"
    | "goalSwitch"
    | "macros"
  >;
  training: {
    programStart: string; // local day
    /** The last 4 complete Mon–Sun weeks, oldest first. */
    weeks: Array<{ weekStart: string; done: number; target: number; flaggedDays: number }>;
    /** Working sets (not warm-ups) of the last 28 days: the logged reps in reserve, null if blank. */
    rir: Array<number | null>;
    /** The template week at the profile's minutes, without focus (projectWeek, neutral input). */
    basePlanned: Partial<Record<Muscle, number>>;
    lifts: readonly ProgressLift[];
    /** §8's follow-up findings of the priority muscles (followup.ts followFinding), if any. */
    follow?: readonly BodyFinding[];
  };
}

export type EvidenceRef =
  | { kind: "scan"; id: string; measuredAt: string }
  | { kind: "girth"; site: Site; day: string; cm: number }
  | { kind: "weighIns"; from: string; to: string; n: number }
  | { kind: "food"; from: string; to: string; days: number }
  | { kind: "sleep"; from: string; to: string; nights: number }
  | { kind: "steps"; from: string; to: string }
  | { kind: "week"; weekStart: string }
  | { kind: "lift"; exerciseId: string };

export type BodyAction =
  | { kind: "measure"; sites: Site[] }
  | { kind: "rescan"; from: string } // a morning scan, on or after `from`
  | { kind: "chooseFocus"; muscles: Muscle[] }
  | { kind: "setRate"; ratePctPerWeek: number; kgPerWeek: number } // confirmed by the user, never applied by itself
  | { kind: "logFood" }
  | { kind: "logSleep" }
  | { kind: "weighIn" };

export type FindingArea =
  | "gain"
  | "change"
  | "balance"
  | "potential"
  | "mass"
  | "frame"
  | "missing";

export interface BodyFinding {
  id: string; // stable, e.g. "frame.size", "potential.arm", "gain.energy"
  area: FindingArea;
  tone: Tone;
  confidence: Confidence;
  title: Text; // never a digit (Ẩn số)
  body: Text; // sentences; a sentence with a digit can be dropped whole under Ẩn số
  brief?: Text; // a few words for the headline, act/watch only
  evidence: EvidenceRef[];
  reason: Reason; // the "Vì sao?" card (§9)
  action?: BodyAction;
}

export interface ScanChange {
  from: { id: string; measuredAt: string };
  to: { id: string; measuredAt: string };
  days: number;
  metrics: Array<{
    key: "smm" | "ffm" | "fm" | "pbf" | "weight";
    delta: number;
    level: "beyond" | "possible" | "none"; // > MDC95, > MDC80 (rounded to 0.1), below; weight: "none"
  }>;
  standardised: boolean; // both scans before 10:00, same model, clocks < 3 h apart
  verdict: "confirmed" | "suspected" | "none" | "too_soon";
  energyKcalPerDay: number | null; // §2.2, only when days ≥ 56
}

export type TrendState = "losing" | "below" | "on_target" | "too_fast" | "unknown";
export type LogState = "insufficient" | "low" | "middle" | "ok";
export type Check = "ok" | "no" | "unknown";

/** §5.7: why muscle is not coming yet. Causes are written for a gain goal only. */
export interface GainReading {
  status: "gaining" | "not_gaining" | "losing" | "unclear"; // from TrendState (goal gain)
  trend: TrendState;
  slope: { kgPerWeek: number; se: number; days: number; n: number } | null; // weightSlope
  longWindow: { days: number; weightKg: number; expectedKg: number } | null; // two scans ≥ 56 days
  causes: BodyFinding[]; // at most 2, act before watch
  checklist: { weight: Check; protein: Check; sleep: Check; sessions: Check };
}

export type PotentialSite = "arm" | "neck" | "chest" | "thigh" | "calf";

export interface BodyAnalysis {
  asOf: string;
  headline: Text; // no digits
  frame: { wristCm: number; ratio: number; size: FrameSize | null; ankleCm: number | null } | null;
  potential: Array<{
    site: PotentialSite;
    nowCm: number | null;
    maxCm: number | [number, number]; // a range when the ankle is estimated
    pct: number | [number, number] | null;
    estimated: boolean; // the ankle was estimated
    /** The lean gate failed (§5.3): a recent scan above it ("high"), or no fat data ("unknown"). */
    fatInflated: false | "high" | "unknown";
  }>;
  mass: {
    ffmi: number;
    ffmiNorm: number | null;
    fmi: number;
    bmi: number;
    ffmiPctile: Pctile | null;
    fmiPctile: Pctile | null;
    /** Lean kg to reach the FFMI median and upper quarter of the age band; null outside 10–39. */
    toP50Kg: number | null;
    toP75Kg: number | null;
    smi: number | null;
    smiPctileVn: Pctile | null;
    pbf: number;
    pbfExpected: number | null;
  } | null;
  /** Arms and legs (mean lean % of the device's expected) and the left–right gaps, newest full scan. */
  balance: { arms: number; legs: number; gap: number; armSides: number; legSides: number } | null;
  signals: LagSignal[]; // from focus.ts lagSignals (§6.1), for the balance section
  change: ScanChange | null; // §5.6
  gain: GainReading; // §5.7
  /** §5.8: shown, never recomputed; `rateAction` is the 0.5 %/week button when it applies. */
  targets: {
    kcal: number;
    proteinMinG: number | null; // the 1.6 g/kg floor; null for a kidney target, a ceiling
    proteinAimG: number | null; // the check-in's target; null likewise
    ratePctPerWeek: number;
    kgPerWeek: number | null;
    kgPerMonth: number | null;
    sleepMinutes: number;
    bedHours: number;
    sets: readonly [number, number];
    smmPerKgGain: number | null; // Forbes: skeletal muscle in each kg gained (explanation only)
    rateAction: BodyAction | null;
  };
  findings: BodyFinding[]; // tone act → watch → good, then area order of FindingArea
  missing: Array<{ id: string; action: BodyAction; text: Text; unlocks: Text }>;
}

/** Constants of §2.1, §2.2 and §2.4 the analysis reads; FRAME, LAG (frame.ts) and FOCUS hold the rest. */
export const ANALYSIS = {
  ffmiNorm: { refM: 1.8, perM: 6.3 }, // Kouri 1995
  ffmiHigh: 25, // "very high, check how you scanned"
  ffmiImplausible: 28, // "hard to believe on a bioimpedance scale"
  buttCheck: { pbf: 10, ffmiNorm: 26 }, // the ceiling's own FFMI above this asks for wrist and ankle again
  bands: { model: 90, lifetime: 95 }, // % of Butt's ceiling
  // KNHANES, InBody 970 (Kim 2026): [fromAge, toAge, P5, P10, P25, P50, P75, P90, P95].
  pctiles: [5, 10, 25, 50, 75, 90, 95],
  ffmi: {
    male: [
      [10, 19, 12.9, 13.5, 14.7, 16.4, 18.1, 19.7, 20.9],
      [20, 29, 15.5, 16.3, 17.4, 18.6, 20.0, 21.5, 22.4],
      [30, 39, 16.1, 16.7, 17.8, 19.0, 20.3, 21.5, 22.5],
    ],
    female: [
      [10, 19, 12.3, 12.6, 13.4, 14.2, 15.2, 16.5, 17.1],
      [20, 29, 12.7, 13.1, 13.8, 14.7, 15.8, 17.1, 18.2],
      [30, 39, 13.3, 13.6, 14.3, 15.2, 16.2, 17.5, 18.6],
    ],
  },
  fmi: {
    male: [
      [20, 29, 2.5, 3.0, 4.1, 5.4, 7.7, 10.0, 12.0],
      [30, 39, 3.0, 3.6, 4.6, 6.0, 7.7, 9.8, 11.4],
    ],
    female: [
      [20, 29, 4.0, 4.4, 5.2, 6.5, 8.6, 11.1, 13.0],
      [30, 39, 4.0, 4.4, 5.4, 6.9, 8.9, 11.5, 13.3],
    ],
  },
  smiPctiles: INBODY.smiPctiles,
  smiVn: INBODY.smiVn,
  smiVnBand: INBODY.smiVnBand,
  // Gallagher 2000, Asians: % fat = a − b/BMI + c·age.
  gallagher: { male: [51.9, 740, 0.029], female: [64.8, 752, 0.016] },
  waistHighCm: { male: 85, female: 90 }, // JASSO 2002
  // Sheet checks (a)–(e): FFM = water + protein + mineral; weight = FFM + fat; % fat = fat/weight;
  // SMI·h² = the four limbs' lean; BMR = 370 + 21.6·FFM.
  sheetTolerance: { a: 0.2, b: 0.2, c: 0.3, d: 0.3, e: 5 },
  bmr: { base: 370, perKgFfm: 21.6 },
  limbSides: INBODY.limbSides,
  mdc: INBODY.mdc,
  compareDays: INBODY.concludeDays, // a pair closer than this is "too soon"
  energyDays: 56,
  longDays: 112, // "a long stretch, maybe several phases"
  rescanDays: 84,
  rateActionMaxPct: 0.25, // §5.8: the 0.5 %/week button only from the default gain rate
  kcalPerKg: { fat: 9440, lean: 1816 }, // Hall 2008
  shiftKg: INBODY.shiftKg, // weight moving less than this "held still" beside lean and fat
  liftConfirmPct: 5,
  nearDays: 14, // a tape session or lift this close to a scan stands for it
  bedHours: 8, // in bed for about 7 hours asleep (Lauderdale 2008)
  forbesFatKg: 10.4, // Forbes 2000: lean share of a gain = 10.4 / (10.4 + fat kg)
  smmPerFfm: 0.565,
  weighGate: { days: 28, perBlock: 4 }, // 4 blocks of 7 days, ≥ 4 accepted weigh-ins in each (16 in all)
  foodGate: { perWeek: 4, medianShare: 0.5 },
  sleepGate: { nights: 8, perWeek: 4 },
  // §5.7. The SE of a weight slope (Hall & Chow 2011): base · (σ/σref) · (Dref/D)^1.5 · √(7/k).
  slope: { se: 0.16, sigmaKg: 0.5, days: 28, sigmaFloorKg: 0.3, z: 1.28 },
  logs: { margin: 0.15, approxMargin: 0.2, ok: 0.95 }, // low under (1 − m) × target, ok from 0.95
  logCheck: { days: 28, fullDays: 23, kcal: 350 }, // logs against weight, as a watch line
  proteinLowGPerKg: 1.3, // Tagawa 2021; "enough" is PROTEIN_OK × the target
  sessionsShare: 0.8, // of max(1, d − 1) a week, over the complete weeks
  planLowMinDays: 4, // under it the programme is a full-body one, under the set floor by design
  programDays: 14, // training is read from two weeks into a program (§3)
  effort: { rir: 4, share: 0.3 },
  lifts: { min: 2, programDays: 42 },
  stepsShare: 0.5, // of the surplus
} as const;

const ceil1 = (x: number) => Math.ceil(Number((x * 10).toPrecision(12))) / 10;
const num = (x: number, digits = 1): Text => {
  const r = round(x, digits);
  return { vi: formatNumberVi(r), en: String(r) };
};
const mark = (x: number, digits = 1): Text => ({
  vi: x.toFixed(digits).replace(".", ","),
  en: x.toFixed(digits),
});
const lit = (vi: string, en = vi): Text => ({ vi, en });
const cap = (s: string) => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
/** Fills {name} from Texts; {Name} takes the same param with its first letter capitalised. */
function fill(t: Text, p: Record<string, Text> = {}): Text {
  const one = (s: string, lang: "vi" | "en") =>
    s.replace(/\{(\w+)\}/g, (_, k: string) => {
      const v = p[k] ?? p[k.charAt(0).toLowerCase() + k.slice(1)];
      if (!v) return `{${k}}`;
      return k.charAt(0) === k.charAt(0).toUpperCase() ? cap(v[lang]) : v[lang];
    });
  return { vi: one(t.vi, "vi"), en: one(t.en, "en") };
}
const join = (...parts: Array<Text | null | false | undefined>): Text => {
  const ps = parts.filter((p): p is Text => Boolean(p));
  return { vi: ps.map((p) => p.vi).join(" "), en: ps.map((p) => p.en).join(" ") };
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "22/04" and "22 Apr", with the year when asked. */
function dateText(day: string, withYear: boolean): Text {
  const [y, m, d] = [day.slice(0, 4), day.slice(5, 7), day.slice(8, 10)];
  const en = `${Number(d)} ${MONTHS[Number(m) - 1]}`;
  return withYear ? { vi: `${d}/${m}/${y}`, en: `${en} ${y}` } : { vi: `${d}/${m}`, en };
}

const SITE_NAME: Record<PotentialSite | "wrist" | "ankle", Text> = {
  arm: { vi: "bắp tay", en: "arm" },
  neck: { vi: "cổ", en: "neck" },
  chest: { vi: "ngực", en: "chest" },
  thigh: { vi: "đùi", en: "thigh" },
  calf: { vi: "bắp chân", en: "calf" },
  wrist: { vi: "cổ tay", en: "wrist" },
  ankle: { vi: "cổ chân", en: "ankle" },
};
const SEX_WORD: Record<Sex, Text> = { male: lit("nam", "men"), female: lit("nữ", "women") };
const SIZE_WORD: Record<FrameSize, Text> = {
  small: lit("nhỏ", "small"),
  medium: lit("vừa", "medium"),
  large: lit("lớn", "large"),
};
const reason = (ruleId: Reason["ruleId"], params?: Reason["params"]): Reason =>
  params ? { ruleId, params } : { ruleId };
const scanRef = (s: InBodyScan): EvidenceRef => ({
  kind: "scan",
  id: s.id,
  measuredAt: s.measuredAt,
});
const newestFirst = (scans: readonly InBodyScan[]) =>
  [...scans].sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt));
const lastLog = (logs: readonly GirthLog[] | undefined): GirthLog | null =>
  (logs ?? []).reduce<GirthLog | null>((m, l) => (m === null || l.day > m.day ? l : m), null);

// Nothing read yet: no wrist and no scan.
const NO_DATA: Text = {
  vi: "Chưa đủ số đo để phân tích: đo cổ tay hoặc thêm một lần InBody.",
  en: "Not enough measurements to analyse yet: measure your wrist or add an InBody scan.",
};

// §5.2 Frame -------------------------------------------------------------------------------

function frameFindings(
  sex: Sex,
  heightCm: number,
  wristCm: number,
  wristLog: GirthLog | null,
): { frame: NonNullable<BodyAnalysis["frame"]>; finding: BodyFinding } {
  const f = frameSize({ sex, heightCm, wristCm });
  const [lo, hi] = FRAME.grant[sex];
  const size = f.agreed ?? (f.chart === null ? f.grant : null);
  const p = {
    height: num(heightCm),
    wrist: num(wristCm),
    ratio: num(f.ratio, 2),
    lo: mark(lo),
    hi: mark(hi),
  };
  const evidence: EvidenceRef[] = wristLog
    ? [{ kind: "girth", site: "wrist", day: wristLog.day, cm: wristLog.cm }]
    : [];
  const base = {
    area: "frame" as const,
    tone: "good" as const,
    evidence,
    reason: reason("body.frame", { ratio: round(f.ratio, 2) }),
  };
  const lead: Record<FrameSize, Text> = {
    small: lit("Cổ tay nhỏ so với chiều cao", "Your wrist is small for your height"),
    medium: lit("Cổ tay vừa với chiều cao", "Your wrist is medium for your height"),
    large: lit("Cổ tay lớn so với chiều cao", "Your wrist is large for your height"),
  };
  const where: Record<FrameSize, Text> = {
    small: lit("trên mức {hi} của khung nhỏ", "above the {hi} that marks a small frame"),
    medium: lit("trong khoảng {lo}–{hi} của khung vừa", "within the {lo}–{hi} of a medium frame"),
    large: lit("dưới mức {lo} của khung lớn", "below the {lo} that marks a large frame"),
  };
  let finding: BodyFinding;
  if (f.agreed) {
    const s = SIZE_WORD[f.agreed];
    finding = {
      ...base,
      id: "frame.size",
      confidence: "medium",
      title: fill(lit("Khung xương {size}", "{Size} frame"), { size: s }),
      body: join(
        fill(
          lit(
            "{lead} nên khung xương của bạn thuộc loại {size}.",
            "{lead}, so your frame is {size}.",
          ),
          {
            lead: lead[f.agreed],
            size: s,
          },
        ),
        fill(
          lit(
            `Chiều cao {height} cm chia cổ tay {wrist} cm được {ratio}, ${where[f.agreed].vi}; bảng của Thư viện Y khoa Mỹ cũng xếp cổ tay {wrist} cm là {size}.`,
            `{height} cm divided by a {wrist} cm wrist is {ratio}, ${where[f.agreed].en}; the US National Library of Medicine chart also rates a {wrist} cm wrist as {size}.`,
          ),
          { ...p, size: s },
        ),
        f.agreed === "small" &&
          lit(
            "Khung nhỏ không cản việc tăng cơ: nó chỉ làm mức tối đa của bạn thấp hơn người khung to cùng chiều cao.",
            "A small frame doesn't stop you building muscle: it only puts your ceiling below that of someone bigger-boned of the same height.",
          ),
      ),
    };
  } else if (f.chart === null) {
    const s = SIZE_WORD[f.grant];
    finding = {
      ...base,
      id: "frame.size",
      confidence: "low",
      title: fill(lit("Có thể khung xương {size}", "Possibly a {size} frame"), { size: s }),
      body: join(
        fill(
          lit(
            "Có thể khung xương của bạn thuộc loại {size}: {lead}.",
            "Your frame may be {size}: {lead}.",
          ),
          {
            size: s,
            lead: { vi: lead[f.grant].vi.toLowerCase(), en: lead[f.grant].en.toLowerCase() },
          },
        ),
        fill(
          lit(
            `Chiều cao {height} cm chia cổ tay {wrist} cm được {ratio}, ${where[f.grant].vi}.`,
            `{height} cm divided by a {wrist} cm wrist is {ratio}, ${where[f.grant].en}.`,
          ),
          p,
        ),
        lit(
          "Bảng cổ tay của Thư viện Y khoa Mỹ không có dải cho chiều cao của bạn, nên Forge chỉ dựa vào một cách tính.",
          "The US National Library of Medicine wrist chart has no band for your height, so Forge has only one method to go on.",
        ),
      ),
    };
  } else {
    finding = {
      ...base,
      id: "frame.unclear",
      confidence: "medium", // sure the two methods disagree; it names no frame
      title: lit("Khung xương khó xếp", "Frame hard to classify"),
      body: join(
        lit(
          "Hai cách tính khung xương cho kết quả khác nhau, nên Forge không gọi tên khung của bạn.",
          "The two frame methods disagree, so Forge doesn't name your frame.",
        ),
        fill(
          lit(
            "Chiều cao {height} cm chia cổ tay {wrist} cm được {ratio}, tức khung {grant}; bảng của Thư viện Y khoa Mỹ xếp cổ tay {wrist} cm là {chart}.",
            "{height} cm divided by a {wrist} cm wrist is {ratio}, a {grant} frame; the US National Library of Medicine chart rates a {wrist} cm wrist as {chart}.",
          ),
          { ...p, grant: SIZE_WORD[f.grant], chart: SIZE_WORD[f.chart] },
        ),
      ),
    };
  }
  return { frame: { wristCm: wristCm, ratio: f.ratio, size, ankleCm: null }, finding };
}

function remeasureFinding(
  site: "wrist" | "ankle",
  off: { newest: GirthLog; earlier: number },
): BodyFinding {
  const name = SITE_NAME[site];
  return {
    id: "frame.remeasure",
    area: "frame",
    tone: "watch",
    confidence: "medium",
    title: fill(lit("Nên đo lại {site}", "Measure your {site} again"), { site: name }),
    body: fill(
      lit(
        "Lần đo mới lệch khá xa các lần trước, nên Forge chưa dùng nó. Lần mới {cm} cm, các lần trước khoảng {median} cm.",
        "The new reading is well off your earlier ones, so Forge isn't using it yet. New {cm} cm, earlier about {median} cm.",
      ),
      { cm: num(off.newest.cm), median: num(off.earlier) },
    ),
    brief: fill(lit("nên đo lại {site}", "measure your {site} again"), { site: name }),
    evidence: [{ kind: "girth", site, day: off.newest.day, cm: off.newest.cm }],
    reason: reason("body.frame"),
    action: { kind: "measure", sites: [site] },
  };
}

// §5.3 Ceiling ------------------------------------------------------------------------------

const POTENTIAL_SITES: PotentialSite[] = ["arm", "neck", "chest", "thigh", "calf"];

type Band = "room" | "model" | "high";
const bandOf = (pct: number): Band =>
  pct >= ANALYSIS.bands.lifetime ? "high" : pct >= ANALYSIS.bands.model ? "model" : "room";

/** A site's band words; "maybe" opens with "Có thể" for a low-confidence reading (§10). */
const BAND: Record<Band, Record<"sure" | "maybe", { title: Text; lead: Text }>> = {
  high: {
    sure: {
      title: lit("{Site} đã ở mức rất cao", "Your {site} is already very high"),
      lead: lit(
        "So với mức tối đa theo khung xương, {site} đã ở mức rất cao.",
        "Against the ceiling for your frame, your {site} is already very high.",
      ),
    },
    maybe: {
      title: lit("Có thể {site} đã ở mức rất cao", "Your {site} may already be very high"),
      lead: lit(
        "Có thể {site} đã ở mức rất cao so với mức tối đa theo khung xương.",
        "Against the ceiling for your frame, your {site} may already be very high.",
      ),
    },
  },
  model: {
    sure: {
      title: lit("{Site} đã gần mức người mẫu thể hình", "Your {site} is near fitness-model level"),
      lead: lit(
        "So với mức tối đa theo khung xương, {site} đã gần mức người mẫu thể hình.",
        "Against the ceiling for your frame, your {site} is near fitness-model level.",
      ),
    },
    maybe: {
      title: lit(
        "Có thể {site} đã gần mức người mẫu thể hình",
        "Your {site} may be near fitness-model level",
      ),
      lead: lit(
        "Có thể {site} đã gần mức người mẫu thể hình so với mức tối đa theo khung xương.",
        "Against the ceiling for your frame, your {site} may be near fitness-model level.",
      ),
    },
  },
  room: {
    sure: {
      title: lit("{Site} còn nhiều chỗ để lớn", "Plenty of room for your {site}"),
      lead: lit(
        "So với mức tối đa theo khung xương, {site} còn nhiều chỗ để lớn.",
        "Against the ceiling for your frame, your {site} has plenty of room to grow.",
      ),
    },
    maybe: {
      title: lit("Có thể {site} còn nhiều chỗ để lớn", "Possibly plenty of room for your {site}"),
      lead: lit(
        "Có thể {site} còn nhiều chỗ để lớn so với mức tối đa theo khung xương.",
        "Against the ceiling for your frame, your {site} may have plenty of room to grow.",
      ),
    },
  },
};

const ESTIMATED: Text = {
  vi: "Mức tối đa này là ước tính vì chưa có số đo cổ chân: khoảng {pctLow}–{pctHigh}%.",
  en: "This ceiling is an estimate because your ankle isn't measured yet: about {pctLow}–{pctHigh}%.",
};
const FAT_UNKNOWN: Text = {
  vi: "Forge chưa có lần InBody gần đây để biết mỡ dưới 15%, nên phần trăm này có thể tính cả mỡ.",
  en: "Forge has no recent InBody scan showing body fat under 15%, so this percentage may include fat.",
};
const FAT_INFLATED: Text = {
  vi: "Mỡ đang cao hơn khoảng 15%, nên phần trăm này tính cả mỡ.",
  en: "Body fat is above about 15%, so this percentage includes fat.",
};

function potentialOf(x: {
  heightCm: number;
  wristCm: number;
  ankleCm: number | null;
  lean: boolean;
  fatHigh: boolean; // a recent scan reads above the gate, not just missing data
  girths: BodyAnalysisInput["girths"];
  today: string;
}): { potential: BodyAnalysis["potential"]; findings: BodyFinding[] } {
  const est = x.ankleCm === null ? ankleEstimate(x.heightCm, x.wristCm) : null;
  const at = (ankleCm: number | null) =>
    buttMaxGirths({ heightCm: x.heightCm, wristCm: x.wristCm, ankleCm });
  const measured = at(x.ankleCm);
  const [mid, low, high] = est ? [at(est.cm), at(est.low), at(est.high)] : [measured, null, null];
  const fatInflated = x.lean ? false : x.fatHigh ? "high" : "unknown";
  const potential: BodyAnalysis["potential"] = [];
  const findings: BodyFinding[] = [];
  for (const site of POTENTIAL_SITES) {
    const k = site as ButtSite;
    const w = siteWindow(x.girths[site] ?? [], x.today);
    const nowCm = w?.now ?? null;
    const exact = measured[k];
    const estimated = exact === null;
    const center = (exact ?? mid[k]) as number;
    const range = estimated ? ([low?.[k], high?.[k]] as [number, number]) : null;
    potential.push({
      site,
      nowCm,
      maxCm: range ? [round(range[0]), round(range[1])] : round(center),
      pct:
        nowCm === null
          ? null
          : range
            ? [round((nowCm / range[1]) * 100), round((nowCm / range[0]) * 100)]
            : round((nowCm / center) * 100),
      estimated,
      fatInflated,
    });
    if (nowCm === null || !w) continue;
    const pct = (nowCm / center) * 100;
    // The range is shown, so it only lowers confidence when its ends fall in different bands.
    const straddles =
      range !== null && bandOf((nowCm / range[1]) * 100) !== bandOf((nowCm / range[0]) * 100);
    const sure = x.lean && !straddles;
    const band = BAND[bandOf(pct)][sure ? "sure" : "maybe"];
    const p = {
      site: SITE_NAME[site],
      now: num(nowCm),
      pct: num(pct, 0),
      max: num(center),
      t90: num((center * ANALYSIS.bands.model) / 100),
      t95: num((center * ANALYSIS.bands.lifetime) / 100),
      ...(range && {
        pctLow: num((nowCm / range[1]) * 100, 0),
        pctHigh: num((nowCm / range[0]) * 100, 0),
      }),
    };
    findings.push({
      id: `potential.${site}`,
      area: "potential",
      tone: "good",
      confidence: sure ? "medium" : "low",
      title: fill(band.title, p),
      body: fill(
        join(
          band.lead,
          lit(
            "{Site} {now} cm, bằng khoảng {pct}% mức tối đa {max} cm của người tập tự nhiên có khung như bạn.",
            "Your {site} is {now} cm, about {pct}% of the {max} cm a drug-free lifter with your frame reaches.",
          ),
          pct < ANALYSIS.bands.model
            ? lit(
                "Đích dài hạn 90% là khoảng {t90} cm, 95% là khoảng {t95} cm.",
                "A long-term goal of 90% is about {t90} cm, and 95% about {t95} cm.",
              )
            : lit(
                "Đích dài hạn 95% là khoảng {t95} cm.",
                "A long-term goal of 95% is about {t95} cm.",
              ),
          estimated && ESTIMATED,
          fatInflated === "high" ? FAT_INFLATED : fatInflated === "unknown" && FAT_UNKNOWN,
        ),
        p,
      ),
      evidence: [{ kind: "girth", site, day: w.last, cm: nowCm }],
      reason: reason("body.potential"),
    });
  }
  return { potential, findings };
}

const ffmiNormOf = (kg: number, heightCm: number) => {
  const m = heightCm / 100;
  return kg / (m * m) + ANALYSIS.ffmiNorm.perM * (ANALYSIS.ffmiNorm.refM - m);
};

const LBM: Record<Band, Record<"sure" | "maybe", Text>> = {
  high: {
    sure: lit("Khối nạc đã ở mức rất cao", "Lean mass already very high"),
    maybe: lit("Có thể khối nạc đã ở mức rất cao", "Lean mass may already be very high"),
  },
  model: {
    sure: lit("Khối nạc đã gần mức tối đa", "Lean mass near your ceiling"),
    maybe: lit("Có thể khối nạc đã gần mức tối đa", "Lean mass may be near your ceiling"),
  },
  room: {
    sure: lit("Khối nạc còn xa mức tối đa", "Lean mass well below your ceiling"),
    maybe: lit("Có thể khối nạc còn xa mức tối đa", "Lean mass may be well below your ceiling"),
  },
};

function leanCeilingFindings(x: {
  scan: InBodyScan;
  heightCm: number;
  wristCm: number;
  ankleCm: number | null;
}): BodyFinding[] {
  const est = x.ankleCm === null ? ankleEstimate(x.heightCm, x.wristCm) : null;
  const max = (ankleCm: number) =>
    buttMaxLeanKg({ heightCm: x.heightCm, wristCm: x.wristCm, ankleCm, pbf: x.scan.pbf });
  const ffm = leanKgOf(x.scan);
  const center = max(x.ankleCm ?? (est as { cm: number }).cm);
  const pct = (ffm / center) * 100;
  const sure = !est || bandOf((ffm / max(est.high)) * 100) === bandOf((ffm / max(est.low)) * 100);
  const near = pct >= ANALYSIS.bands.model;
  const lead = sure
    ? near
      ? lit(
          "Khối nạc, tức phần không phải mỡ, của bạn đã gần mức tối đa theo khung xương.",
          "Your lean mass, everything that isn't fat, is close to the ceiling for your frame.",
        )
      : lit(
          "Khối nạc, tức phần không phải mỡ, của bạn còn xa mức tối đa theo khung xương.",
          "Your lean mass, everything that isn't fat, is well below the ceiling for your frame.",
        )
    : near
      ? lit(
          "Có thể khối nạc, tức phần không phải mỡ, của bạn đã gần mức tối đa theo khung xương.",
          "Your lean mass, everything that isn't fat, may be close to the ceiling for your frame.",
        )
      : lit(
          "Có thể khối nạc, tức phần không phải mỡ, của bạn còn xa mức tối đa theo khung xương.",
          "Your lean mass, everything that isn't fat, may be well below the ceiling for your frame.",
        );
  const p = {
    ffm: num(ffm),
    pct: num(pct, 0),
    max: num(center),
    ...(est && {
      pctLow: num((ffm / max(est.high)) * 100, 0),
      pctHigh: num((ffm / max(est.low)) * 100, 0),
    }),
  };
  return [
    {
      id: "potential.lbm",
      area: "potential",
      tone: "good",
      confidence: sure ? "medium" : "low",
      title: LBM[bandOf(pct)][sure ? "sure" : "maybe"],
      body: fill(
        join(
          lead,
          lit(
            "Khối nạc {ffm} kg, bằng khoảng {pct}% mức tối đa ước tính {max} kg ở cùng tỉ lệ mỡ.",
            "Lean mass {ffm} kg, about {pct}% of an estimated ceiling of {max} kg at the same body fat.",
          ),
          est && ESTIMATED,
        ),
        p,
      ),
      evidence: [scanRef(x.scan)],
      reason: reason("body.potential"),
    },
  ];
}

/** §5.3's plausibility check: needs no scan, only the wrist and the ankle (or its estimate). */
function buttCheckFinding(x: {
  heightCm: number;
  wristCm: number;
  ankleCm: number | null;
  evidence: EvidenceRef[];
}): BodyFinding | null {
  const ankleCm = x.ankleCm ?? ankleEstimate(x.heightCm, x.wristCm).cm;
  const atTen = buttMaxLeanKg({ ...x, ankleCm, pbf: ANALYSIS.buttCheck.pbf });
  if (ffmiNormOf(atTen, x.heightCm) <= ANALYSIS.buttCheck.ffmiNorm) return null;
  return {
    id: "potential.check",
    area: "potential",
    tone: "watch",
    confidence: "medium",
    title: lit("Kiểm tra lại cổ tay và cổ chân", "Check your wrist and ankle"),
    body: lit(
      "Mức tối đa tính ra cao bất thường, thường do đo nhầm cổ tay hoặc cổ chân. Hãy đo lại hai vòng này theo hướng dẫn.",
      "The ceiling came out unusually high, usually from a wrong wrist or ankle reading. Measure both again following the guide.",
    ),
    brief: lit("nên đo lại cổ tay và cổ chân", "measure your wrist and ankle again"),
    evidence: x.evidence,
    reason: reason("body.potential"),
    action: { kind: "measure", sites: ["wrist", "ankle"] },
  };
}

// §5.4 Muscle and fat ------------------------------------------------------------------------

const ages = (row: readonly number[]): Text => lit(`${row[0]}–${row[1]}`);

/**
 * The sheet's own sums (§2.2 (a)–(e)), as absolute residuals rounded to 0.01; null when a field
 * is missing. Exported for the tests and the API.
 */
export function sheetChecks(
  scan: InBodyScan,
  heightCm: number,
): Record<"a" | "b" | "c" | "d" | "e", number | null> {
  const s = scan;
  const m = heightCm / 100;
  const r = (x: number) => round(Math.abs(x), 2);
  const limbs = s.lean
    ? s.lean.leftArm.kg + s.lean.rightArm.kg + s.lean.leftLeg.kg + s.lean.rightLeg.kg
    : null;
  return {
    a:
      s.fatFreeKg !== null &&
      s.totalBodyWaterL !== null &&
      s.proteinKg !== null &&
      s.mineralKg !== null
        ? r(s.fatFreeKg - (s.totalBodyWaterL + s.proteinKg + s.mineralKg))
        : null,
    b:
      s.fatFreeKg !== null && s.bodyFatKg !== null
        ? r(s.weightKg - (s.fatFreeKg + s.bodyFatKg))
        : null,
    c: s.bodyFatKg !== null ? r(s.pbf - (100 * s.bodyFatKg) / s.weightKg) : null,
    d: s.smi !== null && limbs !== null ? r(s.smi * m * m - limbs) : null,
    e:
      s.bmrKcal !== null && s.fatFreeKg !== null
        ? r(s.bmrKcal - (ANALYSIS.bmr.base + ANALYSIS.bmr.perKgFfm * s.fatFreeKg))
        : null,
  };
}

const SHEET_FIELDS: Record<"a" | "b" | "c" | "d" | "e", Text> = {
  a: lit("nước, đạm, khoáng và khối nạc", "water, protein, mineral and lean mass"),
  b: lit("cân nặng, khối nạc và mỡ", "weight, lean mass and fat"),
  c: lit("mỡ (kg) và tỉ lệ mỡ", "fat (kg) and body fat %"),
  d: lit("chỉ số cơ tay chân và nạc từng tay, từng chân", "limb muscle index and each limb's lean"),
  e: lit("năng lượng cơ bản (BMR)", "basal energy (BMR)"),
};

function massOf(
  scan: InBodyScan,
  p: BodyAnalysisInput["profile"],
  waistCm: number | null,
): { mass: NonNullable<BodyAnalysis["mass"]>; findings: BodyFinding[] } {
  const m = p.heightCm / 100;
  const h2 = m * m;
  const ffm = leanKgOf(scan);
  const fat = fatKgOf(scan);
  const ffmi = ffm / h2;
  const ffmiNorm = p.sex === "male" ? ffmiNormOf(ffm, p.heightCm) : null;
  const bmi = scan.weightKg / h2;
  const ffmiRow = rowFor(ANALYSIS.ffmi[p.sex], p.age);
  const fmiRow = rowFor(ANALYSIS.fmi[p.sex], p.age);
  const smiRow = rowFor(ANALYSIS.smiVn[p.sex], p.age);
  const vals = (row: readonly number[]) => row.slice(2);
  const ffmiPctile = ffmiRow ? pctileOf(ffmi, vals(ffmiRow), ANALYSIS.pctiles) : null;
  const toP = (pc: number) =>
    ffmiRow
      ? round((vals(ffmiRow)[ANALYSIS.pctiles.indexOf(pc as 50)] as number) * h2 - ffm)
      : null;
  const lean = scan.lean;
  const smi =
    scan.smi ??
    (lean ? (lean.leftArm.kg + lean.rightArm.kg + lean.leftLeg.kg + lean.rightLeg.kg) / h2 : null);
  const smiPctileVn =
    smi !== null && smiRow ? pctileOf(smi, vals(smiRow), ANALYSIS.smiPctiles) : null;
  const [ga, gb, gc] = ANALYSIS.gallagher[p.sex];
  const pbfExpected = round(ga - gb / bmi + gc * p.age);
  const mass = {
    ffmi: round(ffmi, 2),
    ffmiNorm: ffmiNorm === null ? null : round(ffmiNorm, 2),
    fmi: round(fat / h2, 2),
    bmi: round(bmi, 2),
    ffmiPctile,
    fmiPctile: fmiRow ? pctileOf(fat / h2, vals(fmiRow), ANALYSIS.pctiles) : null,
    toP50Kg: toP(50),
    toP75Kg: toP(75),
    smi: smi === null ? null : round(smi, 2),
    smiPctileVn,
    pbf: scan.pbf,
    pbfExpected,
  };

  const evidence = [scanRef(scan)];
  const who = SEX_WORD[p.sex];
  const findings: BodyFinding[] = [];
  const cardParams = {
    ffmi: round(ffmi, 1),
    ...(typeof ffmiPctile === "number" && { pct: Math.round(ffmiPctile) }),
    ...(smi !== null && { smi: round(smi, 1) }),
  };
  const card = reason("body.muscle_mass", cardParams);

  // FFMI against people of the same sex and age.
  if (ffmiPctile !== null && ffmiRow) {
    const n = typeof ffmiPctile === "number" ? ffmiPctile : ffmiPctile === "<5" ? 0 : 100;
    const band =
      n < 5
        ? {
            vi: "rất thấp so với chiều cao",
            en: "very low for your height",
            title: lit("Lượng cơ rất thấp so với chiều cao", "Very low muscle for your height"),
          }
        : n < 25
          ? {
              vi: "dưới trung bình",
              en: "below average",
              title: lit("Lượng cơ dưới trung bình", "Below-average muscle"),
            }
          : n <= 75
            ? {
                vi: "ở mức trung bình",
                en: "average",
                title: lit("Lượng cơ ở mức trung bình", "Average muscle"),
              }
            : n <= 95
              ? {
                  vi: "trên trung bình",
                  en: "above average",
                  title: lit("Lượng cơ trên trung bình", "Above-average muscle"),
                }
              : {
                  vi: "thuộc nhóm cao nhất",
                  en: "in the top group",
                  title: lit("Lượng cơ thuộc nhóm cao nhất", "Muscle in the top group"),
                };
    const low = n < 25;
    const versus =
      ffmiPctile === "<5"
        ? lit(
            "thấp hơn 95% {who} {ages} tuổi đo bằng máy InBody",
            "below 95% of {who} aged {ages} measured on InBody",
          )
        : ffmiPctile === ">95"
          ? lit(
              "cao hơn 95% {who} {ages} tuổi đo bằng máy InBody",
              "above 95% of {who} aged {ages} measured on InBody",
            )
          : lit(
              "cao hơn khoảng {pct}% {who} {ages} tuổi đo bằng máy InBody",
              "above about {pct}% of {who} aged {ages} measured on InBody",
            );
    const toP50 = mass.toP50Kg ?? 0;
    const toP75 = mass.toP75Kg ?? 0;
    findings.push({
      id: "mass.ffmi",
      area: "mass",
      tone: low ? "watch" : "good",
      confidence: "medium",
      title: band.title,
      body: fill(
        join(
          lit(
            `So với {who} cùng tuổi, lượng cơ của bạn ${band.vi}.`,
            `Compared with {who} your age, your muscle is ${band.en}.`,
          ),
          lit(
            `Chỉ số khối nạc (FFMI) {ffmi}, ${versus.vi}.`,
            `Lean-mass index (FFMI) {ffmi}, ${versus.en}.`,
          ),
          toP75 > 0 &&
            (toP50 > 0
              ? lit(
                  "Để lên mức giữa cần thêm khoảng {toP50} kg nạc, lên mức khá cần thêm khoảng {toP75} kg.",
                  "Reaching the middle takes about {toP50} kg more lean mass, the upper quarter about {toP75} kg.",
                )
              : lit(
                  "Lên mức khá cần thêm khoảng {toP75} kg nạc.",
                  "The upper quarter takes about {toP75} kg more lean mass.",
                )),
        ),
        {
          who,
          ffmi: num(ffmi),
          pct: typeof ffmiPctile === "number" ? num(ffmiPctile, 0) : lit(""),
          ages: ages(ffmiRow),
          toP50: num(toP50),
          toP75: num(toP75),
        },
      ),
      ...(low && { brief: { vi: `lượng cơ ${band.vi}`, en: `muscle is ${band.en}` } }),
      evidence,
      reason: card,
    });
  }
  // Outside the table's ages (10–39): the index itself, no percentile (§5.4).
  else
    findings.push({
      id: "mass.ffmi",
      area: "mass",
      tone: "good",
      confidence: "medium",
      title: lit("Chỉ số khối nạc", "Lean-mass index"),
      body: fill(
        join(
          lit(
            "Forge chưa có bảng so lượng cơ cho tuổi của bạn, nên chỉ ghi chỉ số mà không xếp hạng.",
            "Forge has no table of muscle for your age, so it shows the index without a rank.",
          ),
          lit("Chỉ số khối nạc (FFMI) {ffmi}.", "Lean-mass index (FFMI) {ffmi}."),
          ffmiNorm !== null &&
            lit(
              "Quy về chiều cao 1,8 m là {norm}.",
              "Adjusted to a height of 1.8 m, it is {norm}.",
            ),
        ),
        { ffmi: num(ffmi), norm: num(ffmiNorm ?? 0) },
      ),
      evidence,
      reason: card,
    });

  // A normalised FFMI this high is rare without drugs and often a reading problem.
  if (ffmiNorm !== null && ffmiNorm >= ANALYSIS.ffmiHigh) {
    const implausible = ffmiNorm >= ANALYSIS.ffmiImplausible;
    findings.push({
      id: "mass.ffmi_check",
      area: "mass",
      tone: implausible ? "act" : "watch",
      confidence: "medium",
      title: implausible
        ? lit("Lượng nạc khó tin, nên đo lại", "Lean mass hard to believe, scan again")
        : lit("Lượng nạc rất cao, xem lại cách đo", "Very high lean mass, check how you scanned"),
      body: fill(
        lit(
          "Mức này hiếm gặp ở người tập tự nhiên, và máy InBody thường đọc phần nạc cao hơn thực tế. Chỉ số khối nạc quy về chiều cao 1,8 m của bạn là {norm}. Đo lại buổi sáng, chưa ăn, chưa tập, đã đi vệ sinh.",
          "This is rare in drug-free lifters, and InBody scales tend to read lean mass high. Your lean-mass index adjusted to 1.8 m is {norm}. Scan again in the morning, before eating or training, after using the toilet.",
        ),
        { norm: num(ffmiNorm) },
      ),
      brief: implausible
        ? lit("nên đo lại InBody", "scan again")
        : lit("xem lại cách đo InBody", "check how you scanned"),
      evidence,
      reason: card,
    });
  }

  // Limb muscle: under the AWGS floor acts; above it never alarms, the Vietnamese table places it.
  if (smi !== null) {
    const floor = INBODY.smiLow[p.sex];
    const q = { smi: num(smi), floor: mark(floor), who };
    if (round(smi) < floor)
      findings.push({
        id: "mass.smi",
        area: "mass",
        tone: "act",
        confidence: "medium",
        title: lit("Cơ tay chân dưới mức sàn", "Limb muscle under the floor"),
        body: fill(
          lit(
            "Cơ tay chân của bạn dưới mức các bác sĩ châu Á dùng để báo thiếu cơ. Chỉ số cơ tay chân (SMI) {smi} kg/m², dưới mức {floor} của {who}. Tập tạ đều, mỗi nhóm cơ 2 buổi một tuần, và ăn đủ đạm sẽ nâng được chỉ số này.",
            "Your limb muscle is under the mark Asian doctors use to flag low muscle. Limb muscle index (SMI) {smi} kg/m², under the {floor} for {who}. Lifting regularly, each muscle twice a week, and eating enough protein will raise it.",
          ),
          q,
        ),
        brief: lit("cơ tay chân dưới mức sàn", "limb muscle is under the floor"),
        evidence,
        reason: card,
      });
    else {
      const n =
        smiPctileVn === null
          ? null
          : typeof smiPctileVn === "number"
            ? smiPctileVn
            : smiPctileVn === "<5"
              ? 0
              : 100;
      const p50 = smiRow ? num(vals(smiRow)[2] as number) : null;
      const r = { ...q, ...(p50 && { p50 }), ...(smiRow && { ages: ages(smiRow) }) };
      const [title, body] =
        n === null
          ? [
              lit("Cơ tay chân trên mức sàn", "Limb muscle above the floor"),
              lit(
                "Cơ tay chân của bạn trên mức các bác sĩ châu Á dùng để báo thiếu cơ. Chỉ số cơ tay chân (SMI) {smi} kg/m², trên mức sàn {floor} dùng cho người lớn tuổi.",
                "Your limb muscle is above the mark Asian doctors use to flag low muscle. Limb muscle index (SMI) {smi} kg/m², above the {floor} floor used for older adults.",
              ),
            ]
          : n < 25
            ? [
                lit("Cơ tay chân dưới mức giữa", "Limb muscle below the middle"),
                lit(
                  "Cơ tay chân của bạn dưới mức giữa của {who} Việt Nam cùng tuổi, nhưng vẫn trên mức sàn. Chỉ số cơ tay chân (SMI) {smi} kg/m²; mức giữa của {who} {ages} tuổi trong một nghiên cứu ở Việt Nam là {p50}, mức sàn dùng cho người lớn tuổi là {floor}.",
                  "Your limb muscle is below the middle for Vietnamese {who} your age, but above the floor. Limb muscle index (SMI) {smi} kg/m²; the middle for {who} aged {ages} in a Vietnamese study is {p50}, the floor used for older adults {floor}.",
                ),
              ]
            : n <= 75
              ? [
                  lit("Cơ tay chân ở mức trung bình", "Average limb muscle"),
                  lit(
                    "Cơ tay chân của bạn ở khoảng giữa của {who} Việt Nam cùng tuổi. Chỉ số cơ tay chân (SMI) {smi} kg/m², gần mức giữa ({p50}) của {who} {ages} tuổi trong một nghiên cứu ở Việt Nam, và trên mức sàn {floor} dùng cho người lớn tuổi.",
                    "Your limb muscle sits around the middle for Vietnamese {who} your age. Limb muscle index (SMI) {smi} kg/m², near the middle ({p50}) for {who} aged {ages} in a Vietnamese study, and above the {floor} floor used for older adults.",
                  ),
                ]
              : [
                  lit("Cơ tay chân trên trung bình", "Above-average limb muscle"),
                  lit(
                    "Cơ tay chân của bạn trên mức giữa của {who} Việt Nam cùng tuổi. Chỉ số cơ tay chân (SMI) {smi} kg/m²; mức giữa của {who} {ages} tuổi trong một nghiên cứu ở Việt Nam là {p50}.",
                    "Your limb muscle is above the middle for Vietnamese {who} your age. Limb muscle index (SMI) {smi} kg/m²; the middle for {who} aged {ages} in a Vietnamese study is {p50}.",
                  ),
                ];
      findings.push({
        id: "mass.smi",
        area: "mass",
        tone: "good",
        // The two machines differ: the placement is shown as approximate, with its ± band.
        confidence: "medium",
        title,
        body: fill(
          join(
            body,
            n !== null &&
              lit(
                "Vị trí so với bảng người Việt chỉ gần đúng, khoảng ± {band}, vì bảng đó đo bằng máy khác.",
                "The place against the Vietnamese table is only approximate, about ± {band}, as that table used a different machine.",
              ),
          ),
          { ...r, band: num(ANALYSIS.smiVnBand) },
        ),
        evidence,
        reason: card,
      });
    }
  }

  // Fat against the healthy range the InBody card reads (§17.4 item 5); the device's own range and
  // the Asian usual for the BMI only describe.
  const band = pbfBand(p);
  const [dLow, dHigh] = INBODY.devicePbf[p.sex];
  const side =
    scan.pbf < band.low
      ? "low"
      : scan.pbf >= band.obese
        ? "far"
        : scan.pbf >= band.high
          ? "high"
          : "in";
  const versus =
    Math.abs(scan.pbf - pbfExpected) < 0.5
      ? lit("gần", "close to")
      : scan.pbf < pbfExpected
        ? lit("thấp hơn", "below")
        : lit("cao hơn", "above");
  const FAT = {
    low: {
      title: lit("Mỡ thấp", "Low body fat"),
      lead: lit(
        "Mỡ của bạn dưới khoảng khỏe mạnh: nên ăn đủ để mỡ không xuống thêm.",
        "Your body fat is under the healthy range: eat enough that it doesn't drop further.",
      ),
      brief: lit("mỡ thấp", "body fat is low"),
    },
    in: {
      title: lit("Mỡ trong khoảng khỏe mạnh", "Body fat in the healthy range"),
      lead:
        scan.pbf < dLow
          ? lit(
              "Mỡ của bạn trong khoảng khỏe mạnh và khá săn chắc, nên tăng thêm một ít mỡ khi tăng cân là bình thường.",
              "Your body fat is in the healthy range and quite lean, so gaining a little fat as your weight rises is normal.",
            )
          : lit("Mỡ của bạn trong khoảng khỏe mạnh.", "Your body fat is in the healthy range."),
    },
    high: {
      title: lit("Mỡ hơi cao", "Body fat a bit high"),
      lead: lit("Mỡ của bạn trên khoảng khỏe mạnh.", "Your body fat is above the healthy range."),
      brief: lit("mỡ hơi cao", "body fat is a bit high"),
    },
    far: {
      title: lit("Mỡ cao", "High body fat"),
      lead: lit(
        "Mỡ của bạn cao hơn nhiều so với khoảng khỏe mạnh.",
        "Your body fat is well above the healthy range.",
      ),
      brief: lit("mỡ cao", "body fat is high"),
    },
  }[side];
  findings.push({
    id: "mass.fat",
    area: "mass",
    tone: side === "in" ? "good" : side === "far" ? "act" : "watch",
    confidence: "medium",
    title: FAT.title,
    body: fill(
      join(
        FAT.lead,
        lit(
          `Mỡ {pbf}%, ${versus.vi} mức thường gặp (khoảng {expected}%) ở {who} châu Á có cùng chỉ số BMI; khoảng khỏe mạnh của {who} {age} là {bandLow}–{bandHigh}%, máy InBody dùng {low}–{high}%.`,
          `Body fat {pbf}%, ${versus.en} the usual (about {expected}%) for Asian {who} of your BMI; the healthy range for {who} {age} is {bandLow}–{bandHigh}%, InBody uses {low}–{high}%.`,
        ),
        scan.visceralLevel !== null && lit("Mỡ nội tạng mức {vfl}.", "Visceral fat level {vfl}."),
      ),
      {
        pbf: num(scan.pbf),
        expected: num(pbfExpected),
        who,
        age: band.age,
        bandLow: num(band.low),
        bandHigh: num(band.high),
        low: num(dLow),
        high: num(dHigh),
        vfl: num(scan.visceralLevel ?? 0),
      },
    ),
    ...("brief" in FAT && { brief: FAT.brief }),
    evidence,
    reason: card,
  });

  // Visceral fat or a large waist: watch, and no fast weight gain.
  const vHigh = scan.visceralLevel !== null && scan.visceralLevel >= INBODY.visceralHigh;
  const waistCut = ANALYSIS.waistHighCm[p.sex];
  const wHigh = waistCm !== null && waistCm >= waistCut;
  if (vHigh || wHigh)
    findings.push({
      id: "mass.visceral",
      area: "mass",
      tone: "watch",
      confidence: "medium",
      title: lit("Mỡ bụng cần theo dõi", "Belly fat to keep an eye on"),
      body: fill(
        join(
          lit(
            "Mỡ quanh bụng đang ở mức nên theo dõi, nên không nên tăng cân nhanh.",
            "Fat around your middle is worth watching, so don't gain weight fast.",
          ),
          vHigh &&
            lit(
              "Mỡ nội tạng mức {vfl}; từ 10 trở lên là cao.",
              "Visceral fat level {vfl}; 10 and up is high.",
            ),
          wHigh &&
            lit(
              "Vòng eo {waist} cm; từ {cut} cm trở lên là mỡ bụng nhiều.",
              "Waist {waist} cm; {cut} cm and up means a lot of belly fat.",
            ),
        ),
        { vfl: num(scan.visceralLevel ?? 0), waist: num(waistCm ?? 0), cut: num(waistCut) },
      ),
      brief: lit("mỡ bụng cần theo dõi", "belly fat to keep an eye on"),
      evidence,
      reason: card,
    });

  // The sheet's own sums: a miss is most likely a typo when it was entered.
  const checks = sheetChecks(scan, p.heightCm);
  const failed = (Object.keys(checks) as Array<keyof typeof checks>).filter((k) => {
    const v = checks[k];
    return v !== null && v > ANALYSIS.sheetTolerance[k];
  });
  if (failed.length > 0) {
    const onlyBmr = failed.every((k) => k === "e");
    findings.push({
      id: "mass.sheet",
      area: "mass",
      tone: onlyBmr ? "good" : "watch",
      confidence: "medium",
      title: lit("Vài số trên phiếu chưa khớp", "Some sheet figures don't add up"),
      body: join(
        lit(
          "Vài số trên phiếu InBody không khớp với nhau, có thể do đọc hoặc gõ nhầm.",
          "Some figures on the InBody sheet don't add up, maybe from a misread or a typo.",
        ),
        {
          vi: `Kiểm lại: ${failed.map((k) => SHEET_FIELDS[k].vi).join("; ")}.`,
          en: `Check: ${failed.map((k) => SHEET_FIELDS[k].en).join("; ")}.`,
        },
      ),
      ...(!onlyBmr && {
        brief: lit("kiểm lại số trên phiếu InBody", "check the InBody sheet figures"),
      }),
      evidence,
      reason: card,
    });
  }
  return { mass, findings };
}

// §5.5 Balance -----------------------------------------------------------------------------

function balanceOf(scan: InBodyScan | null): {
  balance: BodyAnalysis["balance"];
  findings: BodyFinding[];
} {
  const l = scan?.lean;
  if (!scan || !l) return { balance: null, findings: [] };
  const { arms, legs, gap } = limbGap(l);
  const armSides = sideGap(l.leftArm, l.rightArm);
  const legSides = sideGap(l.leftLeg, l.rightLeg);
  const balance = {
    arms: round(arms, 2),
    legs: round(legs, 2),
    gap,
    armSides: round(armSides, 2),
    legSides: round(legSides, 2),
  };
  const morning = morningScan(scan);
  const evidence = [scanRef(scan)];
  const card = reason("body.balance");
  const p = { arms: num(arms, 0), legs: num(legs, 0), gap: num(Math.abs(gap)) };
  const findings: BodyFinding[] = [];
  if (Math.abs(gap) >= FOCUS.limbGapPct) {
    const armsLag = gap > 0;
    findings.push({
      id: "balance.limbs",
      area: "balance",
      tone: "watch",
      confidence: morning ? "medium" : "low",
      title: armsLag
        ? morning
          ? lit("Tay đang kém chân", "Your arms lag your legs")
          : lit("Có thể tay đang kém chân", "Your arms may lag your legs")
        : morning
          ? lit("Chân đang kém tay", "Your legs lag your arms")
          : lit("Có thể chân đang kém tay", "Your legs may lag your arms"),
      body: fill(
        join(
          armsLag
            ? lit(
                "Trên máy InBody, cơ tay thấp hơn cơ chân khá rõ. Cơ tay khoảng {arms}%, chân {legs}% so với mức máy tính cho cân nặng của bạn, chênh {gap} điểm.",
                "On the InBody scale, arm muscle reads clearly lower than leg muscle. Arms about {arms}%, legs {legs}% of what the device expects for your weight, a gap of {gap} points.",
              )
            : lit(
                "Trên máy InBody, cơ chân thấp hơn cơ tay khá rõ. Cơ chân khoảng {legs}%, tay {arms}% so với mức máy tính cho cân nặng của bạn, chênh {gap} điểm.",
                "On the InBody scale, leg muscle reads clearly lower than arm muscle. Legs about {legs}%, arms {arms}% of what the device expects for your weight, a gap of {gap} points.",
              ),
          !morning && limbLateNote(scan, armsLag),
        ),
        p,
      ),
      ...(morning && {
        brief: armsLag
          ? lit("tay đang kém chân", "arms lag the legs")
          : lit("chân đang kém tay", "legs lag the arms"),
      }),
      evidence,
      reason: card,
    });
  } else
    findings.push({
      id: "balance.limbs",
      area: "balance",
      tone: "good",
      confidence: morning ? "medium" : "low",
      title: lit("Tay chân cân đối", "Arms and legs in balance"),
      body: fill(
        lit(
          "Trên máy InBody, cơ tay và cơ chân gần như cân đối. Cơ tay khoảng {arms}%, chân {legs}% so với mức máy tính cho cân nặng của bạn.",
          "On the InBody scale, arm and leg muscle are about even. Arms about {arms}%, legs {legs}% of what the device expects for your weight.",
        ),
        p,
      ),
      evidence,
      reason: card,
    });

  const [armOk, armHigh] = ANALYSIS.limbSides.arm;
  const [legOk, legHigh] = ANALYSIS.limbSides.leg;
  const s = { arm: num(armSides, 0), leg: num(legSides, 0) };
  const sideFigures = lit(
    "Tay lệch khoảng {arm}%, chân lệch khoảng {leg}%.",
    "Arms differ by about {arm}% and legs by about {leg}%.",
  );
  if (round(armSides, 2) > armHigh || round(legSides, 2) > legHigh)
    findings.push({
      id: "balance.sides",
      area: "balance",
      tone: "watch",
      confidence: "medium",
      title: lit("Hai bên trái phải lệch nhiều", "Left and right differ a lot"),
      body: fill(
        join(
          lit(
            "Hai bên trái phải lệch nhau khá nhiều: nếu có chấn thương hay chỗ sưng, nên hỏi bác sĩ trước khi đổi bài.",
            "Your left and right sides differ quite a lot: if there's an injury or swelling, ask a doctor before changing your exercises.",
          ),
          sideFigures,
        ),
        s,
      ),
      brief: lit("hai bên trái phải lệch nhiều", "left and right differ a lot"),
      evidence,
      reason: card,
    });
  else if (round(armSides, 2) >= armOk || round(legSides, 2) >= legOk)
    findings.push({
      id: "balance.sides",
      area: "balance",
      tone: "watch",
      confidence: "medium",
      title: lit("Hai bên trái phải hơi lệch", "Left and right differ a little"),
      body: fill(
        join(
          lit(
            "Một bên hơi lớn hơn bên kia: bài một tay, một chân giúp bên yếu bắt kịp, không cần thêm hiệp.",
            "One side is a little bigger: one-arm and one-leg work lets the weaker side catch up, with no extra sets.",
          ),
          sideFigures,
        ),
        s,
      ),
      evidence,
      reason: card,
    });
  else
    findings.push({
      id: "balance.sides",
      area: "balance",
      tone: "good",
      confidence: "medium",
      title: lit("Hai bên trái phải cân đối", "Left and right are balanced"),
      body: fill(
        lit(
          "Hai bên trái phải gần như bằng nhau. Tay lệch khoảng {arm}%, chân lệch khoảng {leg}%, đều dưới mức máy coi là lệch.",
          "Your left and right sides are about even. Arms differ by about {arm}% and legs by about {leg}%, both under what the device calls uneven.",
        ),
        s,
      ),
      evidence,
      reason: card,
    });
  return { balance, findings };
}

/** The minimum ankle (cm, rounded up to 0.1) at which the arm–chest pair reads "chest clear". */
export function chestClearAnkle(x: {
  heightCm: number;
  wristCm: number;
  armCm: number;
  chestCm: number;
}): number | null {
  const at = (ankleCm: number | null) =>
    buttMaxGirths({ heightCm: x.heightCm, wristCm: x.wristCm, ankleCm });
  const needPct = (x.armCm / (at(null).arm as number)) * 100 - LAG.pairP95;
  if (needPct <= 0) return null;
  // Butt's chest is linear in the ankle: solve chestMax(a) = chest / needPct.
  const [c0, c1] = [at(0).chest as number, at(1).chest as number];
  return ceil1(((x.chestCm * 100) / needPct - c0) / (c1 - c0));
}

const TAPE_SITES: PotentialSite[] = ["arm", "neck", "chest", "calf"];

/** The shoulder against the chest (§6.1): a comparison with other men, never a beauty target. */
function shoulderFinding(s: LagSignal, evidence: EvidenceRef[], card: Reason): BodyFinding {
  const clear = s.level === "clear";
  const title = clear
    ? lit("Vai đang kém hơn ngực", "Your shoulders lag your chest")
    : lit("Có thể vai đang kém hơn ngực", "Your shoulders may lag your chest");
  return {
    id: "balance.tape.shoulder",
    area: "balance",
    tone: "watch",
    confidence: s.confidence,
    title,
    body: fill(
      join(
        clear
          ? lit(
              "So với vòng ngực, vòng vai của bạn thấp hơn mức thường gặp ở đàn ông săn chắc.",
              "Against your chest, your shoulder girth is lower than usual for lean men.",
            )
          : lit(
              "So với vòng ngực, vòng vai của bạn có thể thấp hơn mức thường gặp ở đàn ông săn chắc.",
              "Against your chest, your shoulder girth may be lower than usual for lean men.",
            ),
        clear
          ? lit(
              "Vai bằng khoảng {ratio} lần ngực; trong nhóm săn chắc ở số đo của quân đội Mỹ, thường gặp là khoảng {median} lần, và cứ 100 người có chưa tới 5 người thấp như vậy.",
              "Your shoulders are about {ratio} times your chest; among lean men in US Army measurements about {median} times is typical, and fewer than 5 in 100 are this low.",
            )
          : lit(
              "Vai bằng khoảng {ratio} lần ngực; trong nhóm săn chắc ở số đo của quân đội Mỹ, thường gặp là khoảng {median} lần, và cứ 100 người có chưa tới 10 người thấp như vậy.",
              "Your shoulders are about {ratio} times your chest; among lean men in US Army measurements about {median} times is typical, and fewer than 10 in 100 are this low.",
            ),
        lit(
          "Đây là phép so với số đông, không phải một chuẩn đẹp.",
          "This compares you with other men; it isn't a beauty target.",
        ),
      ),
      { ratio: num(s.value, 2), median: num(LAG.shoulderMedian, 2) },
    ),
    ...(clear && {
      brief: { vi: title.vi.toLowerCase(), en: title.en.replace(/^Your /, "your ") },
    }),
    evidence,
    reason: card,
  };
}

/** One finding per tape site with a signal, and the chest that waits for an ankle (§5.5). */
function tapeFindings(x: {
  signals: LagSignal[];
  pending: Array<{ muscle: Muscle; needs: Site[] }>;
  potential: BodyAnalysis["potential"];
  heightCm: number;
  wristCm: number | null;
  girths: BodyAnalysisInput["girths"];
}): BodyFinding[] {
  const card = reason("body.balance");
  const ref = (site: Site): EvidenceRef[] => {
    const l = lastLog(x.girths[site]);
    return l ? [{ kind: "girth", site, day: l.day, cm: l.cm }] : [];
  };
  const pot = (site: PotentialSite) => x.potential.find((q) => q.site === site);
  const usable = TAPE_SITES.filter((s) => pot(s)?.nowCm != null && !pot(s)?.estimated);
  const pair = usable.length === 2 && usable.includes("arm") && usable.includes("chest");
  const pctOf = (site: PotentialSite) => {
    const v = pot(site)?.pct;
    return typeof v === "number" ? v : 0;
  };
  const findings: BodyFinding[] = [];
  const seen = new Set<Site>();
  for (const s of x.signals) {
    if (s.source !== "tape" || !s.site || seen.has(s.site)) continue;
    seen.add(s.site);
    if (s.site === "shoulder") {
      findings.push(shoulderFinding(s, [...ref("shoulder"), ...ref("chest")], card));
      continue;
    }
    const name = SITE_NAME[s.site as PotentialSite];
    const clear = s.level === "clear";
    let title: Text;
    let body: Text;
    if (pair) {
      const chestLags = s.site === "chest";
      title = chestLags
        ? lit("Ngực đang kém hơn bắp tay", "Your chest lags your arms")
        : lit("Bắp tay đang kém hơn ngực", "Your arms lag your chest");
      body = fill(
        join(
          chestLags
            ? lit(
                "So với khung xương, vòng ngực thấp hơn bắp tay nhiều hơn mức thường gặp, tức ngực và lưng là phần kém nhất.",
                "Against your frame, your chest trails your arms more than usual, which makes chest and back your weakest area.",
              )
            : lit(
                "So với khung xương, bắp tay thấp hơn ngực nhiều hơn mức thường gặp.",
                "Against your frame, your arms trail your chest more than usual.",
              ),
          lit(
            "Bắp tay đạt khoảng {arm}% mức tối đa, ngực khoảng {chest}%: chênh lớn hơn ở 95 trên 100 đàn ông.",
            "Your arm is at about {arm}% of its ceiling, your chest about {chest}%: a bigger gap than in 95 of 100 men.",
          ),
          chestLags &&
            lit(
              "Vòng ngực đo dưới nách gồm cả cơ ngực và cơ lưng hai bên.",
              "A chest tape under the armpits takes in both the chest and the muscles of the upper back.",
            ),
        ),
        { arm: num(pctOf("arm"), 0), chest: num(pctOf("chest"), 0) },
      );
    } else {
      title = fill(
        clear
          ? lit("{Site} đang kém hơn các vòng khác", "Your {site} lags the other sites")
          : lit("Có thể {site} đang kém hơn các vòng khác", "Your {site} may lag the other sites"),
        { site: name },
      );
      body = fill(
        clear
          ? lit(
              "So với khung xương và với các vòng khác của bạn, {site} đang thấp hơn mức thường gặp. Thấp hơn {gap} điểm sau khi đã trừ chênh lệch bình thường.",
              "Against your frame and your other sites, your {site} is lower than usual. {gap} points lower after removing the normal gap.",
            )
          : lit(
              "Có thể {site} đang thấp hơn mức thường gặp so với khung xương và các vòng khác. Thấp hơn {gap} điểm sau khi đã trừ chênh lệch bình thường; từ 6 điểm trở lên mới là kém rõ.",
              "Your {site} may be lower than usual against your frame and your other sites. {gap} points lower after removing the normal gap; 6 points or more is a clear lag.",
            ),
        { site: name, gap: num(Math.abs(s.value)) },
      );
    }
    findings.push({
      id: `balance.tape.${s.site}`,
      area: "balance",
      tone: "watch",
      confidence: s.confidence,
      title,
      body,
      ...(clear && {
        brief: { vi: title.vi.toLowerCase(), en: title.en.replace(/^Your /, "your ") },
      }),
      evidence: ref(s.site),
      reason: card,
    });
  }

  // The chest only waits for the ankle. With arm and chest alone, the pair rule decides and one
  // ankle marks the clear lag; with the neck or calf fresh too, a measured ankle brings in the
  // gap rule, so the finding only says the chest looks low at the estimated ankle.
  const fresh = TAPE_SITES.filter((s) => pot(s)?.nowCm != null) as LagSite[];
  if (
    x.pending.some((q) => q.needs.includes("ankle")) &&
    x.wristCm !== null &&
    fresh.includes("chest")
  ) {
    const est = ankleEstimate(x.heightCm, x.wristCm);
    const max = buttMaxGirths({ heightCm: x.heightCm, wristCm: x.wristCm, ankleCm: est.cm });
    const atEstimate = lagGaps(
      Object.fromEntries(
        fresh.map((s) => [s, ((pot(s)?.nowCm as number) / (max[s] as number)) * 100]),
      ),
    );
    const ankle =
      atEstimate?.kind === "pair" && atEstimate.d > LAG.pairP95
        ? chestClearAnkle({
            heightCm: x.heightCm,
            wristCm: x.wristCm,
            armCm: pot("arm")?.nowCm as number,
            chestCm: pot("chest")?.nowCm as number,
          })
        : null;
    const sitesLow = atEstimate?.kind === "sites" && (atEstimate.gap.chest ?? 0) <= LAG.possible;
    const base = {
      id: "balance.tape.chest_pending",
      area: "balance" as const,
      tone: "watch" as const,
      confidence: "low" as const,
      evidence: fresh.flatMap((s) => ref(s)),
      reason: card,
      action: { kind: "measure", sites: ["ankle"] } satisfies BodyAction,
    };
    if (ankle !== null)
      findings.push({
        ...base,
        title: lit("Có thể ngực đang kém nhất", "Your chest may lag most"),
        body: fill(
          lit(
            "So với khung xương, vòng ngực có vẻ thấp hơn bắp tay nhiều hơn mức thường gặp, nhưng Forge cần số đo cổ chân để chắc. Nếu cổ chân của bạn từ khoảng {ankle} cm trở lên, ngực thấp hơn bắp tay nhiều hơn 95 trên 100 đàn ông, tức ngực và lưng là phần kém nhất. Vòng ngực đo dưới nách gồm cả cơ ngực và cơ lưng hai bên.",
            "Against your frame, your chest seems to trail your arms more than usual, but Forge needs your ankle measurement to be sure. If your ankle is about {ankle} cm or more, your chest trails your arms more than in 95 of 100 men, which makes chest and back your weakest area. A chest tape under the armpits takes in both the chest and the muscles of the upper back.",
          ),
          { ankle: num(ankle) },
        ),
      });
    else if (sitesLow)
      findings.push({
        ...base,
        title: lit("Có thể ngực đang kém hơn các vòng khác", "Your chest may lag the other sites"),
        body: lit(
          "So với khung xương và các vòng khác, vòng ngực có vẻ thấp hơn mức thường gặp, nhưng Forge cần số đo cổ chân để chắc. Vòng ngực đo dưới nách gồm cả cơ ngực và cơ lưng hai bên.",
          "Against your frame and your other sites, your chest seems lower than usual, but Forge needs your ankle measurement to be sure. A chest tape under the armpits takes in both the chest and the muscles of the upper back.",
        ),
      });
  }
  return findings;
}

// §5.6 The change between two scans ---------------------------------------------------------

const nearMean = (logs: readonly GirthLog[], day: string) => {
  const xs = logs.filter((l) => Math.abs(daysBetween(l.day, day)) <= ANALYSIS.nearDays);
  return xs.length > 0 ? xs.reduce((s, l) => s + l.cm, 0) / xs.length : null;
};
const nearPoint = (points: ProgressLift["points"], day: string) =>
  points
    .filter((q) => Math.abs(daysBetween(q.day, day)) <= ANALYSIS.nearDays)
    .sort((a, b) => Math.abs(daysBetween(a.day, day)) - Math.abs(daysBetween(b.day, day)))[0] ??
  null;

/**
 * The newest scan against the newest one at least ANALYSIS.compareDays older (any older one makes
 * "too_soon"), with each metric against its MDC; null with fewer than two scans.
 */
export function compareScans(x: {
  scans: readonly InBodyScan[];
  girths: BodyAnalysisInput["girths"];
  lifts: readonly ProgressLift[];
}): ScanChange | null {
  const [to, ...older] = newestFirst(x.scans);
  if (!to || older.length === 0) return null;
  const from =
    older.find((s) => daysBetween(scanDay(s), scanDay(to)) >= ANALYSIS.compareDays) ??
    (older[0] as InBodyScan);
  const days = daysBetween(scanDay(from), scanDay(to));
  const raw = {
    smm: to.smmKg - from.smmKg,
    ffm: leanKgOf(to) - leanKgOf(from),
    fm: fatKgOf(to) - fatKgOf(from),
    pbf: to.pbf - from.pbf,
    weight: to.weightKg - from.weightKg,
  };
  const metrics: ScanChange["metrics"] = (["smm", "ffm", "fm", "pbf"] as const).map((key) => ({
    key,
    delta: round(raw[key]),
    level: changeLevel(key, raw[key]),
  }));
  metrics.push({ key: "weight", delta: round(raw.weight), level: "none" });

  const standardised = standardisedPair(from, to);

  const lean = partOf(metrics, "ffm", "smm");
  const fat = partOf(metrics, "fm", "pbf");
  // Independent support in the same direction as lean: two muscle tapes past their error, or a
  // main lift's estimated max moving by ANALYSIS.liftConfirmPct.
  const dir = lean.dir || Math.sign(raw.ffm);
  const [d0, d1] = [scanDay(from), scanDay(to)];
  const tapes = (["arm", "chest", "thigh", "calf"] as const).filter((site) => {
    const [v0, v1] = [nearMean(x.girths[site] ?? [], d0), nearMean(x.girths[site] ?? [], d1)];
    return v0 !== null && v1 !== null && (v1 - v0) * dir >= GIRTH[site].mdcCm;
  });
  const lift = x.lifts.some((l) => {
    const [p0, p1] = [nearPoint(l.points, d0), nearPoint(l.points, d1)];
    return (
      p0 &&
      p1 &&
      p0 !== p1 &&
      ((p1.e1rm - p0.e1rm) / p0.e1rm) * 100 * dir >= ANALYSIS.liftConfirmPct
    );
  });
  const confirmed = dir !== 0 && (tapes.length >= 2 || lift);
  const verdict: ScanChange["verdict"] =
    days < ANALYSIS.compareDays
      ? "too_soon"
      : (lean.beyond || fat.beyond) && standardised && confirmed
        ? "confirmed"
        : metrics.some((m) => m.level !== "none")
          ? "suspected"
          : "none";
  const energyKcalPerDay =
    days >= ANALYSIS.energyDays
      ? round((raw.fm * ANALYSIS.kcalPerKg.fat + raw.ffm * ANALYSIS.kcalPerKg.lean) / days)
      : null;
  return {
    from: { id: from.id, measuredAt: from.measuredAt },
    to: { id: to.id, measuredAt: to.measuredAt },
    days,
    metrics,
    standardised,
    verdict,
    energyKcalPerDay,
  };
}

function changeFinding(
  c: ScanChange,
  scans: readonly InBodyScan[],
  p: Pick<BodyAnalysisInput["profile"], "sex" | "age">,
  today: string,
): BodyFinding {
  const from = scans.find((s) => s.id === c.from.id) as InBodyScan;
  const to = scans.find((s) => s.id === c.to.id) as InBodyScan;
  const evidence = [scanRef(from), scanRef(to)];
  const card = reason("body.scan_change");
  const [day0, day1] = [scanDay(from), scanDay(to)];
  const withYear = day0.slice(0, 4) !== day1.slice(0, 4);
  const delta = (k: ScanChange["metrics"][number]["key"]) =>
    c.metrics.find((m) => m.key === k) as ScanChange["metrics"][number];
  if (c.verdict === "too_soon")
    return {
      id: "change.scans",
      area: "change",
      tone: "good",
      confidence: "medium", // a fact about the dates, not a reading
      ...tooSoonText(c.days),
      evidence,
      reason: card,
    };

  const leanDir = partOf(c.metrics, "ffm", "smm").dir;
  const fatDir = partOf(c.metrics, "fm", "pbf").dir;
  const leanWord =
    leanDir < 0
      ? lit("cơ và nạc giảm", "muscle and lean mass went down")
      : lit("cơ và nạc tăng", "muscle and lean mass went up");
  const fatWord = fatDir > 0 ? lit("mỡ tăng", "fat went up") : lit("mỡ giảm", "fat went down");
  const movement: Text =
    leanDir !== 0 && fatDir !== 0
      ? { vi: `${leanWord.vi} còn ${fatWord.vi}`, en: `${leanWord.en} and ${fatWord.en}` }
      : leanDir !== 0
        ? leanWord
        : fatWord;
  const clockApart = clocksApart(from, to);
  const anyBeyond = partOf(c.metrics, "ffm", "smm").beyond || partOf(c.metrics, "fm", "pbf").beyond;

  let title: Text;
  let lead: Text;
  if (c.verdict === "none") {
    title = lit("Chưa thấy thay đổi", "No change seen yet");
    lead = lit(
      "Giữa hai lần đo, cơ và mỡ chưa đổi quá sai số của máy, nên chưa thấy thay đổi.",
      "Between the two scans, muscle and fat haven't moved past the scale's error, so no change shows yet.",
    );
  } else if (c.verdict === "confirmed") {
    title =
      leanDir < 0
        ? lit("Cơ đã giảm", "Muscle went down")
        : leanDir > 0
          ? lit("Cơ đã tăng", "Muscle went up")
          : fatDir > 0
            ? lit("Mỡ đã tăng", "Fat went up")
            : lit("Mỡ đã giảm", "Fat went down");
    lead = fill(
      lit(
        "Giữa hai lần đo, {movement}, vượt sai số của máy và khớp với số đo thước dây hoặc sức nâng.",
        "Between the two scans, {movement}, past the scale's error and in line with your tape or your lifts.",
      ),
      { movement },
    );
  } else {
    title =
      leanDir < 0
        ? lit("Có thể đã giảm một ít cơ, chưa chắc", "Possibly a little muscle lost, not certain")
        : leanDir > 0
          ? lit(
              "Có thể đã tăng một ít cơ, chưa chắc",
              "Possibly a little muscle gained, not certain",
            )
          : fatDir > 0
            ? lit("Có thể mỡ đã tăng, chưa chắc", "Possibly some fat gained, not certain")
            : lit("Có thể mỡ đã giảm, chưa chắc", "Possibly some fat lost, not certain");
    const why: Text[] = [];
    if (!anyBeyond)
      why.push(
        lit("mỗi thay đổi đều sát sai số của máy", "each change sits close to the scale's error"),
      );
    if (clockApart)
      why.push(lit("hai lần đo khác giờ", "the scans were at different times of day"));
    else if (!c.standardised)
      why.push(
        lit("hai lần đo chưa đúng cách đo chuẩn", "the scans weren't taken the standard way"),
      );
    if (anyBeyond && c.standardised)
      why.push(
        lit(
          "chưa có số đo thước dây hay sức nâng xác nhận cùng chiều",
          "no tape or lift change backs it up",
        ),
      );
    lead = fill(
      lit(
        "Giữa hai lần đo, {movement}, nhưng {why}, nên chưa chắc là thật.",
        "Between the two scans, {movement}, but {why}, so it may not be real.",
      ),
      {
        movement,
        why: { vi: why.map((w) => w.vi).join(" và "), en: why.map((w) => w.en).join(" and ") },
      },
    );
  }

  const updown = (d: number) => (d >= 0 ? lit("tăng", "up") : lit("giảm", "down"));
  const smm = delta("smm").delta;
  const [dl, df, dw] = [delta("ffm").delta, delta("fm").delta, delta("weight").delta];
  const figures = fill(
    lit(
      `Từ {from} đến {to}: cơ xương từ {smm0} ${smm >= 0 ? "lên" : "xuống"} {smm1} kg, khối nạc {dlDir} khoảng {dl} kg, mỡ {dfDir} khoảng {df} kg, cân {dwDir} {dw} kg.`,
      "From {from} to {to}: skeletal muscle from {smm0} to {smm1} kg, lean mass {dlDir} about {dl} kg, fat {dfDir} about {df} kg, weight {dwDir} {dw} kg.",
    ),
    {
      from: dateText(day0, withYear),
      to: dateText(day1, withYear),
      smm0: num(from.smmKg),
      smm1: num(to.smmKg),
      dl: num(Math.abs(dl)),
      dlDir: updown(dl),
      df: num(Math.abs(df)),
      dfDir: updown(df),
      dw: num(Math.abs(dw)),
      dwDir: updown(dw),
    },
  );
  const band = pbfBand(p);
  const e = c.energyKcalPerDay;
  const body = join(
    lead,
    figures,
    clockApart &&
      fill(
        lit("Hai lần đo lúc {clock0} và {clock1}.", "The scans were at {clock0} and {clock1}."),
        {
          clock0: lit(clockOf(from)),
          clock1: lit(clockOf(to)),
        },
      ),
    e !== null &&
      nearBalanceShift(e, dl, df) &&
      fill(
        lit(
          "Năng lượng tính ra gần cân bằng (khoảng {kcal} kcal/ngày), nên phần nạc giảm, mỡ tăng không phải do ăn thiếu; có thể do tập chưa đủ nặng hoặc chưa đều, ít đạm, hoặc do nước lúc đo.",
          "The stored energy comes out near balance (about {kcal} kcal a day), so lean down and fat up isn't from eating too little; it may be training not hard or regular enough, too little protein, or body water on the day.",
        ),
        { kcal: num(e, 0) },
      ),
    Math.sign(dl) * Math.sign(df) < 0 &&
      Math.abs(dw) < ANALYSIS.shiftKg &&
      lit(
        "Nạc và mỡ đổi ngược chiều mà cân gần như đứng yên, nên một phần có thể do lượng nước trong người lúc đo.",
        "Lean and fat moved in opposite directions while weight held still, so part of it may be body water on the day.",
      ),
    c.days > ANALYSIS.longDays &&
      lit(
        "Khoảng giữa hai lần đo dài, có thể gồm nhiều giai đoạn.",
        "The stretch between the scans is long and may hold several phases.",
      ),
    df > 0 &&
      to.pbf < band.high &&
      (to.pbf < band.low
        ? lit(
            "Mỡ vẫn thấp nên phần mỡ tăng không đáng lo.",
            "Body fat is still low, so the fat gain is nothing to worry about.",
          )
        : lit(
            "Mỡ vẫn trong khoảng khỏe mạnh nên phần mỡ tăng không đáng lo.",
            "Body fat is still in the healthy range, so the fat gain is nothing to worry about.",
          )),
  );
  const leanDown = leanDir < 0 && c.verdict !== "none";
  return {
    id: "change.scans",
    area: "change",
    tone: leanDown ? "watch" : "good",
    confidence: c.verdict === "confirmed" ? "high" : c.verdict === "none" ? "medium" : "low",
    title,
    body,
    ...(leanDown &&
      c.verdict === "confirmed" &&
      daysBetween(day1, today) <= FOCUS.scanMaxAgeDays && {
        brief: lit("cơ đã giảm", "muscle went down"),
      }),
    evidence,
    reason: card,
  };
}

/**
 * The next comparison: ANALYSIS.rescanDays after the latest morning scan, else (none, or that
 * date already past) after the latest scan; today at the earliest.
 */
export function rescanFrom(scans: readonly InBodyScan[], today: string): string | null {
  const sorted = newestFirst(scans);
  const latest = sorted[0];
  if (!latest) return null;
  const after = (s: InBodyScan) => addDays(scanDay(s), ANALYSIS.rescanDays);
  const morning = sorted.find(morningScan);
  // A morning scan's date already gone by counts from the latest scan; never a day in the past.
  const day = morning && after(morning) >= today ? after(morning) : after(latest);
  return day > today ? day : today;
}

// §5.9 gates (§2.4): only counting here; reading the numbers is §5.7 (wave 3) -----------------

const inDays = (day: string, today: string, from: number, to: number) => {
  const back = daysBetween(day, today);
  return back >= from && back <= to;
};

/** 28 days of accepted weigh-ins, at least 4 in each 7-day block, no confirmed jump among them. */
export function weighGate(weighIns: readonly WeighIn[], today: string): boolean {
  const { days, perBlock } = ANALYSIS.weighGate;
  const xs = accepted(weighIns).filter((w) => inDays(w.day, today, 0, days - 1));
  if (xs.some((w) => w.status === "confirmed")) return false;
  for (let b = 0; b < days / 7; b++)
    if (xs.filter((w) => inDays(w.day, today, 7 * b, 7 * b + 6)).length < perBlock) return false;
  return true;
}

/**
 * Logged days of the `days` before today with at least half the median kcal of the fortnight's
 * logged days. Today is left out: it is usually logged only in part.
 */
function fullFoodDays(foodDays: readonly FoodDay[], today: string, days = 14): FoodDay[] {
  const logged = (n: number) =>
    foodDays.filter((d) => d.kcal !== null && inDays(d.day, today, 1, n));
  const mid = median(logged(14).map((d) => d.kcal as number));
  if (mid === null) return [];
  return logged(days).filter((d) => (d.kcal as number) >= ANALYSIS.foodGate.medianShare * mid);
}

/** A logged day with at least half the median kcal of the fortnight's logged days, 4 in each week. */
export function foodGate(foodDays: readonly FoodDay[], today: string): boolean {
  const full = fullFoodDays(foodDays, today);
  return [0, 7].every(
    (b) =>
      full.filter((d) => inDays(d.day, today, b + 1, b + 7)).length >= ANALYSIS.foodGate.perWeek,
  );
}

/** At least 8 nights logged in the last 14, 4 in each week. */
export function sleepGate(sleep: readonly SleepLog[], today: string): boolean {
  const nights = sleep.filter((n) => inDays(n.day, today, 0, 13));
  return (
    nights.length >= ANALYSIS.sleepGate.nights &&
    [0, 7].every(
      (b) =>
        nights.filter((n) => inDays(n.day, today, b, b + 6)).length >= ANALYSIS.sleepGate.perWeek,
    )
  );
}

/** The rate the check-in applies: a gain goal stops at its level's cap (effectiveRate). */
const appliedRate = (p: Pick<BodyAnalysisInput["profile"], "goal" | "level" | "ratePctPerWeek">) =>
  p.goal === "gain" ? Math.min(p.ratePctPerWeek, gainRateCap(p.level)) : p.ratePctPerWeek;

/** Weeks from `from` on are never judged by a rate raised after `from`. */
const judgedRate = (rate: number, sw: TargetsView["rateSwitch"], from: string) =>
  sw && sw.day > from ? Math.min(rate, sw.fromRatePct) : rate;

/** Weigh-ins on the current goal: a cut before a gain is never read as a failed gain. */
const onGoal = (weighIns: readonly WeighIn[], goalSwitch: string | null | undefined) =>
  goalSwitch ? weighIns.filter((w) => w.day >= goalSwitch) : weighIns;

/**
 * Weight on two scans at least ANALYSIS.energyDays apart against `rate` %/week of the latest
 * weight (§5.7 longWindow); poor when the change is under half of what was expected. Null when the
 * newer scan is older than FOCUS.scanMaxAgeDays, or the older one is from before the goal began.
 */
export function scanLongWindow(
  scans: readonly InBodyScan[],
  ratePctPerWeek: number,
  x: {
    today: string;
    rateSwitch?: TargetsView["rateSwitch"];
    goalSwitch?: TargetsView["goalSwitch"];
  },
): { days: number; weightKg: number; expectedKg: number; poor: boolean } | null {
  const [to, ...older] = newestFirst(scans);
  if (!to || daysBetween(scanDay(to), x.today) > FOCUS.scanMaxAgeDays) return null;
  const from = older.find(
    (s) =>
      daysBetween(scanDay(s), scanDay(to)) >= ANALYSIS.energyDays &&
      (!x.goalSwitch || scanDay(s) >= x.goalSwitch),
  );
  if (!from) return null;
  const days = daysBetween(scanDay(from), scanDay(to));
  const rate = judgedRate(ratePctPerWeek, x.rateSwitch, scanDay(from));
  const expected = (rate / 100) * to.weightKg * (days / 7);
  const change = to.weightKg - from.weightKg;
  return {
    days,
    weightKg: round(change),
    expectedKg: round(expected),
    poor: change < expected / 2,
  };
}

const TONES: Tone[] = ["act", "watch", "good"];

// §5.7 Why muscle is not coming yet -----------------------------------------------------------

const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The SE of a weight slope, kg/week (§2.4, Hall & Chow 2011): scatter σ over D days, k weigh-ins a week. */
export function slopeSe(sigmaKg: number, days: number, perWeek: number): number {
  const { se, sigmaKg: ref, days: refDays } = ANALYSIS.slope;
  return se * (sigmaKg / ref) * (refDays / days) ** 1.5 * Math.sqrt(7 / perWeek);
}

/**
 * Huber slope (checkin.ts huberSlope) over the last 28 days of accepted weigh-ins, from the latest
 * confirmed jump on, with the SE of §2.4: σ = 1.4826 · MAD of the residuals, at least 0.3 kg; D the
 * days spanned, k the weigh-ins a week. Null under two days of weigh-ins.
 */
export function weightSlope(weighIns: readonly WeighIn[], today: string): GainReading["slope"] {
  let pts = accepted(weighIns).filter((w) => inDays(w.day, today, 0, ANALYSIS.weighGate.days - 1));
  const jump = pts.findLast((w) => w.status === "confirmed");
  if (jump) pts = pts.filter((w) => w.day >= jump.day);
  const first = pts[0];
  const last = pts.at(-1);
  if (!first || !last || first.day === last.day) return null;
  const t = (w: WeighIn) => daysBetween(first.day, w.day);
  const b = huberSlope(pts.map((w) => ({ t: t(w), y: w.kg }))); // kg/day
  const res = pts.map((w) => w.kg - b * t(w));
  const mid = median(res) as number;
  const mad = median(res.map((r) => Math.abs(r - mid))) as number;
  const sigma = Math.max(ANALYSIS.slope.sigmaFloorKg, 1.4826 * mad);
  const days = daysBetween(first.day, last.day) + 1;
  return {
    kgPerWeek: 7 * b,
    se: slopeSe(sigma, days, (7 * pts.length) / days),
    days,
    n: pts.length,
  };
}

/**
 * The weight against a gain goal's pace (§5.7), at z = ANALYSIS.slope.z: losing; too fast at both
 * today's and last week's slope (never in a week whose target moved by more than
 * CHECKIN.largeChangeKcal: glycogen water); below; on target. Unknown off the weighing gate.
 */
export function trendState(x: {
  weighIns: readonly WeighIn[];
  today: string;
  ratePctPerWeek: number;
  weekChange: TargetsView["weekChange"];
}): { state: TrendState; slope: GainReading["slope"] } {
  const slope = weightSlope(x.weighIns, x.today);
  const kg = accepted(x.weighIns).at(-1)?.kg;
  if (!slope || kg === undefined || !weighGate(x.weighIns, x.today))
    return { state: "unknown", slope };
  const { z } = ANALYSIS.slope;
  const pace = (x.ratePctPerWeek / 100) * kg;
  const fast = (sl: GainReading["slope"]) =>
    sl !== null && sl.kgPerWeek >= Math.max(pace, (ENERGY.gainRateMaxPct / 100) * kg) + z * sl.se;
  const c = x.weekChange;
  const settling =
    c !== null && !c.undone && Math.abs(c.toKcal - c.fromKcal) > CHECKIN.largeChangeKcal;
  const s = slope.kgPerWeek;
  const state: TrendState =
    s <= -z * slope.se
      ? "losing"
      : !settling && fast(slope) && fast(weightSlope(x.weighIns, addDays(x.today, -7)))
        ? "too_fast"
        : s <= pace - z * slope.se
          ? "below"
          : "on_target";
  return { state, slope };
}

/** §5.7: the fortnight's full log days (before today) against their own targets; insufficient off the food gate. */
export function logState(
  foodDays: readonly FoodDay[],
  today: string,
): { state: LogState; full: number; logged: number; avgKcal: number; targetKcal: number } {
  const logged = foodDays.filter((d) => d.kcal !== null && inDays(d.day, today, 1, 14)).length;
  const full = fullFoodDays(foodDays, today);
  if (!foodGate(foodDays, today))
    return { state: "insufficient", full: full.length, logged, avgKcal: 0, targetKcal: 0 };
  const avg = mean(full.map((d) => d.kcal as number));
  const target = mean(full.map((d) => d.targetKcal));
  const { margin, approxMargin, ok } = ANALYSIS.logs;
  const m = full.filter((d) => d.approx).length > full.length / 2 ? approxMargin : margin;
  const state: LogState = avg < (1 - m) * target ? "low" : avg >= ok * target ? "ok" : "middle";
  return { state, full: full.length, logged, avgKcal: avg, targetKcal: target };
}

const DIR = { up: lit("tăng", "up"), down: lit("giảm", "down") };
const LOSING_MIDDLE = lit(
  "Cơ thể đang thiếu năng lượng nên khó tăng cơ, có thể mất cơ. Cân đang giảm khoảng {abs} kg/tuần dù mục tiêu là tăng cơ.",
  "Your body is short of energy, which makes building muscle hard and may cost some. Your weight is dropping about {abs} kg a week though your goal is to gain.",
);
// §10.3: one sentence per weight state × food logs.
const ENERGY_TEXT: Record<"losing" | "below", Record<LogState, Text>> = {
  losing: {
    low: lit(
      "Đang ăn thiếu nên khó tăng cơ. Cân đang giảm khoảng {abs} kg/tuần dù mục tiêu là tăng cơ, và nhật ký chỉ ghi trung bình {avg}/{target} kcal. Việc quan trọng nhất lúc này là ăn đủ {now} kcal mỗi ngày.",
      "You're eating too little to build muscle. Your weight is dropping about {abs} kg a week though your goal is to gain, and your logs average only {avg}/{target} kcal. The most important thing now is to eat your {now} kcal every day.",
    ),
    middle: LOSING_MIDDLE,
    ok: lit(
      "Cơ thể tiêu hao nhiều hơn Forge ước tính. Cân đang giảm khoảng {abs} kg/tuần dù bạn đã ăn gần đủ mục tiêu ({avg}/{target} kcal).",
      "Your body burns more than Forge estimated. Your weight is dropping about {abs} kg a week though you ate close to your target ({avg}/{target} kcal).",
    ),
    insufficient: join(
      LOSING_MIDDLE,
      lit(
        "Ghi đủ các bữa để Forge biết do ăn thiếu hay do cơ thể cần nhiều hơn.",
        "Log every meal so Forge can tell whether you're eating too little or your body needs more.",
      ),
    ),
  },
  below: {
    low: lit(
      "Ăn chưa đủ để tăng cân. {n} ngày có ghi, trung bình {avg} kcal/ngày, thấp hơn mục tiêu {target} kcal khoảng {gap} kcal; cân trung bình {dir} {abs} kg/tuần trong {w} tuần qua (mục tiêu +{goal} kg/tuần).",
      "You're not eating enough to gain. {n} days logged, averaging {avg} kcal a day, about {gap} kcal under your {target} kcal target; your average weight went {dir} {abs} kg a week over the last {w} weeks (goal +{goal} kg a week).",
    ),
    middle: lit(
      "Chưa rõ vì ăn thiếu hay vì cơ thể cần nhiều hơn. Nhật ký ghi {avg}/{target} kcal. Ghi đủ các bữa trong 2 tuần tới để Forge phân biệt.",
      "It isn't clear yet whether you're eating too little or your body needs more. Your logs show {avg}/{target} kcal. Log every meal for the next 2 weeks so Forge can tell.",
    ),
    ok: lit(
      "Cơ thể tiêu hao nhiều hơn Forge ước tính; nhiều người tự đi lại nhiều hơn khi ăn dư. Bạn đã ăn gần đủ mục tiêu ({avg}/{target} kcal) mà cân chỉ {dir} {abs} kg/tuần.",
      "Your body burns more than Forge estimated; many people move around more when they eat more. You ate close to your target ({avg}/{target} kcal), yet your weight only went {dir} {abs} kg a week.",
    ),
    insufficient: lit(
      "Cân tăng chậm hơn mục tiêu. Cân {dir} {abs} kg/tuần, mục tiêu +{goal} kg/tuần. Chưa đủ ngày ghi ăn để biết lý do (mới {n}/14 ngày, cần ít nhất 4 ngày mỗi tuần).",
      "Your weight is rising slower than planned. It went {dir} {abs} kg a week against a goal of +{goal} kg a week. Not enough days of food logs to tell why ({n}/14 days so far; at least 4 days a week are needed).",
    ),
  },
};
const TOO_FAST = lit(
  "Cân tăng nhanh hơn mức cơ kịp xây, phần dư thêm chủ yếu thành mỡ. Cân tăng {s} kg/tuần, nhanh nhất nên là khoảng {cap} kg/tuần.",
  "Your weight is rising faster than muscle can be built, so the extra mostly becomes fat. It's rising {s} kg a week; the fastest it should go is about {cap} kg a week.",
);
const ENERGY_HEAD: Record<"losing" | "below" | "too_fast" | "long", { title: Text; brief: Text }> =
  {
    losing: {
      title: lit("Cân đang giảm", "Your weight is dropping"),
      brief: lit("cân đang giảm", "your weight is dropping"),
    },
    below: {
      title: lit("Cân tăng chậm hơn mục tiêu", "Weight rising slower than planned"),
      brief: lit("cân tăng chậm hơn mục tiêu", "weight rising slower than planned"),
    },
    too_fast: {
      title: lit("Cân tăng quá nhanh", "Weight rising too fast"),
      brief: lit("cân tăng quá nhanh", "weight rising too fast"),
    },
    long: {
      title: lit("Chưa có phần ăn dư để xây cơ", "No surplus to build muscle yet"),
      brief: lit("chưa có phần ăn dư để xây cơ", "no surplus to build muscle yet"),
    },
  };

// §10.3, the other causes.
const CAUSE = {
  sessions: {
    title: lit("Tập chưa đủ buổi", "Missing workouts"),
    brief: lit("tập chưa đủ buổi", "missing workouts"),
    body: lit(
      "Thêm hiệp không giúp gì khi buổi tập còn bị bỏ: giữ đủ buổi trước. {done}/{planned} buổi trong {w} tuần qua.",
      "Extra sets don't help while workouts get skipped: keep every session first. {done}/{planned} sessions over the last {w} weeks.",
    ),
  },
  plan_low: {
    title: lit("Buổi tập quá ngắn cho đủ hiệp", "Workouts too short for enough sets"),
    brief: lit("buổi tập quá ngắn", "workouts too short"),
    body: lit(
      "Với thời lượng buổi hiện tại, vài nhóm cơ chưa đủ số hiệp tối thiểu mỗi tuần. Buổi {minutes} phút, dưới {floor} hiệp mỗi tuần ở: {muscles}. Chọn buổi dài hơn nếu có thể.",
      "At your current workout length, some muscles get fewer sets a week than the minimum. {minutes}-minute workouts, under {floor} sets a week for: {muscles}. Pick longer workouts if you can.",
    ),
  },
  protein: {
    title: lit("Đạm còn thấp", "Protein is low"),
    brief: lit("đạm còn thấp", "protein is low"),
    body: lit(
      "Theo nhật ký, đạm còn dưới mức tối thiểu để tăng cơ. {n} ngày có ghi, trung bình {g} g/ngày ({gkg} g/kg), dưới mức {floorGkg} g/kg ({floor} g). Thêm khoảng {need} g mỗi ngày, nhắm khoảng {aim} g.",
      "Going by your logs, protein is under the minimum for building muscle. {n} days logged, averaging {g} g a day ({gkg} g/kg), under {floorGkg} g/kg ({floor} g). Add about {need} g a day, aiming for about {aim} g.",
    ),
  },
  protein_watch: {
    title: lit("Đạm đã gần đủ", "Protein nearly there"),
    brief: lit("đạm đã gần đủ", "protein nearly there"),
    body: lit(
      "Đạm đã gần đủ; nhắm cao hơn một chút cho chắc, vì nhật ký thường ghi thiếu. Trung bình {gkg} g/kg mỗi ngày; nên nhắm khoảng {aim} g/ngày ({aimGkg} g/kg).",
      "Protein is nearly enough; aim a little higher to be safe, since logs usually miss things. Averaging {gkg} g/kg a day; aim for about {aim} g a day ({aimGkg} g/kg).",
    ),
  },
  sleep: {
    title: lit("Ngủ chưa đủ", "Not enough sleep"),
    brief: lit("ngủ chưa đủ", "not enough sleep"),
    body: lit(
      "Thiếu ngủ làm giảm khả năng tổng hợp cơ và sức tập. Ngủ trung bình {h} giờ/đêm ({n} đêm có ghi). Nên lên giường khoảng 8 tiếng để ngủ thật được 7 giờ.",
      "Short sleep lowers muscle building and training strength. Averaging {h} hours a night ({n} nights logged). Aim for about 8 hours in bed to get a real 7 hours of sleep.",
    ),
  },
  effort: {
    title: lit("Nhiều hiệp còn nhẹ", "Many sets too easy"),
    brief: lit("nhiều hiệp còn nhẹ", "many sets too easy"),
    body: lit(
      "Nhiều hiệp dừng khi còn dư khá nhiều lần, nên giúp cơ ít. {pct}% số hiệp còn dư từ 4 lần trở lên. Dừng khi còn dư 1 đến 3 lần.",
      "Many sets stop with plenty of reps left, so they do less for the muscle. {pct}% of sets had 4 or more reps left. Stop with 1 to 3 reps left.",
    ),
  },
  lifts: {
    title: lit("Sức nâng chưa tăng", "Strength not rising"),
    brief: lit("sức nâng chưa tăng", "strength not rising"),
    body: lit(
      "Vài bài chính chưa mạnh lên gần đây. {n} bài chính tăng dưới mức thường gặp trong 4 tuần của người tập như bạn.",
      "Some main lifts haven't gotten stronger lately. {n} main lifts gained less over 4 weeks than usual for someone at your level.",
    ),
  },
  steps: {
    title: lit("Đi bộ nhiều hơn trước", "Walking more than before"),
    brief: lit("đi bộ nhiều hơn trước", "walking more than before"),
    body: lit(
      "Bạn đi bộ nhiều hơn nên phần ăn dư bị đốt bớt. Thêm khoảng {d} bước/ngày, đốt thêm khoảng {kcal} kcal, bằng {pct}% phần ăn dư. Nếu giữ mức này, Forge sẽ tự nâng mục tiêu trong 2 đến 4 tuần; muốn cân tăng lại ngay thì ăn thêm khoảng {kcal} kcal/ngày.",
      "You're walking more, which burns off part of your surplus. About {d} more steps a day, about {kcal} kcal, {pct}% of your surplus. If you keep it up, Forge raises your target within 2 to 4 weeks; to get your weight moving now, eat about {kcal} kcal more a day.",
    ),
  },
} as const;

/** "Forge raised your target…" from this week's check-in (§5.7): never made up. */
function targetMove(tg: Pick<TargetsView, "weekChange" | "rateSwitch">, today: string): Text {
  const week = tg.weekChange;
  const sw = tg.rateSwitch;
  // A new rate moves the target by a goal_change row, which weekChange leaves out.
  const weekOf = (day: string) => weekStartLocal(localMidnight(day));
  const c = week && !week.undone ? week : sw && weekOf(sw.day) === weekOf(today) ? sw : null;
  if (!c || c.toKcal === c.fromKcal)
    return lit("Forge giữ nguyên mục tiêu.", "Forge kept your target as it is.");
  return fill(
    c.toKcal > c.fromKcal
      ? lit(
          "Forge tăng mục tiêu {step} kcal/ngày từ tuần này.",
          "Forge raised your target by {step} kcal a day from this week.",
        )
      : lit(
          "Forge giảm mục tiêu {step} kcal/ngày từ tuần này.",
          "Forge lowered your target by {step} kcal a day from this week.",
        ),
    { step: num(Math.abs(c.toKcal - c.fromKcal), 0) },
  );
}

const nameList = (ms: readonly Muscle[]): Text => ({
  vi: ms.map((m) => MUSCLE_VI[m]).join(", "),
  en: ms.map((m) => MUSCLE_EN[m]).join(", "),
});

/**
 * What §5.7's checklist and §8's weekly input check read as of `today`: the weight against the
 * goal's pace, the fortnight's food and protein, sleep and the sessions of the complete weeks.
 */
export function gainBasis(x: {
  today: string;
  profile: Pick<BodyAnalysisInput["profile"], "goal" | "level" | "ratePctPerWeek">;
  scans: readonly InBodyScan[];
  weighIns: readonly WeighIn[];
  foodDays: readonly FoodDay[];
  sleep: readonly SleepLog[];
  targets: Pick<TargetsView, "weekChange" | "rateSwitch" | "goalSwitch"> & {
    macros: Pick<TargetsView["macros"], "proteinGPerKg">;
  };
  training: Pick<BodyAnalysisInput["training"], "programStart" | "weeks">;
}) {
  const { profile: p, today, targets: tg } = x;
  const scans = newestFirst(x.scans);
  const isGain = p.goal === "gain";
  const rate = appliedRate(p);
  const paceRate = judgedRate(rate, tg.rateSwitch, addDays(today, 1 - ANALYSIS.weighGate.days));
  const { state, slope } = trendState({
    weighIns: onGoal(x.weighIns, tg.goalSwitch),
    today,
    ratePctPerWeek: paceRate,
    weekChange: tg.weekChange,
  });
  const long = scanLongWindow(scans, rate, { today, ...tg });
  const kg = accepted(x.weighIns).at(-1)?.kg ?? scans[0]?.weightKg ?? null;
  const logs = logState(x.foodDays, today);
  const proteinDays = fullFoodDays(x.foodDays, today).filter((d) => d.proteinG !== null);
  const proteinLogs = proteinDays.map((d) => d.proteinG as number);
  const proteinG =
    logs.state !== "insufficient" && proteinLogs.length > 0 ? mean(proteinLogs) : null;
  // Against the days' own targets, as Tuần qua's ✓ reads them: from BMI 30 a target comes from the
  // weight at BMI 25, so the real weight would mark down a day that met it.
  const perKg = tg.macros.proteinGPerKg;
  const targetG = proteinG === null ? 0 : mean(proteinDays.map((d) => d.targetProteinG));
  const gkg = proteinG === null ? null : (proteinG * perKg) / targetG;
  // A kidney target is a ceiling, not a level to reach: eating under it is never a shortfall.
  const ceiling = perKg === MACROS.proteinGPerKg.kidney;
  const proteinCheck = (met: boolean): Check =>
    proteinG === null ? "unknown" : ceiling || met ? "ok" : "no";
  const nights = x.sleep.filter((n) => inDays(n.day, today, 0, 13));
  const sleepMean = sleepGate(x.sleep, today) ? mean(nights.map((n) => n.minutes)) : null;
  const trained = daysBetween(x.training.programStart, today) >= ANALYSIS.programDays;
  // Complete weeks of the program, minus weeks with a day marked ill or away.
  const weeks = x.training.weeks.filter(
    (w) => w.weekStart >= x.training.programStart && w.flaggedDays === 0,
  );
  const sum = (f: (w: (typeof weeks)[number]) => number) => weeks.reduce((a, w) => a + f(w), 0);
  const sessionShare =
    trained && weeks.length > 0 ? sum((w) => w.done) / sum((w) => Math.max(1, w.target - 1)) : null;
  const checklist: GainReading["checklist"] = {
    weight: !isGain
      ? "unknown"
      : state === "on_target" || state === "too_fast"
        ? "ok"
        : state === "below" || state === "losing" || (state === "unknown" && long?.poor)
          ? "no"
          : "unknown",
    protein: proteinCheck((proteinG ?? 0) >= PROTEIN_OK * targetG),
    sleep: sleepMean === null ? "unknown" : sleepMean >= SLEEP_OK_MINUTES ? "ok" : "no",
    sessions:
      sessionShare === null ? "unknown" : sessionShare >= ANALYSIS.sessionsShare ? "ok" : "no",
  };
  const status: GainReading["status"] =
    state === "on_target" || state === "too_fast"
      ? "gaining"
      : state === "below"
        ? "not_gaining"
        : state === "losing"
          ? "losing"
          : "unclear";
  return {
    state,
    slope,
    rate,
    paceRate,
    long,
    kg,
    logs,
    proteinLogs,
    proteinG,
    targetG,
    gkg,
    ceiling,
    // §8 step 2: the ladder asks for the 1.6 g/kg floor. The target's extra covers what logs miss,
    // so asking for it in logged grams as well would count that twice.
    proteinFloor: proteinCheck((gkg ?? 0) >= MACROS.proteinGPerKg.base),
    nights,
    sleepMean,
    trained,
    weeks,
    sum,
    sessionShare,
    checklist,
    status,
  };
}

/**
 * §5.7: the weight against the goal's pace, the causes in order (energy, sessions or a short plan,
 * protein, sleep, effort or lifts, steps; act before watch, at most 2), each only once its data
 * passed its gate, and the checklist. Causes are written for a gain goal only; the other findings
 * returned are the "not enough weigh-ins" line, the logs-against-weight check and "all in place".
 * The weight and steps causes need a weight; the protein, training and sleep causes do not.
 */
export function gainOf(
  x: BodyAnalysisInput,
  change: ScanChange | null,
): { gain: GainReading; findings: BodyFinding[] } {
  const { profile: p, today, targets: tg } = x;
  const scans = newestFirst(x.scans);
  const isGain = p.goal === "gain";
  const {
    state,
    slope,
    rate,
    paceRate,
    long,
    kg,
    logs,
    proteinLogs,
    proteinG,
    targetG,
    gkg,
    ceiling,
    nights,
    sleepMean,
    trained,
    weeks,
    sum,
    sessionShare,
    checklist,
    status,
  } = gainBasis(x);

  const weighRef: EvidenceRef[] = slope
    ? [
        {
          kind: "weighIns",
          from: addDays(today, -(ANALYSIS.weighGate.days - 1)),
          to: today,
          n: slope.n,
        },
      ]
    : [];
  const foodRef: EvidenceRef[] = [
    { kind: "food", from: addDays(today, -14), to: addDays(today, -1), days: logs.full },
  ];
  const card = reason("body.gain_cause");
  const finding = (
    id: string,
    tone: Tone,
    head: { title: Text; brief?: Text },
    body: Text,
    evidence: EvidenceRef[],
    extra: Partial<BodyFinding> = {},
  ): BodyFinding => ({
    id,
    area: "gain",
    tone,
    confidence: "medium",
    title: head.title,
    body,
    ...(tone !== "good" && head.brief ? { brief: head.brief } : {}),
    evidence,
    reason: card,
    ...extra,
  });
  const ranked: Array<{ rank: number; f: BodyFinding }> = [];
  const other: BodyFinding[] = [];

  if (isGain && kg !== null) {
    const pace = (paceRate / 100) * kg;
    const s = slope?.kgPerWeek ?? 0;
    const params: Record<string, Text> = {
      abs: num(Math.abs(s), 2),
      dir: s >= 0 ? DIR.up : DIR.down,
      avg: num(logs.avgKcal, 0),
      target: num(logs.targetKcal, 0),
      now: num(tg.targetKcal, 0), // this week's target, after any move the line ends with
      gap: num(logs.targetKcal - logs.avgKcal, 0),
      n: num(logs.state === "insufficient" ? logs.logged : logs.full, 0),
      w: num(Math.round((slope?.days ?? 0) / 7), 0),
      goal: num(pace, 2),
      s: num(s, 2),
      cap: num(Math.max(pace, (ENERGY.gainRateMaxPct / 100) * kg), 2),
    };
    const end = targetMove(tg, today);
    if (state === "losing" || state === "below")
      ranked.push({
        rank: 1,
        f: finding(
          "gain.energy",
          state === "losing" || s <= 0 ? "act" : "watch",
          ENERGY_HEAD[state],
          join(fill(ENERGY_TEXT[state][logs.state], params), end),
          [...weighRef, ...foodRef],
          logs.state === "insufficient" ? { action: { kind: "logFood" } } : {},
        ),
      });
    else if (state === "too_fast")
      ranked.push({
        rank: 1,
        f: finding(
          "gain.energy",
          "watch",
          ENERGY_HEAD.too_fast,
          join(fill(TOO_FAST, params), end),
          weighRef,
        ),
      });
    else if (state === "unknown" && long?.poor) {
      const to = scans[0] as InBodyScan;
      const from = addDays(scanDay(to), -long.days);
      const withYear = from.slice(0, 4) !== today.slice(0, 4);
      const delta = (k: string) => change?.metrics.find((m) => m.key === k)?.delta ?? 0;
      const e = change?.energyKcalPerDay ?? null;
      // Near balance with lean down and fat up: not undereating (§5.6).
      const nearBalance =
        change !== null &&
        change.days === long.days &&
        nearBalanceShift(e, delta("ffm"), delta("fm"));
      // "Held still" only within half the expected gain: −0.9 kg against +3.9 held, −6 kg fell.
      const fell = long.weightKg <= -long.expectedKg / 2;
      ranked.push({
        rank: 1,
        f: finding(
          "gain.energy",
          "act",
          ENERGY_HEAD.long,
          join(
            fill(
              lit(
                `${fell ? "Cân đã giảm" : "Cân gần như đứng yên"} nên không có phần ăn dư để xây cơ: đây là lý do chắc nhất cơ chưa tăng. Từ {from} đến {to} cân {dir} {abs} kg, trong khi tăng {rate}% mỗi tuần thì phải lên khoảng {expected} kg.`,
                `${fell ? "Your weight has dropped" : "Your weight has barely moved"}, so there's no surplus to build muscle with: this is the most likely reason muscle hasn't come. From {from} to {to} your weight went {dir} {abs} kg, while gaining {rate}% a week would have added about {expected} kg.`,
              ),
              {
                from: dateText(from, withYear),
                to: dateText(scanDay(to), withYear),
                dir: long.weightKg >= 0 ? DIR.up : DIR.down,
                abs: num(Math.abs(long.weightKg)),
                rate: num(judgedRate(rate, tg.rateSwitch, from), 2),
                expected: num(long.expectedKg),
              },
            ),
            nearBalance &&
              fill(
                lit(
                  "Năng lượng tính ra gần cân bằng (khoảng {kcal} kcal/ngày), nên phần nạc giảm, mỡ tăng nhẹ không phải do ăn thiếu; có thể do tập chưa đủ nặng hoặc chưa đều, ít đạm, hoặc do hai lần đo khác giờ.",
                  "The energy works out near balance (about {kcal} kcal a day), so the lean loss and small fat gain aren't from eating too little; likely causes are training not hard or regular enough, too little protein, or two scans taken at different times of day.",
                ),
                { kcal: num(e ?? 0, 0) },
              ),
            nearBalance &&
              from < x.training.programStart &&
              lit(
                "Forge chưa có nhật ký ăn, ngủ, tập của giai đoạn này nên chưa nói chắc hơn được.",
                "Forge has no food, sleep or training logs from this period, so it can't say more.",
              ),
            end,
          ),
          scans.filter((sc) => scanDay(sc) === from || sc === to).map(scanRef),
        ),
      });
    } else if (state === "unknown") {
      const inWindow = accepted(onGoal(x.weighIns, tg.goalSwitch)).filter((w) =>
        inDays(w.day, today, 0, ANALYSIS.weighGate.days - 1),
      );
      const firstDay = inWindow[0]?.day;
      if (firstDay)
        other.push(
          finding(
            "gain.weigh",
            "watch",
            { title: lit("Chưa đủ số cân để kết luận", "Not enough weigh-ins to tell yet") },
            fill(
              lit(
                "Chưa đủ số cân để kết luận. {points} lần cân trong {D} ngày; cần ít nhất 16 lần trong 28 ngày.",
                "Not enough weigh-ins to tell yet. {points} weigh-ins in {D} days; at least 16 in 28 days are needed.",
              ),
              {
                points: num(inWindow.length, 0),
                D: num(daysBetween(firstDay, today) + 1, 0),
              },
            ),
            [],
            { confidence: "high", action: { kind: "weighIn" } },
          ),
        );
    }
  }

  if (isGain) {
    if (sessionShare !== null && sessionShare < ANALYSIS.sessionsShare)
      ranked.push({
        rank: 2,
        f: finding(
          "gain.sessions",
          "act",
          CAUSE.sessions,
          fill(CAUSE.sessions.body, {
            done: num(
              sum((w) => w.done),
              0,
            ),
            planned: num(
              sum((w) => w.target),
              0,
            ),
            w: num(weeks.length, 0),
          }),
          weeks.map((w) => ({ kind: "week", weekStart: w.weekStart })),
        ),
      });
    // A major muscle the template gives no set at all is the worst case; no program, no reading.
    // Nor on a 2- or 3-day programme: every major muscle sits under the floor there by design
    // (templates.ts), longer sessions would not change it, and the days are his choice, never a
    // fault to report.
    const planned = x.training.basePlanned;
    const short =
      Object.keys(planned).length === 0 || p.daysPerWeek < ANALYSIS.planLowMinDays
        ? []
        : MAJOR_MUSCLES.filter((m) => (planned[m] ?? 0) < VOLUME_BAND[p.level][0]);
    if (short.length > 0)
      ranked.push({
        rank: 2,
        f: finding(
          "gain.plan_low",
          "watch",
          CAUSE.plan_low,
          fill(CAUSE.plan_low.body, {
            minutes: num(p.minutesPerSession, 0),
            floor: num(VOLUME_BAND[p.level][0], 0),
            muscles: nameList(short),
          }),
          [],
        ),
      });
    if (!ceiling && gkg !== null && proteinG !== null && proteinG < PROTEIN_OK * targetG) {
      // Under the 1.6 g/kg floor is never "nearly there", however close to the 2.0 target's band.
      const aim = tg.macros.proteinG;
      const c = gkg < MACROS.proteinGPerKg.base ? CAUSE.protein : CAUSE.protein_watch;
      ranked.push({
        rank: 3,
        f: finding(
          "gain.protein",
          gkg < ANALYSIS.proteinLowGPerKg ? "act" : "watch",
          c,
          fill(c.body, {
            n: num(proteinLogs.length, 0),
            g: num(proteinG, 0),
            gkg: num(gkg, 2),
            floorGkg: mark(MACROS.proteinGPerKg.base),
            floor: num((MACROS.proteinGPerKg.base / tg.macros.proteinGPerKg) * aim, 0),
            need: num(aim - proteinG, 0),
            aim: num(aim, 0),
            aimGkg: mark(tg.macros.proteinGPerKg),
          }),
          foodRef,
        ),
      });
    }
    if (sleepMean !== null && sleepMean < SLEEP_OK_MINUTES)
      ranked.push({
        rank: 4,
        f: finding(
          "gain.sleep",
          sleepMean < SHORT_SLEEP_MINUTES ? "act" : "watch",
          CAUSE.sleep,
          fill(CAUSE.sleep.body, { h: num(sleepMean / 60), n: num(nights.length, 0) }),
          [{ kind: "sleep", from: addDays(today, -13), to: today, nights: nights.length }],
        ),
      });
    const rir = x.training.rir.filter((r): r is number => r !== null);
    const easy =
      rir.length > 0 ? rir.filter((r) => r >= ANALYSIS.effort.rir).length / rir.length : 0;
    if (trained && easy > ANALYSIS.effort.share)
      ranked.push({
        rank: 5,
        f: finding(
          "gain.effort",
          "watch",
          CAUSE.effort,
          fill(CAUSE.effort.body, { pct: num(100 * easy, 0) }),
          [],
        ),
      });
    const lifting = daysBetween(x.training.programStart, today) >= ANALYSIS.lifts.programDays;
    const flat = x.training.lifts.filter((l) => {
      const c = liftChange(l.points, today, x.training.programStart);
      return c !== null && c < E1RM_GAIN_PCT_4W[p.level][0] / 100;
    });
    if (lifting && flat.length >= ANALYSIS.lifts.min)
      ranked.push({
        rank: 5,
        f: finding(
          "gain.lifts",
          "watch",
          CAUSE.lifts,
          fill(CAUSE.lifts.body, { n: num(flat.length, 0) }),
          flat.map((l) => ({ kind: "lift", exerciseId: l.exerciseId })),
        ),
      });
    const { avg, prevAvg } = x.steps;
    if (kg !== null && state === "below" && avg !== null && prevAvg !== null) {
      const burnt = stepsKcal(avg - prevAvg, kg);
      const surplus = balanceKcal(rate, kg);
      if (burnt >= ANALYSIS.stepsShare * surplus)
        ranked.push({
          rank: 6,
          f: finding(
            "gain.steps",
            "watch",
            CAUSE.steps,
            fill(CAUSE.steps.body, {
              d: num(Math.round((avg - prevAvg) / 100) * 100, 0),
              kcal: num(burnt, 0),
              pct: num((100 * burnt) / surplus, 0),
            }),
            [{ kind: "steps", from: addDays(today, -13), to: today }],
          ),
        });
    }

    // Logs against weight (§5.7): a watch line, never a change to the check-in's own estimate.
    const month = fullFoodDays(x.foodDays, today, ANALYSIS.logCheck.days);
    if (
      slope &&
      state !== "unknown" &&
      logs.state !== "insufficient" &&
      month.length >= ANALYSIS.logCheck.fullDays
    ) {
      const eLogs = mean(month.map((d) => d.kcal as number)) - (ENERGY.rho * slope.kgPerWeek) / 7;
      if (Math.abs(eLogs - tg.maintenanceKcal) > ANALYSIS.logCheck.kcal)
        other.push(
          finding(
            "gain.logs",
            "watch",
            { title: lit("Nhật ký ăn chưa khớp với cân", "Food logs and weight disagree") },
            eLogs < tg.maintenanceKcal
              ? lit(
                  "Nhật ký ăn và cân chưa khớp nhau: có thể còn món chưa ghi.",
                  "Your food logs and your weight don't agree: some food may be missing from the logs.",
                )
              : lit(
                  "Nhật ký ăn và cân chưa khớp nhau: nhật ký ghi nhiều hơn mức cân cho thấy, có thể vài khẩu phần được ghi lớn hơn thực tế.",
                  "Your food logs and your weight don't agree: the logs show more than your weight suggests, so some portions may be logged larger than they were.",
                ),
            [
              ...weighRef,
              {
                kind: "food",
                from: addDays(today, -28),
                to: addDays(today, -1),
                days: month.length,
              },
            ],
          ),
        );
    }
  }

  if (isGain && Object.values(checklist).every((c) => c === "ok"))
    other.push(
      finding(
        "gain.ready",
        "good",
        { title: lit("Đủ điều kiện để tăng cơ", "Everything muscle gain needs is in place") },
        lit(
          "Đủ điều kiện để tăng cơ. Thay đổi trên InBody thường thấy rõ sau 8 đến 12 tuần.",
          "Everything muscle gain needs is in place. InBody changes usually show after 8 to 12 weeks.",
        ),
        weighRef,
      ),
    );

  const causes = ranked
    .sort((a, b) => TONES.indexOf(a.f.tone) - TONES.indexOf(b.f.tone) || a.rank - b.rank)
    .slice(0, 2)
    .map((c) => c.f);
  return {
    gain: {
      status,
      trend: state,
      slope,
      // The long stretch answers only while the weigh-ins cannot (§5.7 "khi unknown").
      longWindow:
        state === "unknown" && long
          ? { days: long.days, weightKg: long.weightKg, expectedKg: long.expectedKg }
          : null,
      causes,
      checklist,
    },
    findings: [...causes, ...other],
  };
}

// analyzeBody -----------------------------------------------------------------------------

const AREAS: FindingArea[] = ["gain", "change", "balance", "potential", "mass", "frame", "missing"];

/**
 * Every body source read together (§5): frame, ceiling, muscle and fat, balance, the change
 * between scans, why muscle is not coming yet, the targets to show and what to measure next.
 * Titles and the headline carry no digits.
 */
export function analyzeBody(x: BodyAnalysisInput): BodyAnalysis {
  const { profile: p, today } = x;
  const scans = newestFirst(x.scans);
  const latest = scans[0] ?? null;
  const male = p.sex === "male";
  const wrist = boneCm(x.girths.wrist);
  const ankle = boneCm(x.girths.ankle);
  const lag = lagSignals({
    today,
    sex: p.sex,
    heightCm: p.heightCm,
    scans,
    girths: x.girths,
    basePlanned: x.training.basePlanned,
  });
  const lean = leanForTape({ today, heightCm: p.heightCm, scans, girths: x.girths });
  const findings: BodyFinding[] = [];
  // A scan past FOCUS.scanMaxAgeDays says what it read then, with its date, and leaves the headline.
  const scanNowOrDated = (fs: BodyFinding[]): BodyFinding[] => {
    if (!latest || daysBetween(scanDay(latest), today) <= FOCUS.scanMaxAgeDays) return fs;
    const day = scanDay(latest);
    const dated = join(
      lit("Đây là số của một phiếu InBody đã cũ.", "These figures come from an old InBody scan."),
      fill(lit("Theo lần đo ngày {date}.", "As of the scan on {date}."), {
        date: dateText(day, day.slice(0, 4) !== today.slice(0, 4)),
      }),
    );
    return fs.map(({ brief: _, ...f }) => ({ ...f, body: join(dated, f.body) }));
  };

  let frame: BodyAnalysis["frame"] = null;
  if (wrist.cm !== null) {
    const f = frameFindings(p.sex, p.heightCm, wrist.cm, lastLog(x.girths.wrist));
    frame = { ...f.frame, ankleCm: ankle.cm };
    findings.push(f.finding);
  }
  if (wrist.off) findings.push(remeasureFinding("wrist", wrist.off));
  if (ankle.off) findings.push(remeasureFinding("ankle", ankle.off));

  let potential: BodyAnalysis["potential"] = [];
  if (male && wrist.cm !== null) {
    const c = { heightCm: p.heightCm, wristCm: wrist.cm, ankleCm: ankle.cm };
    const recent = scans.find((s) => daysBetween(scanDay(s), today) <= FOCUS.scanMaxAgeDays);
    const fatHigh = recent !== undefined && recent.pbf > FOCUS.tapeGatePbf;
    const pot = potentialOf({ ...c, lean, fatHigh, girths: x.girths, today });
    potential = pot.potential;
    findings.push(...pot.findings);
    if (latest) findings.push(...scanNowOrDated(leanCeilingFindings({ ...c, scan: latest })));
    const bones = (["wrist", "ankle"] as const).flatMap((site): EvidenceRef[] => {
      const l = lastLog(x.girths[site]);
      return l ? [{ kind: "girth", site, day: l.day, cm: l.cm }] : [];
    });
    const check = buttCheckFinding({ ...c, evidence: bones });
    if (check) findings.push(check);
  }

  const waist = siteWindow(x.girths.waist ?? [], today)?.now ?? null;
  const massPart = latest ? massOf(latest, p, waist) : null;
  if (massPart)
    findings.push(
      ...massPart.findings.flatMap((f) =>
        // A large waist is today's tape, not the old scan.
        f.id === "mass.visceral" && waist !== null && waist >= ANALYSIS.waistHighCm[p.sex]
          ? [f]
          : scanNowOrDated([f]),
      ),
    );

  const segment = segmentScan(scans, today);
  const bal = balanceOf(segment);
  findings.push(...bal.findings);
  findings.push(
    ...tapeFindings({
      signals: lag.signals,
      pending: lag.pending,
      potential,
      heightCm: p.heightCm,
      wristCm: wrist.cm,
      girths: x.girths,
    }),
  );

  const change = compareScans({ scans, girths: x.girths, lifts: x.training.lifts });
  if (change) findings.push(changeFinding(change, scans, p, today));
  const gainPart = gainOf(x, change);
  findings.push(...gainPart.findings, ...(x.training.follow ?? []));

  // §5.8: what to aim for, read from the check-in and the profile.
  const weighed = accepted(x.weighIns).at(-1)?.kg ?? latest?.weightKg ?? null;
  const rate = appliedRate(p);
  const kgPerWeek = weighed === null ? null : (rate / 100) * weighed;
  const long = scanLongWindow(scans, rate, { today, ...x.targets });
  // §5.8's 15 % is a man's line, and an old scan says nothing about now: else the BMI of §5.8.
  const scanNow =
    male && latest !== null && daysBetween(scanDay(latest), today) <= FOCUS.scanMaxAgeDays
      ? latest
      : null;
  const leanNow =
    scanNow !== null
      ? scanNow.pbf <= FOCUS.tapeGatePbf
      : weighed !== null && weighed / (p.heightCm / 100) ** 2 < ENERGY.leanBmi;
  const rateAction: BodyAction | null =
    p.goal === "gain" &&
    p.ratePctPerWeek <= ANALYSIS.rateActionMaxPct &&
    p.level !== "advanced" &&
    leanNow &&
    // The long stretch speaks only while the weigh-ins cannot (§5.7 longWindow, §5.8).
    ((gainPart.gain.trend === "unknown" && long?.poor === true) ||
      gainPart.gain.trend === "below" ||
      gainPart.gain.trend === "losing")
      ? {
          kind: "setRate",
          ratePctPerWeek: ENERGY.gainRateMaxPct,
          kgPerWeek: round((ENERGY.gainRateMaxPct / 100) * (weighed as number), 2),
        }
      : null;
  const { kidney, base } = MACROS.proteinGPerKg;
  const { proteinG: aimG, proteinGPerKg: aimPerKg } = x.targets.macros;
  const targets: BodyAnalysis["targets"] = {
    kcal: x.targets.targetKcal,
    proteinMinG: aimPerKg === kidney ? null : Math.round((base / aimPerKg) * aimG),
    proteinAimG: aimPerKg === kidney ? null : aimG,
    ratePctPerWeek: rate,
    kgPerWeek: kgPerWeek === null ? null : round(kgPerWeek, 2),
    kgPerMonth: kgPerWeek === null ? null : round((kgPerWeek * 365.25) / 12 / 7, 2),
    sleepMinutes: SLEEP_OK_MINUTES,
    bedHours: ANALYSIS.bedHours,
    sets: VOLUME_BAND[p.level],
    smmPerKgGain: latest
      ? round(
          (ANALYSIS.forbesFatKg / (ANALYSIS.forbesFatKg + fatKgOf(latest))) * ANALYSIS.smmPerFfm,
          2,
        )
      : null,
    rateAction,
  };

  // §5.9, in the order of what each unlocks.
  const missing: BodyAnalysis["missing"] = [];
  const need = (id: string, action: BodyAction, text: Text, unlocks: Text) =>
    missing.push({ id, action, text, unlocks });
  if (wrist.cm === null)
    need(
      "missing.wrist",
      { kind: "measure", sites: ["wrist"] },
      // Ceilings are men only (§5.3).
      male
        ? lit(
            "Đo cổ tay: Forge cần nó để biết khung xương và mức tối đa của từng vòng.",
            "Measure your wrist: Forge needs it for your frame and every site's ceiling.",
          )
        : lit(
            "Đo cổ tay: Forge cần nó để biết khung xương.",
            "Measure your wrist: Forge needs it for your frame.",
          ),
      male
        ? lit("khung xương, mọi mức tối đa", "your frame and every ceiling")
        : lit("khung xương", "your frame"),
    );
  if (male && ankle.cm === null)
    need(
      "missing.ankle",
      { kind: "measure", sites: ["ankle"] },
      lit(
        "Đo cổ chân: Forge cần nó để tính mức tối đa của ngực, đùi, bắp chân và để biết ngực có đang kém không.",
        "Measure your ankle: Forge needs it for the chest, thigh and calf ceilings and to tell whether your chest lags.",
      ),
      lit(
        "ngực, đùi, bắp chân; biết ngực có kém hay không",
        "chest, thigh and calf; whether your chest lags",
      ),
    );
  const fresh = (s: Site) => siteWindow(x.girths[s] ?? [], today) !== null;
  const countable = TAPE_SITES.filter(
    (s) => fresh(s) && (ankle.cm !== null || s === "arm" || s === "neck"),
  );
  const unmeasured = TAPE_SITES.filter((s) => !fresh(s));
  if (male && countable.length < LAG.minSites && unmeasured.length > 0) {
    const names = unmeasured.map((s) => SITE_NAME[s]);
    const list = (lang: "vi" | "en") => {
      const ws = names.map((n) => n[lang]);
      return ws.length > 1
        ? `${ws.slice(0, -1).join(", ")} ${lang === "vi" ? "và" : "and"} ${ws.at(-1)}`
        : (ws[0] as string);
    };
    need(
      "missing.sites",
      { kind: "measure", sites: unmeasured },
      fill(
        lit(
          "Đo {list}: cần ít nhất 3 trong 4 vòng (bắp tay, cổ, ngực, bắp chân) để so các vòng với nhau.",
          "Measure your {list}: comparing sites needs at least 3 of 4 (arm, neck, chest, calf).",
        ),
        { list: { vi: list("vi"), en: list("en") } },
      ),
      lit("so các vòng với nhau", "comparing your sites"),
    );
  }
  if (male && !fresh("thigh"))
    need(
      "missing.thigh",
      { kind: "measure", sites: ["thigh"] },
      lit(
        "Đo đùi để xem đùi so với khung xương.",
        "Measure your thigh to see it against your frame.",
      ),
      lit("xem đùi so với khung xương", "your thigh against your frame"),
    );
  const limbSignal = lag.signals.find((s) => s.source === "inbody");
  if (segment && !morningScan(segment) && limbSignal) {
    const armsLag = limbSignal.muscle === "biceps" || limbSignal.muscle === "triceps";
    need(
      "missing.scan_morning",
      { kind: "rescan", from: today },
      armsLag
        ? lit(
            "Đo lại InBody buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, trên cùng máy: để biết tay có kém chân thật không.",
            "Scan again before 10 in the morning, before eating or training, after the toilet, on the same device: to see whether your arms really lag your legs.",
          )
        : lit(
            "Đo lại InBody buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, trên cùng máy: để biết chân kém tay đến đâu.",
            "Scan again before 10 in the morning, before eating or training, after the toilet, on the same device: to see how far your legs really lag your arms.",
          ),
      lit("xác nhận tay hay chân kém thật", "confirming which limbs really lag"),
    );
  }
  if (!weighGate(onGoal(x.weighIns, x.targets.goalSwitch), today))
    need(
      "missing.weigh",
      { kind: "weighIn" },
      lit(
        "Cân ít nhất 4 buổi sáng mỗi tuần; sau 4 tuần Forge mới nói được cân có tăng đúng nhịp không.",
        "Weigh in at least 4 mornings a week; after 4 weeks Forge can tell whether your weight is on pace.",
      ),
      lit("biết cân có đúng nhịp không", "whether your weight is on pace"),
    );
  if (!foodGate(x.foodDays, today))
    need(
      "missing.food",
      { kind: "logFood" },
      lit(
        "Ghi ăn ít nhất 4 ngày mỗi tuần trong 2 tuần để Forge biết bạn đã ăn đủ chưa.",
        "Log food at least 4 days a week for 2 weeks so Forge can tell whether you're eating enough.",
      ),
      lit("biết có do ăn thiếu hay không", "whether eating too little is the cause"),
    );
  if (!sleepGate(x.sleep, today))
    need(
      "missing.sleep",
      { kind: "logSleep" },
      lit(
        "Ghi giờ ngủ ít nhất 4 đêm mỗi tuần trong 2 tuần.",
        "Log your sleep at least 4 nights a week for 2 weeks.",
      ),
      lit("biết giấc ngủ có đủ không", "whether you sleep enough"),
    );
  const rescan = rescanFrom(scans, today);
  if (rescan && latest)
    need(
      "missing.rescan",
      { kind: "rescan", from: rescan },
      fill(
        join(
          lit(
            "Lần so cơ, mỡ tiếp theo trên InBody: khoảng {date}.",
            "Next InBody muscle and fat comparison: around {date}.",
          ),
          // No standard scan yet (§5.6): say how to take one.
          !morningScan(latest) &&
            (latest.device
              ? lit(
                  "Đo buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, cùng máy {device}.",
                  "Scan in the morning before 10, before eating or training, after the toilet, on the same {device}.",
                )
              : lit(
                  "Đo buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, trên cùng một máy.",
                  "Scan in the morning before 10, before eating or training, after the toilet, on the same device.",
                )),
        ),
        {
          date: dateText(rescan, rescan.slice(0, 4) !== today.slice(0, 4)),
          device: lit(latest.device ?? ""),
        },
      ),
      lit("ngày so cơ, mỡ lần tới", "the day to compare muscle and fat next"),
    );

  findings.sort(
    (a, b) =>
      TONES.indexOf(a.tone) - TONES.indexOf(b.tone) ||
      AREAS.indexOf(a.area) - AREAS.indexOf(b.area),
  );
  const briefs = findings
    .filter((f) => f.tone !== "good")
    .flatMap((f) => (f.brief ? [f.brief] : []))
    .slice(0, 2);
  const headline: Text =
    findings.length === 0
      ? NO_DATA
      : briefs.length > 0
        ? {
            vi: `${cap(briefs.map((b) => b.vi).join("; "))}.`,
            en: `${cap(briefs.map((b) => b.en).join("; "))}.`,
          }
        : findings.some((f) => f.tone !== "good")
          ? TO_WATCH
          : ALL_FINE;

  return {
    asOf: today,
    headline,
    frame,
    potential,
    mass: massPart?.mass ?? null,
    balance: bal.balance,
    signals: lag.signals,
    change,
    gain: gainPart.gain,
    targets,
    findings,
    missing,
  };
}
