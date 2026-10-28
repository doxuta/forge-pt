import type { PersonalBest } from "@forge/engine";
import { api } from "../lib/api.ts";
import { currentDb } from "./db.ts";
import { flushOutbox } from "./outbox.ts";

/**
 * Replaces this user's stored records with the server's. Never rejects: offline or on any error
 * the stored records stay as they are (the workout screen celebrates against them).
 */
export async function refreshRecords(): Promise<void> {
  try {
    // Push sets still queued first, so the server's records include them.
    await flushOutbox().catch(() => {});
    // Taken before the request, so a user switch meanwhile cannot write into the new user's DB.
    const db = currentDb();
    const { records } = await api<{ records: PersonalBest[] }>("/api/records");
    await db.transaction("rw", db.records, async () => {
      await db.records.clear();
      await db.records.bulkPut(records);
    });
  } catch {
    // Keep what is stored.
  }
}

/** Keeps records beaten in a session, so a next session still offline measures against them. */
export async function storeRecords(records: PersonalBest[]): Promise<void> {
  await currentDb().records.bulkPut(records);
}

export const getRecord = (exerciseId: string): Promise<PersonalBest | undefined> =>
  currentDb().records.get(exerciseId);
