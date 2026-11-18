import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { restPayload } from "../push/messages.ts";
import { sendToUser } from "../push/send.ts";

// The longest rest the app plans is a few minutes; nothing may park a timer for longer.
const MAX_AHEAD_MS = 15 * 60_000;
const bad = { error: "Giờ hết nghỉ không hợp lệ" };
const restBody = z.object({ endsAt: z.number(bad).int(bad), sessionId: z.uuid(bad) }, bad);

/**
 * "Hết giờ nghỉ" by push: a phone locked between two sets cannot beep (iOS stops the page), so
 * when a rest starts the app asks for a push at its end, and takes the ask back when the rest is
 * skipped, the next set starts, or the screen is being watched as the rest runs out.
 * ponytail: one timer per user in this process's memory, lost on a restart (a deploy mid-rest
 * costs one notice). Upgrade path: a table the tick reads, if rests ever need to survive that.
 */
export function restPushRoutes(deps: AppDeps) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const cancel = (userId: string) => {
    clearTimeout(timers.get(userId));
    timers.delete(userId);
  };
  const guard = [requireUser(deps), requireNotBlocked(deps)] as const;

  return new Hono<AuthVars>()
    .put("/push/rest", ...guard, async (c) => {
      const body = await readBody(c, restBody);
      if (!body.ok) return body.response;
      const userId = c.var.user.id;
      const wait = body.data.endsAt - deps.now().getTime();
      if (wait < 0 || wait > MAX_AHEAD_MS)
        return c.json({ error: "invalid", message: bad.error }, 422);
      cancel(userId);
      const timer = setTimeout(() => {
        timers.delete(userId);
        // Read when it fires: push may be off on this server.
        const { push } = deps;
        if (!push) return;
        // A minute: a notice that arrives later than that is about a rest long over.
        sendToUser(deps.db, push, userId, restPayload(deps.env.ORIGIN, body.data.sessionId), {
          ttl: 60,
          topic: "rest",
        }).catch((e) => console.error("forge rest push", e));
      }, wait);
      // Never holds a shutdown open.
      timer.unref();
      timers.set(userId, timer);
      return c.body(null, 204);
    })
    .delete("/push/rest", ...guard, (c) => {
      cancel(c.var.user.id);
      return c.body(null, 204);
    });
}
