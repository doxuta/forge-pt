import type { PlannedSession, SyncOp, SyncResult } from "@forge/engine";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getActiveSession, saveActiveSession } from "../src/data/activeSession.ts";
import { type ActiveSession, openUserDb, requestPersistentStorage } from "../src/data/db.ts";
import {
  configureOutbox,
  enqueue,
  flushOutbox,
  onRefused,
  stalledCount,
  startSyncTriggers,
} from "../src/data/outbox.ts";
import { ApiError } from "../src/lib/api.ts";

const sport = (): SyncOp => ({
  op: "sport.log",
  id: crypto.randomUUID(),
  kind: "run",
  startedAt: "2026-10-28T01:00:00.000Z",
  durationMin: 30,
  srpe: 6,
  outdoor: true,
});
const [a, b, c] = [sport(), sport(), sport()];

const plan: PlannedSession = {
  templateKey: "ul4",
  slotKey: "ul4-1",
  nameVi: "Thân trên 1",
  exercises: [],
  estimatedMinutes: 45,
  deload: false,
  reasons: [],
};
const sessionId = crypto.randomUUID();
const start: SyncOp = {
  op: "session.start",
  id: sessionId,
  slotKey: "ul4-1",
  templateKey: "ul4",
  plan,
  startedAt: "2026-10-28T01:00:00.000Z",
};
const finish: SyncOp = {
  op: "session.finish",
  id: sessionId,
  finishedAt: "2026-10-28T02:00:00.000Z",
  srpe: 7,
  feeling: "ok",
  jointPain: false,
};
const active: ActiveSession = {
  sessionId,
  slotKey: "ul4-1",
  templateKey: "ul4",
  plan,
  startedAt: "2026-10-28T01:00:00.000Z",
  logs: [],
  swaps: {},
  nextLoads: {},
  pendingPain: 3,
  restStartedAt: null,
};

const accept = async (ops: SyncOp[]): Promise<SyncResult> => ({
  applied: ops.length,
  duplicates: 0,
  rejected: [],
});
const send = vi.fn<(ops: SyncOp[]) => Promise<SyncResult>>();
const offline = () => Promise.reject(new TypeError("Failed to fetch"));
const sentIds = () => send.mock.calls.flatMap(([ops]) => ops.map((o) => o.id));

let db: ReturnType<typeof openUserDb>;
beforeEach(async () => {
  db = openUserDb("u1");
  await Promise.all(db.tables.map((t) => t.clear()));
  send.mockReset();
  send.mockImplementation(accept);
  configureOutbox({ send });
});

// Puts ops in the outbox without the auto-flush enqueue starts, so batch shapes are deterministic.
const seed = (...ops: SyncOp[]) =>
  db.outbox.bulkAdd(ops.map((op) => ({ op, createdAt: Date.now() })));

it("sends queued ops in order and clears them", async () => {
  await enqueue(a);
  await enqueue(b);
  await enqueue(c);
  await flushOutbox();
  expect(sentIds()).toEqual([a.id, b.id, c.id]);
  expect(await db.outbox.count()).toBe(0);
});

it("does not call send when the outbox is empty", async () => {
  expect(await flushOutbox()).toEqual({ sent: 0 });
  expect(send).not.toHaveBeenCalled();
});

it("sends at most 50 ops per batch", async () => {
  await seed(...Array.from({ length: 120 }, sport));
  expect(await flushOutbox()).toEqual({ sent: 120 });
  expect(send.mock.calls.map(([ops]) => ops.length)).toEqual([50, 50, 20]);
});

it("keeps ops when the network fails", async () => {
  send.mockImplementation(offline);
  await enqueue(a);
  await enqueue(b);
  await enqueue(c);
  await flushOutbox();
  expect(send).toHaveBeenCalled();
  expect(await db.outbox.count()).toBe(3);
  expect(await db.deadLetter.count()).toBe(0);
});

it("keeps ops when the server answers 401", async () => {
  send.mockRejectedValue(new ApiError(401, "unauthorized"));
  await enqueue(a);
  await enqueue(b);
  await enqueue(c);
  await flushOutbox();
  expect(send).toHaveBeenCalled();
  expect(await db.outbox.count()).toBe(3);
  expect(await db.deadLetter.count()).toBe(0);
});

