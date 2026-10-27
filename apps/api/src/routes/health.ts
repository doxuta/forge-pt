import { sql } from "drizzle-orm";
import { Hono } from "hono";
import pkg from "../../package.json" with { type: "json" };
import type { AppDeps } from "../app.ts";

export function healthRoutes({ db, ai }: AppDeps) {
  return new Hono().get("/health", async (c) => {
    // Health never fails: a dead dependency is reported, not thrown.
    const [dbState, aiState] = await Promise.all([
      db.execute(sql`select 1`).then(
        () => "up" as const,
        () => "down" as const,
      ),
      ai.ping().catch(() => "down" as const),
    ]);
    return c.json({ ok: dbState === "up", db: dbState, ai: aiState, version: pkg.version });
  });
}
