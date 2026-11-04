import { z } from "zod";
import type { ScanChange } from "./analysis.ts";
import { FOCUS, MACROS } from "./constants.ts";
import type { Goal, Muscle } from "./domain.ts";
import type { Sex } from "./energy.ts";
import { type FoodDay, INTAKE_MIN_DAYS, PROTEIN_OK } from "./progress.ts";
import { addDays, daysBetween, ddmm, localDate, localMidnight } from "./time.ts";
import { floorTo, formatNumberVi } from "./units.ts";

/**
 * InBody (bioimpedance) scans: the figures printed on an InBody result sheet, read from a photo
 * by the AI and confirmed by the owner, or typed in. Segmental "pct" is the sheet's own %: lean
 * mass against InBody's expected amount for the current weight (INBODY.leanNormal), fat mass against
 * its normal amount. Everything but weight, skeletal muscle mass and percent body fat may be
 * missing (an older scan read from the sheet's history strip has only those three).
 */
export const INBODY_SEGMENTS = ["rightArm", "leftArm", "trunk", "rightLeg", "leftLeg"] as const;
export type InBodySegment = (typeof INBODY_SEGMENTS)[number];

const kg = z.number().min(0).max(400);
const segmentReading = z.object({
  kg: z.number().min(0).max(100),
  pct: z.number().min(0).max(1000),
});
const segments = z.object({
  rightArm: segmentReading,
  leftArm: segmentReading,
  trunk: segmentReading,
  rightLeg: segmentReading,
  leftLeg: segmentReading,
});

/** A scan dated before 2000 is a typo (no InBody sheet is older); the photo reader holds the same. */
export const INBODY_YEAR_MESSAGE = "Ngày đo phải từ năm 2000 trở đi";

export const inbodyDraftSchema = z.object({
  /**
   * When the scan was taken (the sheet's test date and time), ISO 8601. The year as written is
   * the local year: a year like 0026 would also be stored as a date no client can read back.
   */
  measuredAt: z
    .string()
    .datetime({ offset: true })
    .refine((s) => s.slice(0, 4) >= "2000", INBODY_YEAR_MESSAGE),
  /** The device model printed on the sheet ("InBody270"), when known. */
  device: z.string().max(40).nullable(),
  weightKg: z.number().min(20).max(400),
  /** Skeletal muscle mass: never 0 on a sheet. */
  smmKg: kg.positive(),
  /** Percent body fat. */
  pbf: z.number().min(1).max(80),
  bodyFatKg: kg.nullable(),
  totalBodyWaterL: z.number().min(0).max(200).nullable(),
  proteinKg: kg.nullable(),
  mineralKg: kg.nullable(),
  fatFreeKg: kg.nullable(),
  bmrKcal: z.number().int().min(500).max(5000).nullable(),
  visceralLevel: z.number().min(1).max(30).nullable(),
  waistHip: z.number().min(0.5).max(1.5).nullable(),
  /** The InBody score out of 100 (can exceed 100 for very muscular people). */
  score: z.number().min(0).max(150).nullable(),
  /** Skeletal muscle index, kg/m². */
  smi: z.number().positive().max(30).nullable(),
  lean: segments.nullable(),
  fat: segments.nullable(),
});
export type InBodyDraft = z.infer<typeof inbodyDraftSchema>;

/** The sheet's own sums, kg: what a real sheet keeps to, and a misread or typo breaks. */
export const INBODY_SUMS = {
  /** Water + protein + mineral + fat is printed as the weight ("Sum of the above"). */
  sumKg: 1,
  /** Fat kg against weight × fat %, fat-free mass against weight − fat. */
  partKg: 0.3,
} as const;

// The epsilon keeps a gap of exactly the tolerance inside it (0.3 is 0.30000000000000004 apart).
const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance + 1e-9;

/**
 * The fields whose figures contradict each other, by path; empty when the sheet adds up. Muscle
 * is part of the fat-free mass, so it is always under weight × (1 − fat %); the rest are the
 * sheet's own sums, checked when their figures are there. The typed sheet is refused on these
 * (POST /api/inbody) and the photo's are flagged to check (ai/inbody-read.ts): one rule.
 */
export function inbodyConflicts(
  s: Pick<InBodyDraft, "weightKg" | "smmKg" | "pbf"> &
    Partial<
      Pick<InBodyDraft, "bodyFatKg" | "totalBodyWaterL" | "proteinKg" | "mineralKg" | "fatFreeKg">
    >,
): string[] {
  const out = new Set<string>();
  if (s.smmKg >= s.weightKg * (1 - s.pbf / 100)) out.add("smmKg");
  const [fat, water, protein, mineral, fatFree] = [
    s.bodyFatKg,
    s.totalBodyWaterL,
    s.proteinKg,
    s.mineralKg,
    s.fatFreeKg,
  ].map((x) => x ?? null);
  if (
    water !== null &&
    protein !== null &&
    mineral !== null &&
    fat !== null &&
    !near(water + protein + mineral + fat, s.weightKg, INBODY_SUMS.sumKg)
  )
    for (const k of ["totalBodyWaterL", "proteinKg", "mineralKg", "bodyFatKg"]) out.add(k);
  if (fat !== null && !near(fat, (s.weightKg * s.pbf) / 100, INBODY_SUMS.partKg))
    out.add("bodyFatKg").add("pbf");
  if (fatFree !== null && fat !== null && !near(fatFree, s.weightKg - fat, INBODY_SUMS.partKg))
    out.add("fatFreeKg");
  return [...out];
}

/**
 * The latest instant a scan may be dated: the end of today in Vietnam, plus a few hours for a
 * device clock a few minutes fast or on Korean time (+09:00). "Not after today" as the API says.
 */
export function inbodyLatestMs(now: Date): number {
  return localMidnight(addDays(localDate(now), 1)).getTime() + 3 * 3_600_000;
}
export type InBodyScan = InBodyDraft & { id: string };

/** What POST /api/inbody/extract returns: the sheet read into a draft, for the owner to check. */
export interface InBodyExtract {
  draft: InBodyDraft;
  /** Older scans from the sheet's history strip (weight, SMM and PBF only), oldest first. */
  history: Array<Pick<InBodyDraft, "measuredAt" | "weightKg" | "smmKg" | "pbf">>;
  /** Field names the reader could not find or was unsure of, to check first. */
  unsure: string[];
}

/** One line of the InBody reading: a finding in plain words and what to do about it. */
export interface InBodyAdviceLine {
  area: "balance" | "muscle" | "fat" | "visceral" | "trend" | "water" | "target";
  tone: "good" | "watch" | "act";
  titleVi: string;
  titleEn: string;
  bodyVi: string;
  bodyEn: string;
}

/** The reading of the latest scan (and the change since an earlier one) with training focus. */
export interface InBodyAdvice {
  headlineVi: string;
  headlineEn: string;
  lines: InBodyAdviceLine[];
  /**
   * Muscles to give extra weekly sets, most important first; empty when balanced.
   * @deprecated Never enforced: the body analysis's priorities (FocusView) replace it on the
   * InBody page (addendum §17.3 item 6). Being phased out.
   */
  focus: Muscle[];
}

// The reading. Bioimpedance reads the body's water: a meal, a drink, a workout or the time of day
// moves its figures, and its fat % can sit 3–5 points off a lab scan. So a change is read against
// the device's own error (INBODY.mdc), a cause is worded as likely, and nothing is a diagnosis.

/** Who was scanned, from the profile; `age` at the latest scan. */
export interface InBodyContext {
  sex: Sex;
  age: number;
  heightCm: number;
  goal: Goal;
  /** The protein target per kg in force (macroTargets); the advice never quotes another. */
  proteinGPerKg: number;
  /** The meal log between the two compared scans (scanProteinLog); without it, not consulted. */
  proteinLog?: ScanProteinLog;
  /** A kidney limit from the screening: protein has a ceiling, so it is never advised or blamed. */
  noHighProtein?: boolean;
}

/** What the meal log says about protein between two scans. */
export interface ScanProteinLog {
  mark: "ok" | "low" | "unlogged";
  /** Set when the log starts too late to cover the span: the mark is about this day on only. */
  loggedFrom: string | null;
}

