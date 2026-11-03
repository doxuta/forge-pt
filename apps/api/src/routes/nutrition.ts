import {
  type DbOrTx,
  dayFlags,
  profiles,
  sleepLogs,
  stepLogs,
  waistLogs,
  weighIns,
} from "@forge/db";
import {
  addDays,
  isOutlier,
  localDate,
  outlierRef,
  type SleepLog,
  sleepMinutes,
  type WaistLog,
  type WaistResult,
  type WeighIn,
  waistToConfirm,
} from "@forge/engine";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { answerIntake, loadTargets, rebaseTargets, undoThisWeek } from "../nutrition/targets.ts";

const kgMessage = "Cân nặng phải từ 30 đến 250 kg";
const cmMessage = "Vòng eo phải từ 10 đến 300 cm";

export const weighInBody = z.object({
  kg: z.number({ error: kgMessage }).min(30, kgMessage).max(250, kgMessage),
  confirm: z.boolean().optional(),
  // Hồ sơ's "Cân nặng hiện tại": the user states their weight now, so the average restarts from
  // it even when the change is too small to look like a jump.
  restart: z.boolean().optional(),
});
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const timeMessage = "Nhập giờ dạng 23:30";
const sleepMessage = "Giấc ngủ phải dài từ 30 phút đến 18 tiếng";
export const sleepBody = z
  .object({
    bedTime: z.string({ error: timeMessage }).regex(TIME, timeMessage),
    wakeTime: z.string({ error: timeMessage }).regex(TIME, timeMessage),
  })
  .refine((b) => {
    const minutes = sleepMinutes(b.bedTime, b.wakeTime);
    return minutes >= 30 && minutes <= 1080;
  }, sleepMessage);
const stepsMessage = "Số bước phải từ 0 đến 100.000";
export const stepsBody = z.object({
  steps: z
    .number({ error: stepsMessage })
    .int(stepsMessage)
    .min(0, stepsMessage)
    .max(100000, stepsMessage),
});
export const flagBody = z.object({
  kind: z
    .enum(["sick", "travel", "other"], { error: "Chọn ốm, đi xa hoặc nghỉ vì việc khác" })
    .nullable(),
  // Today or one of the 6 days before; checked against the clock in the route.
  day: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ")
    // A real calendar day: Date.parse rolls "2026-02-30" over to 03-02, and the database refuses it.
    .refine((d) => {
      const t = Date.parse(d);
      return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
    }, "Ngày không hợp lệ")
    .optional(),
});
export const FLAG_DAY_MESSAGE = "Chỉ đánh dấu được hôm nay hoặc tối đa 6 ngày trước";
/** A day mark goes on today or one of the 6 days before. */
export const flagDayOk = (day: string, today: string) => day <= today && day >= addDays(today, -6);
const waistBody = z.object({
  cm: z.number({ error: cmMessage }).min(10, cmMessage).max(300, cmMessage),
  confirm: z.boolean().optional(),
});
const intakeBody = z.object({ answer: z.enum(["less", "about", "more"]) });

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Today's waist, replacing a reading taken earlier the same day. */
export async function saveWaist(db: DbOrTx, userId: string, day: string, cm: number) {
  const [waist] = await db
    .insert(waistLogs)
    .values({ userId, day, cm })
    .onConflictDoUpdate({ target: [waistLogs.userId, waistLogs.day], set: { cm } })
    .returning({ day: waistLogs.day, cm: waistLogs.cm });
  return waist as WaistLog;
}

