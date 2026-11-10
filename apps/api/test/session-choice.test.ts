import { EQUIPMENT } from "@forge/content";
import { programs, sessions, setLogs } from "@forge/db";
import type {
  PlannedExercise,
  PlannedSession,
  SessionDetail,
  SyncResult,
  WeekOverview,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

// Choosing what to train: a session picked from Tuần này, the offered one skipped, a session found
// open on the server, one picked up after hours, and the reps the first set starts with.

/** Vietnam local `hh:mm` on `day`. */
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const iso = (d: Date) => d.toISOString();
const HOUR = 3_600_000;
const BENCH = "barbell-bench-press";

type Next = {
  slotKey: string;
  offered: string;
  plan: PlannedSession;
  open?: { id: string; nameVi: string; startedAt: string };
};

/** A Tuesday evening, a 4-day lifter with a full gym and a programme. */
async function user(now = at("2026-11-03", "18:00")) {
  const env = await setupApp(now);
  const u = await authed(env.app, env.db, env.clock);
  await u.put("/api/profile", {
    sex: "male",
    birthYear: 1995,
    heightCm: 172,
    weightKg: 72,
    waistCm: 84,
    neckCm: null,
    jobActivity: "light",
    goal: "recomp",
    ratePctPerWeek: 0.25,
    level: "intermediate",
    daysPerWeek: 4,
    minutesPerSession: 60,
    preferredTime: null,
    gymHasAc: null,
  });
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  expect((await u.post("/api/program", {})).status).toBe(200);
  const [program] = await env.db.select().from(programs).where(eq(programs.userId, u.userId));
  const json = async <T>(path: string) => (await (await u.get(path)).json()) as T;
  const sync = async (...ops: unknown[]) => {
    const res = await u.post("/api/sync", { ops });
    expect(res.status).toBe(200);
    return (await res.json()) as SyncResult;
  };
  const next = (query = "") => json<Next>(`/api/sessions/next${query}`);
  const start = async (id: string, startedAt: Date, query = "") => {
    const { plan, slotKey } = await next(query);
    return {
      op: "session.start",
      id,
      slotKey,
      templateKey: plan.templateKey,
      plan,
      startedAt: iso(startedAt),
    };
  };
  return { ...env, u, json, sync, next, start, programId: program?.id as string };
}

const setOp = (sessionId: string, when: Date, extra = {}) => ({
  op: "set.log",
  id: crypto.randomUUID(),
  sessionId,
  exerciseId: BENCH,
  setIndex: 0,
  loadKg: 40,
  reps: 8,
  rir: 2,
  pain: null,
  isWarmup: false,
  completedAt: iso(when),
  swappedFrom: null,
  ...extra,
});
const finishOp = (id: string, when: Date) => ({
  op: "session.finish",
  id,
  finishedAt: iso(when),
  srpe: 7,
  feeling: "ok",
  jointPain: false,
});

describe("GET /api/sessions/next?slot=", () => {
  it("plans the slot asked for and still names the one the queue offers", async () => {
    const s = await user();
    const own = await s.next();
    expect(own).toMatchObject({ slotKey: "upper_a", offered: "upper_a" });
    const picked = await s.next("?slot=upper_b");
    expect(picked).toMatchObject({ slotKey: "upper_b", offered: "upper_a" });
    expect(picked.plan.slotKey).toBe("upper_b");
    expect(picked.plan.exercises.length).toBeGreaterThan(0);
    expect(picked.plan.exercises.every((e) => e.itemKey.startsWith("upper_b:"))).toBe(true);
    // The 25-minute plan of that slot too.
    expect((await s.next("?slot=upper_b&minutes=25")).plan.slotKey).toBe("upper_b");
  });

  it("refuses a slot the programme does not have", async () => {
    const s = await user();
    expect((await s.u.get("/api/sessions/next?slot=legs")).status).toBe(422);
    expect((await s.u.get("/api/sessions/next?slot=")).status).toBe(422);
  });

  it("drops a skip made while another session was the offered one", async () => {
    const s = await user();
    // Skipped upper_a for lower_a: stands while upper_a is still what the queue offers.
    expect((await s.next("?slot=lower_a&from=upper_a")).slotKey).toBe("lower_a");
    // The queue moved on since (another device trained): the skip no longer means anything.
    const id = crypto.randomUUID();
    const t = at("2026-11-03", "18:00");
    await s.sync(await s.start(id, t), setOp(id, t), finishOp(id, new Date(t.getTime() + HOUR)));
    s.clock.now = at("2026-11-04", "18:00");
    expect(await s.next("?slot=lower_a&from=upper_a")).toMatchObject({
      slotKey: "lower_a",
      offered: "lower_a",
    });
    expect(await s.next("?slot=lower_b&from=upper_a")).toMatchObject({
      slotKey: "lower_a",
      offered: "lower_a",
    });
  });

  it("moves the queue on from a session picked out of turn", async () => {
    const s = await user();
    const id = crypto.randomUUID();
    const t = at("2026-11-03", "18:00");
    await s.sync(
      await s.start(id, t, "?slot=upper_b"),
      setOp(id, t),
      finishOp(id, new Date(t.getTime() + HOUR)),
    );
    s.clock.now = at("2026-11-04", "18:00");
    expect((await s.next()).slotKey).toBe("lower_b");
  });
});

describe("GET /api/week?slot=", () => {
  it("lists the week from the session skipped to", async () => {
    const s = await user();
    const planned = (w: WeekOverview) =>
      w.sessions.filter((x) => x.status === "planned").map((x) => x.slotKey);
    expect(planned(await s.json<WeekOverview>("/api/week"))).toEqual([
      "upper_a",
      "lower_a",
      "upper_b",
      "lower_b",
    ]);
    const skipped = await s.json<WeekOverview>("/api/week?slot=lower_a&from=upper_a");
    expect(planned(skipped)).toEqual(["lower_a", "upper_b", "lower_b", "upper_a"]);
    // What the page needs to name the skipped session and to tell a skip that no longer stands.
    expect(skipped).toMatchObject({ templateKey: "ul4", offered: "upper_a" });
    // A skip the queue has left behind changes nothing; an unknown slot is refused.
    expect(planned(await s.json<WeekOverview>("/api/week?slot=lower_a&from=lower_b"))).toEqual([
      "upper_a",
      "lower_a",
      "upper_b",
      "lower_b",
    ]);
    expect((await s.u.get("/api/week?slot=legs")).status).toBe(422);
  });
});

describe("a session open on the server", () => {
  it("is named by /sessions/next until it ends, the newest first", async () => {
    const s = await user();
    expect((await s.next()).open).toBeUndefined();
    const id = crypto.randomUUID();
    const t = at("2026-11-03", "18:00");
    await s.sync(await s.start(id, t), setOp(id, t));
    expect((await s.next()).open).toEqual({ id, nameVi: "Thân trên A", startedAt: iso(t) });
    await s.sync(finishOp(id, new Date(t.getTime() + HOUR)));
    expect((await s.next()).open).toBeUndefined();
  });
});

describe("session.resume", () => {
  const tuesday = at("2026-11-03", "18:00");
  const lastSet = at("2026-11-03", "18:30");
  const morning = at("2026-11-04", "07:00");
  // "Tập tiếp" at 07:00: everything since the last set plus its 5 minutes was a stop.
  const stop = morning.getTime() - lastSet.getTime() - 5 * 60_000;

  async function resumed() {
    const s = await user(tuesday);
    const id = crypto.randomUUID();
    await s.sync(await s.start(id, tuesday), setOp(id, lastSet));
    s.clock.now = morning;
    const op = { op: "session.resume", id, at: iso(morning), pausedMs: stop };
    return { s, id, op };
  }
  const minutes = async (s: Awaited<ReturnType<typeof user>>, id: string) =>
    (await s.json<WeekOverview>("/api/week")).sessions.find((x) => x.id === id)?.minutes;

  it("keeps the stop out of the session's minutes, and a retry changes nothing", async () => {
    const { s, id, op } = await resumed();
    expect((await s.sync(op)).applied).toBe(1);
    expect((await s.sync(op)).duplicates).toBe(1);
    const d = await s.json<SessionDetail>(`/api/sessions/${id}`);
    expect(d).toMatchObject({ status: "in_progress", pausedMs: stop });
    // Two more sets, ended at 07:40: 35 minutes on Tuesday and 40 this morning.
    const end = at("2026-11-04", "07:40");
    s.clock.now = end;
    await s.sync(setOp(id, at("2026-11-04", "07:30"), { setIndex: 1 }), finishOp(id, end));
    expect(await minutes(s, id)).toBe(75);
  });

  it("clips one picked up, trained on and left open again at its last set", async () => {
    const { s, id, op } = await resumed();
    await s.sync(op);
    s.clock.now = at("2026-11-04", "07:30");
    await s.sync(setOp(id, s.clock.now, { setIndex: 1 }));
    const evening = at("2026-11-04", "21:00");
    s.clock.now = evening;
    await s.sync(finishOp(id, evening));
    const d = await s.json<SessionDetail>(`/api/sessions/${id}`);
    expect(d.finishedAt).toBe(iso(at("2026-11-04", "07:35")));
    expect(await minutes(s, id)).toBe(70);
  });

  it("never takes more paused time than has passed, nor any for a session that ended", async () => {
    const { s, id, op } = await resumed();
    expect((await s.sync({ ...op, pausedMs: 400 * 24 * HOUR })).applied).toBe(1);
    const d = await s.json<SessionDetail>(`/api/sessions/${id}`);
    expect(d.pausedMs).toBe(morning.getTime() - tuesday.getTime());
    await s.sync(finishOp(id, morning));
    expect((await s.sync({ ...op, pausedMs: 1 })).rejected).toMatchObject([{ error: "invalid" }]);
    const other = await user(tuesday);
    expect((await other.sync(op)).rejected).toMatchObject([{ error: "unknown_session" }]);
  });
});

describe("the reps a set starts with", () => {
  const ex = (loadKg: number): PlannedExercise => ({
    itemKey: "upper_a:0",
    exerciseId: BENCH,
    role: "main",
    sets: Array.from({ length: 3 }, () => ({
      targetReps: [6, 10] as [number, number],
      targetRir: 2,
      loadKg,
    })),
    restSec: 120,
    substitutes: [],
    reasons: [],
  });

  /** A done upper_a a week ago with the bench at 80 kg for `reps`, then the rest of the round. */
  async function after(reps: number[]) {
    const s = await user(at("2026-11-10", "18:00"));
    const seed = async (slotKey: string, when: Date, exercises: PlannedExercise[]) => {
      const id = crypto.randomUUID();
      await s.db.insert(sessions).values({
        id,
        userId: s.u.userId,
        programId: s.programId,
        templateKey: "ul4",
        slotKey,
        status: "done",
        plan: {
          templateKey: "ul4",
          slotKey,
          nameVi: slotKey,
          exercises,
          estimatedMinutes: 60,
          deload: false,
          reasons: [],
        } satisfies PlannedSession,
        startedAt: when,
        finishedAt: new Date(when.getTime() + HOUR),
      });
      return id;
    };
    const id = await seed("upper_a", at("2026-11-03", "18:00"), [ex(80)]);
    await s.db.insert(setLogs).values(
      reps.map((n, i) => ({
        id: crypto.randomUUID(),
        userId: s.u.userId,
        sessionId: id,
        exerciseId: BENCH,
        setIndex: i,
        loadKg: 80,
        reps: n,
        rir: 2,
        isWarmup: false,
        completedAt: new Date(at("2026-11-03", "18:00").getTime() + (i + 1) * 60_000),
      })),
    );
    await seed("lower_b", at("2026-11-08", "18:00"), []);
    const plan = (await s.next()).plan;
    return plan.exercises.find((e) => e.itemKey === "upper_a:0") as PlannedExercise;
  }

  it("are last time's, set by set, while the load is the same", async () => {
    const bench = await after([9, 8, 7]);
    expect(bench.sets.map((x) => x.loadKg)).toEqual([80, 80, 80]);
    expect(bench.sets.map((x) => x.lastReps)).toEqual([9, 8, 7]);
  });

  it("are left out once the load went up, and stay inside the range", async () => {
    const up = await after([10, 10, 10]);
    expect(up.sets[0]?.loadKg).toBeGreaterThan(80);
    expect(up.sets.map((x) => x.lastReps)).toEqual([undefined, undefined, undefined]);
    // Two sets logged, the third planned: it takes the last one done; 4 reps read as the range's 6.
    const short = await after([8, 4]);
    expect(short.sets.map((x) => x.lastReps)).toEqual([8, 6, 6]);
  });
});