export const INBODY = {
  /** Under this many days apart a change is not read at all ("< 6 tuần không kết luận"). */
  concludeDays: 42,
  /** A change between two scans, [MDC95, MDC80] (Boshnjaku 2021; McLester 2020). */
  mdc: { smm: [1.4, 0.9], ffm: [2.0, 1.3], fm: [2.0, 1.3], pbf: [2.8, 1.8] },
  /** Stored energy this close to zero (kcal a day), with lean down and fat up: not undereating. */
  nearBalanceKcal: 100,
  shiftKg: 0.5,
  /** A later scan is "in the evening" in the caveat's words [Claude]. */
  eveningFromHour: 17,
  /** Arms against legs (mean segmental %): from this gap one reads as lagging the other. */
  limbGapPct: FOCUS.limbGapPct,
  /** A part's lean %, normal band when the sheet prints no word (§2.2, from one sample sheet). */
  leanNormal: { arm: [85, 115], other: [90, 110] },
  /**
   * Left against right, d = 100 × |P − T| / max(P, T): balanced below the first, a little uneven
   * up to the second, very uneven above it (Professional's Guide to the InBody Result Sheet).
   */
  limbSides: { arm: [6, 10], leg: [3, 5] },
  /** Low limb muscle (SMI, kg/m², by bioimpedance): AWGS 2019 (Chen 2020, JAMDA 21:300). */
  smiLow: { male: 7, female: 5.7 },
  /** Vietnam Osteoporosis Study, DXA (Do 2025): [fromAge, toAge, P5, P25, P50, P75, P95]. */
  smiPctiles: [5, 25, 50, 75, 95],
  smiVn: {
    male: [
      [18, 29, 6.0, 6.7, 7.3, 7.9, 8.8],
      [30, 39, 6.3, 6.9, 7.4, 8.1, 8.8],
    ],
    female: [
      [18, 29, 4.3, 4.8, 5.1, 5.6, 6.5],
      [30, 39, 4.6, 5.1, 5.4, 5.8, 6.6],
    ],
  },
  /** Shown ± this, "gần đúng": two different machines. */
  smiVnBand: 0.7,
  /** InBody's visceral fat level: 10 and up is high. */
  visceralHigh: 10,
  visceralVeryHigh: 15,
  /** Waist-hip ratio from which the WHO (2008) counts belly fat as high. */
  waistHipHigh: { male: 0.9, female: 0.85 },
  /** Two scans this many hours apart on the clock were not taken under the same conditions. */
  clockHours: 3,
  /** InBody's standard body: BMI 22 with 15 % (men) or 23 % (women) fat. */
  standardBmi: 22,
  standardPbf: { male: 15, female: 23 },
  /** InBody's own normal % body fat, named next to the healthy range by age. */
  devicePbf: { male: [10, 20], female: [18, 28] },
} as const;

type Text = { vi: string; en: string };
type Tone = InBodyAdviceLine["tone"];
type Area = InBodyAdviceLine["area"];
/** A line, and the few words it adds to the headline when it asks for something. */
type Finding = { line: InBodyAdviceLine; brief?: Text };

type PbfBand = { toAge: number; low: number; high: number; obese: number; age: Text };
/**
 * Healthy % body fat by sex and age (Gallagher et al. 2000, AJCN 72:694): healthy from `low`,
 * over from `high`, far over from `obese`. Under-20s read with the 20–39 band.
 */
const PBF_BANDS: Record<Sex, [PbfBand, PbfBand, PbfBand]> = {
  male: [
    { toAge: 39, low: 8, high: 20, obese: 25, age: { vi: "dưới 40 tuổi", en: "under 40" } },
    { toAge: 59, low: 11, high: 22, obese: 28, age: { vi: "40–59 tuổi", en: "aged 40–59" } },
    { toAge: 200, low: 13, high: 25, obese: 30, age: { vi: "từ 60 tuổi", en: "60 and over" } },
  ],
  female: [
    { toAge: 39, low: 21, high: 33, obese: 39, age: { vi: "dưới 40 tuổi", en: "under 40" } },
    { toAge: 59, low: 23, high: 34, obese: 40, age: { vi: "40–59 tuổi", en: "aged 40–59" } },
    { toAge: 200, low: 24, high: 36, obese: 42, age: { vi: "từ 60 tuổi", en: "60 and over" } },
  ],
};
export const pbfBand = ({ sex, age }: Pick<InBodyContext, "sex" | "age">): PbfBand =>
  PBF_BANDS[sex].find((b) => age <= b.toAge) ?? PBF_BANDS[sex][2];

const SEX: Record<Sex, Text> = {
  male: { vi: "nam", en: "men" },
  female: { vi: "nữ", en: "women" },
};

/** Extra weekly sets when the arms lag the legs: big pushes and pulls first, they load the arms. */
const UPPER_FOCUS: Muscle[] = [
  "chest",
  "lats",
  "upper_back",
  "side_delts",
  "triceps",
  "biceps",
  "front_delts",
];
const LOWER_FOCUS: Muscle[] = ["quads", "hamstrings", "glutes", "calves"];

const TONES: Tone[] = ["act", "watch", "good"];
const AREAS: Area[] = ["trend", "balance", "muscle", "fat", "visceral", "water", "target"];
export const ALL_FINE: Text = {
  vi: "Các chỉ số đều ổn: cứ tập và ăn như hiện tại.",
  en: "Everything looks fine: keep training and eating as you are.",
};
// Findings to watch, none with a few words for the headline.
export const TO_WATCH: Text = {
  vi: "Vài chỉ số nên theo dõi thêm.",
  en: "A few readings are worth keeping an eye on.",
};

const finding = (area: Area, tone: Tone, title: Text, body: Text, brief?: Text): Finding => ({
  line: { area, tone, titleVi: title.vi, titleEn: title.en, bodyVi: body.vi, bodyEn: body.en },
  ...(brief && { brief }),
});

// toPrecision first, as in girth.ts: 4.165 must round to 4.2 as by hand. On the size, so −1.45 and
// 1.45 read alike (Math.round alone takes −14.5 to −14). + 0 keeps −0 out.
export const round = (x: number, digits = 1) =>
  Math.sign(x) * (Math.round(Number((Math.abs(x) * 10 ** digits).toPrecision(12))) / 10 ** digits) +
  0;
/** A figure in both languages: "28,5" and "28.5". */
const num = (x: number, digits = 1): Text => {
  const r = round(x, digits);
  return { vi: formatNumberVi(r), en: String(r) };
};
/** Where % body fat sits in its band: healthy from `low` up to under `high`. */
type FatLevel = "low" | "healthy" | "over" | "obese";
const fatLevel = (pbf: number, band: PbfBand): FatLevel =>
  pbf < band.low ? "low" : pbf >= band.obese ? "obese" : pbf >= band.high ? "over" : "healthy";
const fatAbove = (pbf: number, ctx: InBodyContext) => {
  const level = fatLevel(pbf, pbfBand(ctx));
  return level === "over" || level === "obese";
};

/** A cut-off with its one decimal kept: "7,0". */
const mark = (x: number, digits = 1): Text => ({
  vi: x.toFixed(digits).replace(".", ","),
  en: x.toFixed(digits),
});
const cap = (s: string) => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CLOCK = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dayOf = (scan: InBodyDraft) => localDate(new Date(scan.measuredAt));
/** The scan's clock time in Vietnam, "20:19". */
export const clockOf = (scan: InBodyDraft) => CLOCK.format(new Date(scan.measuredAt));
const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
/** Taken before FOCUS.morningBeforeHour, the only part of the standard scan Forge can check. */
export const morningScan = (scan: InBodyDraft) =>
  Number(clockOf(scan).slice(0, 2)) < FOCUS.morningBeforeHour;
/** Two scans at least INBODY.clockHours apart on the clock. */
export function clocksApart(a: InBodyDraft, b: InBodyDraft): boolean {
  if (noClock(a) || noClock(b)) return false;
  const apart = Math.abs(minutesOf(clockOf(a)) - minutesOf(clockOf(b)));
  return Math.min(apart, 24 * 60 - apart) >= INBODY.clockHours * 60;
}
// "[InBody270]", "InBody 270" and "InBody270" are one model.
const model = (d: string | null) => d?.toLowerCase().replace(/[^a-z0-9]/g, "") || null;
/** Both before 10:00 on one model of device, the clocks close: the two can be compared as they are. */
export const standardisedPair = (a: InBodyDraft, b: InBodyDraft) =>
  morningScan(a) &&
  morningScan(b) &&
  model(a.device) !== null &&
  model(a.device) === model(b.device) &&
  !clocksApart(a, b);

/** Mean segmental lean % of the arms and of the legs; gap is legs − arms, free of float noise. */
export function limbGap(lean: NonNullable<InBodyDraft["lean"]>) {
  const arms = (lean.leftArm.pct + lean.rightArm.pct) / 2;
  const legs = (lean.leftLeg.pct + lean.rightLeg.pct) / 2;
  return { arms, legs, gap: round(legs - arms, 2) };
}

/** The caveat on an arm-leg gap from a scan after the standard morning time. */
export function limbLateNote(scan: InBodyDraft, armsLag: boolean): Text {
  const evening = Number(clockOf(scan).slice(0, 2)) >= INBODY.eveningFromHour;
  const vi = evening ? "vào buổi tối" : "muộn hơn giờ đo chuẩn buổi sáng";
  const en = evening ? "in the evening" : "later than the standard morning time";
  return armsLag
    ? {
        vi: `Lần đo ${vi} nên một phần có thể do nước dồn xuống chân. Lần sau đo buổi sáng trước 10 giờ để Forge xác nhận.`,
        en: `The scan was ${en}, so part of it may be body water settling in the legs. Scan before 10 in the morning next time so Forge can confirm.`,
      }
    : {
        vi: `Lần đo ${vi}: nước dồn xuống chân làm chân đọc cao hơn, nên chân có thể còn kém hơn số này. Lần sau đo buổi sáng trước 10 giờ để Forge xác nhận.`,
        en: `The scan was ${en}: body water settling in the legs makes them read higher, so your legs may lag even more than this. Scan before 10 in the morning next time so Forge can confirm.`,
      };
}

