import { expect, it, vi } from "vitest";
import { closeDb, type Db } from "../src/client.ts";
import { createTestDb } from "../src/testing.ts";

it("ends the postgres-js pool behind the Db, waiting up to 5 s for queries in flight", async () => {
  const end = vi.fn(async () => {});
  await closeDb({ $client: { end } } as unknown as Db);
  expect(end).toHaveBeenCalledWith({ timeout: 5 });
});

it("is a no-op for a driver without end() (PGlite in tests)", async () => {
  await expect(closeDb(await createTestDb())).resolves.toBeUndefined();
});
