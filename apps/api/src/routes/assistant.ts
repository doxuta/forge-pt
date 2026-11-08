import { Hono } from "hono";
import { z } from "zod";
import { askAssistant } from "../ai/assistant.ts";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";

const TEXT = "Gõ câu hỏi, tối đa 1.000 ký tự";
const turn = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string({ error: TEXT }).normalize("NFC").trim().min(1, TEXT).max(1000, TEXT),
});
const name = z.string().min(1).max(100);
// Up to the DB's reps cap: a hold's seconds ride in reps (spec §4.7), and a 20–60 s plank's top
// must not turn the whole request away. ponytail: set_logs.reps keeps its CHECK of 100, so a plank
// held past 100 s cannot be logged; the catalog's ranges top out at 60. Upgrade path: a migration
// raising the CHECK, sync.ts, parseReps and this cap together.
const count = z.int().min(0).max(100);
const assistantBody = z.object({
  // The last 10 turns of today's chat, ending with the user's.
  messages: z
    .array(turn)
    .min(1)
    .max(10)
    .refine((ms) => ms.at(-1)?.role === "user", "Câu cuối phải là của bạn"),
  activeSession: z
    .object({
      exercises: z
        .array(
          z.object({
            exerciseId: name,
            nameVi: name,
            done: count,
            sets: count,
            next: z
              .object({
                loadKg: z.number().min(0).max(500).nullable(),
                reps: z.tuple([count, count]),
              })
              .nullable(),
          }),
        )
        .max(30),
    })
    .optional(),
  // The app's language on the phone: the reply and Forge's own lines follow it.
  lang: z.enum(["vi", "en"]).optional(),
  // Ẩn số is on: the reply speaks in words, not his figures.
  hidden: z.boolean().optional(),
  // No clock from the phone: the server's decides what "today" and "not yet" are.
});

export function assistantRoutes(deps: AppDeps) {
  return new Hono<AuthVars>().post(
    "/assistant",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      if (!c.var.user.aiEnabled)
        return c.json({ error: "ai_off", message: "AI đang tắt cho tài khoản này." }, 403);
      const body = await readBody(c, assistantBody);
      if (!body.ok) return body.response;
      const { messages, activeSession, lang, hidden } = body.data;
      return c.json(
        await askAssistant(deps, c.var.user.id, messages, activeSession, { lang, hidden }),
      );
    },
  );
}
