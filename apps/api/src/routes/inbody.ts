import { type Db, foodLogItems, inbodyScans, profiles, screenings, weighIns } from "@forge/db";
import {
  ANALYSIS,
  addDays,
  compareScans,
  daysBetween,
  evaluateInBody,
  type InBodyAdvice,
  type InBodyScan,
  inbodyConflicts,
  inbodyDraftSchema,
  inbodyLatestMs,
  localDate,
  nutritionLimits,
  type ScanProteinLog,
  scanProteinLog,
  WEIGHT,
} from "@forge/engine";
import { and, desc, eq, gte, isNull, lte, min, sql } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { INBODY_READ, readInBody } from "../ai/inbody-read.ts";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { loadTargets } from "../nutrition/targets.ts";
import { seriesOf } from "./body.ts";
import { recordWeighIn } from "./nutrition.ts";
import { foodDaysFor, liftsFor } from "./progress.ts";

// InBody scans: a photo of the sheet read by AI into a draft (never stored), the draft saved once
// the owner has checked it, the older scans of the sheet's history strip, and the reading.
// These routes sit before app.ts's 64 KB cap, so each one that takes a body sets its own.

/** GET /api/inbody. */
export type InBodyView = { scans: InBodyScan[]; advice: InBodyAdvice | null };

export const INBODY_MESSAGES = {
  image: "Chọn ảnh phiếu InBody dạng JPEG, PNG hoặc WebP",
  unreadable:
    "Không đọc được phiếu InBody trong ảnh này. Chụp lại cả tờ phiếu cho rõ, hoặc nhập tay.",
  aiDown: "AI chưa đọc được ảnh lúc này. Thử lại sau, hoặc nhập tay.",
  aiOff: "AI đang tắt cho tài khoản này.",
  duplicate: "Lần đo này đã có trong Forge",
  future: "Ngày đo không được sau hôm nay",
  mismatch: "Các số của lần đo không khớp nhau, kiểm tra lại",
  notFound: "Không tìm thấy",
} as const;

/** A photo as the client sends it: a downscaled JPEG (or PNG, WebP) data URL. */
const extractBody = z.object({
  image: z
    .string({ error: INBODY_MESSAGES.image })
    .max(INBODY_READ.maxBodyBytes, INBODY_MESSAGES.image)
    .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, INBODY_MESSAGES.image),
});
const historyBody = z.object({
  entries: z
    .array(inbodyDraftSchema.pick({ measuredAt: true, weightKg: true, smmKg: true, pbf: true }))
    .min(1)
    .max(20),
});

const capped = (maxSize: number) =>
  bodyLimit({ maxSize, onError: (c) => c.json({ error: "payload_too_large" }, 413) });
/** The cap app.ts puts on every other route. */
const JSON_CAP = 64 * 1024;

const scan = {
  id: inbodyScans.id,
  measuredAt: inbodyScans.measuredAt,
  device: inbodyScans.device,
  weightKg: inbodyScans.weightKg,
  smmKg: inbodyScans.smmKg,
  pbf: inbodyScans.pbf,
  bodyFatKg: inbodyScans.bodyFatKg,
  totalBodyWaterL: inbodyScans.totalBodyWaterL,
  proteinKg: inbodyScans.proteinKg,
  mineralKg: inbodyScans.mineralKg,
  fatFreeKg: inbodyScans.fatFreeKg,
  bmrKcal: inbodyScans.bmrKcal,
  visceralLevel: inbodyScans.visceralLevel,
  waistHip: inbodyScans.waistHip,
  score: inbodyScans.score,
  smi: inbodyScans.smi,
  lean: inbodyScans.lean,
  fat: inbodyScans.fat,
};
/** A row saved from a sheet's history strip: weight, muscle and fat % and nothing else. */
const REQUIRED = new Set(["id", "measuredAt", "weightKg", "smmKg", "pbf"]);
const stripOnly = sql.join(
  Object.entries(scan)
    .filter(([key]) => !REQUIRED.has(key))
    .map(([, column]) => sql`${column} is null`),
  sql` and `,
);
type Row = Omit<InBodyScan, "measuredAt"> & { measuredAt: Date };
const asScan = ({ measuredAt, ...row }: Row): InBodyScan => ({
  ...row,
  measuredAt: measuredAt.toISOString(),
});

/** Every scan of the user, newest first. */
export async function scansOf(db: Db, userId: string): Promise<InBodyScan[]> {
  const rows = await db
    .select(scan)
    .from(inbodyScans)
    .where(eq(inbodyScans.userId, userId))
    .orderBy(desc(inbodyScans.measuredAt));
  return rows.map(asScan);
}

