import { type Db, users } from "@forge/db";
import { localDate } from "@forge/engine";
import { eq } from "drizzle-orm";
import { latestScreeningBlocked } from "../auth/screening-guard.ts";
import { loadHabit } from "../training/habit.ts";
import { gamePayload, opsPayload } from "./messages.ts";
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

/**
 * A match just ended on the owner's Mac (scripts/game-watch.sh): invite him to today's session,
 * only when one is expected and not done (habitStatus: a trained, excused or rest day is silent)
 * and the health screening does not hold him back. Returns how many devices took it. Once a day
 * is the caller's job.
 */
export async function nudgeAfterGame(
  db: Db,
  push: PushSender,
  origin: string,
  now: Date,
): Promise<number> {
  const owners = await db.select({ id: users.id }).from(users).where(eq(users.role, "owner"));
  let sent = 0;
  for (const o of owners) {
    if (await latestScreeningBlocked(db, o.id)) continue;
    if (!(await loadHabit(db, o.id, now))?.expectedToday) continue;
    // An hour: a nudge read much later is about a break that is over.
    sent += await sendToUser(db, push, o.id, gamePayload(origin, localDate(now)), {
      ttl: 3600,
      topic: "training",
    });
  }
  return sent;
}
