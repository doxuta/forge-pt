import { rangeText } from "@forge/content";
import { type DbOrTx, profiles, programs, weighIns } from "@forge/db";
import {
  bodyEditRecord,
  bodyPlausibility,
  currentWeight,
  GIRTH,
  localDate,
  templateForDays,
  WEIGHT,
} from "@forge/engine";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { readBody } from "../http/body.ts";
import { rebaseTargets } from "../nutrition/targets.ts";
import { replaceProgram } from "./program.ts";

// The formula's maintenance inputs a goal-change check cannot see: the target rows snapshot only
// goal and rate. Days and minutes stay out (Part 2 plan, decision 1). The start weight is compared
// apart (formulaWeightChanged): it is the formula's weight only until the first counted weigh-in.
const BODY = ["sex", "birthYear", "heightCm", "jobActivity"] as const;

// Bounds sit inside the table's CHECKs and numeric precision, so bad input is a 422, never a 500.
// Height, weight (the weigh-in range) and age (18-130: the screening blocks anyone under 18, and Cài đặt
// can edit the birth year after it) also keep the energy formulas positive and the outlier reference
// plausible, so a typo cannot break the calorie targets downstream.
// The waist and neck take the tape ranges of Nhập số đo, inside the table's 10–300 cm CHECK. A value
// as stored is not judged again: rows saved under the wider ranges keep saving, and Hồ sơ cannot
// edit these two (they follow the waist log).
const cm = (site: "waist" | "neck", stored: number | null | undefined) =>
  z
    .number()
    .refine(
      (v) => v === stored || (v >= GIRTH[site].minCm && v <= GIRTH[site].maxCm),
      rangeText(site),
    );
const MIN_AGE = 18; // adults only, as the screening and the spec
const MAX_AGE = 130; // the screening accepts ages up to 130

const IMPOSSIBLE_BODY = "Chiều cao và cân nặng này không thể cùng đúng. Xem lại hai số này.";

type StoredBody = Pick<
  typeof profiles.$inferSelect,
  "heightCm" | "weightKg" | "waistCm" | "neckCm"
>;

const profileBody = (year: number, stored: StoredBody | undefined) =>
  z
    .object({
      sex: z.enum(["male", "female"]),
      birthYear: z
        .number()
        .int()
        .min(year - MAX_AGE)
        .max(year - MIN_AGE),
      heightCm: z.number().min(100).max(250),
      weightKg: z.number().min(WEIGHT.minKg).max(WEIGHT.maxKg),
      waistCm: cm("waist", stored?.waistCm).nullish(),
      neckCm: cm("neck", stored?.neckCm).nullish(),
      jobActivity: z.enum(["sedentary", "light", "moderate", "heavy"]),
      goal: z.enum(["gain", "lose", "recomp"]),
      ratePctPerWeek: z.number().min(0).max(1),
      level: z.enum(["novice", "intermediate", "advanced"]),
      daysPerWeek: z.literal([2, 3, 4, 5], {
        error: "Forge có giáo án 2, 3, 4 hoặc 5 buổi mỗi tuần",
      }),
      minutesPerSession: z.literal([45, 60, 75, 90]),
      preferredTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .nullish(),
      gymHasAc: z.boolean().nullish(),
      // Left out (onboarding's body step, an older client), the stored cadence stays.
      measureCadenceDays: z.literal([3, 7]).optional(),
    })
    // Each field fits its own range, but a slip can pair them into a body no one has. A pair saved
    // before this rule is left alone until the weight itself changes: once a weigh-in exists, Hồ sơ
    // does not show the start weight, so its owner could never put it right.
    .refine(
      (p) =>
        bodyPlausibility(p.weightKg, p.heightCm) !== "impossible" ||
        (stored?.weightKg === p.weightKg &&
          bodyPlausibility(stored.weightKg, stored.heightCm) === "impossible"),
      { message: IMPOSSIBLE_BODY },
    );

/**
 * Whether an edited start weight moves the formula's weight. Once a weigh-in counts, the formula
 * weighs the user by the weigh-ins (currentWeight) and the start weight is out of it: rebasing then
 * would only restart calibration and push the first adjustment out.
 */
async function formulaWeightChanged(tx: DbOrTx, userId: string, fromKg: number, toKg: number) {
  if (fromKg === toKg) return false;
  const ws = await tx
    .select({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status })
    .from(weighIns)
    .where(eq(weighIns.userId, userId))
    .orderBy(asc(weighIns.day));
  return currentWeight(ws, fromKg) !== currentWeight(ws, toKg);
}

export function profileRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return (
    new Hono<AuthVars>()
      .get("/profile", requireUser(deps), async (c) => {
        const [profile] = await db
          .select()
          .from(profiles)
          .where(eq(profiles.userId, c.var.user.id));
        return c.json({ profile: profile ?? null });
      })
      .put("/profile", requireUser(deps), async (c) => {
        const userId = c.var.user.id;
        const [stored] = await db
          .select({
            heightCm: profiles.heightCm,
            weightKg: profiles.weightKg,
            waistCm: profiles.waistCm,
            neckCm: profiles.neckCm,
          })
          .from(profiles)
          .where(eq(profiles.userId, userId));
        const body = await readBody(c, profileBody(Number(localDate(now()).slice(0, 4)), stored));
        if (!body.ok) return body.response;
        const values = {
          ...body.data,
          waistCm: body.data.waistCm ?? null,
          neckCm: body.data.neckCm ?? null,
          preferredTime: body.data.preferredTime ?? null,
          gymHasAc: body.data.gymHasAc ?? null,
          updatedAt: now(),
        };
        // One transaction: a profile saved without its new target would never be noticed again,
        // since the next save compares against the already-saved body.
        const profile = await db.transaction(async (tx) => {
          const [before] = await tx.select().from(profiles).where(eq(profiles.userId, userId));
          const [saved] = await tx
            .insert(profiles)
            .values({ ...values, userId })
            .onConflictDoUpdate({ target: profiles.userId, set: values })
            .returning();
          // With the profile, so the two never disagree: the template follows the training days.
          // Against the active program, not the old days: a user already out of step is repaired.
          // No active program: onboarding saves the profile first and starts one after.
          const [active] = await tx
            .select({ templateKey: programs.templateKey })
            .from(programs)
            .where(and(eq(programs.userId, userId), eq(programs.active, true)));
          const template = templateForDays(body.data.daysPerWeek);
          if (active && active.templateKey !== template)
            await replaceProgram(tx, userId, template, now());
          // Stored values on both sides, so a height rounded by the column is not a change.
          if (!before || !saved) return saved;
          const bodyChanged = BODY.some((k) => before[k] !== saved[k]);
          if (
            bodyChanged ||
            (await formulaWeightChanged(tx, userId, before.weightKg, saved.weightKg))
          )
            await rebaseTargets(tx, userId, now(), bodyEditRecord);
          return saved;
        });
        return c.json({ profile });
      })
      // "Chỉ cần cân": whether Hôm nay asks for food. One column, so nothing a whole-profile save
      // does (a new target, a new programme) can ride along with a switch.
      .put("/profile/log-food", requireUser(deps), async (c) => {
        const body = await readBody(c, z.object({ logFood: z.boolean() }));
        if (!body.ok) return body.response;
        const [profile] = await db
          .update(profiles)
          .set({ logFood: body.data.logFood })
          .where(eq(profiles.userId, c.var.user.id))
          .returning();
        if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
        return c.json({ profile });
      })
  );
}
