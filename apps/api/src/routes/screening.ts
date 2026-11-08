import { type DbOrTx, screenings } from "@forge/db";
import { nutritionLimits, rescreen, screen } from "@forge/engine";
import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { readBody } from "../http/body.ts";
import { rescreenTargets } from "../nutrition/targets.ts";

const screeningBody = z.object({
  answers: z.object({
    // No 18+ floor here: screen() turns a minor into status "blocked", which must be stored.
    age: z.number().int().min(0).max(130),
    exercisesRegularly: z.boolean(),
    knownDisease: z.boolean(),
    symptoms: z.boolean(),
    pregnantOrBreastfeeding: z.boolean(),
    insulinOrSulfonylurea: z.boolean(),
    kidneyDisease: z.boolean(),
  }),
  attestedClearance: z.boolean(),
});

const latestRow = (db: DbOrTx, userId: string) =>
  db
    .select()
    .from(screenings)
    .where(eq(screenings.userId, userId))
    .orderBy(desc(screenings.createdAt))
    .limit(1);

export function screeningRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>()
    .get("/screening/latest", requireUser(deps), async (c) => {
      const [row] = await latestRow(db, c.var.user.id);
      return c.json({
        screening: row
          ? {
              answers: row.answers,
              // Today's rules on the stored answers: a rule change reaches a row answered before it.
              ...(rescreen(row) ?? { status: row.status, limits: row.limits }),
              attested: row.attestedAt !== null,
            }
          : null,
      });
    })
    .post("/screening", requireUser(deps), async (c) => {
      const body = await readBody(c, screeningBody);
      if (!body.ok) return body.response;
      const { answers, attestedClearance } = body.data;
      const { status, limits } = screen(answers, attestedClearance);
      const userId = c.var.user.id;
      const t = now();
      await db.transaction(async (tx) => {
        const [before] = await latestRow(tx, userId);
        await tx.insert(screenings).values({
          userId,
          answers,
          status,
          limits,
          attestedAt: attestedClearance ? t : null,
          createdAt: t,
        });
        if (before)
          await rescreenTargets(
            tx,
            userId,
            t,
            nutritionLimits(before),
            nutritionLimits({ limits, answers }),
          );
      });
      return c.json({ status, limits });
    });
}
