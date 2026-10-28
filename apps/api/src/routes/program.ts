import { profiles, programs } from "@forge/db";
import { templateForDays } from "@forge/engine";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";

export function programRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>().post(
    "/program",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      const userId = c.var.user.id;
      const [profile] = await db
        .select({ daysPerWeek: profiles.daysPerWeek })
        .from(profiles)
        .where(eq(profiles.userId, userId));
      if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
      // The profiles CHECK keeps daysPerWeek at 4 or 5.
      const templateKey = templateForDays(profile.daysPerWeek as 4 | 5);
      // A new program replaces the active one.
      const programId = await db.transaction(async (tx) => {
        await tx
          .update(programs)
          .set({ active: false })
          .where(and(eq(programs.userId, userId), eq(programs.active, true)));
        const [row] = await tx
          .insert(programs)
          .values({ userId, templateKey, startedAt: now() })
          .returning({ id: programs.id });
        return row.id;
      });
      return c.json({ programId, templateKey });
    },
  );
}
