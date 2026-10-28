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
 * A failed read is not "no session" (that would offer "Bắt đầu" over an unfinished one): the value
 * stays undefined and the third item is a retry function, null otherwise.
 */
export function useActiveSession() {
  const [active, setActive] = useState<ActiveSession | null>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt only re-runs the read.
  useEffect(() => {
    let live = true;
    getActiveSession().then(
      (s) => live && setActive(s ?? null),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };
  return [active, setActive, failed ? retry : null] as const;
}
