import { assistantNotes } from "@forge/db";
import { ASSISTANT_NOTES, type AssistantNote } from "@forge/engine";
import { and, asc, eq, count as rows } from "drizzle-orm";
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

const NOTE_TEXT = "Ghi chú cần từ 1 đến 200 ký tự";
const noteBody = z.object(
  {
    text: z
      .string({ error: NOTE_TEXT })
      .normalize("NFC")
      .transform((x) => x.replace(/\s+/g, " ").trim())
      .pipe(z.string().min(1, NOTE_TEXT).max(ASSISTANT_NOTES.maxChars, NOTE_TEXT)),
  },
  { error: NOTE_TEXT },
);

/**
 * What he told Hỏi Forge to remember: listed and deleted in Cài đặt, added by Áp dụng on a note
 * card. Not behind aiEnabled: with the AI off he can still read and delete what is kept.
 */
function noteRoutes(deps: AppDeps) {
  const { db } = deps;
  const guard = [requireUser(deps), requireNotBlocked(deps)] as const;
  const list = async (userId: string): Promise<AssistantNote[]> =>
    (
      await db
        .select()
        .from(assistantNotes)
        .where(eq(assistantNotes.userId, userId))
        .orderBy(asc(assistantNotes.createdAt))
    ).map((n) => ({ id: n.id, text: n.text, createdAt: n.createdAt.toISOString() }));
  return new Hono<AuthVars>()
    .get("/assistant/notes", ...guard, async (c) => c.json({ notes: await list(c.var.user.id) }))
    .post("/assistant/notes", ...guard, async (c) => {
      const body = await readBody(c, noteBody);
      if (!body.ok) return body.response;
      const userId = c.var.user.id;
      const have = await list(userId);
      // The same line again (a card applied twice) is kept once.
      if (!have.some((n) => n.text === body.data.text)) {
        // ponytail: count then insert, so two taps in the same millisecond could keep 21. One
        // owner, one phone; upgrade path: a per-user advisory lock.
        const [{ n = 0 } = {}] = await db
          .select({ n: rows() })
          .from(assistantNotes)
          .where(eq(assistantNotes.userId, userId));
        if (n >= ASSISTANT_NOTES.max)
          return c.json(
            {
              error: "notes_full",
              message: "Forge đang nhớ đủ 20 điều. Xoá bớt trong Cài đặt rồi thêm lại.",
            },
            409,
          );
        await db.insert(assistantNotes).values({ userId, text: body.data.text });
      }
      return c.json({ notes: await list(userId) });
    })
    .delete("/assistant/notes/:id", ...guard, async (c) => {
      const id = z.uuid().safeParse(c.req.param("id"));
      if (id.success)
        await db
          .delete(assistantNotes)
          .where(and(eq(assistantNotes.id, id.data), eq(assistantNotes.userId, c.var.user.id)));
      return c.json({ notes: await list(c.var.user.id) });
    });
}

export function assistantRoutes(deps: AppDeps) {
  return new Hono<AuthVars>()
    .route("/", noteRoutes(deps))
    .post("/assistant", requireUser(deps), requireNotBlocked(deps), async (c) => {
      if (!c.var.user.aiEnabled)
        return c.json({ error: "ai_off", message: "AI đang tắt cho tài khoản này." }, 403);
      const body = await readBody(c, assistantBody);
      if (!body.ok) return body.response;
      const { messages, activeSession, lang, hidden } = body.data;
      return c.json(
        await askAssistant(deps, c.var.user.id, messages, activeSession, { lang, hidden }),
      );
    });
}
