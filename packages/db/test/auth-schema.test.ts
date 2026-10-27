import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { authSessions, createTestDb, invites, passkeys, users } from "../src/index.ts";

const exp = new Date("2026-11-04T00:00:00Z");

describe("auth schema", () => {
  it("rejects duplicate invite code hashes", async () => {
    const db = await createTestDb();
    await db.insert(invites).values({ codeHash: "h1", role: "owner", expiresAt: exp });
    await expect(
      db.insert(invites).values({ codeHash: "h1", role: "member", expiresAt: exp }),
    ).rejects.toThrow();
  });

  it("cascades passkeys and sessions when a user is deleted, keeping the used invite", async () => {
    const db = await createTestDb();
    const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
    // Every registered user redeemed an invite.
    await db.insert(invites).values({
      codeHash: "h1",
      role: "owner",
      expiresAt: exp,
      usedAt: exp,
      usedBy: u!.id,
    });
    await db
      .insert(passkeys)
      .values({ id: "cred1", userId: u!.id, publicKey: new Uint8Array([1]) });
    await db.insert(authSessions).values({ userId: u!.id, tokenHash: "t1", expiresAt: exp });
    await db.delete(users).where(eq(users.id, u!.id));
    expect(await db.select().from(passkeys)).toHaveLength(0);
    expect(await db.select().from(authSessions)).toHaveLength(0);
    const [inv] = await db.select().from(invites);
    expect(inv).toMatchObject({ usedBy: null, usedAt: exp });
  });

  it("defaults aiEnabled to true", async () => {
    const db = await createTestDb();
    const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
    expect(u!.aiEnabled).toBe(true);
  });
});
