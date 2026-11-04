import { EQUIPMENT, exerciseById } from "@forge/content";
import { type Db, sessions, setLogs } from "@forge/db";
import {
  type PlannedSession,
  type Reason,
  type SyncResult,
  syncOpSchema,
  type TodaySession,
  type WeekOverview,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import type { Stats } from "../src/routes/progress.ts";
import { authed, setupApp } from "./utils.ts";

const T0 = "2026-10-28T10:00:00.000Z";
// The server clock once the outbox sends: never before the times the ops carry (a time ahead of it
// is a phone clock set wrong).
const SENT = new Date("2026-10-28T11:00:00.000Z");

const profile = {
  sex: "male",
  birthYear: 2003,
  heightCm: 172.5,
  weightKg: 68.4,
  waistCm: 80,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "recomp",
  ratePctPerWeek: 0,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "18:30",
  gymHasAc: true,
};

const plan = (reasons: Reason[] = []): PlannedSession => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  exercises: [],
  estimatedMinutes: 60,
  deload: false,
  reasons,
});

const start = (id: string, p: PlannedSession = plan()) => ({
  op: "session.start",
  id,
  slotKey: p.slotKey,
  templateKey: p.templateKey,
  plan: p,
  startedAt: T0,
});

const setLog = (sessionId: string, setIndex: number, extra: Record<string, unknown> = {}) => ({
  op: "set.log",
  id: crypto.randomUUID(),
  sessionId,
  exerciseId: "barbell_bench_press",
  setIndex,
  loadKg: 60,
  reps: 8,
  rir: 2,
  pain: null,
  isWarmup: false,
  completedAt: T0,
  swappedFrom: null,
  itemKey: "upper_a:0", // extra field, stripped by the schema
  ...extra,
});

const finish = (id: string) => ({
  op: "session.finish",
  id,
  finishedAt: "2026-10-28T11:00:00.000Z",
  srpe: 7,
  feeling: "ok",
  jointPain: false,
});

const abandon = (id: string) => ({
  op: "session.abandon",
  id,
  at: "2026-10-28T10:30:00.000Z",
  reason: "user",
});

/** User with a profile, a full gym and an active program; `post` returns the parsed body. */
async function member(app: Awaited<ReturnType<typeof setupApp>>, name = "Tài") {
  const u = await authed(app.app, app.db, app.clock, name);
  await u.put("/api/profile", profile);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  await u.post("/api/program", {});
  const sync = async (ops: unknown[]) => {
    const res = await u.post("/api/sync", { ops });
    expect(res.status).toBe(200);
    return (await res.json()) as SyncResult;
  };
  return { ...u, sync };
}

const countLogs = async (db: Db) => (await db.select().from(setLogs)).length;
const session = async (db: Db, id: string) =>
  (await db.select().from(sessions).where(eq(sessions.id, id)))[0];