it("keeps ops when the server answers 403 blocked", async () => {
  send.mockRejectedValue(new ApiError(403, "blocked"));
  await enqueue(a);
  await enqueue(b);
  await enqueue(c);
  await flushOutbox();
  expect(send).toHaveBeenCalled();
  expect(await db.outbox.count()).toBe(3);
  expect(await db.deadLetter.count()).toBe(0);
});

it("keeps ops and stops on a 5xx", async () => {
  await seed(...Array.from({ length: 60 }, sport));
  send.mockRejectedValue(new ApiError(503, undefined));
  await flushOutbox();
  expect(send).toHaveBeenCalledTimes(1);
  expect(await db.outbox.count()).toBe(60);
});

it("tells of ops a failing server has held up for over an hour, and only those", async () => {
  await db.outbox.add({ op: a, createdAt: Date.now() - 2 * 3_600_000 });
  await seed(b);
  send.mockRejectedValue(new ApiError(500, "internal"));
  expect(await stalledCount()).toBe(1);
  expect(await db.outbox.count()).toBe(2);
  // Offline is no stall: queued for days is what an outbox is for.
  send.mockImplementation(offline);
  expect(await stalledCount()).toBe(0);
  // The server back: everything leaves.
  send.mockImplementation(accept);
  expect(await stalledCount()).toBe(0);
  expect(await db.outbox.count()).toBe(0);
});

it("splits a batch on 413 and dead-letters a single op that is still too large", async () => {
  const big = sport();
  await seed(a, big, c);
  send.mockImplementation(async (ops) => {
    if (ops.some((o) => o.id === big.id)) throw new ApiError(413, "payload_too_large");
    return accept(ops);
  });
  expect(await flushOutbox()).toEqual({ sent: 2 });
  expect(send.mock.calls.map(([ops]) => ops.map((o) => o.id))).toEqual([
    [a.id, big.id, c.id],
    [a.id, big.id],
    [a.id],
    [big.id],
    [c.id],
  ]);
  expect(await db.outbox.count()).toBe(0);
  const dead = await db.deadLetter.toArray();
  expect(dead).toHaveLength(1);
  expect(dead[0]).toMatchObject({ op: { id: big.id }, error: "too_large" });
});

it("never sends twice when flushes overlap", async () => {
  await seed(a, b, c);
  let release = () => {};
  const gate = new Promise<void>((r) => {
    release = r;
  });
  send.mockImplementation(async (ops) => {
    await gate;
    return accept(ops);
  });
  const first = flushOutbox();
  const second = flushOutbox();
  expect(second).toBe(first);
  const d = sport();
  await enqueue(d); // its own flush joins the running one and marks it dirty
  release();
  await Promise.all([first, second, flushOutbox()]);
  const ids = sentIds();
  expect(ids).toEqual([a.id, b.id, c.id, d.id]);
  expect(new Set(ids).size).toBe(ids.length);
  expect(await db.outbox.count()).toBe(0);
});

it("runs one more pass for a caller that joins a flush which is about to stop", async () => {
  await seed(a);
  let release = () => {};
  const gate = new Promise<void>((r) => {
    release = r;
  });
  send.mockImplementationOnce(async () => {
    await gate;
    throw new TypeError("Failed to fetch");
  });
  const first = flushOutbox();
  const joined = flushOutbox(); // e.g. the "online" event fires while the first try is failing
  expect(joined).toBe(first);
  release();
  await joined;
  expect(sentIds()).toEqual([a.id, a.id]); // the failed try, then the extra pass
  expect(await db.outbox.count()).toBe(0);
});

it("moves rejected ops to the dead letter table", async () => {
  await seed(start, finish, a);
  send.mockImplementation(async (ops) => ({
    applied: ops.length - 1,
    duplicates: 0,
    rejected: [{ id: sessionId, op: "session.finish", error: "unknown_session" }],
  }));
  await flushOutbox();
  expect(await db.outbox.count()).toBe(0);
  const dead = await db.deadLetter.toArray();
  // start and finish share the session id; only the (id, op) pair that was rejected moves.
  expect(dead).toHaveLength(1);
  expect(dead[0]).toMatchObject({ op: { op: "session.finish", id: sessionId } });
  expect(dead[0]?.error).toBe("unknown_session");
});

