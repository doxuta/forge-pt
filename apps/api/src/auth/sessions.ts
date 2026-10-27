import { createHash, randomBytes } from "node:crypto";
import { authSessions, type DbOrTx, users } from "@forge/db";
import { and, eq, getTableColumns, gt } from "drizzle-orm";

export type User = typeof users.$inferSelect;

const DAY_MS = 86_400_000;
const RENEW_BELOW_MS = 15 * DAY_MS;

// Only the hash is stored, so a leaked database does not leak live session tokens.
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const addDays = (now: Date, days: number) => new Date(now.getTime() + days * DAY_MS);

export async function createSession(
  db: DbOrTx,
  userId: string,
  now: Date,
  ttlDays: number,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = addDays(now, ttlDays);
  await db.insert(authSessions).values({ userId, tokenHash: hashToken(token), expiresAt });
  return { token, expiresAt };
}

/**
 * Resolves a session token to its user. Sliding expiry: once fewer than 15 days remain, the
 * session is pushed to now + ttlDays and `renewedUntil` tells the caller to re-send the cookie.
 */
export async function getSessionUser(
  db: DbOrTx,
  token: string,
  now: Date,
  ttlDays: number,
): Promise<{ user: User; renewedUntil?: Date } | null> {
  const tokenHash = hashToken(token);
  const [row] = await db
    .select({ user: getTableColumns(users), expiresAt: authSessions.expiresAt })
    .from(authSessions)
    .innerJoin(users, eq(users.id, authSessions.userId))
    .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now)));
  if (!row) return null;
  if (row.expiresAt.getTime() - now.getTime() >= RENEW_BELOW_MS) return { user: row.user };
  const renewedUntil = addDays(now, ttlDays);
  await db
    .update(authSessions)
    .set({ expiresAt: renewedUntil, lastSeenAt: now })
    .where(eq(authSessions.tokenHash, tokenHash));
  return { user: row.user, renewedUntil };
}

export async function deleteSession(db: DbOrTx, token: string): Promise<void> {
  await db.delete(authSessions).where(eq(authSessions.tokenHash, hashToken(token)));
}