export type ChangeLevel = "beyond" | "possible" | "none";
/** A change between two scans against the device's error: past MDC95, past MDC80, or neither. */
export function changeLevel(key: keyof typeof INBODY.mdc, delta: number): ChangeLevel {
  const d = Math.abs(round(delta));
  const [mdc95, mdc80] = INBODY.mdc[key];
  return d > mdc95 ? "beyond" : d > mdc80 ? "possible" : "none";
}

/**
 * One side of a change, read from two figures of it: the first decides the direction once past
 * MDC80, else the second. Beyond means a figure past MDC95 in that direction: one against it
 * backs nothing.
 */
export function partOf(
  metrics: ScanChange["metrics"],
  first: "ffm" | "fm",
  second: "smm" | "pbf",
): { dir: number; beyond: boolean } {
  const pair = metrics.filter((m) => m.key === first || m.key === second);
  const decides =
    pair.find((m) => m.key === first && m.level !== "none") ?? pair.find((m) => m.level !== "none");
  const dir = decides ? Math.sign(decides.delta) : 0;
  return {
    dir,
    beyond: pair.some((m) => m.level === "beyond" && Math.sign(m.delta) === dir),
  };
}

/** Lean down and fat up at near balance is not undereating (§5.6). */
export const nearBalanceShift = (kcalPerDay: number | null, dLean: number, dFat: number) =>
  kcalPerDay !== null &&
  Math.abs(kcalPerDay) < INBODY.nearBalanceKcal &&
  dFat >= INBODY.shiftKg &&
  dLean <= -INBODY.shiftKg;

/** The line for two scans too close to compare, on both screens. */
export function tooSoonText(days: number): { title: Text; body: Text } {
  const [d, min] = [num(days, 0), num(INBODY.concludeDays, 0)];
  return {
    title: {
      vi: "Hai lần đo InBody còn quá gần nhau",
      en: "Your two scans are too close together",
    },
    body: {
      vi: `Hai lần đo còn quá gần nhau, nên Forge chưa so cơ và mỡ. Hai lần đo cách nhau ${d.vi} ngày; Forge chỉ so khi cách nhau từ ${min.vi} ngày trở lên.`,
      en: `Your two scans are too close together, so Forge doesn't compare muscle and fat yet. They're ${d.en} days apart; Forge compares from ${min.en} days apart.`,
    },
  };
}

/** How far apart a pair of limbs reads: by kg, else (no kg on the sheet) by the segmental %. */
export function sideGap(a: { kg: number; pct: number }, b: { kg: number; pct: number }): number {
  const [p, t] = a.kg > 0 && b.kg > 0 ? [a.kg, b.kg] : [a.pct, b.pct];
  const top = Math.max(p, t);
  return top > 0 ? (100 * Math.abs(p - t)) / top : 0;
}

export type Pctile = number | "<5" | ">95";
/** Linear interpolation inside a percentile row; "<5" / ">95" outside it. */
export function pctileOf(x: number, values: readonly number[], at: readonly number[]): Pctile {
  const first = values[0] as number;
  const last = values.at(-1) as number;
  if (x < first) return "<5";
  if (x > last) return ">95";
  for (let i = 1; i < values.length; i++) {
    const [v0, v1] = [values[i - 1] as number, values[i] as number];
    if (x <= v1) {
      const [p0, p1] = [at[i - 1] as number, at[i] as number];
      return round(v1 === v0 ? p1 : p0 + ((x - v0) / (v1 - v0)) * (p1 - p0));
    }
  }
  return ">95";
}
export const rowFor = (rows: readonly (readonly number[])[], age: number) =>
  rows.find((r) => age >= (r[0] as number) && age <= (r[1] as number)) ?? null;

/** "22/04" and "22 Apr", with the year when asked. */
function dateText(day: string, withYear: boolean): Text {
  const year = day.slice(0, 4);
  const en = `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
  return withYear ? { vi: `${ddmm(day)}/${year}`, en: `${en} ${year}` } : { vi: ddmm(day), en };
}

/** Fat mass: printed, else from weight and % (a scan from the history strip has no fat kg). */
export const fatKgOf = (s: InBodyDraft) => s.bodyFatKg ?? (s.weightKg * s.pbf) / 100;
export const leanKgOf = (s: InBodyDraft) => s.fatFreeKg ?? s.weightKg - fatKgOf(s);

/**
 * The sheet's "Weight Control" box: the weight at the standard fat % (15 for men, 23 for women)
 * with lean mass at least the standard for the height (the lean of BMI 22 at that fat %). Lean is
 * never asked to go down: above the standard it is kept, and the target weight rises with it.
 * A negative add means less. For the owner's 172 cm and 56.1 kg: 65.1 kg, +4.8 kg lean and
 * +4.2 kg fat, as the sheet prints.
 */
export function inbodyStandard(
  scan: InBodyDraft,
  heightCm: number,
  sex: Sex,
): { weightKg: number; addLeanKg: number; addFatKg: number } {
  const m = heightCm / 100;
  const share = INBODY.standardPbf[sex] / 100;
  const leanKg = Math.max(INBODY.standardBmi * m * m * (1 - share), leanKgOf(scan));
  const fatKg = (leanKg * share) / (1 - share);
  return {
    weightKg: round(leanKg + fatKg),
    addLeanKg: round(leanKg - leanKgOf(scan)),
    addFatKg: round(fatKg - fatKgOf(scan)),
  };
}

/**
 * Arms against legs, left against right: the segmental lean %. InBody alone never adds sets (§1.2):
 * an arm-leg gap is a flag, and only a "maybe" from a scan after the morning (§5.5), as on the
 * analysis page, whose priorities the card leads to.
 */
function balanceOf(scan: InBodyDraft): { findings: Finding[]; focus: Muscle[] } {
  const lean = scan.lean;
  if (!lean || INBODY_SEGMENTS.some((s) => !(lean[s].pct > 0))) return { findings: [], focus: [] };
  const { arms: armsPct, legs: legsPct, gap } = limbGap(lean);
  const arms = num(armsPct, 0);
  const legs = num(legsPct, 0);
  const morning = morningScan(scan);
  const findings: Finding[] = [];
  let focus: Muscle[] = [];
  const lag = (armsLag: boolean, figures: Text) => {
    const note = morning ? { vi: "", en: "" } : limbLateNote(scan, armsLag);
    const sure = armsLag
      ? { vi: "tay đang kém chân", en: "arms lag the legs" }
      : { vi: "chân đang kém tay", en: "legs lag the arms" };
    findings.push(
      finding(
        "balance",
        "watch",
        morning
          ? {
              vi: cap(sure.vi),
              en: armsLag ? "Your arms lag your legs" : "Your legs lag your arms",
            }
          : {
              vi: `Có thể ${sure.vi}`,
              en: armsLag ? "Your arms may lag your legs" : "Your legs may lag your arms",
            },
        {
          vi: [
            figures.vi,
            note.vi,
            "Một lần đo InBody chưa đủ để thêm hiệp: xem phần ưu tiên ở Phân tích cơ thể.",
          ]
            .filter(Boolean)
            .join(" "),
          en: [
            figures.en,
            note.en,
            "One InBody scan isn't enough to add sets: see the priorities in the body analysis.",
          ]
            .filter(Boolean)
            .join(" "),
        },
        morning ? sure : undefined,
      ),
    );
  };
  if (gap >= INBODY.limbGapPct) {
    focus = UPPER_FOCUS;
    lag(true, {
      vi: `So với mức chuẩn của máy, cơ tay đạt ${arms.vi}% còn chân ${legs.vi}%.`,
      en: `Against the device's normal, arm muscle is at ${arms.en}% and leg muscle at ${legs.en}%.`,
    });
  } else if (-gap >= INBODY.limbGapPct) {
    focus = LOWER_FOCUS;
    lag(false, {
      vi: `So với mức chuẩn của máy, cơ chân đạt ${legs.vi}% còn tay ${arms.vi}%.`,
      en: `Against the device's normal, leg muscle is at ${legs.en}% and arm muscle at ${arms.en}%.`,
    });
  } else {
    findings.push(
      finding(
        "balance",
        "good",
        { vi: "Tay chân cân đối", en: "Arms and legs in balance" },
        {
          vi: `Cơ tay đạt ${arms.vi}%, chân ${legs.vi}% so với mức chuẩn của máy: chênh không đáng kể.`,
          en: `Arm muscle is at ${arms.en}% and leg muscle at ${legs.en}% of the device's normal: no gap worth fixing.`,
        },
      ),
    );
  }

  // A side gap adds no muscles: the weaker side catches up on one-arm and one-leg work.
  const sides = [
    { vi: "tay", en: "arm", cuts: INBODY.limbSides.arm, left: lean.leftArm, right: lean.rightArm },
    { vi: "chân", en: "leg", cuts: INBODY.limbSides.leg, left: lean.leftLeg, right: lean.rightLeg },
  ]
    .map((p) => ({ ...p, d: round(sideGap(p.left, p.right), 2) }))
    .filter((p) => p.d >= p.cuts[0]);
  if (sides.length > 0) {
    const read = (r: { kg: number; pct: number }, byKg: boolean, lang: "vi" | "en") =>
      byKg ? `${num(r.kg, 2)[lang]} kg` : `${num(r.pct)[lang]}%`;
    const byKg = (p: (typeof sides)[number]) => p.left.kg > 0 && p.right.kg > 0;
    const vi = sides.map(
      (p) =>
        `${p.vi} trái ${read(p.left, byKg(p), "vi")}, ${p.vi} phải ${read(p.right, byKg(p), "vi")}, lệch khoảng ${num(p.d, 0).vi}%`,
    );
    const en = sides.map(
      (p) =>
        `left ${p.en} ${read(p.left, byKg(p), "en")}, right ${p.en} ${read(p.right, byKg(p), "en")}, about ${num(p.d, 0).en}% apart`,
    );
    const figures = { vi: cap(vi.join("; ")), en: cap(en.join("; ")) };
    if (sides.some((p) => p.d > p.cuts[1]))
      findings.push(
        finding(
          "balance",
          "watch",
          { vi: "Hai bên trái phải lệch nhiều", en: "Left and right differ a lot" },
          {
            vi: `${figures.vi}. Hai bên lệch nhau khá nhiều: nếu có chấn thương hay chỗ sưng, nên hỏi bác sĩ trước khi đổi bài.`,
            en: `${figures.en}. Your sides differ quite a lot: if there's an injury or swelling, ask a doctor before changing your exercises.`,
          },
          { vi: "hai bên trái phải lệch nhiều", en: "left and right differ a lot" },
        ),
      );
    else {
      const arm = sides[0]?.en === "arm";
      findings.push(
        finding(
          "balance",
          "watch",
          { vi: "Hai bên trái phải hơi lệch", en: "Left and right differ a little" },
          {
            vi: `${figures.vi}. Thêm bài một tay, một chân, không cần thêm hiệp: làm bên yếu trước, rồi làm bên khỏe đúng số lần đó.${arm ? " Tay thuận to hơn một chút là chuyện thường." : ""}`,
            en: `${figures.en}. Add one-arm and one-leg work, with no extra sets: do the weaker side first, then match its reps on the stronger side.${arm ? " A slightly bigger dominant arm is normal." : ""}`,
          },
        ),
      );
    }
  }
  return { findings, focus };
}

