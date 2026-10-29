import { ifThenPlans, type PlanKind } from "@forge/db";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";

export type IfThen = { ifText: string; thenText: string };
type Plans = { action: IfThen | null; coping: IfThen | null };

const LENGTH = "Mỗi vế dài 1–120 ký tự";

/**
 * Trims, drops a leading "nếu"/"thì" (the UI already prints them) and trailing full stops. NFC
 * first, so a decomposed "ế" or "ì" still matches.
 */
const side = (lead: RegExp) =>
  z
    .string()
    .transform((s) =>
      s
        .normalize("NFC")
        .trim()
        .replace(lead, "")
        .replace(/[.。!]+$/, "")
        .trim(),
    )
    .pipe(z.string().min(1, LENGTH).max(120, LENGTH));

const ifThen = z.object({ ifText: side(/^nếu\s+/i), thenText: side(/^thì\s+/i) });
const plansBody = z.object({ action: ifThen.nullable(), coping: ifThen.nullable() });

const KINDS: readonly PlanKind[] = ["action", "coping"];

export function habitRoutes(deps: AppDeps) {
  const { db, now } = deps;
  const plansOf = async (userId: string): Promise<Plans> => {
    const rows = await db.select().from(ifThenPlans).where(eq(ifThenPlans.userId, userId));
    const pick = (kind: PlanKind): IfThen | null => {
      const row = rows.find((r) => r.kind === kind);
      return row ? { ifText: row.ifText, thenText: row.thenText } : null;
    };
    return { action: pick("action"), coping: pick("coping") };
  };
  return new Hono<AuthVars>()
    .get("/plans", requireUser(deps), requireNotBlocked(deps), async (c) =>
      c.json(await plansOf(c.var.user.id)),
    )
    .put("/plans", requireUser(deps), requireNotBlocked(deps), async (c) => {
      const body = await readBody(c, plansBody);
      if (!body.ok) return body.response;
      const userId = c.var.user.id;
      const at = now();
      await db.transaction(async (tx) => {
        for (const kind of KINDS) {
          const plan = body.data[kind];
          if (!plan) {
            await tx
              .delete(ifThenPlans)
              .where(and(eq(ifThenPlans.userId, userId), eq(ifThenPlans.kind, kind)));
            continue;
          }
          const set = { ifText: plan.ifText, thenText: plan.thenText, updatedAt: at };
          await tx
            .insert(ifThenPlans)
            .values({ userId, kind, ...set })
            .onConflictDoUpdate({ target: [ifThenPlans.userId, ifThenPlans.kind], set });
        }
      });
      return c.json(await plansOf(userId));
    });
}
