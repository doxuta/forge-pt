import { rangeText } from "@forge/content";
import { bodyMeasurements, type Db, type DbOrTx, profiles, waistLogs } from "@forge/db";
import {
  GIRTH,
  GIRTH_WINDOW,
  type GirthLog,
  type GirthReading,
  type GirthSite,
  localDate,
  measureDue,
  needsThird,
  readGirths,
  SITES,
  type Site,
  sessionValue,
  toConfirm,
  waistToConfirm,
} from "@forge/engine";
import { and, asc, eq, max } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { dayString, flagDayOk, saveWaist } from "./nutrition.ts";

const DELETE_DAY_MESSAGE = "Chỉ xoá được số đo hôm nay hoặc tối đa 6 ngày trước";
const NO_MEASURE_MESSAGE = "Không có số đo nào ngày này";

/** One site of a POST /api/measurements answer. */
export type MeasureResult =
  | { site: Site; saved: true; cm: number }
  /** Two readings too far apart and no third: nothing saved. */
  | { site: Site; saved: false; reason: "repeat"; tolerance: number }
  /** Far from a recent reading (day null: the waist typed at the start): saved once confirmed. */
  | { site: Site; saved: false; reason: "jump"; previous: { day: string | null; cm: number } };

/** GET /api/body. */
export type BodyView = {
  today: string;
  cadenceDays: 3 | 7;
  /** No measurement within the cadence: Hôm nay and Tiến độ ask for one. */
  due: boolean;
  /** The latest day any site was measured. */
  lastDay: string | null;
  /** Every session of each site, oldest first; the waist from the waist log. */
  series: Record<Site, GirthLog[]>;
  readings: GirthReading[];
};

export const measureEntry = z
  .object({
    site: z.enum(SITES),
    readings: z.array(z.number()).min(1).max(3),
    confirm: z.boolean().optional(),
  })
  .superRefine((e, ctx) => {
    const { minCm, maxCm } = GIRTH[e.site];
    if (e.readings.some((cm) => cm < minCm || cm > maxCm))
      ctx.addIssue({ code: "custom", message: rangeText(e.site) });
  });
const measureBody = z.object({
  entries: z
    .array(measureEntry)
    .min(1)
    .max(SITES.length)
    .refine((es) => new Set(es.map((e) => e.site)).size === es.length, "Mỗi vòng chỉ nhập một lần"),
});

/** The latest day any site was measured, the waist included; null before the first. */
export async function lastMeasureDay(db: Db, userId: string): Promise<string | null> {
  const [[girth], [waist]] = await Promise.all([
    db
      .select({ day: max(bodyMeasurements.day) })
      .from(bodyMeasurements)
      .where(eq(bodyMeasurements.userId, userId)),
    db
      .select({ day: max(waistLogs.day) })
      .from(waistLogs)
      .where(eq(waistLogs.userId, userId)),
  ]);
  const days = [girth?.day, waist?.day].filter((d): d is string => !!d).sort();
  return days.at(-1) ?? null;
}

export async function seriesOf(db: DbOrTx, userId: string): Promise<Record<Site, GirthLog[]>> {
  const [girths, waist] = await Promise.all([
    db
      .select({ day: bodyMeasurements.day, site: bodyMeasurements.site, cm: bodyMeasurements.cm })
      .from(bodyMeasurements)
      .where(eq(bodyMeasurements.userId, userId))
      .orderBy(asc(bodyMeasurements.day)),
    db
      .select({ day: waistLogs.day, cm: waistLogs.cm })
      .from(waistLogs)
      .where(eq(waistLogs.userId, userId))
      .orderBy(asc(waistLogs.day)),
  ]);
  const series = Object.fromEntries(SITES.map((s) => [s, [] as GirthLog[]])) as Record<
    Site,
    GirthLog[]
  >;
  series.waist = waist;
  for (const { site, day, cm } of girths) series[site].push({ day, cm });
  return series;
}

export function bodyRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return (
    new Hono<AuthVars>()
      .post("/measurements", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, measureBody);
        if (!body.ok) return body.response;
        const userId = c.var.user.id;
        const day = localDate(now());
        // Without a profile the waist has no start value to compare with; the rest still saves.
        const [[profile], series] = await Promise.all([
          db
            .select({ waistCm: profiles.waistCm })
            .from(profiles)
            .where(eq(profiles.userId, userId)),
          seriesOf(db, userId),
        ]);
        const results: MeasureResult[] = [];
        // Site by site: one far-off number waits for its confirmation, the others save.
        for (const { site, readings, confirm } of body.data.entries) {
          const cm = sessionValue(readings) as number; // 1–3 readings, checked above
          if (needsThird(site, readings)) {
            results.push({ site, saved: false, reason: "repeat", tolerance: GIRTH[site].thirdCm });
            continue;
          }
          const previous =
            site === "waist"
              ? waistToConfirm(series.waist, day, cm, profile?.waistCm ?? null)
              : toConfirm(
                  series[site],
                  day,
                  cm,
                  null,
                  GIRTH[site].confirmCm,
                  GIRTH_WINDOW.confirmDays,
                );
          if (previous && !confirm) {
            results.push({ site, saved: false, reason: "jump", previous });
            continue;
          }
          if (site === "waist") await saveWaist(db, userId, day, cm);
          else
            await db
              .insert(bodyMeasurements)
              .values({ userId, day, site: site as GirthSite, cm })
              .onConflictDoUpdate({
                target: [bodyMeasurements.userId, bodyMeasurements.day, bodyMeasurements.site],
                set: { cm },
              });
          results.push({ site, saved: true, cm });
        }
        return c.json({ results });
      })
      // A wrong reading from today or the 6 days before, as for weigh-ins: once confirmed it is the
      // reference the next reading is asked about, so it has to be removable. Nothing is stored
      // from it: the readings and the verdicts are worked out again from what is left.
      .delete("/measurements/:day/:site", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const userId = c.var.user.id;
        const day = c.req.param("day");
        const site = z.enum(SITES).safeParse(c.req.param("site"));
        if (!dayString.safeParse(day).success || !flagDayOk(day, localDate(now())))
          return c.json({ error: "invalid", message: DELETE_DAY_MESSAGE }, 422);
        if (!site.success) return c.json({ error: "not_found", message: NO_MEASURE_MESSAGE }, 404);
        const [gone] =
          site.data === "waist"
            ? await db
                .delete(waistLogs)
                .where(and(eq(waistLogs.userId, userId), eq(waistLogs.day, day)))
                .returning({ day: waistLogs.day })
            : await db
                .delete(bodyMeasurements)
                .where(
                  and(
                    eq(bodyMeasurements.userId, userId),
                    eq(bodyMeasurements.day, day),
                    eq(bodyMeasurements.site, site.data),
                  ),
                )
                .returning({ day: bodyMeasurements.day });
        if (!gone) return c.json({ error: "not_found", message: NO_MEASURE_MESSAGE }, 404);
        return c.body(null, 204);
      })
      .get("/body", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const userId = c.var.user.id;
        const [[profile], series, lastDay] = await Promise.all([
          db
            .select({ cadenceDays: profiles.measureCadenceDays })
            .from(profiles)
            .where(eq(profiles.userId, userId)),
          seriesOf(db, userId),
          lastMeasureDay(db, userId),
        ]);
        if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
        const today = localDate(now());
        return c.json({
          today,
          cadenceDays: profile.cadenceDays,
          due: measureDue(lastDay, today, profile.cadenceDays),
          lastDay,
          series,
          readings: readGirths(series, today),
        } satisfies BodyView);
      })
  );
}
