import { type SyncOp, type SyncResult, syncOpSchema } from "@forge/engine";
import { ApiError, postJson } from "../lib/api.ts";
import { currentDb, type OutboxRow, type UserDb } from "./db.ts";

type Send = (ops: SyncOp[]) => Promise<SyncResult>;

const BATCH = 50;
const INTERVAL_MS = 30_000;
// A deploy or a restart answers 5xx for seconds: only this long is a stall worth telling the user.
const STALL_MS = 3_600_000;

let send: Send = (ops) => postJson<SyncResult>("/api/sync", { ops });

export function configureOutbox(o: { send: Send }): void {
  send = o.send;
}

// Background flushes report nothing: whatever failed stays queued for the next trigger.
const flushQuietly = () => {
  flushOutbox().catch(() => {});
};

/**
 * Queues one op (or several, in order) and, in the same IndexedDB transaction, runs `alsoWrite`
 * (e.g. the matching activeSession change), so an app kill can never leave one written without
 * the other. Only Dexie calls may be awaited inside `alsoWrite`: any other await commits the
 * transaction.
 */
export async function enqueue(ops: SyncOp | SyncOp[], alsoWrite?: (db: UserDb) => Promise<void>) {
  // A malformed op fails here, at the call site, instead of blocking or dead-lettering later.
  const parsed = (Array.isArray(ops) ? ops : [ops]).map((op) => syncOpSchema.parse(op));
  const db = currentDb();
  await db.transaction("rw", [db.outbox, db.activeSession, db.cachedPlan], async () => {
    for (const op of parsed) await db.outbox.add({ op, createdAt: Date.now() });
    await alsoWrite?.(db);
  });
  flushQuietly();
}

/** Ops the server refused for good (kept on this device so nothing is lost silently). */
export const deadLetterCount = (): Promise<number> => currentDb().deadLetter.count();

let serverFailing = false;

/**
 * Ops held up over STALL_MS by a server still answering 5xx (one op that always throws, say: the
 * server runs the ops behind it and answers 5xx, so the batch stays here and is retried).
 * ponytail: ops past the first BATCH behind such an op wait for its fix. Upgrade path: a 5xx body
 * naming the op, so the rest can leave the outbox around it.
 */
export async function stalledCount(): Promise<number> {
  await flushOutbox().catch(() => {});
  if (!serverFailing) return 0;
  const before = Date.now() - STALL_MS;
  return currentDb()
    .outbox.filter((row) => row.createdAt < before)
    .count();
}

const sentListeners = new Set<(ops: SyncOp[]) => void>();

/** Calls `fn` with the ops the server took (applied or duplicate) after each batch settles. */
export function onSent(fn: (ops: SyncOp[]) => void): () => void {
  sentListeners.add(fn);
  return () => sentListeners.delete(fn);
}

const refusedListeners = new Set<(ops: SyncOp[]) => void>();

/**
 * Calls `fn` with the ops the server refused for good, once they are in the dead letter table: a
 * screen that said "saved" for one of them can then say it was not.
 */
export function onRefused(fn: (ops: SyncOp[]) => void): () => void {
  refusedListeners.add(fn);
  return () => refusedListeners.delete(fn);
}

// Moves the batch out of the outbox in one transaction: rejected (id, op) pairs go to the
// dead letter table, everything else was applied or a duplicate.
async function settle(db: UserDb, rows: OutboxRow[], rejected: SyncResult["rejected"]) {
  const at = Date.now();
  const isRefused = (row: OutboxRow) =>
    rejected.some((x) => x.id === row.op.id && x.op === row.op.op);
  await db.transaction("rw", db.outbox, db.deadLetter, async () => {
    for (const row of rows) {
      const r = rejected.find((x) => x.id === row.op.id && x.op === row.op.op);
      if (r) await db.deadLetter.add({ op: row.op, error: r.error, at });
    }
    await db.outbox.bulkDelete(rows.map((row) => row.seq));
  });
  const taken = rows.filter((row) => !isRefused(row)).map((row) => row.op);
  for (const fn of sentListeners) fn(taken);
  const refused = rows.filter(isRefused).map((row) => row.op);
  if (refused.length > 0) for (const fn of refusedListeners) fn(refused);
}

/** Sends `rows`; returns how many the server answered for, or null to stop this pass. */
async function deliver(db: UserDb, rows: OutboxRow[]): Promise<number | null> {
  let result: SyncResult;
  try {
    result = await send(rows.map((row) => row.op));
    serverFailing = false;
  } catch (err) {
    serverFailing = err instanceof ApiError && err.status >= 500;
    // 413 is the only failure an op can be blamed for: split until the culprit is alone.
    if (!(err instanceof ApiError) || err.status !== 413) return null; // offline, 401, 4xx, 5xx
    const [row] = rows;
    if (rows.length === 1 && row) {
      await db.transaction("rw", db.outbox, db.deadLetter, async () => {
        await db.deadLetter.add({ op: row.op, error: "too_large", at: Date.now() });
        await db.outbox.delete(row.seq);
      });
      for (const fn of refusedListeners) fn([row.op]);
      return 0;
    }
    const mid = Math.ceil(rows.length / 2);
    const head = await deliver(db, rows.slice(0, mid));
    if (head === null) return null;
    const tail = await deliver(db, rows.slice(mid));
    return tail === null ? null : head + tail;
  }
  await settle(db, rows, result.rejected);
  return rows.length;
}

async function pass(): Promise<number> {
  const db = currentDb();
  let sent = 0;
  for (;;) {
    const rows = await db.outbox.orderBy("seq").limit(BATCH).toArray();
    if (rows.length === 0) return sent;
    const n = await deliver(db, rows);
    if (n === null) return sent;
    sent += n;
  }
}

let running: Promise<{ sent: number }> | null = null;
let dirty = false;

/**
 * Single-flight: a call during a flush joins it and forces one more pass, so once the returned
 * promise settles, every op queued before the call has been tried. No op is ever sent by two
 * passes at once.
 */
export function flushOutbox(): Promise<{ sent: number }> {
  if (running) {
    dirty = true;
    return running;
  }
  running = (async () => {
    try {
      let sent = 0;
      do {
        dirty = false;
        sent += await pass();
      } while (dirty);
      return { sent };
    } finally {
      running = null;
    }
  })();
  return running;
}

export function startSyncTriggers(): () => void {
  const onVisible = () => {
    if (document.visibilityState === "visible") flushQuietly();
  };
  window.addEventListener("online", flushQuietly);
  document.addEventListener("visibilitychange", onVisible);
  const timer = setInterval(flushQuietly, INTERVAL_MS);
  return () => {
    window.removeEventListener("online", flushQuietly);
    document.removeEventListener("visibilitychange", onVisible);
    clearInterval(timer);
  };
}
