import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { type ActiveSession, currentDb } from "./db.ts";
import { enqueue } from "./outbox.ts";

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

/**
 * Started by mistake: nothing logged, ticked or waiting to be logged (a pain picked), and no pain
 * sent. Đổi bài and Bỏ bài này queue a picked pain as its own set.log, and for that row the server
 * keeps the session. A swap or a new pain's muscles mark one, so a plain swap ends it too.
 * ponytail: a pain that is not new, then a swap back to the planned lift, leaves no mark; a flag
 * on ActiveSession (db.ts) would catch it.
 */
export const canCancel = (a: ActiveSession): boolean =>
  a.logs.length === 0 &&
  a.pendingPain === null &&
  !Object.values(a.ticks ?? {}).some(Boolean) &&
  Object.keys(a.swaps).length === 0 &&
  !a.painMuscles?.length &&
  !a.painJoints?.length;

/**
 * "Huỷ buổi": the server drops the session (no Hôm nay, Tuần, stats or slot), so no copy is kept
 * under "last", and the cached plan stays: it is still the next session.
 */
export async function cancelSession(queryClient: QueryClient, a: ActiveSession): Promise<void> {
  await enqueue(
    { op: "session.abandon", id: a.sessionId, at: new Date().toISOString(), reason: "user" },
    (db) => db.activeSession.delete("current"),
  );
  void queryClient.invalidateQueries({ queryKey: ["sessions", "next"] });
  void queryClient.invalidateQueries({ queryKey: ["stats"] });
}