/** What the meal log says about protein between two scans' days. */
async function proteinLogOf(
  db: Db,
  userId: string,
  at: Date,
  from: string,
  to: string,
): Promise<ScanProteinLog> {
  // From the first logged day on: a scan dated years back costs no more than the log is long.
  const [first] = await db
    .select({ day: min(foodLogItems.day) })
    .from(foodLogItems)
    .where(
      and(
        eq(foodLogItems.userId, userId),
        isNull(foodLogItems.deletedAt),
        gte(foodLogItems.day, from),
        lte(foodLogItems.day, to),
      ),
    );
  if (!first?.day) return { mark: "unlogged", loggedFrom: null };
  const start = first.day;
  const targets = await loadTargets(db, userId, at);
  const foodDays = await foodDaysFor(
    db,
    userId,
    at,
    {
      day: targets.day,
      kcal: targets.targetKcal + targets.sportKcal,
      proteinG: targets.macros.proteinG,
    },
    Array.from({ length: daysBetween(start, to) + 1 }, (_, i) => addDays(start, i)),
  );
  return scanProteinLog(foodDays, from, to);
}

/** The reading for the profile's sex, height and goal, the age at the newest scan; null without. */
async function adviceOf(
  db: Db,
  userId: string,
  scans: InBodyScan[],
  now: Date,
): Promise<InBodyAdvice | null> {
  const newest = scans[0];
  if (!newest) return null;
  const [profile] = await db
    .select({
      sex: profiles.sex,
      birthYear: profiles.birthYear,
      heightCm: profiles.heightCm,
      goal: profiles.goal,
    })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  if (!profile) return null;
  const [screening] = await db
    .select({ limits: screenings.limits, answers: screenings.answers })
    .from(screenings)
    .where(eq(screenings.userId, userId))
    .orderBy(desc(screenings.createdAt))
    .limit(1);
  const newestDay = localDate(new Date(newest.measuredAt));
  const age = Number(newestDay.slice(0, 4)) - profile.birthYear;
  const { macros } = await loadTargets(db, userId, now);
  // The tape and the lifts near the scans, read as the analysis reads them: both say one verdict.
  const oldest = scans.at(-1) as InBodyScan;
  const [girths, lifts] =
    scans.length < 2
      ? [{}, []]
      : await Promise.all([
          seriesOf(db, userId),
          liftsFor(
            db,
            userId,
            now,
            addDays(localDate(new Date(oldest.measuredAt)), -ANALYSIS.nearDays),
          ),
        ]);
  const change = compareScans({ scans, girths, lifts });
  // The meal log between the two scans the verdict compares; a pair too close is not read at all.
  const before = change?.verdict === "too_soon" ? undefined : change?.from;
  const proteinLog =
    before &&
    (await proteinLogOf(db, userId, now, localDate(new Date(before.measuredAt)), newestDay));
  const { noHighProtein } = nutritionLimits(screening);
  return evaluateInBody(
    scans,
    { ...profile, age, proteinGPerKg: macros.proteinGPerKg, proteinLog, noHighProtein },
    change,
  );
}

/** A scan dated after today is a misread date (a few hours of slack for the sheet's clock). */
const inFuture = (measuredAt: string, now: Date) => Date.parse(measuredAt) > inbodyLatestMs(now);

/**
 * A scan from today brings today's weight when nothing was weighed yet today: Hôm nay and Tiến độ
 * then show it, judged like any weigh-in. A day already weighed keeps its own scale, and an older
 * scan never rewrites the weigh-ins the check-ins were built on.
 */
async function firstWeightOfToday(
  db: Db,
  userId: string,
  measuredAt: string,
  kg: number,
  at: Date,
) {
  const day = localDate(at);
  if (localDate(new Date(measuredAt)) !== day || kg < WEIGHT.minKg || kg > WEIGHT.maxKg)
    return null;
  const [weighed] = await db
    .select({ day: weighIns.day })
    .from(weighIns)
    .where(and(eq(weighIns.userId, userId), eq(weighIns.day, day)));
  if (weighed) return null;
  return (await recordWeighIn(db, userId, at, { kg }))?.weighIn ?? null;
}