describe("POST /api/sync with an op that always throws", () => {
  const sport = (minutesAgo: number) => ({
    op: "sport.log",
    id: crypto.randomUUID(),
    kind: "run",
    startedAt: new Date(SENT.getTime() - minutesAgo * 60_000).toISOString(),
    durationMin: 5,
    srpe: 5,
    outdoor: false,
  });
  /** Fails the n-th transaction with `err`, as a bug in apply() or a dropped connection would. */
  const poison = (db: Db, n: number, err: unknown) => {
    const real = db.transaction.bind(db);
    let calls = 0;
    db.transaction = ((run: never) =>
      ++calls === n ? Promise.reject(err) : real(run)) as typeof db.transaction;
    return () => {
      db.transaction = real;
    };
  };

  it("runs the ops behind it, answers 5xx so the outbox keeps them, and lands on the retry", async () => {
    const { app, db } = await setupApp(SENT);
    const u = await authed(app, db, { now: SENT });
    const ops = [sport(300), sport(200), sport(100)];
    const heal = poison(db, 1, new TypeError("a bug"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const first = await u.post("/api/sync", { ops });
    expect(first.status).toBe(500);
    expect(logged).toHaveBeenCalledWith(`sync: sport.log ${ops[0]?.id} threw`);
    logged.mockRestore();
    heal();
    const sports = (await (await u.get("/api/sports")).json()) as { sports: { id: string }[] };
    expect(sports.sports.map((s) => s.id).sort()).toEqual([ops[1]?.id, ops[2]?.id].sort());

    const retry = (await (await u.post("/api/sync", { ops })).json()) as SyncResult;
    expect(retry).toEqual({ applied: 1, duplicates: 2, rejected: [] });
  });

  it("stops at once when the database itself is gone", async () => {
    const { app, db } = await setupApp(SENT);
    const u = await authed(app, db, { now: SENT });
    const lost = Object.assign(new Error("gone"), { code: "CONNECTION_CLOSED" });
    poison(db, 1, lost);
    db.execute = (() => Promise.reject(lost)) as unknown as typeof db.execute;
    const transaction = vi.spyOn(db, "transaction");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await u.post("/api/sync", { ops: [sport(300), sport(200)] });
    logged.mockRestore();
    expect(res.status).toBe(500);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/sync", () => {
  it("PAIN: a located pain sent through sync spares that joint for 7 days", async () => {
    const env = await setupApp();
    const u = await member(env);
    const nextPlan = async () => {
      const res = await u.get("/api/sessions/next");
      expect(res.status).toBe(200);
      return (await res.json()) as { slotKey: string; plan: PlannedSession };
    };
    const first = await nextPlan();
    expect(first.slotKey).toBe("upper_a");
    const patterns = (p: PlannedSession) =>
      p.exercises.map((e) => exerciseById(e.exerciseId)?.pattern);
    expect(patterns(first.plan)).toEqual(
      expect.arrayContaining(["horizontal_push", "vertical_push"]),
    );

    // Pain on the bench press, reported at the shoulder; the session is left, so upper_a comes again.
    const S = crypto.randomUUID();
    const hurt = setLog(S, 0, {
      exerciseId: "barbell-bench-press",
      pain: 6,
      painKind: "acute",
      painSite: "shoulder",
      completedAt: env.clock.now.toISOString(),
    });
    const startNow = { ...start(S, first.plan), startedAt: env.clock.now.toISOString() };
    const done = await u.sync([startNow, hurt]);
    expect(done).toEqual({ applied: 2, duplicates: 0, rejected: [] });
    const [row] = await env.db.select().from(setLogs);
    expect(row).toMatchObject({ pain: 6, painKind: "acute", painSite: "shoulder" });
    // The stored session gives the answer back, so undoing a deleted set keeps it.
    const stored = await u.get(`/api/sessions/${S}`);
    expect(await stored.json()).toMatchObject({ logs: [{ painSite: "shoulder" }] });
    await u.sync([{ ...abandon(S), at: env.clock.now.toISOString() }]);

    const sore = await nextPlan();
    expect(patterns(sore.plan)).not.toContain("horizontal_push");
    expect(patterns(sore.plan)).not.toContain("vertical_push");
    expect(sore.plan.reasons).toContainEqual({
      ruleId: "pain.skip_joint",
      params: { joint: "shoulder" },
    });

    env.clock.now = new Date(env.clock.now.getTime() + 7 * 24 * 60 * 60 * 1000 + 60_000);
    const healed = await nextPlan();
    expect(patterns(healed.plan)).toEqual(
      expect.arrayContaining(["horizontal_push", "vertical_push"]),
    );
  });

  it("PAIN: a clock far ahead cannot stamp a set past tomorrow, so a block always ends", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    const log = setLog(S, 0, {
      exerciseId: "barbell-bench-press",
      pain: 6,
      painKind: "acute",
      painSite: "shoulder",
      completedAt: new Date(SENT.getTime() + 30 * 60_000).toISOString(),
    });
    // Years ahead is no phone's clock: refused. Minutes ahead is now, never a stamp to come.
    const far = { ...log, id: crypto.randomUUID(), completedAt: "2036-01-01T00:00:00.000Z" };
    const sent = await u.sync([start(S), far, log]);
    expect(sent.applied).toBe(2);
    expect(sent.rejected).toHaveLength(1);
    const [row] = await env.db.select().from(setLogs);
    expect(row?.completedAt.getTime()).toBe(env.clock.now.getTime());
    env.clock.now = new Date(env.clock.now.getTime() + 8 * 86_400_000 + 60_000);
    await u.sync([{ ...abandon(S), at: env.clock.now.toISOString() }]);
    const res = await u.get("/api/sessions/next");
    const { plan: next } = (await res.json()) as { plan: PlannedSession };
    expect(next.reasons.map((r) => r.ruleId)).not.toContain("pain.skip_joint");
  });

  it("PAIN: pain.clear lifts the block at once, for that joint and that user only", async () => {
    const env = await setupApp();
    const u = await member(env);
    const other = await member(env, "Khác");
    const ruleIds = async (who: typeof u) => {
      const res = await who.get("/api/sessions/next");
      const { plan: p } = (await res.json()) as { plan: PlannedSession };
      return p.reasons.flatMap((r) => (r.ruleId === "pain.skip_joint" ? [r.params?.joint] : []));
    };
    const at = env.clock.now.toISOString();
    const hurt = (S: string, setIndex: number, painSite: string) =>
      setLog(S, setIndex, { pain: 7, painKind: "acute", painSite, completedAt: at });
    const S = crypto.randomUUID();
    const T = crypto.randomUUID();
    await u.sync([
      { ...start(S), startedAt: at },
      hurt(S, 0, "shoulder"),
      hurt(S, 1, "knee"),
      { ...abandon(S), at },
    ]);
    await other.sync([
      { ...start(T), startedAt: at },
      hurt(T, 0, "shoulder"),
      { ...abandon(T), at },
    ]);
    expect(await ruleIds(u)).toContain("shoulder");

    const clear = { op: "pain.clear", id: crypto.randomUUID(), site: "shoulder", at };
    expect(await u.sync([clear])).toEqual({ applied: 1, duplicates: 0, rejected: [] });
    expect(await ruleIds(u)).not.toContain("shoulder");
    const rows = await env.db.select().from(setLogs).where(eq(setLogs.sessionId, S));
    expect(rows.find((r) => r.setIndex === 0)).toMatchObject({
      pain: null,
      painKind: null,
      painSite: null,
    });
    expect(rows.find((r) => r.setIndex === 1)).toMatchObject({ pain: 7, painSite: "knee" });
    expect(await ruleIds(other)).toContain("shoulder");

    // A retry finds nothing, and a late one leaves pain reported since alone.
    expect(await u.sync([clear])).toEqual({ applied: 0, duplicates: 1, rejected: [] });
    env.clock.now = new Date(env.clock.now.getTime() + 60_000);
    const later = env.clock.now.toISOString();
    const V = crypto.randomUUID();
    await u.sync([
      { ...start(V), startedAt: later },
      setLog(V, 0, { pain: 7, painKind: "acute", painSite: "shoulder", completedAt: later }),
      { ...abandon(V), at: later },
    ]);
    expect(await u.sync([clear])).toEqual({ applied: 0, duplicates: 1, rejected: [] });
    expect(await ruleIds(u)).toContain("shoulder");
    expect(syncOpSchema.safeParse({ ...clear, site: "neck" }).success).toBe(false);
    expect(syncOpSchema.safeParse({ ...clear, site: "unknown" }).success).toBe(false);
  });

  it("PAIN: a pain site outside the list is refused, and an old client's op without one syncs", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    const neck = setLog(S, 0, { pain: 5, painKind: "acute", painSite: "neck" });
    expect(syncOpSchema.safeParse(neck).success).toBe(false);
    const res = await u.sync([start(S), neck, setLog(S, 1, { pain: 5, painKind: "acute" })]);
    expect(res.applied).toBe(2);
    expect(res.rejected).toHaveLength(1);
    const [row] = await env.db.select().from(setLogs);
    expect(row?.painSite).toBeNull();
  });

  it("applies a full offline session exactly once even if sent twice", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    const ops = [start(S), setLog(S, 0), setLog(S, 1), finish(S)];
    expect(await u.sync(ops)).toEqual({ applied: 4, duplicates: 0, rejected: [] });
    expect(await u.sync(ops)).toEqual({ applied: 0, duplicates: 4, rejected: [] });
    expect(await countLogs(env.db)).toBe(2);
    const row = await session(env.db, S);
    expect(row).toMatchObject({
      userId: u.userId,
      status: "done",
      srpe: 7,
      feeling: "ok",
      jointPain: false,
      deload: false,
      finishedAt: new Date("2026-10-28T11:00:00.000Z"),
      startedAt: new Date(T0),
    });
  });

  it("handles a set that arrives in the same batch right after its session start", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    const log = setLog(S, 0, { swappedFrom: "dumbbell_bench_press", loadKg: 22.5 });
    expect(await u.sync([start(S), log])).toEqual({ applied: 2, duplicates: 0, rejected: [] });
    const [row] = await env.db.select().from(setLogs).where(eq(setLogs.id, log.id));
    expect(row).toMatchObject({
      userId: u.userId,
      sessionId: S,
      loadKg: 22.5,
      swappedFrom: "dumbbell_bench_press",
      completedAt: new Date(T0),
    });
    // The other order cannot work: the set comes before its session exists.
    const S2 = crypto.randomUUID();
    const early = setLog(S2, 0);
    expect(await u.sync([early, start(S2)])).toEqual({
      applied: 1,
      duplicates: 0,
      rejected: [{ id: early.id, op: "set.log", error: "unknown_session" }],
    });
  });

  it("refuses to log sets into another user's session", async () => {
    const env = await setupApp(SENT);
    const owner = await member(env, "Chủ");
    const other = await member(env, "Khác");
    const S = crypto.randomUUID();
    await owner.sync([start(S)]);
    const log = setLog(S, 0);
    const fin = finish(S);
    const ab = abandon(S);
    expect(await other.sync([log, fin, ab])).toEqual({
      applied: 0,
      duplicates: 0,
      rejected: [
        { id: log.id, op: "set.log", error: "forbidden" },
        { id: S, op: "session.finish", error: "forbidden" },
        { id: S, op: "session.abandon", error: "forbidden" },
      ],
    });
    expect(await countLogs(env.db)).toBe(0);
    expect((await session(env.db, S))?.status).toBe("in_progress");
  });

  it("rejects malformed ops without blocking the rest", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    const res = await u.sync([{ op: "session.explode", id: "x-1" }, null, { op: 5 }, start(S)]);
    expect(res).toEqual({
      applied: 1,
      duplicates: 0,
      rejected: [
        { id: "x-1", op: "session.explode", error: "invalid" },
        { id: "", op: "", error: "invalid" },
        { id: "", op: "", error: "invalid" },
      ],
    });
    expect((await session(env.db, S))?.status).toBe("in_progress");
  });

  it("rejects one op with reps 500 as invalid and still applies the valid op after it", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    await u.sync([start(S)]);
    const bad = setLog(S, 0, { reps: 500 });
    const good = setLog(S, 1);
    expect(await u.sync([bad, good])).toEqual({
      applied: 1,
      duplicates: 0,
      rejected: [{ id: bad.id, op: "set.log", error: "invalid" }],
    });
    expect(await countLogs(env.db)).toBe(1);
  });

  it("turns a value Postgres refuses into a per-op invalid, not a 500", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    await u.sync([start(S)]);
    // Passes zod, but Postgres text cannot hold a NUL byte (SQLSTATE class 22).
    const bad = setLog(S, 0, { exerciseId: "bench\u0000press" });
    const good = setLog(S, 1);
    expect(await u.sync([bad, good])).toEqual({
      applied: 1,
      duplicates: 0,
      rejected: [{ id: bad.id, op: "set.log", error: "invalid" }],
    });
  });

  it("abandons a session with a set logged once and counts the repeat as a duplicate", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    // With a set logged, a cancel keeps the session as abandoned: only an empty one is dropped.
    expect(await u.sync([start(S), setLog(S, 0), abandon(S)])).toEqual({
      applied: 3,
      duplicates: 0,
      rejected: [],
    });
    expect(await session(env.db, S)).toMatchObject({
      status: "abandoned",
      finishedAt: new Date("2026-10-28T10:30:00.000Z"),
    });
    expect(await u.sync([abandon(S), finish(S)])).toEqual({
      applied: 0,
      duplicates: 2,
      rejected: [],
    });
    expect((await session(env.db, S))?.status).toBe("abandoned");
    expect(await countLogs(env.db)).toBe(1);

    // An emergency stop is kept even with nothing logged.
    const E = crypto.randomUUID();
    await u.sync([start(E), { ...abandon(E), reason: "emergency" }]);
    expect((await session(env.db, E))?.status).toBe("abandoned");
  });

  it("drops a session cancelled with nothing logged: Hôm nay, Tuần, stats and the next slot never see it", async () => {
    // The friend who opened a session at home by mistake (sim friend-ix/empty.ts).
    const env = await setupApp(new Date("2026-10-28T11:00:00.000Z"));
    const u = await member(env);
    const json = async <T>(path: string) => {
      const res = await u.get(path);
      expect(res.status, path).toBe(200);
      return (await res.json()) as T;
    };
    const next = await json<{ slotKey: string; plan: PlannedSession }>("/api/sessions/next");
    expect(next.slotKey).toBe("upper_a");
    const before = (await json<Stats>("/api/stats")).thisWeekDone;
    const S = crypto.randomUUID();
    expect(await u.sync([start(S, next.plan), abandon(S)])).toEqual({
      applied: 2,
      duplicates: 0,
      rejected: [],
    });
    expect(await session(env.db, S)).toBeUndefined();
    expect(await json<TodaySession[]>("/api/sessions/today")).toEqual([]);
    const week = await json<WeekOverview>("/api/week");
    expect(week.sessions.filter((s) => s.status !== "planned")).toEqual([]);
    expect((await json<Stats>("/api/stats")).thisWeekDone).toBe(before);
    expect((await json<{ slotKey: string }>("/api/sessions/next")).slotKey).toBe("upper_a");
    // A retried cancel finds nothing left to do.
    expect(await u.sync([abandon(S)])).toEqual({ applied: 0, duplicates: 1, rejected: [] });
  });

  it("counts a finish or abandon of a done session as a duplicate", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    await u.sync([start(S), finish(S)]);
    expect(await u.sync([finish(S), abandon(S)])).toEqual({
      applied: 0,
      duplicates: 2,
      rejected: [],
    });
    expect((await session(env.db, S))?.status).toBe("done");
  });

  it("reports ops on a session the server does not have as unknown_session", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    expect(await u.sync([finish(S), { ...abandon(S), reason: "emergency" }])).toEqual({
      applied: 0,
      duplicates: 0,
      rejected: [
        { id: S, op: "session.finish", error: "unknown_session" },
        { id: S, op: "session.abandon", error: "unknown_session" },
      ],
    });
    // Except a cancel: the empty session it dropped is gone, so its retry is a duplicate.
    expect(await u.sync([abandon(S)])).toEqual({ applied: 0, duplicates: 1, rejected: [] });
  });

  it("marks deload only for scheduled or reactive deload reasons", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const [a, b, c] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const flagged = { ...plan([{ ruleId: "time.boxed" }]), deload: true };
    await u.sync([
      start(a, plan([{ ruleId: "deload.scheduled" }])),
      start(b, plan([{ ruleId: "deload.reactive" }])),
      start(c, flagged),
    ]);
    expect((await session(env.db, a))?.deload).toBe(true);
    expect((await session(env.db, b))?.deload).toBe(true);
    expect((await session(env.db, c))?.deload).toBe(false);
  });

  it("rejects a malformed plan as invalid and keeps the next session working", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const [a, b] = [crypto.randomUUID(), crypto.randomUUID()];
    const noReasons = {
      ...plan(),
      exercises: [
        { itemKey: "upper_a:0", exerciseId: "barbell-bench-press", role: "main", sets: [] },
      ],
    };
    const result = await u.sync([
      start(a, plan([null as unknown as Reason])),
      start(b, noReasons as unknown as PlannedSession),
      finish(a),
      finish(b),
    ]);
    expect(result.applied).toBe(0);
    expect(result.rejected.map((r) => r.error)).toEqual([
      "invalid",
      "invalid",
      "unknown_session",
      "unknown_session",
    ]);
    expect(await session(env.db, a)).toBeUndefined();
    expect((await u.get("/api/sessions/next")).status).toBe(200);
  });

  it("still plans the next session when a stored plan cannot be read", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const id = crypto.randomUUID();
    await u.sync([start(id), finish(id)]);
    // A row written before plans were validated: a null reason and an exercise without reasons.
    const bad = { ...plan([null as unknown as Reason]), exercises: [{ itemKey: "upper_a:0" }] };
    await env.db
      .update(sessions)
      .set({ plan: bad as PlannedSession })
      .where(eq(sessions.id, id));
    const res = await u.get("/api/sessions/next");
    expect(res.status).toBe(200);
    // The done session still counts for the rotation: upper_a is behind, lower_a is next.
    expect(((await res.json()) as { slotKey: string }).slotKey).toBe("lower_a");
  });

  it("rejects a session start when the user has no active program", async () => {
    const env = await setupApp(SENT);
    const u = await authed(env.app, env.db, env.clock);
    const S = crypto.randomUUID();
    const res = await u.post("/api/sync", { ops: [start(S)] });
    expect(await res.json()).toEqual({
      applied: 0,
      duplicates: 0,
      rejected: [{ id: S, op: "session.start", error: "invalid" }],
    });
  });

  it("logs a sport session once", async () => {
    // The clock after the match: a sport dated ahead of now is refused.
    const env = await setupApp(new Date("2026-10-28T12:00:00Z"));
    const u = await member(env);
    const op = {
      op: "sport.log",
      id: crypto.randomUUID(),
      kind: "football",
      startedAt: T0,
      durationMin: 90,
      srpe: 8,
      outdoor: true,
    };
    expect(await u.sync([op])).toEqual({ applied: 1, duplicates: 0, rejected: [] });
    expect(await u.sync([op])).toEqual({ applied: 0, duplicates: 1, rejected: [] });
  });

  it("accepts a start with a real plan plus 50 set logs under 64 KB", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const { plan: real } = (await (await u.get("/api/sessions/next")).json()) as {
      plan: PlannedSession;
    };
    expect(real.exercises.length).toBeGreaterThan(0);
    const S = crypto.randomUUID();
    const ops = [start(S, real), ...Array.from({ length: 50 }, (_, i) => setLog(S, i))];
    expect(new TextEncoder().encode(JSON.stringify({ ops })).length).toBeLessThan(64 * 1024);
    expect(await u.sync(ops)).toEqual({ applied: 51, duplicates: 0, rejected: [] });
    expect((await session(env.db, S))?.plan).toEqual(real);
  });

  it("needs a signed-in user who is not blocked by screening", async () => {
    const env = await setupApp(SENT);
    const anon = await env.app.request("/api/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ops: [start(crypto.randomUUID())] }),
    });
    expect(anon.status).toBe(401);
    const u = await member(env);
    await u.post("/api/screening", {
      answers: {
        age: 17,
        exercisesRegularly: true,
        knownDisease: false,
        symptoms: false,
        pregnantOrBreastfeeding: false,
        insulinOrSulfonylurea: false,
        kidneyDisease: false,
      },
      attestedClearance: false,
    });
    const S = crypto.randomUUID();
    const res = await u.post("/api/sync", { ops: [start(S)] });
    expect(res.status).toBe(403);
    expect(await session(env.db, S)).toBeUndefined();
  });

  it("rejects a batch over 100 ops and a non-JSON body", async () => {
    const env = await setupApp(SENT);
    const u = await member(env);
    const S = crypto.randomUUID();
    const tooMany = Array.from({ length: 101 }, (_, i) => setLog(S, i));
    expect((await u.post("/api/sync", { ops: tooMany })).status).toBe(422);
    expect((await u.post("/api/sync", { ops: [] })).status).toBe(422);
    const raw = await env.app.request("/api/sync", {
      method: "POST",
      headers: { cookie: u.cookie, "content-type": "application/json" },
      body: "{",
    });
    expect(raw.status).toBe(400);
  });
});
