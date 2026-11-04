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

/**
 * Refuses what production refuses: postgres-js throws on a Date bound beside raw sql (no column to
 * encode it), PGlite takes it, so such a query passed every test and answered 500 in production.
 */
function refuseDateParams(pg: Pick<PGlite, "query">) {
  const query = pg.query.bind(pg);
  pg.query = ((sql: string, params?: unknown[], options?: never) => {
    if (params?.some((p) => p instanceof Date))
      throw new TypeError(`A Date parameter would throw on postgres-js: ${sql}`);
    return query(sql, params, options);
  }) as typeof pg.query;
}

/** Fresh in-memory Postgres (PGlite) with all migrations applied. No Docker needed. */
export async function createTestDb(): Promise<Db> {
  // clone() is typed PGliteInterface but returns a PGlite, which is what drizzle's types want.
  const clone = (await (await migratedTemplate()).clone()) as PGlite;
  refuseDateParams(clone);
  const transaction = clone.transaction.bind(clone);
  clone.transaction = ((run: (tx: Parameters<typeof refuseDateParams>[0]) => unknown) =>
    transaction(async (tx) => {
      refuseDateParams(tx);
      return run(tx);
    })) as typeof clone.transaction;
  return drizzle(clone, { schema });
}
