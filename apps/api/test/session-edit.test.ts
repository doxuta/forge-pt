import { EQUIPMENT, exerciseById } from "@forge/content";
import { sessions, setLogs } from "@forge/db";
import {
  buildSession,
  type PlannedSession,
  type SessionDetail,
  type SyncResult,
  type TodaySession,
  type WeekOverview,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Stats } from "../src/routes/progress.ts";
import { loadEngineInputs } from "../src/training/assemble.ts";
import { authed, setupApp } from "./utils.ts";

// 19:00 in Vietnam on Wednesday 28 October; the session ran from 18:00.
const NOW = new Date("2026-10-28T12:00:00.000Z");
const T0 = "2026-10-28T11:00:00.000Z";
const minute = (n: number) => new Date(Date.parse(T0) + n * 60_000).toISOString();
// 00:30 on Thursday the 29th in Vietnam.
const NEXT_DAY = "2026-10-28T17:30:00.000Z";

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

type Set3 = Array<[loadKg: number, reps: number, rir: number]>;

/** A member who did today's planned session through /api/sync, with `sets` on its first main lift. */
async function trained(sets: Set3) {
  const env = await setupApp(NOW);
  const u = await authed(env.app, env.db, env.clock);
  await u.put("/api/profile", profile);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  await u.post("/api/program", {});
  const sync = async (ops: unknown[]) => {
    const res = await u.post("/api/sync", { ops });
    expect(res.status).toBe(200);
    return (await res.json()) as SyncResult;
  };
  const json = async <T>(path: string) => {
    const res = await u.get(path);
    expect(res.status, path).toBe(200);
    return (await res.json()) as T;
  };
  const { plan } = await json<{ plan: PlannedSession }>("/api/sessions/next");
  const main = plan.exercises.find((e) => e.role === "main");
  if (!main) throw new Error("no main lift");
  const S = crypto.randomUUID();
  const setIds = sets.map(() => crypto.randomUUID());
  const result = await sync([
    { op: "session.start", id: S, slotKey: plan.slotKey, templateKey: "ul4", plan, startedAt: T0 },
    ...sets.map(([loadKg, reps, rir], i) => ({
      op: "set.log",
      id: setIds[i],
      sessionId: S,
      exerciseId: main.exerciseId,
      setIndex: i,
      loadKg,
      reps,
      rir,
      pain: null,
      isWarmup: false,
      completedAt: minute(i + 1),
      swappedFrom: null,
    })),
    {
      op: "session.finish",
      id: S,
      finishedAt: minute(50),
      srpe: 7,
      feeling: "ok",
      jointPain: false,
    },
  ]);
  expect(result.rejected).toEqual([]);
  /** The first set's load the next time this slot comes round, through the builder itself. */
  const nextLoad = async () => {
    const { input } = await loadEngineInputs(env.db, u.userId, env.clock.now);
    const again = buildSession({ ...input, slotKey: plan.slotKey });
    return again.exercises.find((e) => e.itemKey === main.itemKey)?.sets[0]?.loadKg;
  };
  const record = async () =>
    (
      await json<{ records: Array<{ exerciseId: string; value: number }> }>("/api/records")
    ).records.find((r) => r.exerciseId === main.exerciseId);
  const doneSets = async () => {
    const muscle = exerciseById(main.exerciseId)?.primary[0];
    return (await json<WeekOverview>("/api/week")).volume.find((v) => v.muscle === muscle)?.done;
  };
  return { ...env, u, sync, json, S, setIds, main, plan, nextLoad, record, doneSets };
}

const edit = (setId: string, loadKg: number, reps: number, rir: number, at = minute(60)) => ({
  op: "set.edit",
  id: crypto.randomUUID(),
  setId,
  loadKg,
  reps,
  rir,
  at,
});

