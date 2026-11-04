import {
  INBODY_SEGMENTS,
  type InBodyDraft,
  type InBodyExtract,
  inbodyDraftSchema,
  localDate,
} from "@forge/engine";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { AiUnavailableError, type ChatMessage } from "./gateway.ts";

// The AI copies the numbers printed on an InBody sheet; this module checks each one against the
// shared schema and the sheet's own sums, works out the date order, and lists what the owner
// should check first. The photo only goes to the AI gateway: never stored, never logged.
export const INBODY_READ = {
  /** The whole read, a repair included: someone is waiting on the photo. */
  budgetMs: 45_000,
  maxRepairs: 1,
  maxTokens: 4096,
  /** Body cap of POST /api/inbody/extract: a ≤ 1600 px JPEG as a data URL stays under 2 MB. */
  maxBodyBytes: 4 * 1024 * 1024,
  /** Water + protein + mineral + fat is printed as the weight ("Sum of the above"), kg. */
  sumKg: 1,
  /** Fat kg against weight × fat %, fat-free mass against weight − fat, kg. */
  partKg: 0.3,
  /**
   * Left and right lean kg per % share one expected amount for the current weight: further apart
   * than this share is a misread.
   */
  sideShare: 0.04,
} as const;

const SYSTEM = [
  "You read one photo of an InBody body composition result sheet (any model: InBody 230, 270, 370, 570, 770, 970 or another, in any language) and copy its printed numbers into JSON for the Forge app.",
  "- Copy only numbers printed on the sheet. Never estimate, compute or guess one: use null for anything not printed or not legible.",
  "- A value is printed with its normal range beside it, like 37.1 (36.6~44.8): copy 37.1, never the range. The bars of Muscle-Fat Analysis and Obesity Analysis repeat the same values.",
  "- isInBodySheet: false when the photo is not an InBody result sheet (another device's printout, a screen, any other picture) or is too blurry to read; then the other fields may be null.",
  '- device: the model printed on the sheet, like "InBody270".',
  '- testDate: the Test Date / Time exactly as printed, like "11.03.2026 20:19". Do not reorder or convert it: English sheets print month.day.year, others year.month.day or day.month.year, and the app works out which.',
  "- weightKg: Weight. smmKg: SMM, Skeletal Muscle Mass. pbf: PBF, Percent Body Fat (%). bodyFatKg: Body Fat Mass. totalBodyWaterL: Total Body Water. proteinKg: Protein. mineralKg: Mineral(s). fatFreeKg: Fat Free Mass. bmrKcal: Basal Metabolic Rate. visceralLevel: Visceral Fat Level (a level like 1 to 20, never a Visceral Fat Area in cm²). waistHip: Waist-Hip Ratio. score: InBody Score, the number before /100. smi: SMI, kg/m².",
  "- lean: Segmental Lean Analysis; fat: Segmental Fat Analysis. For rightArm, leftArm, trunk, rightLeg and leftLeg give kg and pct, the % printed under or beside the kg.",
  "- Sides: the body figure is labelled Left and Right (or 좌/우, Trái/Phải, 左/右). The numbers printed on the side labelled Left are the person's left arm and left leg, even when that side is on the left of the page: never mirror them as if the person faced you. In a table, go by the row names (Right Arm, Left Leg…).",
  '- history: the Body Composition History strip at the bottom, one entry per column with numbers, oldest first: the date as printed under the column (like "04.22.26 16:14"), weightKg, smmKg and pbf. Include the column of this test.',
  '- unsure: names of the fields you could not read with confidence, like "smi", "testDate" or "lean.leftArm".',
  "- Never copy the ID, name or phone number printed on the sheet.",
].join("\n");

const FIELDS = [
  "weightKg",
  "smmKg",
  "pbf",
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
] as const;

