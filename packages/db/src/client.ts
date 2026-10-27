import { fileURLToPath } from "node:url";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT, PgTransaction } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "./schema/auth.ts";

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

export async function runMigrations(db: Db): Promise<void> {
  // The postgres-js and pglite migrators are identical (both call dialect.migrate on the pg
  // session), so one cast covers every Db driver.
  await migrate(db as Parameters<typeof migrate>[0], { migrationsFolder });
}
