import { createTestDb, invites, users } from "@forge/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { checkInvite, consumeInvite, createInvite, parseInviteArgs } from "../src/auth/invites.ts";
import { parseEnv } from "../src/env.ts";

const t0 = new Date("2026-10-28T00:00:00Z");
const days = (n: number) => new Date(t0.getTime() + n * 86_400_000);

async function addUser(db: Awaited<ReturnType<typeof createTestDb>>, displayName: string) {
  const [u] = await db.insert(users).values({ displayName, role: "member" }).returning();
  return u!;
}

describe("invite CLI arguments", () => {
  it("accepts a role and note, with or without the -- that pnpm forwards", () => {
    expect(parseInviteArgs(["--", "--role", "owner", "--note", "chủ dự án"])).toEqual({
      role: "owner",
      note: "chủ dự án",
    });
    expect(parseInviteArgs(["--role", "member"])).toEqual({ role: "member", note: undefined });
  });

  it("refuses a missing or unknown role, unknown options and positionals", () => {
    for (const args of [[], ["--role", "admin"], ["--role", "owner", "--x"], ["owner"]]) {
      expect(parseInviteArgs(args)).toBeNull();
    }
  });
});

describe("invites", () => {
  it("is valid until it expires after 7 days", async () => {
    const db = await createTestDb();
    const { code } = await createInvite(db, { role: "owner", now: t0 });
    expect(await checkInvite(db, code, days(6))).toBe("valid");
    expect(await checkInvite(db, code, days(8))).toBe("expired");
    expect(await checkInvite(db, "nope", t0)).toBe("missing");
  });

  it("stores only the sha256 hash of a 32-byte base64url code", async () => {
    const db = await createTestDb();
    const { code } = await createInvite(db, { role: "member", note: "Bạn A", now: t0 });
    expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const rows = await db.select().from(invites);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]!.codeHash).not.toBe(code);
    expect(rows[0]).toMatchObject({ role: "member", note: "Bạn A", usedAt: null });
    expect(rows[0]!.expiresAt).toEqual(days(7));
  });

  it("honours a custom ttlDays", async () => {
    const db = await createTestDb();
    const { code } = await createInvite(db, { role: "member", now: t0, ttlDays: 1 });
    expect(await checkInvite(db, code, days(0.5))).toBe("valid");
    expect(await checkInvite(db, code, days(2))).toBe("expired");
  });

  it("can be consumed exactly once even under concurrent use", async () => {
    const db = await createTestDb();
    const a = await addUser(db, "A");
    const b = await addUser(db, "B");
    const { code } = await createInvite(db, { role: "owner", now: t0 });
    const results = await Promise.all([
      consumeInvite(db, code, a.id, t0),
      consumeInvite(db, code, b.id, t0),
    ]);
    expect(results.filter(Boolean)).toEqual([{ role: "owner" }]);
    expect(await checkInvite(db, code, t0)).toBe("used");
  });

  it("records who used it and when", async () => {
    const db = await createTestDb();
    const a = await addUser(db, "A");
    const { code } = await createInvite(db, { role: "member", now: t0 });
    await consumeInvite(db, code, a.id, days(1));
    const [row] = await db.select().from(invites).where(eq(invites.role, "member"));
    expect(row).toMatchObject({ usedBy: a.id, usedAt: days(1) });
  });

  it("refuses to consume an expired or unknown code", async () => {
    const db = await createTestDb();
    const a = await addUser(db, "A");
    const { code } = await createInvite(db, { role: "owner", now: t0 });
    expect(await consumeInvite(db, code, a.id, days(8))).toBeNull();
    expect(await consumeInvite(db, "nope", a.id, t0)).toBeNull();
    expect(await checkInvite(db, code, days(8))).toBe("expired");
  });

  it("works inside a transaction that rolls back", async () => {
    const db = await createTestDb();
    const a = await addUser(db, "A");
    const { code } = await createInvite(db, { role: "owner", now: t0 });
    await db
      .transaction(async (tx) => {
        expect(await consumeInvite(tx, code, a.id, t0)).toEqual({ role: "owner" });
        throw new Error("rollback");
      })
      .catch(() => {});
    expect(await checkInvite(db, code, t0)).toBe("valid");
  });
});

describe("GET /api/invites/:code", () => {
  const env = parseEnv({
    NODE_ENV: "test",
    DATABASE_URL: "postgres://x",
    ORIGIN: "http://localhost:5173",
    RP_ID: "localhost",
    AI_MODEL_DEFAULT: "m",
  });
  const ai = { ping: async () => "up" as const, chat: async () => "" };

  it("reports the invite status", async () => {
    const db = await createTestDb();
    const { code } = await createInvite(db, { role: "member", now: t0 });
    const at = (now: Date) => createApp({ db, env, ai, now: () => now });

    const valid = await at(t0).request(`/api/invites/${code}`);
    expect(valid.status).toBe(200);
    expect(await valid.json()).toEqual({ status: "valid" });

    const expired = await at(days(8)).request(`/api/invites/${code}`);
    expect(await expired.json()).toEqual({ status: "expired" });

    const missing = await at(t0).request("/api/invites/nope");
    expect(await missing.json()).toEqual({ status: "missing" });
  });
});
