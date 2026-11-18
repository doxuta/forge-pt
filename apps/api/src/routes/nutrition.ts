import {
  type DbOrTx,
  dayFlags,
  dayMarks,
  energyTargets,
  profiles,
  sleepLogs,
  stepLogs,
  waistLogs,
  weighIns,
} from "@forge/db";
import {
  accepted,
  addDays,
  isJump,
  isOutlier,
  localDate,
  outlierRef,
  type SleepLog,
  sleepDay,
  sleepMinutes,
  WAIST,
  type WaistLog,
  type WaistResult,
  type WeighIn,
  waistToConfirm,
} from "@forge/engine";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { answerIntake, loadTargets, rebaseTargets, undoThisWeek } from "../nutrition/targets.ts";

const kgMessage = "Cân nặng phải từ 30 đến 250 kg";
const cmMessage = `Vòng eo phải từ ${WAIST.minCm} đến ${WAIST.maxCm} cm`;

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
const WAKE_NOT_YET_MESSAGE = "Giờ dậy chưa tới. Kiểm tra lại giờ dậy.";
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
export const dayString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ")
  // A real calendar day: Date.parse rolls "2026-02-30" over to 03-02, and the database refuses it.
  .refine((d) => {
    const t = Date.parse(d);
    return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
  }, "Ngày không hợp lệ");
export const flagBody = z.object({
  kind: z
    .enum(["sick", "travel", "other"], { error: "Chọn ốm, đi xa hoặc nghỉ vì việc khác" })
    .nullable(),
  // Today or one of the 6 days before; checked against the clock in the route.
  day: dayString.optional(),
});
export const FLAG_DAY_MESSAGE = "Chỉ đánh dấu được hôm nay hoặc tối đa 6 ngày trước";
/**
 * "Ăn đủ, ngủ đủ" on days he did not log (table day_marks): each field given is set, true or
 * false; one left out is kept. Up to the 7 days a mark can go on.
 */
export const marksBody = z
  .object({
    days: z.array(dayString).min(1).max(7),
    food: z.boolean().optional(),
    sleep: z.boolean().optional(),
  })
  .refine((b) => b.food !== undefined || b.sleep !== undefined, {
    message: "Chọn ăn đủ hoặc ngủ đủ",
  });