/** Limb muscle for the height (SMI): printed, else arm and leg lean kg over height². */
function muscleOf(scan: InBodyDraft, ctx: InBodyContext): Finding | null {
  const m = ctx.heightCm / 100;
  const lean = scan.lean;
  const smi =
    scan.smi ??
    (lean && m > 0
      ? (lean.leftArm.kg + lean.rightArm.kg + lean.leftLeg.kg + lean.rightLeg.kg) / (m * m)
      : null);
  if (smi === null) return null;
  const low = INBODY.smiLow[ctx.sex];
  const s = num(smi);
  const cut = mark(low);
  const who = SEX[ctx.sex];
  const index = {
    vi: `Chỉ số cơ tay chân (SMI) ${s.vi} kg/m²`,
    en: `Limb muscle index (SMI) ${s.en} kg/m²`,
  };
  if (round(smi) < low)
    return finding(
      "muscle",
      "act",
      { vi: "Cơ tay chân còn ít", en: "Low limb muscle" },
      {
        vi: `${index.vi}, dưới mức ${cut.vi} thường dùng để báo cơ thấp ở ${who.vi}. Tập tạ đều, mỗi nhóm cơ 2 buổi một tuần${ctx.noHighProtein ? "" : ", và ăn đủ đạm"} sẽ nâng được chỉ số này.`,
        en: `${index.en}, under the ${cut.en} commonly used to flag low muscle in ${who.en}. Lifting regularly, each muscle twice a week${ctx.noHighProtein ? "" : ", and eating enough protein"} will raise it.`,
      },
      { vi: "cơ tay chân còn ít", en: "limb muscle is low" },
    );
  // Above the floor nothing alarms (§5.4): 18–39 read against Vietnamese peers, others plain.
  const floor = {
    vi: `mức sàn ${cut.vi} dùng cho người lớn tuổi`,
    en: `the ${cut.en} floor used for older adults`,
  };
  const row = rowFor(INBODY.smiVn[ctx.sex], ctx.age);
  if (!row)
    return finding(
      "muscle",
      "good",
      { vi: "Cơ tay chân trên mức sàn", en: "Limb muscle above the floor" },
      { vi: `${index.vi}, trên ${floor.vi}.`, en: `${index.en}, above ${floor.en}.` },
    );
  // ponytail: above the floor is never under these tables' P25, so no "below the middle" here.
  const place = pctileOf(smi, row.slice(2), INBODY.smiPctiles);
  const p50 = num(row[4] as number);
  const peers = {
    vi: `${who.vi} ${row[0]}–${row[1]} tuổi trong một nghiên cứu ở Việt Nam`,
    en: `${who.en} aged ${row[0]}–${row[1]} in a Vietnamese study`,
  };
  const band = num(INBODY.smiVnBand);
  const rough = {
    vi: `Vị trí này chỉ gần đúng, khoảng ± ${band.vi}, vì bảng đó đo bằng máy khác.`,
    en: `This position is only approximate, about ± ${band.en}, as that table used a different machine.`,
  };
  if (place === ">95" || (typeof place === "number" && place > 75))
    return finding(
      "muscle",
      "good",
      { vi: "Cơ tay chân trên trung bình", en: "Above-average limb muscle" },
      {
        vi: `${index.vi}, trên mức giữa (${p50.vi}) của ${peers.vi}. ${rough.vi}`,
        en: `${index.en}, above the middle (${p50.en}) for ${peers.en}. ${rough.en}`,
      },
    );
  return finding(
    "muscle",
    "good",
    { vi: "Cơ tay chân ở mức trung bình", en: "Average limb muscle" },
    {
      vi: `${index.vi}, gần mức giữa (${p50.vi}) của ${peers.vi}, và trên ${floor.vi}. ${rough.vi}`,
      en: `${index.en}, near the middle (${p50.en}) for ${peers.en}, and above ${floor.en}. ${rough.en}`,
    },
  );
}

/** % body fat against the healthy range for sex and age, the device's own band beside it. */
function fatOf(scan: InBodyDraft, ctx: InBodyContext): Finding {
  const band = pbfBand(ctx);
  const level = fatLevel(scan.pbf, band);
  const [dLow, dHigh] = INBODY.devicePbf[ctx.sex];
  // Cut, never rounded up, so 19.96 shows 19,9 % inside "8 đến dưới 20%", like its level.
  const shownPbf = floorTo(scan.pbf, 1);
  const p = { vi: formatNumberVi(shownPbf), en: String(shownPbf) };
  const who = { vi: `${SEX[ctx.sex].vi} ${band.age.vi}`, en: `${SEX[ctx.sex].en} ${band.age.en}` };
  // `high` is the first value over (Gallagher), so the range is said as "up to under" it.
  const range = {
    vi: `${who.vi} (${band.low} đến dưới ${band.high}%; máy InBody dùng ${dLow}–${dHigh}%)`,
    en: `${who.en} (${band.low} to under ${band.high}%; InBody uses ${dLow}–${dHigh}%)`,
  };
  const wobble = {
    vi: "Máy đo kiểu này có thể lệch 3–5 điểm, nên xem số đổi ra sao qua nhiều lần đo.",
    en: "This kind of scale can be off by 3–5 points, so go by how the number moves across scans.",
  };
  if (level === "low")
    return finding(
      "fat",
      "watch",
      { vi: "Mỡ thấp", en: "Low body fat" },
      {
        vi: `Mỡ ${p.vi}%, dưới khoảng khỏe mạnh của ${range.vi}. Nên ăn đủ để mỡ không xuống thêm, nhất là khi đang giảm cân. ${wobble.vi}`,
        en: `Body fat ${p.en}%, under the healthy range for ${range.en}. Eat enough that it doesn't drop further, especially while losing weight. ${wobble.en}`,
      },
      { vi: "mỡ thấp", en: "body fat is low" },
    );
  if (level === "obese")
    return finding(
      "fat",
      "act",
      { vi: "Mỡ cao", en: "High body fat" },
      {
        vi: `Mỡ ${p.vi}%, cao hơn nhiều so với khoảng khỏe mạnh của ${range.vi}. Nên giảm mỡ từ từ, giữ tập tạ để giữ cơ và đi bộ nhiều hơn mỗi ngày. ${wobble.vi}`,
        en: `Body fat ${p.en}%, well above the healthy range for ${range.en}. Lose fat slowly, keep lifting to hold on to muscle and walk more each day. ${wobble.en}`,
      },
      { vi: "mỡ cao", en: "body fat is high" },
    );
  if (level === "over")
    return finding(
      "fat",
      "watch",
      { vi: "Mỡ hơi cao", en: "Body fat a bit high" },
      {
        vi: `Mỡ ${p.vi}%, trên khoảng khỏe mạnh của ${range.vi}. Nên giảm mỡ từ từ và giữ tập tạ để giữ cơ. ${wobble.vi}`,
        en: `Body fat ${p.en}%, above the healthy range for ${range.en}. Lose fat slowly and keep lifting to hold on to muscle. ${wobble.en}`,
      },
      { vi: "mỡ hơi cao", en: "body fat is a bit high" },
    );
  return finding(
    "fat",
    "good",
    { vi: "Mỡ trong khoảng khỏe mạnh", en: "Body fat in the healthy range" },
    {
      vi: `Mỡ ${p.vi}%, trong khoảng khỏe mạnh của ${range.vi}. ${wobble.vi}`,
      en: `Body fat ${p.en}%, within the healthy range for ${range.en}. ${wobble.en}`,
    },
  );
}

