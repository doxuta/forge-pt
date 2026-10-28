import { weeklyNotes } from "@forge/db";
import { NOTE_FALLBACK, type Reason, weekStartLocal } from "@forge/engine";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { currentFacts, factsHash } from "../ai/weekly-note.ts";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";

type WeeklyNote = { text: string; by: "ai" | "forge"; reasons: Reason[] };

const reasons: Reason[] = [{ ruleId: "checkin.ai_comment" }];

export function checkinRoutes(deps: AppDeps) {
  const { db, now } = deps;
  // Never waits on AI: the note is written by the tick and only read here.
  return new Hono<AuthVars>().get(
    "/checkin/note",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      const user = c.var.user;
      const at = now();
      // Loads targets first, so a missing profile answers 409 like the other check-in routes.
      const facts = await currentFacts(db, user.id, at);
      const [row] =
        user.aiEnabled && facts
          ? await db
              .select({ text: weeklyNotes.text, factsHash: weeklyNotes.factsHash })
              .from(weeklyNotes)
              .where(
                and(eq(weeklyNotes.userId, user.id), eq(weeklyNotes.weekStart, weekStartLocal(at))),
              )
          : [];
      // A note written for other facts (an intake answer, Hoàn tác) stays hidden until rewritten.
      const body: WeeklyNote =
        facts && row?.text && row.factsHash === factsHash(facts)
          ? { text: row.text, by: "ai", reasons }
          : { text: NOTE_FALLBACK, by: "forge", reasons };
      return c.json(body);
    },
  );
}
