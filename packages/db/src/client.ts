import { fileURLToPath } from "node:url";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT, PgTransaction } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as auth from "./schema/auth.ts";
import * as body from "./schema/body.ts";
import * as habits from "./schema/habits.ts";
import * as nutrition from "./schema/nutrition.ts";
import * as profile from "./schema/profile.ts";
import * as training from "./schema/training.ts";

export const schema = { ...auth, ...profile, ...training, ...nutrition, ...habits, ...body };

type Schema = typeof schema;

/** Drizzle database shared by both drivers (postgres-js in prod, PGlite in tests). */
export type Db = PgDatabase<PgQueryResultHKT, Schema>;

/** A `Db` or the handle passed to `db.transaction(async (tx) => ...)`. */
export type DbOrTx =
  | Db
  | PgTransaction<PgQueryResultHKT, Schema, ExtractTablesWithRelations<Schema>>;

export const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

export function createDb(url: string): Db {
  return drizzle(postgres(url), { schema });
}

/**
 * Ends the postgres-js pool behind a Db from createDb, waiting up to 5 s for queries in flight.
 * A no-op for drivers without end() (PGlite in tests).
 */
export async function closeDb(db: Db): Promise<void> {
  const client = (db as { $client?: { end?: (o: { timeout: number }) => Promise<void> } }).$client;
  await client?.end?.({ timeout: 5 });
}

export async function runMigrations(db: Db): Promise<void> {
  // The postgres-js and pglite migrators are identical (both call dialect.migrate on the pg
  // session), so one cast covers every Db driver.
  await migrate(db as Parameters<typeof migrate>[0], { migrationsFolder });
}
