import { screenings } from "@forge/db";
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
    // ponytail: "latest" is createdAt only; two screenings with the same timestamp tie (no serial
    // column). Real clocks make that a same-millisecond double submit.
    const [latest] = await db
      .select({ status: screenings.status })
      .from(screenings)
      .where(eq(screenings.userId, c.var.user.id))
      .orderBy(desc(screenings.createdAt))
      .limit(1);
    if (latest?.status === "blocked") return c.json({ error: "blocked" }, 403);
    await next();
  });
}