const NUMBER = { type: ["number", "null"] };
const SEGMENTS = {
  type: "object",
  properties: Object.fromEntries(
    INBODY_SEGMENTS.map((s) => [
      s,
      {
        type: "object",
        properties: { kg: NUMBER, pct: NUMBER },
        required: ["kg", "pct"],
        additionalProperties: false,
      },
    ]),
  ),
  required: [...INBODY_SEGMENTS],
  additionalProperties: false,
};
const JSON_SCHEMA = {
  type: "object",
  properties: {
    isInBodySheet: { type: "boolean" },
    device: { type: ["string", "null"] },
    testDate: { type: ["string", "null"] },
    ...Object.fromEntries(FIELDS.map((f) => [f, NUMBER])),
    lean: SEGMENTS,
    fat: SEGMENTS,
    history: {
      type: "array",
      items: {
        type: "object",
        properties: { date: { type: "string" }, weightKg: NUMBER, smmKg: NUMBER, pbf: NUMBER },
        required: ["date", "weightKg", "smmKg", "pbf"],
        additionalProperties: false,
      },
    },
    unsure: { type: "array", items: { type: "string" } },
  },
  // Strict mode: every property listed.
  required: ["isInBodySheet", "device", "testDate", ...FIELDS, "lean", "fat", "history", "unsure"],
  additionalProperties: false,
};

// Loose on purpose: the reply is untrusted, and each field is checked on its own below. A number
// sent as a string ("56,1") is read; anything else that is not a number is null.
const reading = z
  .preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : v),
    z.number().nullable(),
  )
  .catch(null);
const segment = z.object({ kg: reading, pct: reading }).catch({ kg: null, pct: null });
const segments = z
  .object({
    rightArm: segment,
    leftArm: segment,
    trunk: segment,
    rightLeg: segment,
    leftLeg: segment,
  })
  .nullable()
  .catch(null);
const replyShape = z.object({
  isInBodySheet: z.boolean().catch(true),
  device: z.string().nullable().catch(null),
  testDate: z.string().nullable().catch(null),
  weightKg: reading,
  smmKg: reading,
  pbf: reading,
  bodyFatKg: reading,
  totalBodyWaterL: reading,
  proteinKg: reading,
  mineralKg: reading,
  fatFreeKg: reading,
  bmrKcal: reading,
  visceralLevel: reading,
  waistHip: reading,
  score: reading,
  smi: reading,
  lean: segments,
  fat: segments,
  history: z
    .array(
      z
        .object({
          date: z.string().nullable().catch(null),
          weightKg: reading,
          smmKg: reading,
          pbf: reading,
        })
        .nullable()
        .catch(null),
    )
    .catch([]),
  unsure: z.array(z.string().catch("")).catch([]),
});
type Reply = z.infer<typeof replyShape>;

/** The `unsure` paths, in the order a check screen lists them. */
const PATHS = [
  "measuredAt",
  "device",
  ...FIELDS,
  ...INBODY_SEGMENTS.map((s) => `lean.${s}`),
  ...INBODY_SEGMENTS.map((s) => `fat.${s}`),
  "history",
];

/** A name without case, spaces or dots: "Lean.Left_Arm" is "leanleftarm". */
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Each `unsure` path by its squashed name; a field also without its unit and by its printed name. */
const NAMED = new Map<string, string>([
  ...PATHS.map((p): [string, string] => [squash(p), p]),
  ...FIELDS.map((f): [string, string] => [squash(f.replace(/(?:Kg|L|Kcal)$/, "")), f]),
  ...Object.entries({
    testdate: "measuredAt",
    skeletalmusclemass: "smmKg",
    percentbodyfat: "pbf",
    bodyfatmass: "bodyFatKg",
    fatfreemass: "fatFreeKg",
    basalmetabolicrate: "bmrKcal",
    visceralfatlevel: "visceralLevel",
    waisthipratio: "waistHip",
    inbodyscore: "score",
  }),
]);

