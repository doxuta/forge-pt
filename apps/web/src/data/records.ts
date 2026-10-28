import type { PersonalBest } from "@forge/engine";
import { api } from "../lib/api.ts";
import { currentDb } from "./db.ts";
import { flushOutbox } from "./outbox.ts";

/**
 * Replaces this user's stored records with the server's. Never rejects: offline, on any error or
 * while sets are still queued, the stored records stay as they are (the workout screen
 * celebrates against them).
 */
export async function refreshRecords(): Promise<void> {
  try {
    // Push sets still queued first, so the server's records include them.
    await flushOutbox().catch(() => {});
    // Taken before the request, so a user switch meanwhile cannot write into the new user's DB.
    const db = currentDb();
    const { records } = await api<{ records: PersonalBest[] }>("/api/records");
    await db.transaction("rw", db.records, db.outbox, async () => {
      // Sets the server has not got yet are missing from its records: overwriting would drop
      // the bests they set, and the same record would be celebrated again. Not a max() merge:
      // the server must be able to lower a stored record (e.g. one from a bad set).
      if ((await db.outbox.count()) > 0) return;
      await db.records.clear();
      await db.records.bulkPut(records);
    });
  } catch {
    // Keep what is stored.
  }
}

/**
 * Raises the stored records to a session's bests (the larger value of the same kind; a new
 * exercise or kind is taken as is), so a next session still offline measures against them.
 */
export async function storeRecords(bests: PersonalBest[]): Promise<void> {
  const db = currentDb();
  await db.transaction("rw", db.records, async () => {
    const stored = await db.records.bulkGet(bests.map((b) => b.exerciseId));
    await db.records.bulkPut(
      bests.filter((b, i) => {
        const s = stored[i];
        return !s || s.kind !== b.kind || b.value > s.value;
      }),
    );
  });
}

export const getRecord = (exerciseId: string): Promise<PersonalBest | undefined> =>
  currentDb().records.get(exerciseId);
