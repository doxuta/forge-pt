import { buildSession } from "@forge/engine";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { loadEngineInputs } from "../training/assemble.ts";

// `undefined` (no ?minutes=) falls back to profile.minutesPerSession.
const minutesQuery = z.coerce.number().int().min(15).max(240).optional();

export function sessionRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>().get(
    "/sessions/next",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      const minutes = minutesQuery.safeParse(c.req.query("minutes"));
      if (!minutes.success)
        return c.json({ error: "invalid", message: "Số phút phải từ 15 đến 240" }, 422);
      const { next, input } = await loadEngineInputs(db, c.var.user.id, now(), minutes.data);
      const plan = buildSession(input);
      return c.json({
        slotKey: next.slotKey,
        plan: { ...plan, reasons: [...next.reasons, ...plan.reasons] },
      });
    },
  );
}