describe("editing a finished session", () => {
  it("recomputes the next load and the record exactly as if the edited set had been logged", async () => {
    // A calibration session: the next load comes from the median e1RM of its sets.
    const edited = await trained([
      [60, 8, 2],
      [70, 8, 1],
    ]);
    const beforeLoad = await edited.nextLoad();
    const beforeRecord = await edited.record();

    // The top set was really 50 kg × 6: fix it after finishing.
    const r = await edited.sync([edit(edited.setIds[1] as string, 50, 6, 3)]);
    expect(r).toEqual({ applied: 1, duplicates: 0, rejected: [] });

    const direct = await trained([
      [60, 8, 2],
      [50, 6, 3],
    ]);
    expect(await edited.nextLoad()).toBe(await direct.nextLoad());
    expect(await edited.nextLoad()).not.toBe(beforeLoad);
    expect(await edited.record()).toEqual(await direct.record());
    expect((await edited.record())?.value).toBeLessThan(beforeRecord?.value as number);
  });

  it("takes a deleted set out of the week's sets and the session, and an undo puts it back", async () => {
    const t = await trained([
      [60, 8, 2],
      [60, 8, 2],
    ]);
    const before = (await t.doneSets()) as number;
    const del = { op: "set.delete", id: crypto.randomUUID(), setId: t.setIds[1], at: minute(60) };
    expect(await t.sync([del])).toEqual({ applied: 1, duplicates: 0, rejected: [] });
    expect(await t.doneSets()).toBe(before - 1);
    expect((await t.json<SessionDetail>(`/api/sessions/${t.S}`)).logs).toHaveLength(1);
    // A retried delete is a duplicate; the undo is the same set.log again.
    expect(await t.sync([{ ...del, id: crypto.randomUUID() }])).toMatchObject({ duplicates: 1 });
    const undo = {
      op: "set.log",
      id: t.setIds[1],
      sessionId: t.S,
      exerciseId: t.main.exerciseId,
      setIndex: 1,
      loadKg: 60,
      reps: 8,
      rir: 2,
      pain: null,
      isWarmup: false,
      completedAt: minute(2),
      swappedFrom: null,
    };
    expect(await t.sync([undo])).toMatchObject({ applied: 1 });
    expect(await t.doneSets()).toBe(before);
  });

  it("reopens a finished session the same day: the week counts it again only once finished", async () => {
    const t = await trained([[60, 8, 2]]);
    const done = async () => (await t.json<Stats>("/api/stats")).thisWeekDone;
    expect(await done()).toBe(1);
    const reopen = { op: "session.reopen", id: t.S, at: minute(60) };
    expect(await t.sync([reopen])).toEqual({ applied: 1, duplicates: 0, rejected: [] });
    expect(await done()).toBe(0);
    expect((await t.json<SessionDetail>(`/api/sessions/${t.S}`)).status).toBe("in_progress");
    expect(await t.sync([{ ...reopen }])).toMatchObject({ duplicates: 1 });
    const again = {
      op: "session.finish",
      id: t.S,
      finishedAt: minute(70),
      srpe: 8,
      feeling: "hard",
      jointPain: false,
    };
    expect(await t.sync([again])).toMatchObject({ applied: 1 });
    expect(await done()).toBe(1);
    expect((await t.json<SessionDetail>(`/api/sessions/${t.S}`)).finishedAt).toBe(minute(70));
  });

  it("refuses changes made on a later day, but takes a same-day change that syncs after midnight", async () => {
    const t = await trained([[60, 8, 2]]);
    const late = await t.sync([
      edit(t.setIds[0] as string, 55, 8, 2, NEXT_DAY),
      { op: "set.delete", id: crypto.randomUUID(), setId: t.setIds[0], at: NEXT_DAY },
      { op: "session.reopen", id: t.S, at: NEXT_DAY },
      {
        op: "set.log",
        id: crypto.randomUUID(),
        sessionId: t.S,
        exerciseId: t.main.exerciseId,
        setIndex: 1,
        loadKg: 60,
        reps: 8,
        rir: 2,
        pain: null,
        isWarmup: false,
        completedAt: NEXT_DAY,
        swappedFrom: null,
      },
    ]);
    expect(late.rejected.map((x) => [x.op, x.error])).toEqual([
      ["set.edit", "invalid"],
      ["set.delete", "invalid"],
      ["session.reopen", "invalid"],
      ["set.log", "invalid"],
    ]);
    // Made at 23:00 on the session's day, reaching the server at 01:00 the next day.
    t.clock.now = new Date("2026-10-28T18:00:00.000Z");
    const queued = await t.sync([
      edit(t.setIds[0] as string, 55, 8, 2, "2026-10-28T16:00:00.000Z"),
    ]);
    expect(queued).toEqual({ applied: 1, duplicates: 0, rejected: [] });
    // The server clock still bounds `at`: no change dated in the future.
    const ahead = await t.sync([edit(t.setIds[0] as string, 55, 8, 2, "2026-10-28T19:00:00.000Z")]);
    expect(ahead.rejected).toHaveLength(1);
  });

  it("refuses a client time on the session's own day once the server clock is a week past it", async () => {
    const t = await trained([[60, 8, 2]]);
    // `at` claims the session's own day, but the server's clock says it is 8 days later.
    t.clock.now = new Date(Date.parse(NOW.toISOString()) + 8 * 86_400_000);
    const stale = await t.sync([
      edit(t.setIds[0] as string, 55, 8, 2, minute(60)),
      { op: "set.delete", id: crypto.randomUUID(), setId: t.setIds[0], at: minute(60) },
      {
        op: "set.log",
        id: crypto.randomUUID(),
        sessionId: t.S,
        exerciseId: t.main.exerciseId,
        setIndex: 1,
        loadKg: 60,
        reps: 8,
        rir: 2,
        pain: null,
        isWarmup: false,
        completedAt: minute(60),
        swappedFrom: null,
      },
      { op: "session.reopen", id: t.S, at: minute(60) },
    ]);
    expect(stale.rejected.map((x) => [x.op, x.error])).toEqual([
      ["set.edit", "invalid"],
      ["set.delete", "invalid"],
      ["set.log", "invalid"],
      ["session.reopen", "invalid"],
    ]);
    const rows = await t.db.select().from(setLogs).where(eq(setLogs.sessionId, t.S));
    expect(rows.map((r) => [r.id, r.loadKg])).toEqual([[t.setIds[0], 60]]);
    const [row] = await t.db.select().from(sessions).where(eq(sessions.id, t.S));
    expect(row?.status).toBe("done");
  });

  it("stores the rir of an edit, and the next load reads it", async () => {
    const t = await trained([[60, 8, 2]]);
    const before = await t.nextLoad();
    await t.sync([edit(t.setIds[0] as string, 60, 8, 0)]);
    const [row] = await t.db
      .select()
      .from(setLogs)
      .where(eq(setLogs.id, t.setIds[0] as string));
    expect(row?.rir).toBe(0);
    expect((await t.json<SessionDetail>(`/api/sessions/${t.S}`)).logs[0]?.rir).toBe(0);
    const direct = await trained([[60, 8, 0]]);
    expect(await t.nextLoad()).toBe(await direct.nextLoad());
    expect(before).toBeDefined();
  });

  it("clears the effort answers on reopen and refuses to reopen an emergency stop", async () => {
    const t = await trained([[60, 8, 2]]);
    const [done] = await t.db.select().from(sessions).where(eq(sessions.id, t.S));
    expect([done?.srpe, done?.feeling, done?.jointPain]).toEqual([7, "ok", false]);
    await t.sync([{ op: "session.reopen", id: t.S, at: minute(60) }]);
    const [open] = await t.db.select().from(sessions).where(eq(sessions.id, t.S));
    expect([open?.srpe, open?.feeling, open?.jointPain]).toEqual([null, null, null]);

    // An abandoned session stays final, even on its own day.
    const S2 = crypto.randomUUID();
    const r = await t.sync([
      {
        op: "session.finish",
        id: t.S,
        finishedAt: minute(70),
        srpe: 7,
        feeling: "ok",
        jointPain: false,
      },
      {
        op: "session.start",
        id: S2,
        slotKey: t.plan.slotKey,
        templateKey: "ul4",
        plan: t.plan,
        startedAt: minute(55),
      },
      { op: "session.abandon", id: S2, at: minute(56), reason: "emergency" },
      { op: "session.reopen", id: S2, at: minute(58) },
    ]);
    expect(r.rejected.map((x) => [x.op, x.error])).toEqual([["session.reopen", "invalid"]]);
    const [stopped] = await t.db.select().from(sessions).where(eq(sessions.id, S2));
    expect(stopped?.status).toBe("abandoned");
  });

  it("keeps another user's sets out of reach and calls an unknown set invalid", async () => {
    const t = await trained([[60, 8, 2]]);
    const other = await authed(t.app, t.db, t.clock, "Khác");
    const res = await other.post("/api/sync", {
      ops: [
        edit(t.setIds[0] as string, 20, 8, 2),
        { op: "set.delete", id: crypto.randomUUID(), setId: t.setIds[0], at: minute(60) },
        { op: "session.reopen", id: t.S, at: minute(60) },
      ],
    });
    const body = (await res.json()) as SyncResult;
    expect(body.rejected.map((x) => x.error)).toEqual(["forbidden", "forbidden", "forbidden"]);
    expect(await t.sync([edit(crypto.randomUUID(), 20, 8, 2)])).toMatchObject({
      rejected: [{ op: "set.edit", error: "invalid" }],
    });
    expect((await other.get(`/api/sessions/${t.S}`)).status).toBe(404);
  });
});

