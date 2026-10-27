// Applies pending migrations to DATABASE_URL, then exits. The container runs it before the API.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { migrationsFolder } from "./client.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("migrate: DATABASE_URL is not set");
  process.exit(1);
}

// Own the client so it can be closed: an open postgres-js pool keeps the process alive forever.
const sql = postgres(url, { max: 1, connect_timeout: 10, onnotice: () => {} });
try {
  await migrate(drizzle(sql), { migrationsFolder });
  console.log("migrate: up to date");
} catch (err) {
  console.error("migrate: failed", err);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
