import { type Db, screenings } from "@forge/db";
import { desc, eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import type { AppDeps } from "../app.ts";
import type { AuthVars } from "./middleware.ts";

/**
 * Answers 403 `blocked` when the user's latest screening is "blocked" (under 18). Mount after
 * requireUser. A user who has not been screened yet passes.
 */
export function requireNotBlocked({ db }: AppDeps) {
  return createMiddleware<AuthVars>(async (c, next) => {
    if (await latestScreeningBlocked(db, c.var.user.id)) return c.json({ error: "blocked" }, 403);
    await next();
  });
}

/** True when the user's latest screening is "blocked"; shared with the reminder tick. */
export async function latestScreeningBlocked(db: Db, userId: string): Promise<boolean> {
  // ponytail: "latest" is createdAt only; two screenings with the same timestamp tie (no serial
  // column). Real clocks make that a same-millisecond double submit.
  const [latest] = await db
    .select({ status: screenings.status })
    .from(screenings)
    .where(eq(screenings.userId, userId))
    .orderBy(desc(screenings.createdAt))
    .limit(1);
  return latest?.status === "blocked";
}