describe("GET /api/sessions/:id", () => {
  it("returns the plan, the working sets, the records it set and whether it can still change", async () => {
    const t = await trained([
      [60, 8, 2],
      [70, 8, 1],
    ]);
    const d = await t.json<SessionDetail>(`/api/sessions/${t.S}`);
    expect(d).toMatchObject({
      id: t.S,
      status: "done",
      startedAt: T0,
      finishedAt: minute(50),
      editable: true,
      plan: { slotKey: t.plan.slotKey },
    });
    expect(d.logs.map((l) => [l.id, l.loadKg, l.reps])).toEqual([
      [t.setIds[0], 60, 8],
      [t.setIds[1], 70, 8],
    ]);
    // The very first session has nothing to beat.
    expect(d.records).toEqual([]);
    t.clock.now = new Date(NEXT_DAY);
    expect((await t.json<SessionDetail>(`/api/sessions/${t.S}`)).editable).toBe(false);
  });

  it("lists a best beaten by a later session as its record, and drops it once edited below", async () => {
    const t = await trained([[60, 8, 2]]);
    t.clock.now = new Date(minute(100));
    const S2 = crypto.randomUUID();
    const setId = crypto.randomUUID();
    await t.sync([
      {
        op: "session.start",
        id: S2,
        slotKey: t.plan.slotKey,
        templateKey: "ul4",
        plan: t.plan,
        startedAt: minute(80),
      },
      {
        op: "set.log",
        id: setId,
        sessionId: S2,
        exerciseId: t.main.exerciseId,
        setIndex: 0,
        loadKg: 70,
        reps: 8,
        rir: 2,
        pain: null,
        isWarmup: false,
        completedAt: minute(81),
        swappedFrom: null,
      },
      {
        op: "session.finish",
        id: S2,
        finishedAt: minute(90),
        srpe: 7,
        feeling: null,
        jointPain: null,
      },
    ]);
    const records = async () => (await t.json<SessionDetail>(`/api/sessions/${S2}`)).records;
    expect(await records()).toEqual([
      expect.objectContaining({ exerciseId: t.main.exerciseId, kind: "e1rm" }),
    ]);
    await t.sync([edit(setId, 55, 8, 2, minute(95))]);
    expect(await records()).toEqual([]);
  });

  it("answers 404 for an unknown id and leaves /sessions/next and /sessions/today alone", async () => {
    const t = await trained([[60, 8, 2]]);
    expect((await t.u.get(`/api/sessions/${crypto.randomUUID()}`)).status).toBe(404);
    expect((await t.u.get("/api/sessions/next")).status).toBe(200);
    const today = await t.json<TodaySession[]>("/api/sessions/today");
    expect(today).toEqual([
      { id: t.S, nameVi: t.plan.nameVi, status: "done", startedAt: T0, finishedAt: minute(50) },
    ]);
    // A session still in progress is not "done today": it is the workout screen's, not review's.
    const open = crypto.randomUUID();
    await t.sync([
      {
        op: "session.start",
        id: open,
        slotKey: t.plan.slotKey,
        templateKey: "ul4",
        plan: t.plan,
        startedAt: minute(70),
      },
    ]);
    expect((await t.json<TodaySession[]>("/api/sessions/today")).map((s) => s.id)).toEqual([t.S]);
    t.clock.now = new Date(NEXT_DAY);
    expect(await t.json<TodaySession[]>("/api/sessions/today")).toEqual([]);
  });
});

describe("GET /api/week", () => {
  it("gives a done session its id, for its detail page", async () => {
    const t = await trained([[60, 8, 2]]);
    const week = await t.json<WeekOverview>("/api/week");
    expect(week.sessions.filter((s) => s.status === "done").map((s) => s.id)).toEqual([t.S]);
    expect(week.sessions.filter((s) => s.status === "planned").every((s) => !s.id)).toBe(true);
  });
});
