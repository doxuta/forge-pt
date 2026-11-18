import { type DbOrTx, profiles, programs } from "@forge/db";
import { type DaysPerWeek, type TemplateKey, templateForDays } from "@forge/engine";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";

/** A new program replaces the active one. Run inside a transaction. */
export async function replaceProgram(
  tx: DbOrTx,
  userId: string,
  templateKey: TemplateKey,
  startedAt: Date,
) {
  await tx
    .update(programs)
    .set({ active: false })
    .where(and(eq(programs.userId, userId), eq(programs.active, true)));
  const [row] = await tx
    .insert(programs)
    .values({ userId, templateKey, startedAt })
    .returning({ id: programs.id });
  return row.id;
}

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
      // The profiles CHECK keeps daysPerWeek at 2 to 5.
      const templateKey = templateForDays(profile.daysPerWeek as DaysPerWeek);
      const programId = await db.transaction((tx) =>
        replaceProgram(tx, userId, templateKey, now()),
      );
      return c.json({ programId, templateKey });
    },
  );
}
