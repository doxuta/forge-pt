import { screenings } from "@forge/db";
import { screen } from "@forge/engine";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { readBody } from "../http/body.ts";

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

export function screeningRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>().post("/screening", requireUser(deps), async (c) => {
    const body = await readBody(c, screeningBody);
    if (!body.ok) return body.response;
    const { answers, attestedClearance } = body.data;
    const { status, limits } = screen(answers, attestedClearance);
    const t = now();
    await db.insert(screenings).values({
      userId: c.var.user.id,
      answers,
      status,
      limits,
      attestedAt: attestedClearance ? t : null,
      createdAt: t,
    });
    return c.json({ status, limits });
  });
}
