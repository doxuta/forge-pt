import { type ActiveSession, currentDb } from "./db.ts";

export type { ActiveSession };

export const getActiveSession = (): Promise<ActiveSession | undefined> =>
  currentDb().activeSession.get("current");

export async function saveActiveSession(s: ActiveSession): Promise<void> {
  await currentDb().activeSession.put(s, "current");
}

export const clearActiveSession = (): Promise<void> => currentDb().activeSession.delete("current");
