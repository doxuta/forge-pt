import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { describe, expect, it } from "vitest";
import { createTestDb, passkeys, runMigrations, users, webauthnChallenges } from "../src/index.ts";
import * as schema from "../src/schema/auth.ts";

const exp = new Date("2026-11-04T00:00:00Z");

describe("migrations", () => {
  it("runMigrations applies to a fresh database and is idempotent", async () => {
    const db = drizzle(new PGlite(), { schema });
    await runMigrations(db);
    await runMigrations(db);
    const res = await db.execute("select count(*)::int as n from users");
    expect(res.rows[0]).toEqual({ n: 0 });
  });

  it("enforces the role and challenge kind checks", async () => {
    const db = await createTestDb();
    await expect(
      db.insert(users).values({ displayName: "x", role: "admin" as "owner" }),
    ).rejects.toThrow();
    await expect(
      db
        .insert(webauthnChallenges)
        .values({ challenge: "c", kind: "other" as "login", expiresAt: exp }),
    ).rejects.toThrow();
  });

  it("round-trips bytea, bigint counter and transports", async () => {
    const db = await createTestDb();
    const [u] = await db.insert(users).values({ displayName: "x" }).returning();
    await db.insert(passkeys).values({
      id: "c",
      userId: u!.id,
      publicKey: new Uint8Array([1, 2, 255]),
      counter: 5,
      transports: ["internal", "hybrid"],
    });
    const [p] = await db.select().from(passkeys);
    expect([...p!.publicKey]).toEqual([1, 2, 255]);
    expect(p!.counter).toBe(5);
    expect(p!.transports).toEqual(["internal", "hybrid"]);
  });
});