/** The visceral fat level, and the waist-hip ratio when it is high. */
function visceralOf(scan: InBodyDraft, ctx: InBodyContext): Finding | null {
  const level = scan.visceralLevel;
  const whrCut = INBODY.waistHipHigh[ctx.sex];
  const whr = scan.waistHip !== null && round(scan.waistHip, 2) >= whrCut ? scan.waistHip : null;
  if (level === null && whr === null) return null;
  const belly =
    whr === null
      ? { vi: "", en: "" }
      : {
          vi: ` Tỉ lệ eo/hông ${num(whr, 2).vi}, từ ${mark(whrCut, 2).vi} trở lên là mỡ bụng nhiều.`,
          en: ` Waist-hip ratio ${num(whr, 2).en}; ${mark(whrCut, 2).en} and up means a lot of belly fat.`,
        };
  const fix = {
    vi: " Ăn vừa đủ, đi bộ nhiều hơn và tập đều sẽ kéo mức này xuống.",
    en: " Eating just enough, walking more and training regularly bring it down.",
  };
  if (level === null)
    return finding(
      "visceral",
      "watch",
      { vi: "Mỡ bụng nhiều", en: "A lot of belly fat" },
      { vi: `${belly.vi.trim()}${fix.vi}`, en: `${belly.en.trim()}${fix.en}` },
      { vi: "mỡ bụng nhiều", en: "a lot of belly fat" },
    );
  const v = num(level);
  if (level >= INBODY.visceralVeryHigh)
    return finding(
      "visceral",
      "act",
      { vi: "Mỡ nội tạng cao", en: "High visceral fat" },
      {
        vi: `Mỡ nội tạng mức ${v.vi}, cao hơn nhiều so với mức 10.${belly.vi}${fix.vi} Nên khám sức khỏe định kỳ.`,
        en: `Visceral fat level ${v.en}, well above 10.${belly.en}${fix.en} Get regular health checks.`,
      },
      { vi: "mỡ nội tạng cao", en: "visceral fat is high" },
    );
  if (level >= INBODY.visceralHigh)
    return finding(
      "visceral",
      "watch",
      { vi: "Mỡ nội tạng hơi cao", en: "Visceral fat a bit high" },
      {
        vi: `Mỡ nội tạng mức ${v.vi}; từ 10 trở lên là cao.${belly.vi}${fix.vi}`,
        en: `Visceral fat level ${v.en}; 10 and up is high.${belly.en}${fix.en}`,
      },
      { vi: "mỡ nội tạng hơi cao", en: "visceral fat is a bit high" },
    );
  const low = {
    vi: `Mỡ nội tạng mức ${v.vi}, dưới mức 10 mà máy coi là cao.`,
    en: `Visceral fat level ${v.en}, under the 10 the device counts as high.`,
  };
  if (whr !== null)
    return finding(
      "visceral",
      "watch",
      { vi: "Mỡ bụng hơi nhiều", en: "A bit of belly fat" },
      { vi: `${low.vi}${belly.vi}${fix.vi}`, en: `${low.en}${belly.en}${fix.en}` },
      { vi: "mỡ bụng hơi nhiều", en: "a bit of belly fat" },
    );
  return finding("visceral", "good", { vi: "Mỡ nội tạng thấp", en: "Low visceral fat" }, low);
}

/** Under 42 days nothing is read, and a scan pairs with the oldest one first: when that can be. */
function tooSoonOf(oldest: InBodyDraft, latest: InBodyDraft, days: number): Finding {
  const { title, body } = tooSoonText(days);
  const next = addDays(dayOf(oldest), INBODY.concludeDays);
  const date = dateText(next, next.slice(0, 4) !== dayOf(latest).slice(0, 4));
  return finding("trend", "good", title, {
    vi: `${body.vi} Lần đo từ ${date.vi} trở đi sẽ so được.`,
    en: `${body.en} A scan from ${date.en} on can be compared.`,
  });
}

/**
 * The change since an older scan, on the verdict of compareScans, so both screens say one thing
 * (§5.6): certain only when it is "confirmed", anything less is a "maybe" with no headline. Fat that rises while it stays in the healthy range is never
 * a finding (owner ruling 2026-11-04), whatever the goal: only fat above the range is.
 */
