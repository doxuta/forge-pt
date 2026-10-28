import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { describe, expect, it } from "vitest";
import { schema } from "../src/client.ts";
import { createTestDb, passkeys, runMigrations, users, webauthnChallenges } from "../src/index.ts";

const exp = new Date("2026-11-04T00:00:00Z");

describe("migrations", () => {
  it("runMigrations applies to a fresh database and is idempotent", async () => {
    const db = drizzle(new PGlite(), { schema });
    await runMigrations(db);
    await runMigrations(db);
    const res = await db.execute("select count(*)::int as n from users");
    expect(res.rows[0]).toEqual({ n: 0 });
  });

  it("createTestDb returns isolated databases cloned from one migrated template", async () => {
    const a = await createTestDb();
    const b = await createTestDb();
    await a.insert(users).values({ displayName: "only-in-a" });
    expect(await a.select().from(users)).toHaveLength(1);
    expect(await b.select().from(users)).toHaveLength(0);
    // a database created after the insert must not see it either (template stays pristine)
    expect(await (await createTestDb()).select().from(users)).toHaveLength(0);
  });

  it("names each primary key after its own table", async () => {
    const db = drizzle(new PGlite(), { schema });
    await runMigrations(db);
    const res = await db.execute(
      "select conrelid::regclass::text as t, conname from pg_constraint where contype = 'p' and conrelid::regclass::text in ('sessions', 'auth_sessions') order by 1",
    );
    expect(res.rows).toEqual([
      { t: "auth_sessions", conname: "auth_sessions_pkey" },
      { t: "sessions", conname: "sessions_pkey" },
    ]);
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