export function inbodyRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>()
    .get("/inbody", requireUser(deps), requireNotBlocked(deps), async (c) => {
      const scans = await scansOf(db, c.var.user.id);
      return c.json({
        scans,
        advice: await adviceOf(db, c.var.user.id, scans, now()),
      } satisfies InBodyView);
    })
    .post(
      "/inbody/extract",
      requireUser(deps),
      requireNotBlocked(deps),
      capped(INBODY_READ.maxBodyBytes),
      async (c) => {
        // The contract answers 503 for AI off as for AI down: the app offers typing it in.
        if (!c.var.user.aiEnabled)
          return c.json({ error: "ai_unavailable", message: INBODY_MESSAGES.aiOff }, 503);
        const body = await readBody(c, extractBody);
        if (!body.ok) return body.response;
        const read = await readInBody(deps, body.data.image);
        if (read.kind === "unavailable")
          return c.json({ error: "ai_unavailable", message: INBODY_MESSAGES.aiDown }, 503);
        if (read.kind === "invalid")
          return c.json({ error: "invalid", message: INBODY_MESSAGES.unreadable }, 422);
        return c.json(read.extract);
      },
    )
    .post("/inbody", requireUser(deps), requireNotBlocked(deps), capped(JSON_CAP), async (c) => {
      const body = await readBody(c, inbodyDraftSchema);
      if (!body.ok) return body.response;
      const { measuredAt, ...draft } = body.data;
      if (inFuture(measuredAt, now()))
        return c.json({ error: "invalid", message: INBODY_MESSAGES.future }, 422);
      // Figures that cannot be one body (muscle over the fat-free mass, sums off) are a typo.
      const fields = inbodyConflicts(body.data);
      if (fields.length > 0)
        return c.json({ error: "invalid", message: INBODY_MESSAGES.mismatch, fields }, 422);
      // The same test saved twice is a duplicate, unless only its history-strip figures were
      // saved (from a later sheet): its own sheet then fills them in, holding the same three
      // numbers. A full scan, or a bare one with other numbers, is never replaced.
      const [row] = await db
        .insert(inbodyScans)
        .values({ ...draft, userId: c.var.user.id, measuredAt: new Date(measuredAt) })
        .onConflictDoUpdate({
          target: [inbodyScans.userId, inbodyScans.measuredAt],
          set: draft,
          setWhere: and(
            stripOnly,
            sql`${inbodyScans.weightKg} = excluded.weight_kg`,
            sql`${inbodyScans.smmKg} = excluded.smm_kg`,
            sql`${inbodyScans.pbf} = excluded.pbf`,
          ),
        })
        .returning(scan);
      if (!row) return c.json({ error: "duplicate", message: INBODY_MESSAGES.duplicate }, 409);
      const weighIn = await firstWeightOfToday(
        db,
        c.var.user.id,
        measuredAt,
        draft.weightKg,
        now(),
      );
      return c.json({ scan: asScan(row), ...(weighIn ? { weighIn } : {}) }, 201);
    })
    .post(
      "/inbody/history",
      requireUser(deps),
      requireNotBlocked(deps),
      capped(JSON_CAP),
      async (c) => {
        const body = await readBody(c, historyBody);
        if (!body.ok) return body.response;
        const { entries } = body.data;
        if (entries.some((e) => inFuture(e.measuredAt, now())))
          return c.json({ error: "invalid", message: INBODY_MESSAGES.future }, 422);
        if (entries.some((e) => inbodyConflicts(e).length > 0))
          return c.json({ error: "invalid", message: INBODY_MESSAGES.mismatch }, 422);
        // One row per instant: the same scan twice in the request, or already saved, is skipped.
        const unique = new Map(entries.map((e) => [Date.parse(e.measuredAt), e]));
        const added = await db
          .insert(inbodyScans)
          .values(
            [...unique.values()].map((e) => ({
              ...e,
              userId: c.var.user.id,
              measuredAt: new Date(e.measuredAt),
            })),
          )
          .onConflictDoNothing({ target: [inbodyScans.userId, inbodyScans.measuredAt] })
          .returning({ id: inbodyScans.id });
        return c.json({ added: added.length }, 201);
      },
    )
    .delete("/inbody/:id", requireUser(deps), requireNotBlocked(deps), async (c) => {
      const id = z.uuid().safeParse(c.req.param("id"));
      const [gone] = id.success
        ? await db
            .delete(inbodyScans)
            .where(and(eq(inbodyScans.id, id.data), eq(inbodyScans.userId, c.var.user.id)))
            .returning({ id: inbodyScans.id })
        : [];
      if (!gone) return c.json({ error: "not_found", message: INBODY_MESSAGES.notFound }, 404);
      return c.body(null, 204);
    });
}