/**
 * The AI's own doubts as `unsure` paths, however it names them: "testDate" is measuredAt, "lean"
 * all of its segments, "lean.leftArm.kg" that segment, "weight" or "Skeletal Muscle Mass" the field.
 * A name that matches nothing is dropped.
 */
function doubted(names: string[]): string[] {
  return names.flatMap((name) => {
    const [head = "", part = ""] = name.split(".").map(squash);
    if (head.startsWith("history")) return ["history"];
    if ((head === "lean" || head === "fat") && part === "")
      return INBODY_SEGMENTS.map((s) => `${head}.${s}`);
    const path = NAMED.get(head + part);
    return path ? [path] : [];
  });
}

type Optional = Exclude<(typeof FIELDS)[number], "weightKg" | "smmKg" | "pbf">;
const shape = inbodyDraftSchema.shape;
const segmentShape = shape.lean.unwrap().shape.rightArm;

/** A field as the shared schema takes it; a value it refuses is null and listed to check. */
function optional<K extends Optional | "device">(
  key: K,
  value: unknown,
  unsure: Set<string>,
): InBodyDraft[K] {
  const parsed = shape[key].safeParse(value);
  if (parsed.success) return parsed.data as InBodyDraft[K];
  unsure.add(key);
  return null as InBodyDraft[K];
}

/** All five segments or none: a segment the schema refuses is listed, and the set dropped. */
function segmentsOf(
  name: "lean" | "fat",
  raw: Reply["lean"],
  unsure: Set<string>,
): InBodyDraft["lean"] {
  if (!raw || INBODY_SEGMENTS.every((s) => raw[s].kg === null && raw[s].pct === null)) return null;
  const out = {} as NonNullable<InBodyDraft["lean"]>;
  let whole = true;
  for (const s of INBODY_SEGMENTS) {
    const parsed = segmentShape.safeParse(raw[s]);
    if (parsed.success) out[s] = parsed.data;
    else {
      whole = false;
      unsure.add(`${name}.${s}`);
    }
  }
  return whole ? out : null;
}

type DateParts = {
  year: number;
  first: number;
  second: number;
  yearFirst: boolean;
  time: { h: number; m: number } | null;
};
type Order = "mdy" | "dmy";
const flip = (order: Order): Order => (order === "mdy" ? "dmy" : "mdy");

/**
 * "11.03.2026 20:19", "04.22.26 16:14", "2026.11.03 20:19", "03/11/2026": the parts, unordered.
 * `yearFirst`: the sheet's test date put the year first, so a 26.04.22 label does too.
 */
