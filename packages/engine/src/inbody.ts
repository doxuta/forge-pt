import { z } from "zod";
import { MACROS } from "./constants.ts";
import type { Goal, Muscle } from "./domain.ts";
import type { Sex } from "./energy.ts";
import { type FoodDay, INTAKE_MIN_DAYS, PROTEIN_OK } from "./progress.ts";
import { addDays, daysBetween, ddmm, localDate, localMidnight } from "./time.ts";
import { floorTo, formatNumberVi } from "./units.ts";

/**
 * InBody (bioimpedance) scans: the figures printed on an InBody result sheet, read from a photo
 * by the AI and confirmed by the owner, or typed in. Segmental "pct" is the sheet's own % of the
 * device's ideal: lean mass (90–110 % normal), fat mass against its normal amount. Everything but
 * weight, skeletal muscle mass and percent body fat may be missing (an older scan read from the
 * sheet's history strip has only those three).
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
  /** Muscles to give extra weekly sets, most important first; empty when balanced. */
  focus: Muscle[];
}

// The reading. Bioimpedance reads the body's water: a meal, a drink, a workout or the time of day
// moves its figures, and its fat % can sit 3–5 points off a lab scan. So a change under
// INBODY.noiseKg counts as none, a cause is worded as likely, and nothing is a diagnosis.