function trendOf(
  before: InBodyDraft,
  latest: InBodyDraft,
  ctx: InBodyContext,
  change: ScanChange,
): Finding {
  const { goal } = ctx;
  const fatOver = fatAbove(latest.pbf, ctx);
  const fatLow = latest.pbf < pbfBand(ctx).low;
  const [day0, day1] = [dayOf(before), dayOf(latest)];
  const withYear = day0.slice(0, 4) !== day1.slice(0, 4);
  const [t0, t1] = [dateText(day0, withYear), dateText(day1, withYear)];
  const from = { vi: `Từ ${t0.vi} đến ${t1.vi}: `, en: `From ${t0.en} to ${t1.en}: ` };
  const [fat0, fat1] = [fatKgOf(before), fatKgOf(latest)];
  const metric = (key: ScanChange["metrics"][number]["key"]) =>
    change.metrics.find((m) => m.key === key) as ScanChange["metrics"][number];
  const dMuscle = metric("smm").delta;
  const dLean = metric("ffm").delta;
  const dFat = metric("fm").delta;
  const dPbf = metric("pbf").delta;
  const lean = partOf(change.metrics, "ffm", "smm");
  const fatPart = partOf(change.metrics, "fm", "pbf");
  const muscleDown = lean.dir < 0;
  const muscleUp = lean.dir > 0;
  const fatUp = fatPart.dir > 0;
  const fatDown = fatPart.dir < 0;
  const clockOff = clocksApart(before, latest);
  const standard = change.standardised;
  /** Why a change is not certain yet, when `beyond` says whether it passed MDC95. */
  const doubtOf = (beyond: boolean): Text => {
    const why: Text[] = [];
    if (!beyond)
      why.push({
        vi: "thay đổi còn sát sai số của máy",
        en: "the change sits close to the scale's error",
      });
    if (clockOff)
      why.push({ vi: "hai lần đo khác giờ", en: "the scans were at different times of day" });
    else if (!standard)
      why.push({
        vi: "hai lần đo chưa đúng cách đo chuẩn",
        en: "the scans weren't taken the standard way",
      });
    if (beyond && standard)
      why.push({
        vi: "chưa có số đo thước dây hay sức nâng xác nhận cùng chiều",
        en: "no tape or lift change backs it up",
      });
    return {
      vi: ` ${cap(why.map((w) => w.vi).join(" và "))}, nên chưa chắc là thật.`,
      en: ` ${cap(why.map((w) => w.en).join(" and "))}, so it may not be real.`,
    };
  };
  const sure = change.verdict === "confirmed";
  const leanDoubt = sure ? null : doubtOf(lean.beyond);
  // The tape and the lifts back lean: next to certain lean, fat still has to pass its own error.
  const fatDoubt = sure && fatPart.beyond ? null : doubtOf(fatPart.beyond);
  const doubtText = (d: Text | null): Text => d ?? { vi: "", en: "" };
  const fatNote: Text =
    !leanDoubt && fatDoubt && fatPart.dir !== 0
      ? {
          vi: " Riêng phần mỡ còn sát sai số của máy.",
          en: " The fat part alone still sits close to the scale's error.",
        }
      : { vi: "", en: "" };
  const [m0, m1, f0, f1] = [num(before.smmKg), num(latest.smmKg), num(fat0), num(fat1)];
  // Fat-free mass can decide while muscle stands still or moves the other way: name both.
  const leanMoved =
    metric("ffm").level === "none"
      ? { vi: "", en: "" }
      : {
          vi: `, khối nạc ${dLean < 0 ? "giảm" : "tăng"} khoảng ${num(Math.abs(dLean)).vi} kg`,
          en: `, lean mass ${dLean < 0 ? "down" : "up"} about ${num(Math.abs(dLean)).en} kg`,
        };
  const muscle =
    dMuscle === 0
      ? {
          vi: `cơ giữ ở ${m1.vi} kg${leanMoved.vi}`,
          en: `muscle held at ${m1.en} kg${leanMoved.en}`,
        }
      : {
          vi: `cơ từ ${m0.vi} ${dMuscle > 0 ? "lên" : "xuống"} ${m1.vi} kg${leanMoved.vi}`,
          en: `muscle went from ${m0.en} to ${m1.en} kg${leanMoved.en}`,
        };
  // Only the % moved: the kg would say nothing, or the opposite on a falling weight.
  const fat =
    metric("fm").level === "none" && metric("pbf").level !== "none"
      ? {
          vi: `mỡ từ ${num(before.pbf).vi}% ${dPbf >= 0 ? "lên" : "xuống"} ${num(latest.pbf).vi}%`,
          en: `${num(before.pbf).en}% to ${num(latest.pbf).en}%`,
        }
      : {
          vi: `mỡ từ ${f0.vi} ${dFat >= 0 ? "lên" : "xuống"} ${f1.vi} kg`,
          en: `${f0.en} to ${f1.en} kg`,
        };
  const g = num(ctx.proteinGPerKg);
  // A kidney target is a ceiling: no line here asks for more protein.
  const ceiling = ctx.noHighProtein || ctx.proteinGPerKg === MACROS.proteinGPerKg.kidney;
  const protein = ceiling
    ? { vi: "Giữ đủ buổi tập.", en: "Keep all your sessions." }
    : {
        vi: `Nên ăn khoảng ${g.vi} g đạm mỗi kg cân nặng mỗi ngày và giữ đủ buổi tập.`,
        en: `Eat about ${g.en} g of protein per kg of body weight a day and keep all your sessions.`,
      };
  const water = {
    vi: "một phần có thể do lượng nước trong người lúc đo",
    en: "part of it may be the water in your body on the day",
  };
  // Why muscle fell, held against the meal log: protein the log shows was eaten is not blamed, and
  // a stretch with no log is not guessed at. `cause` names protein, `other` what is left without it.
  const whyMuscleFell = (cause: Text, other: Text): Text => {
    if (ctx.noHighProtein)
      return {
        vi: `Có thể do ${other.vi}; ${water.vi}. Đạm của bạn có mức tối đa theo câu trả lời sức khỏe, nên Forge không khuyên ăn thêm đạm. Cứ giữ đủ buổi tập.`,
        en: `It may be ${other.en}; ${water.en}. Your protein has a ceiling from your health answers, so Forge does not advise eating more of it. Keep all your sessions.`,
      };
    if (ceiling)
      return {
        vi: `${likely(leanDoubt).vi} ${other.vi}; ${water.vi}. ${protein.vi}`,
        en: `${likely(leanDoubt).en} ${other.en}; ${water.en}. ${protein.en}`,
      };
    const log = ctx.proteinLog;
    if (log?.mark === "unlogged")
      return {
        vi: `Forge chưa có đủ nhật ký ăn của khoảng này nên chưa rõ vì sao: có thể do ${cause.vi}; ${water.vi}. ${protein.vi}`,
        en: `Forge has too few meal logs for this stretch to say why. It may be ${cause.en}; ${water.en}. ${protein.en}`,
      };
    if (log?.mark !== "ok")
      return {
        vi: `${likely(leanDoubt).vi} ${cause.vi}; ${water.vi}. ${protein.vi}`,
        en: `${likely(leanDoubt).en} ${cause.en}; ${water.en}. ${protein.en}`,
      };
    const since = log.loggedFrom && dateText(log.loggedFrom, withYear);
    return {
      vi: `${
        since
          ? `Nhật ký ăn của Forge bắt đầu từ ${since.vi}, sau lần đo ${t0.vi}, nên đoạn trước đó chưa rõ; từ ${since.vi} bạn ăn đủ đạm.`
          : "Nhật ký ăn cho thấy bạn ăn đủ đạm trong khoảng này."
      } Có thể do ${other.vi}; ${water.vi}. Cứ giữ mức đạm này và giữ đủ buổi tập.`,
      en: `${
        since
          ? `Forge's meal logs start on ${since.en}, after the ${t0.en} scan, so the stretch before it is unknown; since ${since.en} you have eaten enough protein.`
          : "Your meal logs show enough protein over this stretch."
      } It may be ${other.en}; ${water.en}. Keep your protein where it is and keep all your sessions.`,
    };
  };
  const lessMuscle = {
    vi: "cơ giảm so với lần đo trước",
    en: "muscle went down since the last scan",
  };
  const keepGoing = {
    vi: "Cứ giữ cách tập và ăn như hiện tại.",
    en: "Keep training and eating as you are.",
  };
  const eatEnough = {
    vi: "Mỡ đã dưới khoảng khỏe mạnh: nên ăn đủ để mỡ không xuống thêm.",
    en: "Body fat is under the healthy range: eat enough that it doesn't drop further.",
  };
  const eatLess = {
    vi: "Nếu vẫn muốn giảm cân, xem lại lượng ăn và giữ đủ buổi tập.",
    en: "If you still want to lose weight, look again at how much you eat and keep all your sessions.",
  };
  /** The cause of a change, conditional while the change itself is. */
  const likely = (d: Text | null): Text =>
    d
      ? { vi: "Nếu đúng vậy, nhiều khả năng do", en: "If it is, most likely" }
      : { vi: "Nhiều khả năng do", en: "Most likely" };
  const lessMaybe = {
    vi: "Có thể đã giảm một ít cơ, chưa chắc",
    en: "Possibly a little muscle lost, not certain",
  };
  const moreMaybe = {
    vi: "Có thể đã tăng một ít cơ, chưa chắc",
    en: "Possibly a little muscle gained, not certain",
  };
  const fatMaybe = {
    vi: "Có thể mỡ đã tăng, chưa chắc",
    en: "Possibly some fat gained, not certain",
  };
  // Inside the range the sentence says so; under it, that it still is.
  const fatPlace = fatLow
    ? { vi: "Mỡ vẫn dưới khoảng khỏe mạnh.", en: "Body fat is still under the healthy range." }
    : { vi: "Mỡ vẫn trong khoảng khỏe mạnh.", en: "Body fat is still in the healthy range." };

  // Lean down and fat up at near balance is not undereating, even with the fat inside its error.
  const notUnderfed = nearBalanceShift(change.energyKcalPerDay, dLean, dFat);
  // The muscle is the finding; the fat joins it only once it is above the healthy range.
  if (muscleDown && (fatUp || notUnderfed)) {
    const fatJoins = fatOver && fatUp;
    const inRange =
      fatOver || fatLow
        ? { vi: "", en: "" }
        : { vi: " (vẫn trong khoảng khỏe mạnh)", en: " (still in the healthy range)" };
    const kcal = num(change.energyKcalPerDay ?? 0, 0);
    const balance = notUnderfed
      ? {
          vi: ` Năng lượng tính ra gần cân bằng (khoảng ${kcal.vi} kcal/ngày), nên đây không phải do ăn thiếu.`,
          en: ` The stored energy comes out near balance (about ${kcal.en} kcal a day), so this isn't from eating too little.`,
        }
      : { vi: "", en: "" };
    const why = whyMuscleFell(
      {
        vi: "ăn chưa đủ đạm hoặc tập chưa đủ số hiệp",
        en: "too little protein or too few hard sets",
      },
      { vi: "tập chưa đủ số hiệp", en: "too few hard sets" },
    );
    return finding(
      "trend",
      "watch",
      leanDoubt
        ? fatJoins
          ? {
              vi: "Có thể cơ giảm, mỡ tăng, chưa chắc",
              en: "Possibly muscle down and fat up, not certain",
            }
          : lessMaybe
        : fatJoins && !fatDoubt
          ? { vi: "Cơ giảm, mỡ tăng", en: "Muscle down, fat up" }
          : { vi: "Cơ giảm", en: "Muscle down" },
      {
        vi: `${from.vi}${muscle.vi}, ${fat.vi}${inRange.vi}.${doubtText(leanDoubt).vi}${fatNote.vi}${balance.vi} ${why.vi}`,
        en: `${from.en}${muscle.en} and fat from ${fat.en}${inRange.en}.${doubtText(leanDoubt).en}${fatNote.en}${balance.en} ${why.en}`,
      },
      leanDoubt
        ? undefined
        : fatJoins && !fatDoubt
          ? {
              vi: "cơ giảm, mỡ tăng so với lần đo trước",
              en: "muscle went down and fat up since the last scan",
            }
          : lessMuscle,
    );
  }
  if (muscleDown && goal === "lose") {
    // The prescription only where it can help: not over protein the log shows, nor over a ceiling.
    const held = ctx.noHighProtein || ctx.proteinLog?.mark === "ok";
    const loss = {
      vi: "giảm cân, vốn hay kéo theo một ít cơ",
      en: "the weight loss, which often costs some muscle",
    };
    const why = whyMuscleFell(loss, loss);
    return finding(
      "trend",
      "watch",
      leanDoubt
        ? {
            vi: "Có thể cơ giảm theo cân, chưa chắc",
            en: "Possibly muscle down with the weight, not certain",
          }
        : { vi: "Cơ giảm theo cân", en: "Muscle down with the weight" },
      held
        ? {
            vi: `${from.vi}${muscle.vi}.${doubtText(leanDoubt).vi} ${why.vi}`,
            en: `${from.en}${muscle.en}.${doubtText(leanDoubt).en} ${why.en}`,
          }
        : {
            vi: `${from.vi}${muscle.vi}.${doubtText(leanDoubt).vi} Giảm cân hay kéo theo một ít cơ: ${ceiling ? "" : `ăn khoảng ${g.vi} g đạm mỗi kg cân nặng mỗi ngày và `}giữ tập tạ để giữ lại.`,
            en: `${from.en}${muscle.en}.${doubtText(leanDoubt).en} Losing weight often costs some muscle: ${ceiling ? "" : `eat about ${g.en} g of protein per kg of body weight a day and `}keep lifting to hold on to it.`,
          },
      leanDoubt ? undefined : lessMuscle,
    );
  }
  if (muscleDown) {
    const why = whyMuscleFell(
      {
        vi: "ăn chưa đủ, nhất là đạm, hoặc tập ít đi",
        en: "too little food, protein above all, or less training",
      },
      { vi: "ăn chưa đủ calo hoặc tập ít đi", en: "too little food or less training" },
    );
    return finding(
      "trend",
      "watch",
      leanDoubt ? lessMaybe : { vi: "Cơ giảm", en: "Muscle down" },
      {
        vi: `${from.vi}${muscle.vi}.${doubtText(leanDoubt).vi} ${why.vi}`,
        en: `${from.en}${muscle.en}.${doubtText(leanDoubt).en} ${why.en}`,
      },
      leanDoubt ? undefined : lessMuscle,
    );
  }
  // Above its range fat is a finding, however little it rose against the muscle.
  if (muscleUp && fatUp && fatOver) {
    const fast = dFat > 2 * dMuscle;
    const slower =
      goal === "lose"
        ? {
            vi: "Nên xem lại lượng ăn và giữ đủ buổi tập.",
            en: "Look again at how much you eat and keep all your sessions.",
          }
        : {
            vi: "Nên tăng cân chậm lại một chút để phần lên thêm là cơ nhiều hơn.",
            en: "Gain a little more slowly so more of what you add is muscle.",
          };
    return finding(
      "trend",
      "watch",
      leanDoubt
        ? fast
          ? {
              vi: "Có thể mỡ tăng nhanh hơn cơ, chưa chắc",
              en: "Possibly fat rising faster than muscle, not certain",
            }
          : {
              vi: "Có thể cơ và mỡ cùng tăng, chưa chắc",
              en: "Possibly muscle and fat both up, not certain",
            }
        : fatDoubt
          ? { vi: "Cơ tăng", en: "Muscle up" }
          : fast
            ? { vi: "Mỡ tăng nhanh hơn cơ", en: "Fat rising faster than muscle" }
            : { vi: "Cơ và mỡ cùng tăng", en: "Muscle and fat both up" },
      {
        vi: `${from.vi}${muscle.vi} nhưng ${fat.vi}, và mỡ đã trên khoảng khỏe mạnh.${doubtText(leanDoubt).vi}${fatNote.vi} ${slower.vi}`,
        en: `${from.en}${muscle.en} but fat from ${fat.en}, and body fat is now above the healthy range.${doubtText(leanDoubt).en}${fatNote.en} ${slower.en}`,
      },
      !leanDoubt && !fatDoubt && fast
        ? { vi: "mỡ tăng nhanh hơn cơ", en: "fat is rising faster than muscle" }
        : undefined,
    );
  }
  if (muscleUp && fatUp) {
    const close =
      goal === "lose" && !fatLow
        ? eatLess
        : {
            vi: "Tăng cân kèm một ít mỡ là bình thường; cứ giữ như vậy.",
            en: "Some fat comes with gaining weight; keep it up.",
          };
    return finding("trend", "good", leanDoubt ? moreMaybe : { vi: "Cơ tăng", en: "Muscle up" }, {
      vi: `${from.vi}${muscle.vi}, ${fat.vi}.${doubtText(leanDoubt).vi}${fatNote.vi} ${close.vi}`,
      en: `${from.en}${muscle.en} and fat from ${fat.en}.${doubtText(leanDoubt).en}${fatNote.en} ${close.en}`,
    });
  }
  if (muscleUp) {
    // Fat falling under its range is its own finding: no praise beside it.
    const low = fatDown && fatLow;
    const close = low ? eatEnough : keepGoing;
    return finding(
      "trend",
      low ? "watch" : "good",
      leanDoubt
        ? moreMaybe
        : fatDown && !fatDoubt
          ? { vi: "Cơ tăng, mỡ giảm", en: "Muscle up, fat down" }
          : { vi: "Cơ tăng", en: "Muscle up" },
      {
        vi: `${from.vi}${muscle.vi}, ${fatDown ? fat.vi : "mỡ gần như giữ nguyên"}.${doubtText(leanDoubt).vi}${fatNote.vi} ${close.vi}`,
        en: `${from.en}${muscle.en}${fatDown ? ` and fat from ${fat.en}` : " while fat held about steady"}.${doubtText(leanDoubt).en}${fatNote.en} ${close.en}`,
      },
    );
  }
  if (fatUp && !fatOver)
    return finding(
      "trend",
      "good",
      fatDoubt
        ? fatMaybe
        : fatLow
          ? { vi: "Mỡ tăng", en: "Fat up" }
          : { vi: "Mỡ tăng, vẫn trong khoảng khỏe mạnh", en: "Fat up, still in the healthy range" },
      {
        vi: `${from.vi}${fat.vi}, cơ gần như giữ nguyên.${doubtText(fatDoubt).vi} ${fatPlace.vi} ${goal === "lose" && !fatLow ? eatLess.vi : "Để phần tăng thêm thành cơ, giữ đủ buổi tập và tăng tạ dần."}`,
        en: `${from.en}fat went from ${fat.en} while muscle held about steady.${doubtText(fatDoubt).en} ${fatPlace.en} ${goal === "lose" && !fatLow ? eatLess.en : "To turn more of the gain into muscle, keep all your sessions and add weight to the bar over time."}`,
      },
    );
  if (fatUp)
    return finding(
      "trend",
      "watch",
      fatDoubt ? fatMaybe : { vi: "Mỡ tăng", en: "Fat up" },
      {
        vi: `${from.vi}${fat.vi}, cơ gần như giữ nguyên.${doubtText(fatDoubt).vi} Mỡ đã trên khoảng khỏe mạnh: nên xem lại lượng ăn và giữ đủ buổi tập.`,
        en: `${from.en}fat went from ${fat.en} while muscle held about steady.${doubtText(fatDoubt).en} Body fat is above the healthy range: look again at how much you eat and keep all your sessions.`,
      },
      fatDoubt
        ? undefined
        : { vi: "mỡ tăng so với lần đo trước", en: "fat went up since the last scan" },
    );
  if (fatDown) {
    const close = fatLow ? eatEnough : keepGoing;
    return finding(
      "trend",
      fatLow ? "watch" : "good",
      fatDoubt
        ? { vi: "Có thể mỡ đã giảm, chưa chắc", en: "Possibly some fat lost, not certain" }
        : fatLow
          ? { vi: "Mỡ giảm dưới khoảng khỏe mạnh", en: "Fat down, under the healthy range" }
          : { vi: "Mỡ giảm, cơ giữ được", en: "Fat down, muscle kept" },
      {
        vi: `${from.vi}${fat.vi}, cơ gần như giữ nguyên.${doubtText(fatDoubt).vi} ${close.vi}`,
        en: `${from.en}fat went from ${fat.en} while muscle held about steady.${doubtText(fatDoubt).en} ${close.en}`,
      },
    );
  }
  return finding(
    "trend",
    "good",
    { vi: "Chưa thấy thay đổi", en: "No change seen yet" },
    {
      vi: `${from.vi}cơ và mỡ chưa đổi quá sai số của máy.`,
      en: `${from.en}muscle and fat haven't moved past the scale's error.`,
    },
  );
}