function partsOf(text: string | null, yearFirst = false): DateParts | null {
  const m = text?.match(
    /(\d{1,4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{2,4})(?:\D+(\d{1,2})\s*:\s*(\d{2}))?/,
  );
  if (!m) return null;
  const [, a = "", b = "", c = "", h, min] = m;
  const time = h !== undefined && min !== undefined ? { h: Number(h), m: Number(min) } : null;
  // A sheet that prints 2026.11.03 prints its history strip as 26.04.22.
  if (a.length === 4 || (yearFirst && a.length === 2 && c.length === 2)) {
    const year = a.length === 2 ? 2000 + Number(a) : Number(a);
    return { year, first: Number(b), second: Number(c), yearFirst: true, time };
  }
  if (c.length !== 2 && c.length !== 4) return null;
  const year = c.length === 2 ? 2000 + Number(c) : Number(c);
  return { year, first: Number(a), second: Number(b), yearFirst: false, time };
}

/**
 * Month first unless the sheet shows otherwise: a first part above 12 can only be a day, a second
 * part above 12 only a day too (the owner's history label 04.22.26 settles 11.03.2026 as 3 Nov).
 */
function orderOf(all: DateParts[]): { order: Order; sure: boolean } {
  const dayFirst = all.some((p) => !p.yearFirst && p.first > 12);
  const monthFirst = all.some((p) => !p.yearFirst && p.second > 12);
  if (dayFirst !== monthFirst) return { order: dayFirst ? "dmy" : "mdy", sure: true };
  return { order: "mdy", sure: false };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The sheet's local time as ISO 8601 at +07:00, or null when it is not a real date and time. */
function isoOf(p: DateParts, order: Order): string | null {
  const [month, day] = p.yearFirst || order === "mdy" ? [p.first, p.second] : [p.second, p.first];
  const { h, m } = p.time ?? { h: 0, m: 0 };
  const at = new Date(Date.UTC(p.year, month - 1, day));
  const real =
    p.year >= 2000 &&
    p.year <= 2100 &&
    at.getUTCMonth() === month - 1 &&
    at.getUTCDate() === day &&
    h <= 23 &&
    m <= 59;
  return real ? `${p.year}-${pad(month)}-${pad(day)}T${pad(h)}:${pad(m)}:00+07:00` : null;
}

/**
 * The test date as read: its order (the strip's too), whether that order is settled (by the sheet,
 * or by the other reading falling in the future), whether it carries a time, and whether it came
 * from the sheet at all.
 */
type TestDate = { at: string; order: Order; settled: boolean; time: boolean; fromSheet: boolean };

/** The test time: the order the sheet shows, the other one if that is in the future, else now. */
function measuredAtOf(
  main: DateParts | null,
  { order, sure }: { order: Order; sure: boolean },
  now: Date,
  unsure: Set<string>,
): TestDate {
  const latest = now.getTime() + 86_400_000;
  const inPast = (iso: string | null): iso is string => iso !== null && Date.parse(iso) <= latest;
  if (main) {
    const time = main.time !== null;
    const read = isoOf(main, order);
    const other = main.yearFirst ? null : isoOf(main, flip(order));
    if (inPast(read)) {
      // 11.03.2026 alone is 3 Nov or 11 Mar: say so unless the sheet settled it.
      if ((!sure && inPast(other) && other !== read) || !time) unsure.add("measuredAt");
      // A test date that reads as a past day either way settles nothing for the strip.
      const settled = sure || (other !== null && !inPast(other));
      return { at: read, order, settled, time, fromSheet: true };
    }
    if (!sure && inPast(other)) {
      unsure.add("measuredAt");
      return { at: other, order: flip(order), settled: true, time, fromSheet: true };
    }
  }
  unsure.add("measuredAt");
  const at = new Date(Math.floor(now.getTime() / 60_000) * 60_000).toISOString();
  return { at, order, settled: sure, time: false, fromSheet: false };
}

/**
 * Older scans from the history strip, oldest first; this test's own column checks the figures.
 * The owner keeps the older scans unless "history" is doubted, and they are not read again once
 * the test date is fixed: so a column the test date does not pin down is doubted. That is one
 * with no test date from the sheet, no time of its own, a day the other order reads differently,
 * or a time on the test's own day (a misread minute would store this test twice).
 */
function historyOf(
  r: Reply,
  test: TestDate,
  yearFirst: boolean,
  draft: Pick<InBodyDraft, "weightKg" | "smmKg" | "pbf">,
  unsure: Set<string>,
): InBodyExtract["history"] {
  const day = localDate(new Date(test.at));
  const out = new Map<number, InBodyExtract["history"][number]>();
  for (const h of r.history) {
    if (!h) continue;
    const parts = partsOf(h.date, yearFirst);
    const measuredAt = parts ? isoOf(parts, test.order) : null;
    const weightKg = shape.weightKg.safeParse(h.weightKg);
    const smmKg = shape.smmKg.safeParse(h.smmKg);
    const pbf = shape.pbf.safeParse(h.pbf);
    if (!parts || !measuredAt || !weightKg.success || !smmKg.success || !pbf.success) {
      unsure.add("history");
      continue;
    }
    const entry = { measuredAt, weightKg: weightKg.data, smmKg: smmKg.data, pbf: pbf.data };
    const at = Date.parse(measuredAt);
    const sameDay = localDate(new Date(measuredAt)) === day;
    // This test's own column: the same minute when both dates carry a time, else the same day.
    if (parts.time && test.time ? at === Date.parse(test.at) : sameDay) {
      for (const k of ["weightKg", "smmKg", "pbf"] as const)
        if (Math.abs(entry[k] - draft[k]) > 0.05) unsure.add(k);
      continue;
    }
    if (at > Date.parse(test.at)) {
      unsure.add("history");
      continue;
    }
    const other = isoOf(parts, flip(test.order));
    const twoWays = !test.settled && other !== null && other !== measuredAt;
    if (!test.fromSheet || !parts.time || sameDay || twoWays) unsure.add("history");
    out.set(at, entry);
  }
  return [...out.values()].sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt));
}