/** Who was scanned, from the profile; `age` at the latest scan. */
export interface InBodyContext {
  sex: Sex;
  age: number;
  heightCm: number;
  goal: Goal;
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
  /** A change is read against the newest scan at least this many days older. */
  compareDays: 14,
  /** Day-to-day wobble of one device: a smaller change in kg counts as none. */
  noiseKg: 1,
  /** Arms against legs (mean % of the device's ideal): a wider gap moves the training focus. */
  limbGapPct: 8,
  /** Left against right of one limb pair, % of ideal. */
  sideGapPct: 5,
  /** Low limb muscle (SMI, kg/m², by bioimpedance): AWGS 2019 (Chen 2020, JAMDA 21:300). */
  smiLow: { male: 7, female: 5.7 },
  /** Up to this far above `smiLow` counts as near it. */
  smiNear: 0.5,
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
const pbfBand = ({ sex, age }: InBodyContext): PbfBand =>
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
const ALL_FINE: Text = {
  vi: "Các chỉ số đều ổn: cứ tập và ăn như hiện tại.",
  en: "Everything looks fine: keep training and eating as you are.",
};

const finding = (area: Area, tone: Tone, title: Text, body: Text, brief?: Text): Finding => ({
  line: { area, tone, titleVi: title.vi, titleEn: title.en, bodyVi: body.vi, bodyEn: body.en },
  ...(brief && { brief }),
});

// toPrecision first, as in girth.ts: 4.165 must round to 4.2 as by hand.
const round = (x: number, digits = 1) =>
  Math.round(Number((x * 10 ** digits).toPrecision(12))) / 10 ** digits;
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
const clockOf = (scan: InBodyDraft) => CLOCK.format(new Date(scan.measuredAt));
const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** "22/04" and "22 Apr", with the year when asked. */
function dateText(day: string, withYear: boolean): Text {
  const year = day.slice(0, 4);
  const en = `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
  return withYear ? { vi: `${ddmm(day)}/${year}`, en: `${en} ${year}` } : { vi: ddmm(day), en };
}

/** Fat mass: printed, else from weight and % (a scan from the history strip has no fat kg). */
const fatKgOf = (s: InBodyDraft) => s.bodyFatKg ?? (s.weightKg * s.pbf) / 100;
const leanKgOf = (s: InBodyDraft) => s.fatFreeKg ?? s.weightKg - fatKgOf(s);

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

/** Arms against legs, left against right: the segmental lean %, and where to add sets. */
function balanceOf(scan: InBodyDraft): { findings: Finding[]; focus: Muscle[] } {
  const lean = scan.lean;
  if (!lean || INBODY_SEGMENTS.some((s) => !(lean[s].pct > 0))) return { findings: [], focus: [] };
  const armsPct = (lean.leftArm.pct + lean.rightArm.pct) / 2;
  const legsPct = (lean.leftLeg.pct + lean.rightLeg.pct) / 2;
  const arms = num(armsPct, 0);
  const legs = num(legsPct, 0);
  const gap = round(legsPct - armsPct);
  const findings: Finding[] = [];
  let focus: Muscle[] = [];
  if (gap >= INBODY.limbGapPct) {
    focus = UPPER_FOCUS;
    findings.push(
      finding(
        "balance",
        "act",
        { vi: "Tay đang kém chân", en: "Arms lag the legs" },
        {
          vi: `So với mức chuẩn của máy, cơ tay đạt ${arms.vi}% còn chân ${legs.vi}%. Nên thêm hiệp cho ngực, lưng, vai và tay; chân cứ giữ như hiện tại.`,
          en: `Against the device's normal, arm muscle is at ${arms.en}% and leg muscle at ${legs.en}%. Add sets for chest, back, shoulders and arms; keep the legs as they are.`,
        },
        { vi: "tay đang kém chân", en: "arms lag the legs" },
      ),
    );
  } else if (-gap >= INBODY.limbGapPct) {
    focus = LOWER_FOCUS;
    findings.push(
      finding(
        "balance",
        "act",
        { vi: "Chân đang kém tay", en: "Legs lag the arms" },
        {
          vi: `So với mức chuẩn của máy, cơ chân đạt ${legs.vi}% còn tay ${arms.vi}%. Nên thêm hiệp cho đùi trước, đùi sau, mông và bắp chân.`,
          en: `Against the device's normal, leg muscle is at ${legs.en}% and arm muscle at ${arms.en}%. Add sets for quads, hamstrings, glutes and calves.`,
        },
        { vi: "chân đang kém tay", en: "legs lag the arms" },
      ),
    );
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
    { vi: "tay", en: "arm", left: lean.leftArm.pct, right: lean.rightArm.pct },
    { vi: "chân", en: "leg", left: lean.leftLeg.pct, right: lean.rightLeg.pct },
  ].filter((p) => round(Math.abs(p.left - p.right)) > INBODY.sideGapPct);
  if (sides.length > 0) {
    const vi = sides.map(
      (p) => `${p.vi} trái ${num(p.left).vi}%, ${p.vi} phải ${num(p.right).vi}%`,
    );
    const en = sides.map(
      (p) => `left ${p.en} ${num(p.left).en}%, right ${p.en} ${num(p.right).en}%`,
    );
    const arm = sides[0]?.en === "arm";
    findings.push(
      finding(
        "balance",
        "watch",
        { vi: "Hai bên trái phải lệch nhau", en: "Left and right differ" },
        {
          vi: `${cap(vi.join("; "))}. Nên thêm bài một tay, một chân: làm bên yếu trước, rồi làm bên khỏe đúng số lần đó.${arm ? " Tay thuận to hơn một chút là chuyện thường." : ""}`,
          en: `${cap(en.join("; "))}. Add one-arm and one-leg work: do the weaker side first, then match its reps on the stronger side.${arm ? " A slightly bigger dominant arm is normal." : ""}`,
        },
        { vi: "hai bên trái phải lệch nhau", en: "left and right differ" },
      ),
    );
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
  if (round(smi) < low + INBODY.smiNear)
    return finding(
      "muscle",
      "watch",
      { vi: "Cơ tay chân sát mức thấp", en: "Limb muscle near the low mark" },
      {
        vi: `${index.vi}, chỉ trên mức thấp ${cut.vi} của ${who.vi} một chút. Tăng cơ là việc nên ưu tiên lúc này.`,
        en: `${index.en}, just above the low mark of ${cut.en} for ${who.en}. Building muscle is the thing to put first now.`,
      },
      { vi: "cơ tay chân sát mức thấp", en: "limb muscle is near the low mark" },
    );
  return finding(
    "muscle",
    "good",
    { vi: "Cơ tay chân ổn", en: "Limb muscle is fine" },
    {
      vi: `${index.vi}, trên mức thấp ${cut.vi} của ${who.vi}.`,
      en: `${index.en}, above the low mark of ${cut.en} for ${who.en}.`,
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

/** Muscle and fat now against the earlier scan, changes under the device's wobble counted as none. */
/**
 * The change since an older scan. Fat that rises while it stays in the healthy range is not a
 * finding (owner ruling 2026-11-04): only fat above the range, or against a loss goal, is.
 */
function trendOf(before: InBodyDraft, latest: InBodyDraft, ctx: InBodyContext): Finding {
  const { goal } = ctx;
  const fatOver = fatAbove(latest.pbf, ctx);
  const [day0, day1] = [dayOf(before), dayOf(latest)];
  const withYear = day0.slice(0, 4) !== day1.slice(0, 4);
  const [t0, t1] = [dateText(day0, withYear), dateText(day1, withYear)];
  const from = { vi: `Từ ${t0.vi} đến ${t1.vi}: `, en: `From ${t0.en} to ${t1.en}: ` };
  const [fat0, fat1] = [fatKgOf(before), fatKgOf(latest)];
  const dMuscle = round(latest.smmKg - before.smmKg);
  const dFat = round(fat1 - fat0);
  const muscleDown = dMuscle <= -INBODY.noiseKg;
  const muscleUp = dMuscle >= INBODY.noiseKg;
  const fatUp = dFat >= INBODY.noiseKg;
  const fatDown = dFat <= -INBODY.noiseKg;
  const [m0, m1, f0, f1] = [num(before.smmKg), num(latest.smmKg), num(fat0), num(fat1)];
  const muscle = {
    vi: `cơ từ ${m0.vi} ${muscleUp ? "lên" : "xuống"} ${m1.vi} kg`,
    en: `muscle went from ${m0.en} to ${m1.en} kg`,
  };
  const fat = {
    vi: `mỡ từ ${f0.vi} ${fatUp ? "lên" : "xuống"} ${f1.vi} kg`,
    en: `${f0.en} to ${f1.en} kg`,
  };
  const g = num(goal === "lose" ? MACROS.proteinGPerKg.deficit : MACROS.proteinGPerKg.base);
  const protein = {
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
    const log = ctx.proteinLog;
    if (log?.mark === "unlogged")
      return {
        vi: `Forge chưa có đủ nhật ký ăn của khoảng này nên chưa rõ vì sao: có thể do ${cause.vi}; ${water.vi}. ${protein.vi}`,
        en: `Forge has too few meal logs for this stretch to say why. It may be ${cause.en}; ${water.en}. ${protein.en}`,
      };
    if (log?.mark !== "ok")
      return {
        vi: `Nhiều khả năng do ${cause.vi}; ${water.vi}. ${protein.vi}`,
        en: `Most likely ${cause.en}; ${water.en}. ${protein.en}`,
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

  // The muscle is the finding; the fat joins it only once it is above the healthy range.
  if (muscleDown && fatUp) {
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
      fatOver
        ? { vi: "Cơ giảm, mỡ tăng", en: "Muscle down, fat up" }
        : { vi: "Cơ giảm", en: "Muscle down" },
      {
        vi: `${from.vi}${muscle.vi}, ${fat.vi}${fatOver ? "" : " (vẫn trong khoảng khỏe mạnh)"}. ${why.vi}`,
        en: `${from.en}${muscle.en} and fat from ${fat.en}${fatOver ? "" : " (still in the healthy range)"}. ${why.en}`,
      },
      fatOver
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
      { vi: "Cơ giảm theo cân", en: "Muscle down with the weight" },
      held
        ? { vi: `${from.vi}${muscle.vi}. ${why.vi}`, en: `${from.en}${muscle.en}. ${why.en}` }
        : {
            vi: `${from.vi}${muscle.vi}. Giảm cân hay kéo theo một ít cơ: ăn khoảng ${g.vi} g đạm mỗi kg cân nặng mỗi ngày và giữ tập tạ để giữ lại.`,
            en: `${from.en}${muscle.en}. Losing weight often costs some muscle: eat about ${g.en} g of protein per kg of body weight a day and keep lifting to hold on to it.`,
          },
      lessMuscle,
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
      { vi: "Cơ giảm", en: "Muscle down" },
      { vi: `${from.vi}${muscle.vi}. ${why.vi}`, en: `${from.en}${muscle.en}. ${why.en}` },
      lessMuscle,
    );
  }
  if (muscleUp && fatUp && dFat > 2 * dMuscle && fatOver)
    return finding(
      "trend",
      "watch",
      { vi: "Mỡ tăng nhanh hơn cơ", en: "Fat rising faster than muscle" },
      {
        vi: `${from.vi}${muscle.vi} nhưng ${fat.vi}, và mỡ đã trên khoảng khỏe mạnh. Nên tăng cân chậm lại một chút để phần lên thêm là cơ nhiều hơn.`,
        en: `${from.en}${muscle.en} but fat from ${fat.en}, and body fat is now above the healthy range. Gain a little more slowly so more of what you add is muscle.`,
      },
      { vi: "mỡ tăng nhanh hơn cơ", en: "fat is rising faster than muscle" },
    );
  // Gaining muscle does not excuse fat that rises against a loss goal.
  if (muscleUp && fatUp && goal === "lose")
    return finding(
      "trend",
      "watch",
      { vi: "Cơ tăng, mỡ cũng tăng", en: "Muscle up, fat up too" },
      {
        vi: `${from.vi}${muscle.vi} nhưng ${fat.vi}. Cơ tăng là tốt, nhưng mỡ tăng đi ngược mục tiêu giảm cân: nên xem lại lượng ăn và giữ đủ buổi tập.`,
        en: `${from.en}${muscle.en} but fat from ${fat.en}. More muscle is good, but rising fat runs against your loss goal: look again at how much you eat and keep all your sessions.`,
      },
      { vi: "mỡ tăng so với lần đo trước", en: "fat went up since the last scan" },
    );
  if (muscleUp && fatUp)
    return finding(
      "trend",
      "good",
      { vi: "Cơ tăng", en: "Muscle up" },
      {
        vi: `${from.vi}${muscle.vi}, ${fat.vi}. Tăng cân kèm một ít mỡ là bình thường; cứ giữ như vậy.`,
        en: `${from.en}${muscle.en} and fat from ${fat.en}. Some fat comes with gaining weight; keep it up.`,
      },
    );
  if (muscleUp)
    return finding(
      "trend",
      "good",
      {
        vi: fatDown ? "Cơ tăng, mỡ giảm" : "Cơ tăng",
        en: fatDown ? "Muscle up, fat down" : "Muscle up",
      },
      {
        vi: `${from.vi}${muscle.vi}, ${fatDown ? fat.vi : "mỡ gần như giữ nguyên"}. ${keepGoing.vi}`,
        en: `${from.en}${muscle.en}${fatDown ? ` and fat from ${fat.en}` : " while fat held about steady"}. ${keepGoing.en}`,
      },
    );
  if (fatUp && goal !== "lose" && !fatOver)
    return finding(
      "trend",
      "good",
      { vi: "Mỡ tăng, vẫn trong khoảng khỏe mạnh", en: "Fat up, still in the healthy range" },
      {
        vi: `${from.vi}${fat.vi}, cơ gần như giữ nguyên. Mỡ vẫn trong khoảng khỏe mạnh. Để phần tăng thêm thành cơ, giữ đủ buổi tập và tăng tạ dần.`,
        en: `${from.en}fat went from ${fat.en} while muscle held about steady. Body fat is still in the healthy range. To turn more of the gain into muscle, keep all your sessions and add weight to the bar over time.`,
      },
    );
  if (fatUp)
    return finding(
      "trend",
      "watch",
      { vi: "Mỡ tăng", en: "Fat up" },
      {
        vi: `${from.vi}${fat.vi}, cơ gần như giữ nguyên. Nên xem lại lượng ăn và giữ đủ buổi tập.`,
        en: `${from.en}fat went from ${fat.en} while muscle held about steady. Look again at how much you eat and keep all your sessions.`,
      },
      { vi: "mỡ tăng so với lần đo trước", en: "fat went up since the last scan" },
    );
  if (fatDown)
    return finding(
      "trend",
      "good",
      { vi: "Mỡ giảm, cơ giữ được", en: "Fat down, muscle kept" },
      {
        vi: `${from.vi}${fat.vi}, cơ gần như giữ nguyên. ${keepGoing.vi}`,
        en: `${from.en}fat went from ${fat.en} while muscle held about steady. ${keepGoing.en}`,
      },
    );
  const noise = num(INBODY.noiseKg);
  return finding(
    "trend",
    "good",
    { vi: "Gần như không đổi", en: "About the same" },
    {
      vi: `${from.vi}cơ và mỡ đều đổi dưới ${noise.vi} kg, trong mức lệch thường gặp của máy.`,
      en: `${from.en}muscle and fat both moved less than ${noise.en} kg, within the scale's usual wobble.`,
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
  const apart = Math.abs(minutesOf(c0) - minutesOf(c1));
  const clockApart =
    !noClock(before) &&
    !noClock(latest) &&
    Math.min(apart, 24 * 60 - apart) >= INBODY.clockHours * 60;
  // "[InBody270]", "InBody 270" and "InBody270" are one model.
  const model = (d: string | null) => d?.toLowerCase().replace(/[^a-z0-9]/g, "") || null;
  const devices =
    model(before.device) !== null &&
    model(latest.device) !== null &&
    model(before.device) !== model(latest.device);
  if (!clockApart && !devices) return null;
  const noise = num(INBODY.noiseKg);
  return finding(
    "water",
    "watch",
    {
      vi: "Đo cùng giờ, cùng máy để so cho đúng",
      en: "Same time, same device for a fair comparison",
    },
    {
      vi: `${clockApart ? `Hai lần đo lúc ${c0} và ${c1}. ` : ""}${devices ? `Hai lần đo trên hai máy khác nhau (${before.device} và ${latest.device}), nên khó so với nhau. ` : ""}Nước, bữa ăn và buổi tập làm số cơ và mỡ lệch đi được khoảng ${noise.vi} kg. Lần sau nên đo buổi sáng, trước khi ăn và tập, sau khi đi vệ sinh, trên cùng máy.`,
      en: `${clockApart ? `The two scans were at ${c0} and ${c1}. ` : ""}${devices ? `They were on different devices (${before.device} and ${latest.device}), so they're hard to compare. ` : ""}Water, meals and training can shift muscle and fat by about ${noise.en} kg. Next time, scan in the morning before eating or training, after using the toilet, on the same device.`,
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

/** The newest scan and the one its change is read against: the latest INBODY.compareDays older. */
export function comparedScans<S extends InBodyDraft>(scans: readonly S[]) {
  const sorted = [...scans].sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt));
  const latest = sorted[0];
  const day = latest && dayOf(latest);
  const before = sorted.find((s) => day && daysBetween(dayOf(s), day) >= INBODY.compareDays);
  return { latest, before };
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
 * The reading of the newest scan, and of the change since the latest scan at least
 * INBODY.compareDays older: balance, muscle, fat, visceral fat, the change, the conditions of
 * the two scans and InBody's standard weight, most pressing first. Titles and the headline carry
 * no figures, so they can stay on screen while the numbers are hidden. Null without a scan.
 */
export function evaluateInBody(scans: InBodyScan[], ctx: InBodyContext): InBodyAdvice | null {
  const { latest, before } = comparedScans(scans);
  if (!latest) return null;
  const balance = balanceOf(latest);
  const findings = [
    ...(before ? [trendOf(before, latest, ctx), conditionsOf(before, latest)] : []),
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
    briefs.length === 0
      ? ALL_FINE
      : {
          vi: `${cap(briefs.map((b) => b.vi).join("; "))}.`,
          en: `${cap(briefs.map((b) => b.en).join("; "))}.`,
        };
  return {
    headlineVi: headline.vi,
    headlineEn: headline.en,
    lines: findings.map((f) => f.line),
    focus: [...balance.focus],
  };
}
