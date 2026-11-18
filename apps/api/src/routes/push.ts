import { createECDH } from "node:crypto";
import { profiles, pushSubscriptions } from "@forge/db";
import { REMINDERS } from "@forge/engine";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { testPayload } from "../push/messages.ts";
import { isPushEndpoint, type PushSender, sendToUser } from "../push/send.ts";

/** web-push can only encrypt to an uncompressed point on P-256 (65 bytes, 0x04 first). */
function isP256Point(x: string): boolean {
  const key = Buffer.from(x, "base64url");
  if (key.length !== 65 || key[0] !== 0x04) return false;
  try {
    const ecdh = createECDH("prime256v1");
    ecdh.generateKeys();
    ecdh.computeSecret(key); // throws for a point off the curve
  } catch {
    return false;
  }
  return true;
}

// One message for every way a subscription can be malformed.
const bad = { error: "Đăng ký thông báo không hợp lệ" };

const subscribeBody = z.object(
  {
    endpoint: z.string(bad).refine(isPushEndpoint, bad),
    // iPhone's PushSubscription.toJSON() always carries expirationTime: null.
    expirationTime: z.number(bad).nullable().optional(),
    keys: z.object(
      {
        p256dh: z
          .string(bad)
          .regex(/^[A-Za-z0-9_-]{80,100}={0,2}$/, bad)
          .refine(isP256Point, bad),
        auth: z
          .string(bad)
          .regex(/^[A-Za-z0-9_-]{16,32}={0,2}$/, bad)
          .refine((x) => Buffer.from(x, "base64url").length >= 16, bad),
      },
      bad,
    ),
  },
  bad,
);
const unsubscribeBody = z.object({ endpoint: z.string(bad) }, bad);

// The morning hour of Cài đặt › Nhắc nhở: "HH:MM" inside REMINDERS.morning, or null for Forge's
// own (07:00, or the usual wake time the sleep logs show when later). "HH:MM" strings of one
// length compare as times.
const badHour = {
  error: `Chọn giờ nhắc từ ${REMINDERS.morning.earliest} tới ${REMINDERS.morning.latest}`,
};
const reminderTimeBody = z.object(
  {
    reminderTime: z
      .string(badHour)
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, badHour)
      .refine((t) => t >= REMINDERS.morning.earliest && t <= REMINDERS.morning.latest, badHour)
      .nullable(),
  },
  badHour,
);

type PushVars = AuthVars & {
  Variables: { push: PushSender; vapidPublicKey: string };
};

export function pushRoutes(deps: AppDeps) {
  const { db, now } = deps;
  // Read at request time: tests swap deps.push after createApp.
  const pushOn = createMiddleware<PushVars>(async (c, next) => {
    const { push } = deps;
    const vapid = deps.env.VAPID;
    if (!push || !vapid) {
      return c.json({ error: "push_off", message: "Thông báo đẩy chưa bật trên máy chủ" }, 404);
    }
    c.set("push", push);
    // Only the public key travels with the request; the private key stays in env.
    c.set("vapidPublicKey", vapid.publicKey);
    await next();
  });
  const guard = [requireUser(deps), requireNotBlocked(deps), pushOn] as const;

  return (
    new Hono<PushVars>()
      .get("/push/key", ...guard, (c) => c.json({ publicKey: c.var.vapidPublicKey }))
      // The hour the morning reminders start at (weigh-in, Monday's check-in); null = Forge's own.
      .get("/push/reminder-time", ...guard, async (c) => {
        const [row] = await db
          .select({ reminderTime: profiles.reminderTime })
          .from(profiles)
          .where(eq(profiles.userId, c.var.user.id));
        return c.json({ reminderTime: row?.reminderTime ?? null });
      })
      .put("/push/reminder-time", ...guard, async (c) => {
        const body = await readBody(c, reminderTimeBody);
        if (!body.ok) return body.response;
        const [saved] = await db
          .update(profiles)
          .set({ reminderTime: body.data.reminderTime })
          .where(eq(profiles.userId, c.var.user.id))
          .returning({ reminderTime: profiles.reminderTime });
        if (!saved) return c.json({ error: "no_profile", message: "Cần điền hồ sơ trước" }, 409);
        return c.json(saved);
      })
      .post("/push/subscriptions", ...guard, async (c) => {
        const body = await readBody(c, subscribeBody);
        if (!body.ok) return body.response;
        const { endpoint, keys } = body.data;
        // One device = one endpoint: subscribing again (even from another account) moves the row.
        const set = {
          userId: c.var.user.id,
          p256dh: keys.p256dh,
          auth: keys.auth,
          lastSeenAt: now(),
        };
        await db
          .insert(pushSubscriptions)
          .values({ endpoint, ...set })
          .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set });
        return c.body(null, 204);
      })
      .delete("/push/subscriptions", ...guard, async (c) => {
        const body = await readBody(c, unsubscribeBody);
        if (!body.ok) return body.response;
        await db
          .delete(pushSubscriptions)
          .where(
            and(
              eq(pushSubscriptions.endpoint, body.data.endpoint),
              eq(pushSubscriptions.userId, c.var.user.id),
            ),
          );
        return c.body(null, 204);
      })
      // ponytail: every press signs a fresh VAPID JWT, while Apple wants it refreshed at most once an
      // hour. Fine for a one-owner app and a test button; upgrade path: allow one test per user per
      // 60 s. Not written to push_log: a test is not a reminder.
      .post("/push/test", ...guard, async (c) => {
        const sent = await sendToUser(db, c.var.push, c.var.user.id, testPayload(deps.env.ORIGIN), {
          ttl: 60,
          topic: "test",
        });
        return c.json({ sent });
      })
  );
}