type Checked =
  | { kind: "ok"; extract: InBodyExtract }
  | { kind: "not_sheet" }
  | { kind: "wrong"; why: "json" | "missing"; detail: string };

const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance + 1e-9;

/** Reads a reply into a draft: broken JSON or missing weight, muscle or fat % is worth a repair. */
function check(reply: string, now: Date): Checked {
  let json: unknown;
  try {
    // Gemini sometimes wraps the object in a code fence despite the instruction.
    json = JSON.parse(reply.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { kind: "wrong", why: "json", detail: "it is not valid JSON" };
  }
  const parsed = replyShape.safeParse(json);
  if (!parsed.success)
    return { kind: "wrong", why: "json", detail: "it is not one JSON object of the schema" };
  const r = parsed.data;
  if (!r.isInBodySheet) return { kind: "not_sheet" };

  const weightKg = shape.weightKg.safeParse(r.weightKg);
  const smmKg = shape.smmKg.safeParse(r.smmKg);
  const pbf = shape.pbf.safeParse(r.pbf);
  if (!weightKg.success || !smmKg.success || !pbf.success) {
    const missing = FIELDS.slice(0, 3).filter((_, i) => ![weightKg, smmKg, pbf][i]?.success);
    return {
      kind: "wrong",
      why: "missing",
      detail: `${missing.join(", ")} must be the measured numbers printed on the sheet`,
    };
  }

  const unsure = new Set(doubted(r.unsure));
  const main = partsOf(r.testDate);
  const yearFirst = main?.yearFirst ?? false;
  const strip = r.history.map((h) => partsOf(h?.date ?? null, yearFirst));
  const order = orderOf([main, ...strip].filter((p): p is DateParts => p !== null));
  const test = measuredAtOf(main, order, now, unsure);
  const draft: InBodyDraft = {
    measuredAt: test.at,
    // "[InBody270]" as printed is the model InBody270.
    device: optional("device", r.device?.replace(/[[\]]/g, "").trim() || null, unsure),
    weightKg: weightKg.data,
    smmKg: smmKg.data,
    pbf: pbf.data,
    bodyFatKg: optional("bodyFatKg", r.bodyFatKg, unsure),
    totalBodyWaterL: optional("totalBodyWaterL", r.totalBodyWaterL, unsure),
    proteinKg: optional("proteinKg", r.proteinKg, unsure),
    mineralKg: optional("mineralKg", r.mineralKg, unsure),
    fatFreeKg: optional("fatFreeKg", r.fatFreeKg, unsure),
    bmrKcal: optional("bmrKcal", r.bmrKcal === null ? null : Math.round(r.bmrKcal), unsure),
    visceralLevel: optional("visceralLevel", r.visceralLevel, unsure),
    waistHip: optional("waistHip", r.waistHip, unsure),
    score: optional("score", r.score, unsure),
    smi: optional("smi", r.smi, unsure),
    lean: segmentsOf("lean", r.lean, unsure),
    fat: segmentsOf("fat", r.fat, unsure),
  };

  // The sheet's own sums.
  const { totalBodyWaterL: water, proteinKg: protein, mineralKg: mineral, bodyFatKg: fat } = draft;
  if (
    water !== null &&
    protein !== null &&
    mineral !== null &&
    fat !== null &&
    !near(water + protein + mineral + fat, draft.weightKg, INBODY_READ.sumKg)
  )
    for (const k of ["totalBodyWaterL", "proteinKg", "mineralKg", "bodyFatKg"]) unsure.add(k);
  if (fat !== null && !near(fat, (draft.weightKg * draft.pbf) / 100, INBODY_READ.partKg))
    unsure.add("bodyFatKg").add("pbf");
  if (draft.fatFreeKg !== null && fat !== null)
    if (!near(draft.fatFreeKg, draft.weightKg - fat, INBODY_READ.partKg)) unsure.add("fatFreeKg");
  // One expected amount for the current weight on both sides: kg per % apart means a misread or
  // swapped number.
  const { lean } = draft;
  const sides = [
    ["leftArm", "rightArm"],
    ["leftLeg", "rightLeg"],
  ] as const;
  for (const [left, right] of sides) {
    const ratio = lean ? lean[left].kg / lean[left].pct / (lean[right].kg / lean[right].pct) : 1;
    if (!(Math.abs(ratio - 1) <= INBODY_READ.sideShare))
      unsure.add(`lean.${left}`).add(`lean.${right}`);
  }

  const history = historyOf(r, test, yearFirst, draft, unsure);
  return {
    kind: "ok",
    extract: { draft, history, unsure: PATHS.filter((p) => unsure.has(p)) },
  };
}

const repair = (detail: string): ChatMessage => ({
  role: "user",
  content: `That answer can't be used: ${detail}. Look at the photo again and reply with one JSON object that follows the schema, copying the printed numbers.`,
});

/** Rejects with AiUnavailableError after `ms`, even if the gateway ignores its own timeout. */
function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AiUnavailableError("inbody read: out of time")), ms);
  });
  // race() attaches a handler to `p`, so its later rejection is never unhandled.
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

