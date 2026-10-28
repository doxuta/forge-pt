import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { type Db, migrationsFolder, schema } from "./client.ts";

// Migrating a fresh PGlite per test is the slow part (all migrations, every call). Migrate one
// template per worker lazily, then clone it: each clone is an isolated, fully migrated database.
let template: Promise<PGlite> | undefined;

function migratedTemplate(): Promise<PGlite> {
  template ??= (async () => {
    const pg = new PGlite();
    await migrate(drizzle(pg, { schema }), { migrationsFolder });
    return pg;
  })();
  return template;
}

/** Fresh in-memory Postgres (PGlite) with all migrations applied. No Docker needed. */
export async function createTestDb(): Promise<Db> {
  // clone() is typed PGliteInterface but returns a PGlite, which is what drizzle's types want.
  const clone = (await (await migratedTemplate()).clone()) as PGlite;
  return drizzle(clone, { schema });
}
