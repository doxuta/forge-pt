import { profiles } from "@forge/db";
import { localDate, WEIGHT } from "@forge/engine";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { readBody } from "../http/body.ts";

// Bounds sit inside the table's CHECKs and numeric precision, so bad input is a 422, never a 500.
// Height, weight (the weigh-in range) and age (14-130, as the screening) also keep the energy formulas positive and
// the outlier reference plausible, so a typo cannot break the calorie targets downstream.
const cm = z.number().min(10).max(300);
const MIN_AGE = 14;
const MAX_AGE = 130; // the screening accepts ages up to 130

const profileBody = (year: number) =>
  z.object({
    sex: z.enum(["male", "female"]),
    birthYear: z
      .number()
      .int()
      .min(year - MAX_AGE)
      .max(year - MIN_AGE),
    heightCm: z.number().min(100).max(250),
    weightKg: z.number().min(WEIGHT.minKg).max(WEIGHT.maxKg),
    waistCm: cm.nullish(),
    neckCm: cm.nullish(),
    jobActivity: z.enum(["sedentary", "light", "moderate", "heavy"]),
    goal: z.enum(["gain", "lose", "recomp"]),
    ratePctPerWeek: z.number().min(0).max(1),
    level: z.enum(["novice", "intermediate", "advanced"]),
    daysPerWeek: z.literal([4, 5], { error: "Phần 1 chỉ hỗ trợ 4 hoặc 5 buổi/tuần" }),
    minutesPerSession: z.literal([45, 60, 75, 90]),
    preferredTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullish(),
    gymHasAc: z.boolean().nullish(),
  });

export function profileRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>()
    .get("/profile", requireUser(deps), async (c) => {
      const [profile] = await db.select().from(profiles).where(eq(profiles.userId, c.var.user.id));
      return c.json({ profile: profile ?? null });
    })
    .put("/profile", requireUser(deps), async (c) => {
      const body = await readBody(c, profileBody(Number(localDate(now()).slice(0, 4))));
      if (!body.ok) return body.response;
      const values = {
        ...body.data,
        waistCm: body.data.waistCm ?? null,
        neckCm: body.data.neckCm ?? null,
        preferredTime: body.data.preferredTime ?? null,
        gymHasAc: body.data.gymHasAc ?? null,
        updatedAt: now(),
      };
      const [profile] = await db
        .insert(profiles)
        .values({ ...values, userId: c.var.user.id })
        .onConflictDoUpdate({ target: profiles.userId, set: values })
        .returning();
      return c.json({ profile });
    });
}