/** A day mark goes on today or one of the 6 days before; so does deleting a weigh-in. */
export const flagDayOk = (day: string, today: string) => day <= today && day >= addDays(today, -6);
const DELETE_DAY_MESSAGE = "Chỉ xoá được lần cân hôm nay hoặc tối đa 6 ngày trước";
const NO_WEIGH_IN_MESSAGE = "Không có lần cân nào ngày này";
const waistBody = z.object({
  cm: z.number({ error: cmMessage }).min(WAIST.minCm, cmMessage).max(WAIST.maxCm, cmMessage),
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

/**
 * Today's weigh-in, as POST /weigh-ins saves it: judged against the average (left out when far
 * off unless confirmed), a confirmed jump restarting the targets. Null without a profile. Also
 * used when an InBody scan of today brings the first weight of the day, and by POST /api/sync for
 * a weigh-in typed offline: `at` is then when it was typed, so it lands on that day.
 */
export async function recordWeighIn(
  db: DbOrTx,
  userId: string,
  at: Date,
  input: { kg: number; confirm?: boolean; restart?: boolean },
): Promise<{ weighIn: WeighIn; refKg: number; suspect?: { day: string; kg: number } } | null> {
  const [[profile], all] = await Promise.all([
    db.select({ weightKg: profiles.weightKg }).from(profiles).where(eq(profiles.userId, userId)),
    db
      .select({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status })
      .from(weighIns)
      .where(eq(weighIns.userId, userId)),
  ]);
  if (!profile) return null;
  const day = localDate(at);
  const refKg = outlierRef(all, day, profile.weightKg);
  const { kg, confirm, restart } = input;
  const status = restart
    ? "confirmed"
    : isOutlier(kg, refKg)
      ? confirm
        ? "confirmed"
        : "excluded"
      : "ok";
  const wasConfirmed = all.some((w) => w.day === day && w.status === "confirmed");
  // Left out, yet close to the average from before the jump confirmed last (in the last 7
  // days, nothing counted since): that jump may be the typo. Named so the sheet can offer
  // to delete it.
  const jump = accepted(all.filter((w) => w.day < day)).at(-1);
  const suspect =
    status === "excluded" &&
    jump?.status === "confirmed" &&
    flagDayOk(jump.day, day) &&
    !isOutlier(kg, outlierRef(all, jump.day, profile.weightKg))
      ? { day: jump.day, kg: jump.kg }
      : null;
  // One transaction: a confirmed jump (or an edit of one) restarts the target from the new
  // weight like a body edit, and a weigh-in saved without it would never be noticed again.
  const weighIn = await db.transaction(async (tx) => {
    // created_at is when the stored number was typed, rewritten with it: a weigh-in queued before
    // that never takes its place (routes/sync.ts).
    const [row] = await tx
      .insert(weighIns)
      .values({ userId, day, kg, status, createdAt: at })
      .onConflictDoUpdate({
        target: [weighIns.userId, weighIns.day],
        set: { kg, status, createdAt: at },
      })
      .returning({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status });
    if (status === "confirmed" || wasConfirmed) await rebaseTargets(tx, userId, at);
    return row as WeighIn;
  });
  return { weighIn, refKg: round1(refKg), ...(suspect ? { suspect } : {}) };
}

/**
 * Last night's sleep, the night that ended this morning (sleepDay). Only this morning's is
 * rewritten. The night before takes a wake time still to come only if it has none yet: more
 * likely a typo, and it must not replace a night already logged; null then.
 */
export async function recordSleep(
  db: AppDeps["db"],
  userId: string,
  at: Date,
  { bedTime, wakeTime }: { bedTime: string; wakeTime: string },
): Promise<SleepLog | null> {
  const day = sleepDay(wakeTime, at);
  const values = { bedTime, wakeTime, minutes: sleepMinutes(bedTime, wakeTime) };
  const insert = db.insert(sleepLogs).values({ userId, day, ...values });
  const shown = {
    day: sleepLogs.day,
    bedTime: sleepLogs.bedTime,
    wakeTime: sleepLogs.wakeTime,
    minutes: sleepLogs.minutes,
  };
  const [sleep] =
    day === localDate(at)
      ? await insert
          .onConflictDoUpdate({ target: [sleepLogs.userId, sleepLogs.day], set: values })
          .returning(shown)
      : await insert.onConflictDoNothing().returning(shown);
  return (sleep as SleepLog | undefined) ?? null;
}

/** The daily average of the last 7 days as of today; logging again today rewrites it. */
export async function recordSteps(db: AppDeps["db"], userId: string, at: Date, steps: number) {
  const day = localDate(at);
  await db
    .insert(stepLogs)
    .values({ userId, day, steps })
    .onConflictDoUpdate({ target: [stepLogs.userId, stepLogs.day], set: { steps } });
  return { day, steps };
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
        const saved = await recordWeighIn(db, c.var.user.id, now(), body.data);
        if (!saved) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
        return c.json(saved);
      })
      // A wrong weigh-in from today or the 6 days before. Each later one left out is judged again
      // without it (ok and confirmed ones keep their status), and a confirmed jump takes its
      // restarts of the target and the check-in with it.
      .delete("/weigh-ins/:day", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const userId = c.var.user.id;
        const at = now();
        const day = c.req.param("day");
        if (!dayString.safeParse(day).success || !flagDayOk(day, localDate(at)))
          return c.json({ error: "invalid", message: DELETE_DAY_MESSAGE }, 422);
        const [profile] = await db
          .select({ weightKg: profiles.weightKg })
          .from(profiles)
          .where(eq(profiles.userId, userId));
        if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
        const gone = await db.transaction(async (tx) => {
          const [row] = await tx
            .delete(weighIns)
            .where(and(eq(weighIns.userId, userId), eq(weighIns.day, day)))
            .returning({ kg: weighIns.kg, status: weighIns.status });
          if (!row) return null;
          const rest: WeighIn[] = await tx
            .select({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status })
            .from(weighIns)
            .where(eq(weighIns.userId, userId))
            .orderBy(asc(weighIns.day));
          for (const w of rest) {
            if (w.day < day || w.status !== "excluded") continue;
            if (isOutlier(w.kg, outlierRef(rest, w.day, profile.weightKg))) continue;
            w.status = "ok"; // the next ones are judged with it counted
            await tx
              .update(weighIns)
              .set({ status: "ok" })
              .where(and(eq(weighIns.userId, userId), eq(weighIns.day, w.day)));
          }
          if (row.status !== "confirmed") return row;
          // A confirmed jump also takes the target rows it caused, as if never typed: the goal
          // change its confirm filed that day (the target restarted from its weight; there is none
          // once a maintenance is learned) and each check-in since, held because the jump restarted
          // its window. loadTargets below runs this week's again, on the calibration from before.
          const rows = await tx
            .select()
            .from(energyTargets)
            .where(eq(energyTargets.userId, userId))
            .orderBy(asc(energyTargets.id));
          const i = rows.findIndex((r) => r.kind === "goal_change" && r.effectiveFrom === day);
          const rebase = rows[i];
          const before = rows.slice(0, i).findLast((r) => r.undoneAt === null);
          // That day's goal change is the confirm's when it carries the jump's weight and no new
          // goal or rate (a body edit the same day goes with it).
          const own =
            !rebase ||
            (Math.round(Number(rebase.inputs.weightKg) * 100) === Math.round(row.kg * 100) &&
              rebase.goal === before?.goal &&
              rebase.ratePctPerWeek === before.ratePctPerWeek);
          // Check-ins since were held by the rebase or by the jump. A small Hồ sơ edit after a
          // learned maintenance made neither: its check-ins ran on real data and stay.
          const held = !!rebase || isJump(rest, { day, ...row });
          if (own && !rows.some((r) => r.kind === "goal_change" && r.effectiveFrom > day)) {
            const ids = rows
              .filter(
                (r) =>
                  r === rebase || (held && r.kind === "weekly" && r.weekStart > day && !r.undoneAt),
              )
              .map((r) => r.id);
            if (ids.length > 0)
              await tx.delete(energyTargets).where(inArray(energyTargets.id, ids));
          } else {
            // ponytail: a new goal that day, or a goal or body change since, stays as filed and
            // the target restarts from the weight that is left (a later change would also stand
            // in for this week's check-in if the held one went). Upgrade path: refile it from there.
            await rebaseTargets(tx, userId, at);
          }
          return row;
        });
        if (!gone) return c.json({ error: "not_found", message: NO_WEIGH_IN_MESSAGE }, 404);
        return c.json(await loadTargets(db, userId, at));
      })
      .put("/intake", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, intakeBody);
        if (!body.ok) return body.response;
        return c.json(await answerIntake(db, c.var.user.id, now(), body.data.answer));
      })
      // Last night, the one that ended this morning (sleepDay); logging again rewrites it.
      .post("/sleep", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, sleepBody);
        if (!body.ok) return body.response;
        const sleep = await recordSleep(db, c.var.user.id, now(), body.data);
        if (!sleep) return c.json({ error: "invalid", message: WAKE_NOT_YET_MESSAGE }, 422);
        return c.json({ sleep });
      })
      // The daily average over the last 7 days, from the Health app; logging again today rewrites it.
      .post("/steps", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, stepsBody);
        if (!body.ok) return body.response;
        return c.json(await recordSteps(db, c.var.user.id, now(), body.data.steps));
      })
      // "Ăn đủ, ngủ đủ" on today or the 6 days before; false takes a mark back.
      .put("/day-marks", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const body = await readBody(c, marksBody);
        if (!body.ok) return body.response;
        const userId = c.var.user.id;
        const today = localDate(now());
        const { days, food, sleep } = body.data;
        if (!days.every((day) => flagDayOk(day, today)))
          return c.json({ error: "invalid", message: FLAG_DAY_MESSAGE }, 422);
        const set = { ...(food !== undefined && { food }), ...(sleep !== undefined && { sleep }) };
        await db.transaction(async (tx) => {
          await tx
            .insert(dayMarks)
            .values([...new Set(days)].map((day) => ({ userId, day, ...set })))
            .onConflictDoUpdate({
              target: [dayMarks.userId, dayMarks.day],
              set: {
                ...(food !== undefined && { food: sql`excluded.food` }),
                ...(sleep !== undefined && { sleep: sql`excluded.sleep` }),
              },
            });
          // A day with neither mark left has no row.
          await tx
            .delete(dayMarks)
            .where(
              and(
                eq(dayMarks.userId, userId),
                inArray(dayMarks.day, days),
                eq(dayMarks.food, false),
                eq(dayMarks.sleep, false),
              ),
            );
        });
        return c.json(await loadTargets(db, userId, now()));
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
