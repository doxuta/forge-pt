import { profiles, waistLogs, weighIns } from "@forge/db";
import {
  isOutlier,
  localDate,
  outlierRef,
  type WaistLog,
  type WaistResult,
  type WeighIn,
  waistToConfirm,
} from "@forge/engine";
import { eq } from "drizzle-orm";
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

const weighInBody = z.object({
  kg: z.number({ error: kgMessage }).min(30, kgMessage).max(250, kgMessage),
  confirm: z.boolean().optional(),
  // Hồ sơ's "Cân nặng hiện tại": the user states their weight now, so the average restarts from
  // it even when the change is too small to look like a jump.
  restart: z.boolean().optional(),
});
const waistBody = z.object({
  cm: z.number({ error: cmMessage }).min(10, cmMessage).max(300, cmMessage),
  confirm: z.boolean().optional(),
});
const intakeBody = z.object({ answer: z.enum(["less", "about", "more"]) });

const round1 = (x: number) => Math.round(x * 10) / 10;

export function nutritionRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>()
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
    .post("/waist", requireUser(deps), requireNotBlocked(deps), async (c) => {
      const body = await readBody(c, waistBody);
      if (!body.ok) return body.response;
      const userId = c.var.user.id;
      // Without a profile there is no baseline yet; the reading still saves.
      const [[profile], logs] = await Promise.all([
        db.select({ waistCm: profiles.waistCm }).from(profiles).where(eq(profiles.userId, userId)),
        db
          .select({ day: waistLogs.day, cm: waistLogs.cm })
          .from(waistLogs)
          .where(eq(waistLogs.userId, userId)),
      ]);
      const day = localDate(now());
      const { cm, confirm } = body.data;
      const previous = waistToConfirm(logs, day, cm, profile?.waistCm ?? null);
      if (previous && !confirm) return c.json({ saved: false, previous } satisfies WaistResult);
      const [waist] = await db
        .insert(waistLogs)
        .values({ userId, day, cm })
        .onConflictDoUpdate({ target: [waistLogs.userId, waistLogs.day], set: { cm } })
        .returning({ day: waistLogs.day, cm: waistLogs.cm });
      return c.json({ saved: true, waist: waist as WaistLog } satisfies WaistResult);
    });
}
