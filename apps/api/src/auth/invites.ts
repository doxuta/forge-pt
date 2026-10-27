import { createHash, randomBytes } from "node:crypto";
import { type DbOrTx, invites } from "@forge/db";
import { and, eq, gt, isNull } from "drizzle-orm";

type Role = "owner" | "member";

const DAY_MS = 86_400_000;

// Only the hash is stored, so a leaked database does not leak usable invite links.
const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");

export async function createInvite(
  db: DbOrTx,
  opts: { role: Role; note?: string; now: Date; ttlDays?: number },
): Promise<{ code: string }> {
  const code = randomBytes(32).toString("base64url");
  await db.insert(invites).values({
    codeHash: hashCode(code),
    role: opts.role,
    note: opts.note,
    expiresAt: new Date(opts.now.getTime() + (opts.ttlDays ?? 7) * DAY_MS),
  });
  return { code };
}

export async function checkInvite(
  db: DbOrTx,
  code: string,
  now: Date,
): Promise<"valid" | "used" | "expired" | "missing"> {
  const [row] = await db
    .select({ usedAt: invites.usedAt, expiresAt: invites.expiresAt })
    .from(invites)
    .where(eq(invites.codeHash, hashCode(code)));
  if (!row) return "missing";
  if (row.usedAt) return "used";
  return row.expiresAt > now ? "valid" : "expired";
}

/** Atomically claims an invite: one UPDATE, so concurrent callers cannot both win. */
export async function consumeInvite(
  db: DbOrTx,
  code: string,
  userId: string,
  now: Date,
): Promise<{ role: Role } | null> {
  const [row] = await db
    .update(invites)
    .set({ usedAt: now, usedBy: userId })
    .where(
      and(eq(invites.codeHash, hashCode(code)), isNull(invites.usedAt), gt(invites.expiresAt, now)),
    )
    .returning({ role: invites.role });
  return row ?? null;
}