export function nutritionRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return (
    new Hono<AuthVars>()
      .get("/targets/today", requireUser(deps), requireNotBlocked(deps), async (c) =>
        c.json(await loadTargets(db, c.var.user.id, now())),
      )
      .post("/targets/undo", requireUser(deps), requireNotBlocked(deps), async (c) =>
        c.json(await undoThisWeek(db, c.var.user.id, now())),
      )
      .post("/weigh-ins", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, weighInBody);
        if (!body.ok) return body.response;
        const userId = c.var.user.id;
        const [[profile], all] = await Promise.all([
          db
            .select({ weightKg: profiles.weightKg })
            .from(profiles)
            .where(eq(profiles.userId, userId)),
          db
            .select({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status })
            .from(weighIns)
            .where(eq(weighIns.userId, userId)),
        ]);
        if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
        const at = now();
        const day = localDate(at);
        const refKg = outlierRef(all, day, profile.weightKg);
        const { kg, confirm, restart } = body.data;
        const status = restart
          ? "confirmed"
          : isOutlier(kg, refKg)
            ? confirm
              ? "confirmed"
              : "excluded"
            : "ok";
        const wasConfirmed = all.some((w) => w.day === day && w.status === "confirmed");
        // One transaction: a confirmed jump (or an edit of one) restarts the target from the new
        // weight like a body edit, and a weigh-in saved without it would never be noticed again.
        const weighIn = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(weighIns)
            .values({ userId, day, kg, status })
            .onConflictDoUpdate({ target: [weighIns.userId, weighIns.day], set: { kg, status } })
            .returning({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status });
          if (status === "confirmed" || wasConfirmed) await rebaseTargets(tx, userId, at);
          return row as WeighIn;
        });
        return c.json({ weighIn, refKg: round1(refKg) });
      })
      .put("/intake", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, intakeBody);
        if (!body.ok) return body.response;
        return c.json(await answerIntake(db, c.var.user.id, now(), body.data.answer));
      })
      // Last night, the one that ended this morning; logging again rewrites it.
      .post("/sleep", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, sleepBody);
        if (!body.ok) return body.response;
        const { bedTime, wakeTime } = body.data;
        const values = { bedTime, wakeTime, minutes: sleepMinutes(bedTime, wakeTime) };
        const [sleep] = await db
          .insert(sleepLogs)
          .values({ userId: c.var.user.id, day: localDate(now()), ...values })
          .onConflictDoUpdate({ target: [sleepLogs.userId, sleepLogs.day], set: values })
          .returning({
            day: sleepLogs.day,
            bedTime: sleepLogs.bedTime,
            wakeTime: sleepLogs.wakeTime,
            minutes: sleepLogs.minutes,
          });
        return c.json({ sleep: sleep as SleepLog });
      })
      // The daily average over the last 7 days, from the Health app; logging again today rewrites it.
      .post("/steps", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, stepsBody);
        if (!body.ok) return body.response;
        const { steps } = body.data;
        const day = localDate(now());
        await db
          .insert(stepLogs)
          .values({ userId: c.var.user.id, day, steps })
          .onConflictDoUpdate({ target: [stepLogs.userId, stepLogs.day], set: { steps } });
        return c.json({ day, steps });
      })
      // Marks today ill, away or another break; null clears the mark.
      .put("/day-flag", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, flagBody);
        if (!body.ok) return body.response;
        const userId = c.var.user.id;
        const today = localDate(now());
        const { kind, day = today } = body.data;
        if (!flagDayOk(day, today))
          return c.json({ error: "invalid", message: FLAG_DAY_MESSAGE }, 422);
        if (kind === null)
          await db.delete(dayFlags).where(and(eq(dayFlags.userId, userId), eq(dayFlags.day, day)));
        else
          await db
            .insert(dayFlags)
            .values({ userId, day, kind })
            .onConflictDoUpdate({ target: [dayFlags.userId, dayFlags.day], set: { kind } });
        return c.json(await loadTargets(db, userId, now()));
      })
      .post("/waist", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, waistBody);
        if (!body.ok) return body.response;
        const userId = c.var.user.id;
        // Without a profile there is no baseline yet; the reading still saves.
        const [[profile], logs] = await Promise.all([
          db
            .select({ waistCm: profiles.waistCm })
            .from(profiles)
            .where(eq(profiles.userId, userId)),
          db
            .select({ day: waistLogs.day, cm: waistLogs.cm })
            .from(waistLogs)
            .where(eq(waistLogs.userId, userId)),
        ]);
        const day = localDate(now());
        const { cm, confirm } = body.data;
        const previous = waistToConfirm(logs, day, cm, profile?.waistCm ?? null);
        if (previous && !confirm) return c.json({ saved: false, previous } satisfies WaistResult);
        const waist = await saveWaist(db, userId, day, cm);
        return c.json({ saved: true, waist } satisfies WaistResult);
      })
  );
}