it("tells its listeners which ops the server refused, once they are dead-lettered", async () => {
  const heard: SyncOp[][] = [];
  const stop = onRefused((ops) => heard.push(ops));
  try {
    // Nothing refused: nothing said.
    await seed(a);
    await flushOutbox();
    expect(heard).toEqual([]);

    await seed(start, finish, b);
    send.mockImplementation(async (ops) => ({
      applied: ops.length - 1,
      duplicates: 0,
      rejected: [{ id: sessionId, op: "session.finish", error: "unknown_session" }],
    }));
    await flushOutbox();
    expect(heard).toEqual([[finish]]);

    // An op too large to send is refused for good as well.
    const big = sport();
    await seed(big);
    send.mockImplementation(async () => {
      throw new ApiError(413, "payload_too_large");
    });
    await flushOutbox();
    expect(heard).toEqual([[finish], [big]]);
  } finally {
    stop();
  }
  // No longer listening.
  await seed(c);
  send.mockImplementation(async (ops) => ({
    applied: 0,
    duplicates: 0,
    rejected: ops.map((op) => ({ id: op.id, op: op.op, error: "invalid" })),
  }));
  await flushOutbox();
  expect(heard).toHaveLength(2);
});

it("writes the op and the active session in one transaction", async () => {
  await enqueue(start, async (tx) => {
    await tx.activeSession.put(active, "current");
  });
  expect(await getActiveSession()).toEqual(active);

  send.mockImplementation(offline);
  await expect(
    enqueue(finish, async (tx) => {
      await tx.activeSession.delete("current");
      throw new Error("crash between writes");
    }),
  ).rejects.toThrow("crash between writes");
  expect(await db.outbox.count()).toBe(0);
  expect(await getActiveSession()).toEqual(active);
});

it("rejects a malformed op before it reaches the outbox", async () => {
  await expect(enqueue({ ...a, id: "not-a-uuid" })).rejects.toThrow();
  expect(await db.outbox.count()).toBe(0);
});

it("does not show user A's cached plan or active session to user B", async () => {
  send.mockImplementation(offline);
  const dbA = openUserDb("A");
  await dbA.cachedPlan.put({ slotKey: "ul4-1", plan, fetchedAt: Date.now() }, "next");
  await saveActiveSession(active);
  await enqueue(a);

  const dbB = openUserDb("B");
  expect(dbB.name).not.toBe(dbA.name);
  expect(await dbB.cachedPlan.get("next")).toBeUndefined();
  expect(await getActiveSession()).toBeUndefined();
  expect(await dbB.outbox.count()).toBe(0);

  // A's unsynced work is still there when A comes back.
  const dbA2 = openUserDb("A");
  expect(await getActiveSession()).toEqual(active);
  expect(await dbA2.outbox.count()).toBe(1);
});

it("returns null from requestPersistentStorage when the API is missing", async () => {
  vi.stubGlobal("navigator", {});
  await expect(requestPersistentStorage()).resolves.toBeNull();
});

it("asks for persistent storage inside the installed app", async () => {
  const persist = vi.fn(async () => true);
  vi.stubGlobal("navigator", { storage: { persist } });
  vi.stubGlobal("matchMedia", () => ({ matches: true }) as MediaQueryList);
  await expect(requestPersistentStorage()).resolves.toBe(true);
  expect(persist).toHaveBeenCalledOnce();
});

afterEach(() => {
  vi.useRealTimers();
});

it("flushes when the app comes online, becomes visible, and every 30 seconds", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const stop = startSyncTriggers();
  const drained = async () => {
    await vi.waitFor(async () => expect(await db.outbox.count()).toBe(0));
  };

  await seed(sport());
  window.dispatchEvent(new Event("online"));
  await drained();

  await seed(sport());
  document.dispatchEvent(new Event("visibilitychange")); // jsdom reports "visible"
  await drained();

  await seed(sport());
  vi.advanceTimersByTime(30_000);
  await drained();
  expect(send).toHaveBeenCalledTimes(3);

  stop();
  await seed(sport());
  window.dispatchEvent(new Event("online"));
  document.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(30_000);
  await new Promise((r) => setTimeout(r, 50)); // room for a stray flush to show up
  expect(send).toHaveBeenCalledTimes(3);
  expect(await db.outbox.count()).toBe(1);
});