/**
 * A row from a history strip whose column had no time: the reader dates it 00:00. ponytail: told
 * by its shape (weight, muscle and fat % only, at exactly 00:00), so a real midnight strip scan
 * loses its clock line too; upgrade path: store "time unknown" on the row.
 */
const STRIP_EXTRAS = [
  "device",
  "bodyFatKg",
  "totalBodyWaterL",
  "proteinKg",
  "mineralKg",
  "fatFreeKg",
  "bmrKcal",
  "visceralLevel",
  "waistHip",
  "score",
  "smi",
  "lean",
  "fat",
] as const satisfies ReadonlyArray<keyof InBodyDraft>;
const noClock = (s: InBodyDraft) =>
  clockOf(s) === "00:00" && STRIP_EXTRAS.every((k) => s[k] === null);

/** The two scans compared were taken at different times of day, or on different devices. */
function conditionsOf(before: InBodyDraft, latest: InBodyDraft): Finding | null {
  const [c0, c1] = [clockOf(before), clockOf(latest)];
  const clockApart = clocksApart(before, latest);
  const devices =
    model(before.device) !== null &&
    model(latest.device) !== null &&
    model(before.device) !== model(latest.device);
  if (!clockApart && !devices) return null;
  const [muscleErr, fatErr] = [num(INBODY.mdc.smm[0]), num(INBODY.mdc.fm[0])];
  return finding(
    "water",
    "watch",
    {
      vi: "Đo cùng giờ, cùng máy để so cho đúng",
      en: "Same time, same device for a fair comparison",
    },
    {
      vi: `${clockApart ? `Hai lần đo lúc ${c0} và ${c1}. ` : ""}${devices ? `Hai lần đo trên hai máy khác nhau (${before.device} và ${latest.device}), nên khó so với nhau. ` : ""}Giữa hai lần đo, máy có thể lệch khoảng ${muscleErr.vi} kg cơ và ${fatErr.vi} kg mỡ; nước, bữa ăn và buổi tập còn làm lệch thêm. Lần sau nên đo buổi sáng, trước khi ăn và tập, sau khi đi vệ sinh, trên cùng máy.`,
      en: `${clockApart ? `The two scans were at ${c0} and ${c1}. ` : ""}${devices ? `They were on different devices (${before.device} and ${latest.device}), so they're hard to compare. ` : ""}Between two scans the device can be off by about ${muscleErr.en} kg of muscle and ${fatErr.en} kg of fat; water, meals and training can add to that. Next time, scan in the morning before eating or training, after using the toilet, on the same device.`,
    },
  );
}

