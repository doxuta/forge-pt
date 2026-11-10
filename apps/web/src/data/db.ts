import type {
  Joint,
  Muscle,
  PainKind,
  PainSite,
  PersonalBest,
  PlannedSession,
  Reason,
  SetLog,
  SyncOp,
  TemplateKey,
} from "@forge/engine";
import { Dexie, type EntityTable, type Table } from "dexie";
import { isStandalone } from "../lib/pwa.ts";

// Only `dexie` and lib/pwa.ts at runtime: test/setup.ts loads this file before any test's
// vi.mock runs, so pulling in lib/auth.ts or lib/api.ts here would defeat those mocks.

export type CachedPlan = {
  slotKey: string;
  plan: PlannedSession;
  fetchedAt: number /* ms */;
  /** The 25-minute plan fetched with it, for the short session offline; missing on older copies. */
  short?: { slotKey: string; plan: PlannedSession };
};

export type ActiveSession = {
  sessionId: string;
  slotKey: string;
  templateKey: TemplateKey;
  /** Exactly what session.start sent; never edited afterwards. */
  plan: PlannedSession;
  /** ISO, used as-is for the session.start op. */
  startedAt: string;
  logs: Array<SetLog & { itemKey: string; swappedFrom: string | null }>;
  /** itemKey → the exercise currently in that slot. */
  swaps: Record<string, string>;
  /** `${itemKey}:${setIndex}` → load for that upcoming set. */
  nextLoads: Record<
    string,
    {
      loadKg: number;
      /** Set when adjustNextSetLoad or "Giảm 10%" changed it. */
      from: number | null;
      manual: boolean;
      /** Why it changed when not autoregulation ("Giảm 10%" stores pain.light). */
      reason?: Reason;
    }
  >;
  pendingPain: number | null;
  /** "Đau này mới hay đã lâu?" for pendingPain; missing on sessions started before the question. */
  pendingPainKind?: PainKind | null;
  /** "Đau ở đâu?" for pendingPain from 3 up (painSiteOf); missing on older sessions. */
  pendingPainSite?: PainSite | null;
  /**
   * Muscles of exercises where new pain with no located joint was reported this session: their
   * swaps and the rest of the session's exercises that load them are steered away. On this device
   * only.
   */
  painMuscles?: Muscle[];
  /** The same for new pain located at a joint: the exercises loading it are steered away. */
  painJoints?: Joint[];
  restStartedAt: number | null;
  /** Records beaten this session, one per exercise. Missing on sessions started before v2. */
  newRecords?: SessionRecord[];
  /**
   * itemKey → done ticked (true) or unticked (false) by hand; absent = done once all its sets are
   * logged. On this device only: the server reads sets, not ticks.
   */
  ticks?: Record<string, boolean>;
  /** Set on the finished copy kept under "last" (see endSession), absent while in progress. */
  status?: "done" | "abandoned";
  finishedAt?: string;
  /**
   * Time it sat finished before each "Mở lại buổi", and each long stop "Tập tiếp" picked it up
   * after: not part of its minutes (sessionMinutes).
   */
  pausedMs?: number;
  /** The last "Tập tiếp" on a session left open (ms): it is not asked about again from there. */
  resumedAt?: number;
};

/** A record beaten this session; `previous` is the stored best it beat when the session began. */
export type SessionRecord = PersonalBest & { previous: number };

export type OutboxRow = { seq: number; op: SyncOp; createdAt: number };
export type DeadLetterRow = { seq: number; op: SyncOp; error: string; at: number };

function createDb(name: string) {
  const db = new Dexie(name) as Dexie & {
    cachedPlan: Table<CachedPlan, "next">;
    activeSession: Table<ActiveSession, "current" | "last">;
    outbox: EntityTable<OutboxRow, "seq">;
    deadLetter: EntityTable<DeadLetterRow, "seq">;
    /** Personal bests as last fetched, so a new one is celebrated offline. */
    records: EntityTable<PersonalBest, "exerciseId">;
  };
  // "" = out-of-line key: cachedPlan lives under "next", activeSession under "current" (the session
  // in progress) and "last" (the last one finished on this device, for review and same-day edits).
  db.version(1).stores({ cachedPlan: "", activeSession: "", outbox: "++seq", deadLetter: "++seq" });
  // Adds a table only: Dexie keeps the v1 tables and their rows.
  db.version(2).stores({ records: "exerciseId" });
  return db;
}

export type UserDb = ReturnType<typeof createDb>;

let current: UserDb | null = null;
const openedNames = new Set<string>();

/**
 * One DB per user (`forge-${userId}`), made current for the outbox, cachedPlan, activeSession and records.
 * Switching users closes the old instance but never deletes it: unsynced work stays with its
 * owner and is pushed when they sign in again.
 */
export function openUserDb(userId: string): UserDb {
  const name = `forge-${userId}`;
  if (current?.name === name) return current;
  current?.close(); // a closed Dexie instance does not reopen, so always create a new one
  current = createDb(name);
  openedNames.add(name);
  return current;
}

export function currentDb(): UserDb {
  if (!current) throw new Error("Chưa mở DB của người dùng");
  return current;
}

/** Asks Safari not to evict the offline data. null when the API is missing or not installed. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  // Check the API before isStandalone: environments without it may also lack matchMedia.
  if (!navigator.storage?.persist) return null;
  if (!isStandalone(window)) return null;
  try {
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function resetUserDbsForTests(): Promise<void> {
  current?.close();
  current = null;
  await Promise.all([...openedNames].map((name) => Dexie.delete(name)));
  openedNames.clear();
}
