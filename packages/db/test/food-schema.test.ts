import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";
import { schema } from "../src/client.ts";
import {
  createTestDb,
  foodLogItems,
  migrationsFolder,
  runMigrations,
  users,
  weighIns,
} from "../src/index.ts";

async function seed() {
  const db = await createTestDb();
  const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
  return { db, userId: u!.id };
}

const row = (userId: string, patch: Partial<typeof foodLogItems.$inferInsert> = {}) => ({
  id: crypto.randomUUID(),
  userId,
  day: "2026-11-02",
  loggedAt: new Date("2026-11-02T05:00:00Z"),
  foodId: "pho-bo",
  name: "Phở bò",
  size: "M" as const,
  quantity: 1,
  kcal: 485,
  proteinG: 29,
  fatG: 11,
  carbG: 67,
  estimate: true,
  ...patch,
});

describe("food_log_items", () => {
  it("stores a line with numbers as numbers and keeps one row per client id", async () => {
    const { db, userId } = await seed();
    const line = row(userId, { quantity: 1.5, proteinG: 43.5 });
    await db.insert(foodLogItems).values(line);
    const [stored] = await db.select().from(foodLogItems);
    expect(stored).toMatchObject({
      day: "2026-11-02",
      quantity: 1.5,
      kcal: 485,
      proteinG: 43.5,
      fatG: 11,
      deletedAt: null,
    });
    expect(stored!.createdAt).toBeInstanceOf(Date);
    const again = await db
      .insert(foodLogItems)
      .values(line)
      .onConflictDoNothing({ target: foodLogItems.id })
      .returning();
    expect(again).toEqual([]);
    await expect(db.insert(foodLogItems).values(line)).rejects.toThrow();
  });

  it("takes a custom entry without size, fat or carb", async () => {
    const { db, userId } = await seed();
    await db.insert(foodLogItems).values(
      row(userId, {
        foodId: null,
        size: null,
        name: "Bánh bò nhà làm",
        fatG: null,
        carbG: null,
        estimate: false,
      }),
    );
    const [stored] = await db.select().from(foodLogItems);
    expect(stored).toMatchObject({ foodId: null, size: null, fatG: null, carbG: null });
  });

  it("refuses values the API never sends", async () => {
    const { db, userId } = await seed();
    const put = (patch: Partial<typeof foodLogItems.$inferInsert>) =>
      db.insert(foodLogItems).values(row(userId, patch));
    await expect(put({ size: "XL" as "M" })).rejects.toThrow();
    await expect(put({ quantity: 0.4 })).rejects.toThrow();
    await expect(put({ quantity: 10.5 })).rejects.toThrow();
    await expect(put({ kcal: -1 })).rejects.toThrow();
    await expect(put({ kcal: 20001 })).rejects.toThrow();
    await expect(put({ proteinG: -0.1 })).rejects.toThrow();
    await expect(put({ fatG: -1 })).rejects.toThrow();
    await expect(put({ name: "" })).rejects.toThrow();
    await expect(put({ name: "x".repeat(61) })).rejects.toThrow();
    // a store dish has a size, a custom entry has none
    await expect(put({ size: null })).rejects.toThrow();
    await expect(put({ foodId: null })).rejects.toThrow();
    await put({ quantity: 10, kcal: 20000, name: "x".repeat(60) });
    await put({ quantity: 0.5, kcal: 0 });
  });

  it("indexes lines by user and day, and goes when the user goes", async () => {
    const { db, userId } = await seed();
    await db.insert(foodLogItems).values(row(userId));
    const idx = (await db.execute(
      sql`select indexdef from pg_indexes where indexname = 'food_log_items_user_id_day_idx'`,
    )) as unknown as { rows: Array<{ indexdef: string }> };
    expect(idx.rows[0]?.indexdef).toContain("(user_id, day)");
    await db.delete(users).where(eq(users.id, userId));
    expect(await db.select().from(foodLogItems)).toEqual([]);
  });
});

describe("food_log migration", () => {
  it("upgrades a database that stopped before it, keeping existing rows", async () => {
    // The live database is at the migration before this one: rebuild that state from a copy of
    // the folder without food_log and the ones after it.
    const dir = mkdtempSync(join(tmpdir(), "forge-migrations-"));
    try {
      cpSync(migrationsFolder, dir, { recursive: true });
      const journalPath = join(dir, "meta", "_journal.json");
      const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
        entries: Array<{ tag: string; when: number }>;
      };
      const at = journal.entries.findIndex((e) => e.tag.endsWith("_food_log"));
      expect(at).toBeGreaterThan(0);
      // drizzle applies only migrations newer than the last one recorded
      expect(journal.entries[at]!.when).toBeGreaterThan(journal.entries[at - 1]!.when);
      journal.entries = journal.entries.slice(0, at);
      writeFileSync(journalPath, JSON.stringify(journal));

      const db = drizzle(new PGlite(), { schema });
      await migrate(db, { migrationsFolder: dir });
      const [u] = await db.insert(users).values({ displayName: "Tài" }).returning();
      await db.insert(weighIns).values({ userId: u!.id, day: "2026-10-28", kg: 70, status: "ok" });
      const before = await db.execute(sql`select to_regclass('food_log_items') as t`);
      expect(before.rows[0]).toEqual({ t: null });

      await runMigrations(db);
      await runMigrations(db);
      await db.insert(foodLogItems).values(row(u!.id));
      expect(await db.select().from(foodLogItems)).toHaveLength(1);
      expect(await db.select().from(weighIns)).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
