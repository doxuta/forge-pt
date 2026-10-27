import { createHash, randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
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

/** The invite behind a code with its status, or null when the code is unknown. */
export async function getInvite(
  db: DbOrTx,
  code: string,
  now: Date,
): Promise<{ id: string; status: "valid" | "used" | "expired" } | null> {
  const [row] = await db
    .select({ id: invites.id, usedAt: invites.usedAt, expiresAt: invites.expiresAt })
    .from(invites)
    .where(eq(invites.codeHash, hashCode(code)));
  if (!row) return null;
  const status = row.usedAt ? "used" : row.expiresAt > now ? "valid" : "expired";
  return { id: row.id, status };
}

export async function checkInvite(
  db: DbOrTx,
  code: string,
  now: Date,
): Promise<"valid" | "used" | "expired" | "missing"> {
  return (await getInvite(db, code, now))?.status ?? "missing";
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

/** CLI arguments of scripts/create-invite.ts, or null when they are not usable. */
export function parseInviteArgs(args: string[]): { role: Role; note?: string } | null {
  try {
    const { values } = parseArgs({
      // pnpm forwards the `--` separator; parseArgs would treat it as "end of options".
      args: args.filter((a) => a !== "--"),
      options: { role: { type: "string" }, note: { type: "string" } },
    });
    if (values.role !== "owner" && values.role !== "member") return null;
    return { role: values.role, note: values.note };
  } catch {
    return null; // unknown option or stray positional
  }
}