/** InBody's standard weight as context, never as an order; flags a goal that works against it. */
function targetOf(scan: InBodyDraft, ctx: InBodyContext): Finding | null {
  if (!(ctx.heightCm > 0)) return null;
  const std = inbodyStandard(scan, ctx.heightCm, ctx.sex);
  const change = (kg: number, what: Text): Text =>
    kg >= 0.5
      ? {
          vi: `thêm khoảng ${num(kg).vi} kg ${what.vi}`,
          en: `about ${num(kg).en} kg more ${what.en}`,
        }
      : kg <= -0.5
        ? {
            vi: `bớt khoảng ${num(-kg).vi} kg ${what.vi}`,
            en: `about ${num(-kg).en} kg less ${what.en}`,
          }
        : { vi: `giữ nguyên ${what.vi}`, en: `the same ${what.en}` };
  const lean = change(std.addLeanKg, { vi: "nạc (phần không phải mỡ)", en: "lean mass" });
  const fat = change(std.addFatKg, { vi: "mỡ", en: "fat" });
  const pbf = INBODY.standardPbf[ctx.sex];
  const [h, w] = [num(ctx.heightCm), num(std.weightKg)];
  const base = {
    vi: `Theo cách InBody tính (mỡ ${pbf}%, nạc không dưới mức chuẩn của người cao ${h.vi} cm), mốc của bạn là khoảng ${w.vi} kg: ${lean.vi} và ${fat.vi}. Đây là con số chung để hình dung, không phải đích phải đạt.`,
    en: `The way InBody works it out (${pbf}% fat, lean mass no lower than the standard for ${h.en} cm), your mark is about ${w.en} kg: ${lean.en} and ${fat.en}. It's a general yardstick, not a goal you must hit.`,
  };
  const title = { vi: "Mốc cân nặng chuẩn", en: "Standard weight" };
  const over = fatAbove(scan.pbf, ctx);
  if (ctx.goal === "lose" && std.addLeanKg >= 0.5 && !over)
    return finding(
      "target",
      "watch",
      title,
      {
        vi: `${base.vi} Mỡ của bạn không cao mà nạc còn dưới mốc: nên cân nhắc đổi mục tiêu sang tăng cơ thay vì giảm cân.`,
        en: `${base.en} Your body fat isn't high and your lean mass is under the standard: consider switching your goal to building muscle instead of losing weight.`,
      },
      { vi: "mục tiêu giảm cân có thể chưa hợp", en: "a weight-loss goal may not fit" },
    );
  if (ctx.goal === "gain" && over)
    return finding(
      "target",
      "watch",
      title,
      {
        vi: `${base.vi} Mỡ đã trên khoảng khỏe mạnh: nên giảm mỡ trước, hoặc tăng thật chậm.`,
        en: `${base.en} Your body fat is already above the healthy range: lose fat first, or gain very slowly.`,
      },
      { vi: "mục tiêu tăng cân nên đi thật chậm", en: "a weight-gain goal should go very slowly" },
    );
  return finding("target", "good", title, base);
}

/**
 * The meal log of `days` against the span `from` to `to` (both scans' days), by weekCheck's bars:
 * logged on INTAKE_MIN_DAYS of 7, protein at PROTEIN_OK of the target. Under INTAKE_MIN_DAYS logged
 * days, or too thin from its own first day on, it says nothing; one fine from there but starting
 * late speaks only for that stretch.
 */
export function scanProteinLog(days: readonly FoodDay[], from: string, to: string): ScanProteinLog {
  const logged = days.filter((d) => d.proteinG !== null);
  const first = logged.map((d) => d.day).sort()[0];
  const covers = (since: string) => logged.length >= (INTAKE_MIN_DAYS / 7) * daysBetween(since, to);
  // Too few days say nothing, however short the log's own span: one good day clears no month.
  if (first === undefined || logged.length < INTAKE_MIN_DAYS || !covers(first))
    return { mark: "unlogged", loggedFrom: null };
  const sum = (pick: (d: FoodDay) => number) => logged.reduce((a, d) => a + pick(d), 0);
  return {
    mark: sum((d) => d.proteinG ?? 0) < sum((d) => d.targetProteinG) * PROTEIN_OK ? "low" : "ok",
    loggedFrom: covers(from) ? null : first,
  };
}

/**
 * The reading of the newest scan, and of `change`, the analysis's compareScans of these scans (with
 * the tape and the lifts it reads): balance, muscle, fat, visceral fat, the change, the conditions
 * of the two scans and InBody's standard weight, most pressing first. Titles and the headline carry
 * no figures, so they can stay on screen while the numbers are hidden. Null without a scan.
 */
export function evaluateInBody(
  scans: InBodyScan[],
  ctx: InBodyContext,
  change: ScanChange | null,
): InBodyAdvice | null {
  const sorted = [...scans].sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt));
  const latest = sorted[0];
  if (!latest) return null;
  const before = change && sorted.find((s) => s.id === change.from.id);
  const balance = balanceOf(latest);
  const findings = [
    ...(before
      ? change.verdict === "too_soon"
        ? [tooSoonOf(sorted.at(-1) as InBodyScan, latest, change.days)]
        : [trendOf(before, latest, ctx, change), conditionsOf(before, latest)]
      : []),
    ...balance.findings,
    muscleOf(latest, ctx),
    fatOf(latest, ctx),
    visceralOf(latest, ctx),
    targetOf(latest, ctx),
  ]
    .filter((f): f is Finding => f !== null)
    .sort(
      (a, b) =>
        TONES.indexOf(a.line.tone) - TONES.indexOf(b.line.tone) ||
        AREAS.indexOf(a.line.area) - AREAS.indexOf(b.line.area),
    );
  const briefs = findings.flatMap((f) => (f.brief ? [f.brief] : [])).slice(0, 2);
  const headline: Text =
    briefs.length > 0
      ? {
          vi: `${cap(briefs.map((b) => b.vi).join("; "))}.`,
          en: `${cap(briefs.map((b) => b.en).join("; "))}.`,
        }
      : findings.some((f) => f.line.tone !== "good")
        ? TO_WATCH
        : ALL_FINE;
  return {
    headlineVi: headline.vi,
    headlineEn: headline.en,
    lines: findings.map((f) => f.line),
    focus: [...balance.focus],
  };
}
