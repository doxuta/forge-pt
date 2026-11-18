import { type Db, users } from "@forge/db";
import { eq } from "drizzle-orm";
import { opsPayload } from "./messages.ts";
import { type PushSender, sendToUser } from "./send.ts";

/** Longest line a notification shows whole on a lock screen. */
const MAX_CHARS = 200;

/**
 * A line about the server itself (it was down, the nightly backup did not finish) to every
 * owner's devices; members never get these. Returns how many devices took it. Called by the
 * host's watcher through ops-notify.ts, never over HTTP: the API is public.
 */
export async function notifyOwners(
  db: Db,
  push: PushSender,
  origin: string,
  body: string,
): Promise<number> {
  const owners = await db.select({ id: users.id }).from(users).where(eq(users.role, "owner"));
  const payload = opsPayload(body.trim().slice(0, MAX_CHARS), origin);
  // Kept for six hours for a phone that is off; one topic, so a newer line replaces a waiting one.
  const sent = await Promise.all(
    owners.map((o) => sendToUser(db, push, o.id, payload, { ttl: 6 * 3600, topic: "ops" })),
  );
  return sent.reduce((n, x) => n + x, 0);
}
