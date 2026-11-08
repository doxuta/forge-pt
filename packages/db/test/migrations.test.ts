import { existsSync, readdirSync, readFileSync } from "node:fs";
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

  it("keeps the journal in the order production can apply", () => {
    // Drizzle skips any entry at or below the newest applied `when`, and says nothing.
    const dir = new URL("../migrations/", import.meta.url);
    const read = (file: string) => JSON.parse(readFileSync(new URL(`meta/${file}`, dir), "utf8"));
    const { entries } = read("_journal.json") as {
      entries: Array<{ idx: number; when: number; tag: string }>;
    };
    expect(entries.map((e) => e.idx)).toEqual(entries.map((_, i) => i));
    for (const [i, e] of entries.entries()) {
      expect(e.tag.startsWith(String(i).padStart(4, "0")), e.tag).toBe(true);
      expect(existsSync(new URL(`${e.tag}.sql`, dir)), e.tag).toBe(true);
      if (i > 0) expect(e.when, e.tag).toBeGreaterThan((entries[i - 1] as { when: number }).when);
    }
    // Production has applied through this one: it stays as it is.
    expect(entries.find((e) => e.tag === "0014_session_paused_ms")?.when).toBe(1793753719246);
    // Each snapshot follows the one before it, so generate sees no drift.
    let prev: string | undefined;
    for (const [i] of entries.entries()) {
      const snap = read(`${String(i).padStart(4, "0")}_snapshot.json`);
      if (prev) expect(snap.prevId, String(i)).toBe(prev);
      prev = snap.id;
    }
  });

  it("keeps the measurements when the shoulder joins the site check", async () => {
    const dir = new URL("../migrations/", import.meta.url);
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const at = files.findIndex((f) => f.endsWith("_shoulder_girth.sql"));
    const pg = new PGlite();
    const run = (f: string) => pg.exec(readFileSync(new URL(f, dir), "utf8"));
    for (const f of files.slice(0, at)) await run(f);
    await pg.exec(
      `insert into users (id, display_name) values ('00000000-0000-0000-0000-000000000001', 'x');
       insert into body_measurements (user_id, day, site, cm) values
         ('00000000-0000-0000-0000-000000000001', '2026-11-03', 'chest', 82),
         ('00000000-0000-0000-0000-000000000001', '2026-11-03', 'ankle', 20);`,
    );
    const shoulder =
      "insert into body_measurements (user_id, day, site, cm) values ('00000000-0000-0000-0000-000000000001', '2026-11-03', 'shoulder', 110)";
    await expect(pg.exec(shoulder)).rejects.toThrow();
    await run(files[at] as string);
    await pg.exec(shoulder);
    const rows = await pg.query(
      "select site, cm::float as cm from body_measurements order by site",
    );
    expect(rows.rows).toEqual([
      { site: "ankle", cm: 20 },
      { site: "chest", cm: 82 },
      { site: "shoulder", cm: 110 },
    ]);
    await expect(
      pg.exec(shoulder.replace("'shoulder'", "'belly'").replace("2026-11-03", "2026-11-04")),
    ).rejects.toThrow();
  });

  it("gives a full gym the three new pieces once, and nobody else anything (spec §4.8)", async () => {
    const dir = new URL("../migrations/", import.meta.url);
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const at = files.findIndex((f) => f.endsWith("_full_gym_new_equipment.sql"));
    const pg = new PGlite();
    const run = (f: string) => pg.exec(readFileSync(new URL(f, dir), "utf8"));
    for (const f of files.slice(0, at)) await run(f);
    // The 23 ids before E2.
    const old = (
      "barbell squat_rack bench incline_bench dumbbells cable lat_pulldown seated_row leg_press " +
      "leg_extension leg_curl smith pullup_bar dip_bars chest_press shoulder_press pec_deck " +
      "hack_squat calf_machine ez_bar kettlebell plyo_box bodyweight"
    ).split(" ");
    expect(old).toHaveLength(23);
    const owns: Record<string, string[]> = {
      full: old,
      short: old.filter((q) => q !== "plyo_box"),
      rope: [...old, "jump_rope"],
    };
    const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
    for (const [n, [name, ids]] of Object.entries(owns).entries()) {
      await pg.exec(`insert into users (id, display_name) values ('${id(n)}', '${name}')`);
      for (const q of ids) await pg.exec(`insert into user_equipment values ('${id(n)}', '${q}')`);
    }
    const added = async () =>
      (
        await pg.query<{ name: string; ids: string[] }>(
          `select u.display_name as name, array_agg(e.equipment_id order by e.equipment_id) as ids
           from user_equipment e join users u on u.id = e.user_id
           where e.equipment_id not in (${old.map((q) => `'${q}'`).join(", ")})
           group by u.display_name order by 1`,
        )
      ).rows;
    await run(files[at] as string);
    const after = await added();
    expect(after).toEqual([
      { name: "full", ids: ["ab_wheel", "jump_rope", "medicine_ball"] },
      { name: "rope", ids: ["ab_wheel", "jump_rope", "medicine_ball"] },
    ]);
    // Nothing taken away, and a re-run changes nothing.
    const count = async () =>
      (await pg.query<{ n: number }>("select count(*)::int as n from user_equipment")).rows[0]?.n;
    expect(await count()).toBe(23 + 22 + 24 + 3 + 2);
    await run(files[at] as string);
    expect(await added()).toEqual(after);
    expect(await count()).toBe(23 + 22 + 24 + 3 + 2);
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
