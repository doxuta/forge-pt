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
    // web-push turns this into a socket idle timeout, not a total deadline: see SEND_DEADLINE_MS.
    timeout: 5_000,
  };
}

/** Hard cap on one send, whatever the socket does (a stalled service idles twice the timeout). */
export const SEND_DEADLINE_MS = 8_000;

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
  deadlineMs = SEND_DEADLINE_MS,
): PushSender {
  return async (to, payload, opts) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer in ${deadlineMs} ms`)), deadlineMs);
    });
    try {
      await Promise.race([
        send(
          { endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } },
          payload,
          pushOptions(v, opts),
        ),
        deadline,
      ]);
      return "sent";
    } catch (err) {
      if (isGone(err)) return "gone";
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };
}

/**
 * Sends to every device of the user at once, so one stalled device holds the others for no longer
 * than its own deadline. Deletes gone subscriptions; logs and skips other errors.
 */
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
  const reasonOf = (err: unknown) => (err instanceof Error ? err.message : String(err));
  const results = await Promise.all(
    subs.map(async (s) => {
      // The endpoint path is a bearer capability: log the host only.
      const host = new URL(s.endpoint).host;
      let outcome: "sent" | "gone";
      try {
        outcome = await push(s, payload, opts);
      } catch (err) {
        console.error(`forge push: sending to ${host} failed: ${reasonOf(err)}`);
        return 0;
      }
      if (outcome === "sent") return 1;
      try {
        await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
      } catch (err) {
        console.error(
          `forge push: deleting the gone subscription on ${host} failed: ${reasonOf(err)}`,
        );
      }
      return 0;
    }),
  );
  return results.reduce<number>((n, x) => n + x, 0);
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
