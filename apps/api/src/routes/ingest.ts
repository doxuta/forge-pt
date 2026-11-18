import { createHash, randomBytes } from "node:crypto";
import { ingestTokens } from "@forge/db";
import { localDate } from "@forge/engine";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { latestScreeningBlocked, requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { recordSleep, recordSteps, recordWeighIn, sleepBody } from "./nutrition.ts";

// The iPhone's Health numbers, sent by a Shortcut he sets up once (Cài đặt explains it): no
// native app, no Apple entitlement. The Shortcut carries a personal token instead of the session
// cookie. What a leaked token can do is bounded here: write today's step average, last night's
// sleep and today's weight for its one user, through the same code and bounds as the manual
// screens (a far-off weight is still left out until he confirms it in the app). It reads nothing.

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

const BAD = "Số gửi lên chưa đúng";
/**
 * Shortcuts sends a number, a text of one, or an empty text for "none". A decimal comma is read
 * only where one can be (`comma`: a weight, "56,8"); in a step count a comma could as well group
 * thousands, so that text is refused, never guessed at.
 */
const number = (min: number, max: number, comma = false) =>
  z.preprocess(
    (v) =>
      v === "" || v === null || v === undefined
        ? undefined
        : typeof v === "string"
          ? Number(comma ? v.replace(",", ".") : v)
          : v,
    z.number(BAD).min(min, BAD).max(max, BAD).optional(),
  );
const text = z.preprocess(
  (v) => (v === "" || v === null ? undefined : v),
  z.string(BAD).optional(),
);
const healthBody = z.object(
  {
    /** Steps summed over the last 7 days; kept as their daily average, like the manual entry. */
    stepsWeek: number(0, 700_000),
    /** Last night, "HH:MM" each; both or neither. */
    bedTime: text,
    wakeTime: text,
    /** A weight and the day it was measured, "YYYY-MM-DD": taken only when that day is today. */
    weightKg: number(30, 250, true),
    weightDay: text,
  },
  BAD,
);

export function ingestRoutes(deps: AppDeps) {
  const { db, now } = deps;
  const guard = [requireUser(deps), requireNotBlocked(deps)] as const;
  const state = async (userId: string) => {
    const [row] = await db
      .select({ createdAt: ingestTokens.createdAt, lastUsedAt: ingestTokens.lastUsedAt })
      .from(ingestTokens)
      .where(eq(ingestTokens.userId, userId));
    return row
      ? {
          createdAt: row.createdAt.toISOString(),
          lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
        }
      : null;
  };

  return (
    new Hono<AuthVars>()
      // Whether a token exists and when it was last used; never the token itself.
      .get("/ingest/token", ...guard, async (c) => c.json({ token: await state(c.var.user.id) }))
      // Makes the token (a new one replaces the old) and shows it this once.
      .post("/ingest/token", ...guard, async (c) => {
        const secret = `fg_${randomBytes(32).toString("base64url")}`;
        const set = { tokenHash: hash(secret), createdAt: now(), lastUsedAt: null };
        await db
          .insert(ingestTokens)
          .values({ userId: c.var.user.id, ...set })
          .onConflictDoUpdate({ target: ingestTokens.userId, set });
        return c.json({ secret, token: await state(c.var.user.id) });
      })
      .delete("/ingest/token", ...guard, async (c) => {
        await db.delete(ingestTokens).where(eq(ingestTokens.userId, c.var.user.id));
        return c.json({ token: null });
      })
      // No cookie here: the Shortcut's token names the user.
      .post("/ingest/health", async (c) => {
        const [, secret] =
          /^Bearer (fg_[A-Za-z0-9_-]{43})$/.exec(c.req.header("authorization") ?? "") ?? [];
        const [owner] = secret
          ? await db
              .select({ userId: ingestTokens.userId })
              .from(ingestTokens)
              .where(eq(ingestTokens.tokenHash, hash(secret)))
          : [];
        if (!owner) return c.json({ error: "unauthorized" }, 401);
        const { userId } = owner;
        if (await latestScreeningBlocked(db, userId)) return c.json({ error: "blocked" }, 403);
        const body = await readBody(c, healthBody);
        if (!body.ok) return body.response;
        const at = now();
        await db
          .update(ingestTokens)
          .set({ lastUsedAt: at })
          .where(eq(ingestTokens.userId, userId));

        const { stepsWeek, bedTime, wakeTime, weightKg, weightDay } = body.data;
        // What was kept and what was not, by name only: the answer never repeats his numbers.
        const saved: string[] = [];
        const skipped: string[] = [];
        if (stepsWeek !== undefined) {
          await recordSteps(db, userId, at, Math.round(stepsWeek / 7));
          saved.push("steps");
        }
        if (bedTime !== undefined || wakeTime !== undefined) {
          const sleep = sleepBody.safeParse({ bedTime, wakeTime });
          const kept = sleep.success && (await recordSleep(db, userId, at, sleep.data));
          (kept ? saved : skipped).push("sleep");
        }
        if (weightKg !== undefined) {
          // A Shortcut that sends the newest sample every day must not turn last week's weight
          // into today's weigh-in: the sample's own day has to be today. No profile: skipped.
          const kept =
            weightDay === localDate(at) && (await recordWeighIn(db, userId, at, { kg: weightKg }));
          (kept ? saved : skipped).push("weight");
        }
        if (saved.length + skipped.length === 0)
          return c.json({ error: "invalid", message: "Chưa có số nào được gửi lên" }, 422);
        return c.json({ saved, skipped });
      })
  );
}
