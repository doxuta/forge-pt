import { profiles } from "@forge/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { readBody } from "../http/body.ts";

// Bounds mirror the table's CHECKs and numeric precision, so bad input is a 422, never a 500.
const cm = z.number().min(10).max(300);

const profileBody = z.object({
  sex: z.enum(["male", "female"]),
  birthYear: z.number().int().min(1900).max(2100),
  heightCm: cm,
  weightKg: z.number().gt(0).max(500),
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
      const body = await readBody(c, profileBody);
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
