import { useEffect, useState } from "react";
import { type ActiveSession, currentDb } from "./db.ts";

export type { ActiveSession };

export const getActiveSession = (): Promise<ActiveSession | undefined> =>
  currentDb().activeSession.get("current");

export async function saveActiveSession(s: ActiveSession): Promise<void> {
  await currentDb().activeSession.put(s, "current");
}

export const clearActiveSession = (): Promise<void> => currentDb().activeSession.delete("current");

/**
 * Reads the in-progress session once per mount: undefined while Dexie answers, null when there is
 * none. The setter only updates this screen's copy; callers write Dexie themselves first.
 */
export function useActiveSession() {
  const [active, setActive] = useState<ActiveSession | null>();
  useEffect(() => {
    let live = true;
    getActiveSession().then(
      (s) => live && setActive(s ?? null),
      () => live && setActive(null),
    );
    return () => {
      live = false;
    };
  }, []);
  return [active, setActive] as const;
}
