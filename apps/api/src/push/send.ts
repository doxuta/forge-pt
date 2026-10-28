import { type Db, pushSubscriptions } from "@forge/db";
import { eq } from "drizzle-orm";
import webpush from "web-push";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
type SendOptions = { ttl: number; topic: string };
type Vapid = { publicKey: string; privateKey: string; subject: string };

/** "gone": the push service dropped the subscription; the caller deletes it. */
export type PushSender = (
  to: PushTarget,
  payload: string,
  opts: SendOptions,
) => Promise<"sent" | "gone">;

export function pushOptions(v: Vapid, opts: SendOptions): webpush.RequestOptions {
  return {
    vapidDetails: { subject: v.subject, publicKey: v.publicKey, privateKey: v.privateKey },
    TTL: opts.ttl,
    urgency: "high",
    topic: opts.topic,
    timeout: 10_000,
  };
}

/**
 * 404/410: the subscription expired or was removed. 403 VapidPkHashMismatch (Apple): it was made
 * with another VAPID key, so it can never be sent to again.
 */
function isGone(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const { statusCode, body } = err as { statusCode?: unknown; body?: unknown };
  return (
    statusCode === 404 ||
    statusCode === 410 ||
    (statusCode === 403 && String(body).includes("VapidPkHashMismatch"))
  );
}

export function createPushSender(
  v: Vapid,
  send: typeof webpush.sendNotification = webpush.sendNotification,
): PushSender {
  return async (to, payload, opts) => {
    try {
      await send(
        { endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } },
        payload,
        pushOptions(v, opts),
      );
      return "sent";
    } catch (err) {
      if (isGone(err)) return "gone";
      throw err;
    }
  };
}

/** Sends to every device of the user. Deletes gone subscriptions; logs and skips other errors. */
export async function sendToUser(
  db: Db,
  push: PushSender,
  userId: string,
  payload: string,
  opts: SendOptions,
): Promise<number> {
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));
  let sent = 0;
  for (const s of subs) {
    try {
      if ((await push(s, payload, opts)) === "sent") sent++;
      else await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
    } catch (err) {
      // The endpoint path is a bearer capability: log the host only.
      const reason = err instanceof Error ? err.message : String(err);
      console.error(`forge push: sending to ${new URL(s.endpoint).host} failed: ${reason}`);
    }
  }
  return sent;
}

const PUSH_HOSTS = [
  "web.push.apple.com",
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
];

/** Allowlist of push services (the API is public, so an arbitrary endpoint would be SSRF). */
export function isPushEndpoint(url: string): boolean {
  if (url.length > 1024 || !URL.canParse(url)) return false;
  const u = new URL(url);
  return (
    u.protocol === "https:" &&
    u.port === "" &&
    (PUSH_HOSTS.includes(u.hostname) || u.hostname.endsWith(".push.apple.com"))
  );
}