export type InBodyRead =
  | { kind: "ok"; extract: InBodyExtract }
  /** Not an InBody sheet, or weight, muscle and fat % not readable even after a repair. */
  | { kind: "invalid" }
  /** The AI is down, out of time, or answered in a broken shape twice. */
  | { kind: "unavailable" };

/**
 * Reads a photo of an InBody sheet (a data URL) into a draft for the owner to check. One repair
 * at most, within INBODY_READ.budgetMs. Neither the photo nor the reply is kept or logged.
 */
export async function readInBody(
  deps: Pick<AppDeps, "ai" | "now">,
  image: string,
  opts: { budgetMs?: number } = {},
): Promise<InBodyRead> {
  const deadline = Date.now() + (opts.budgetMs ?? INBODY_READ.budgetMs);
  let messages: ChatMessage[] = [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: [
        { type: "text", text: "Read this InBody sheet." },
        { type: "image_url", image_url: { url: image } },
      ],
    },
  ];
  let failed: "json" | "missing" = "json";
  for (let round = 0; round <= INBODY_READ.maxRepairs; round++) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    let reply: string;
    try {
      reply = await withDeadline(
        deps.ai.chat("inbody", messages, {
          jsonSchema: JSON_SCHEMA,
          maxTokens: INBODY_READ.maxTokens,
          timeoutMs: left,
        }),
        left,
      );
    } catch (err) {
      // AI resting (Mac asleep, router down, out of time) is expected; anything else is a bug.
      // The error only: the messages hold the photo.
      if (!(err instanceof AiUnavailableError)) console.error("inbody read failed", err);
      return { kind: "unavailable" };
    }
    const checked = check(reply, deps.now());
    if (checked.kind === "ok") return checked;
    if (checked.kind === "not_sheet") return { kind: "invalid" };
    failed = checked.why;
    messages = [...messages, { role: "assistant", content: reply }, repair(checked.detail)];
  }
  return failed === "missing" ? { kind: "invalid" } : { kind: "unavailable" };
}
