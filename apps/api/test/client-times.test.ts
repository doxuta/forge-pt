import { EQUIPMENT } from "@forge/content";
import type { PlannedSession, SessionDetail, SyncResult, WeekOverview } from "@forge/engine";
import { describe, expect, it } from "vitest";
import type { Stats } from "../src/routes/progress.ts";
import { authed, setupApp } from "./utils.ts";

// What an absurd but possible client sends: a session left open a day, a clock at year 1, a load
// under a column's precision, a NUL, year 0000, two saves at once. Never a 500, never a wrong number.

/** Vietnam local `hh:mm` on `day`. */
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const iso = (d: Date) => d.toISOString();
const YEAR_1 = "0001-01-01T00:00:00.000Z";
const BENCH = "barbell-bench-press";

async function user(now: Date) {
  const env = await setupApp(now);
  const u = await authed(env.app, env.db, env.clock);
  const profile = {
    sex: "male",
    birthYear: 1995,
    heightCm: 172,
    weightKg: 72,
    waistCm: 84,
    neckCm: null,
    jobActivity: "light",
    goal: "recomp",
    ratePctPerWeek: 0.25,
    level: "novice",
    daysPerWeek: 4,
    minutesPerSession: 60,
    preferredTime: null,
    gymHasAc: null,
  };
  expect((await u.put("/api/profile", profile)).status).toBe(200);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  expect((await u.post("/api/program", {})).status).toBe(200);
  const sync = async (...ops: unknown[]) => {
    const res = await u.post("/api/sync", { ops });
    expect(res.status).toBe(200);
    return (await res.json()) as SyncResult;
  };
  const json = async <T>(path: string) => (await (await u.get(path)).json()) as T;
  const start = async (id: string, startedAt: Date | string) => {
    const { plan } = await json<{ plan: PlannedSession }>("/api/sessions/next");
    return {
      op: "session.start",
      id,
      slotKey: plan.slotKey,
      templateKey: plan.templateKey,
      plan,
      startedAt: typeof startedAt === "string" ? startedAt : iso(startedAt),
    };
  };
  /** Its minutes on Tuần; `day`: and on the stats' bar of that day, which counts done ones only. */
  const minutes = async (id: string, day?: string) => {
    const shown = (await json<WeekOverview>("/api/week")).sessions.find(
      (s) => s.id === id,
    )?.minutes;
    if (day) {
      const stats = await json<Stats>("/api/stats");
      expect(stats.days.find((d) => d.day === day)?.minutes).toBe(shown);
    }
    return shown;
  };
  return { ...env, u, sync, json, start, minutes };
}

const setOp = (sessionId: string, when: Date | string, extra = {}) => ({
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
  completedAt: typeof when === "string" ? when : iso(when),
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
const foodOp = (when: string, day: string) => ({
  op: "food.log",
  id: crypto.randomUUID(),
  loggedAt: when,
  day,
  foodId: null,
  name: "Phở",
  size: null,
  quantity: 1,
  kcal: 450,
  proteinG: 25,
});

describe("a session left open a day never reads as a day of training", () => {
  const tuesday = at("2026-11-03", "18:00");
  const wednesday = at("2026-11-04", "20:00");

  it("the emergency stop the next evening ends it with its last set", async () => {
    const s = await user(tuesday);
    const id = crypto.randomUUID();
    const last = at("2026-11-03", "18:00");
    await s.sync(await s.start(id, tuesday), setOp(id, last));
    s.clock.now = wednesday;
    const stop = { op: "session.abandon", id, at: iso(wednesday), reason: "emergency" };
    expect((await s.sync(stop)).applied).toBe(1);
    const d = await s.json<SessionDetail>(`/api/sessions/${id}`);
    expect(d.status).toBe("abandoned");
    expect(d.finishedAt).toBe(iso(new Date(last.getTime() + 5 * 60_000)));
    expect(await s.minutes(id)).toBe(5);
  });

  it("the emergency stop with a clock behind the start ends it at the start", async () => {
    const s = await user(tuesday);
    const id = crypto.randomUUID();
    await s.sync(await s.start(id, tuesday), setOp(id, tuesday));
    const stop = {
      op: "session.abandon",
      id,
      at: iso(at("2026-11-03", "17:00")),
      reason: "emergency",
    };
    expect((await s.sync(stop)).applied).toBe(1);
    expect(await s.minutes(id)).toBe(0);
  });

  it("a set logged into it the next evening caps its minutes at one sitting", async () => {
    const s = await user(tuesday);
    const id = crypto.randomUUID();
    await s.sync(await s.start(id, tuesday), setOp(id, tuesday));
    s.clock.now = wednesday;
    const r = await s.sync(setOp(id, wednesday, { setIndex: 1 }), finishOp(id, wednesday));
    expect(r.applied).toBe(2);
    expect(await s.minutes(id, "2026-11-03")).toBe(360);
  });

  it("a reopen left open overnight caps its minutes too", async () => {
    const s = await user(at("2026-11-03", "07:00"));
    const id = crypto.randomUUID();
    await s.sync(await s.start(id, s.clock.now), setOp(id, s.clock.now));
    s.clock.now = at("2026-11-03", "08:00");
    await s.sync(finishOp(id, s.clock.now));
    expect(await s.minutes(id, "2026-11-03")).toBe(60);
    s.clock.now = at("2026-11-03", "20:00");
    await s.sync({ op: "session.reopen", id, at: iso(s.clock.now) });
    s.clock.now = wednesday;
    await s.sync(finishOp(id, wednesday));
    expect(await s.minutes(id, "2026-11-03")).toBe(360);
  });
});

describe("a reopened session the next start closes", () => {
  it("keeps its minutes when the reopen logged nothing", async () => {
    const s = await user(new Date("2026-11-03T01:00:00Z"));
    const id = crypto.randomUUID();
    await s.sync(await s.start(id, s.clock.now), setOp(id, s.clock.now));
    s.clock.now = new Date("2026-11-03T02:00:00Z");
    await s.sync(setOp(id, s.clock.now), finishOp(id, s.clock.now));
    s.clock.now = new Date("2026-11-03T12:00:00Z");
    await s.sync({ op: "session.reopen", id, at: iso(s.clock.now) });
    s.clock.now = new Date("2026-11-04T01:00:00Z");
    await s.sync(await s.start(crypto.randomUUID(), s.clock.now));
    expect(await s.minutes(id)).toBe(60);
  });

  it("still takes the sitting off when sets came after the reopen", async () => {
    const s = await user(new Date("2026-11-03T01:00:00Z"));
    const id = crypto.randomUUID();
    await s.sync(await s.start(id, s.clock.now), setOp(id, s.clock.now));
    s.clock.now = new Date("2026-11-03T02:00:00Z");
    await s.sync(setOp(id, s.clock.now), finishOp(id, s.clock.now));
    s.clock.now = new Date("2026-11-03T03:00:00Z");
    await s.sync({ op: "session.reopen", id, at: iso(s.clock.now) });
    s.clock.now = new Date("2026-11-03T03:30:00Z");
    await s.sync(setOp(id, s.clock.now));
    s.clock.now = new Date("2026-11-04T01:00:00Z");
    await s.sync(await s.start(crypto.randomUUID(), s.clock.now));
    // 01:00 to 03:30, less the hour it sat finished.
    expect(await s.minutes(id)).toBe(90);
  });
});

describe("a clock at year 1", () => {
  const now = at("2026-11-04", "18:00");

  it("refuses the start alone: the batch answers 200 and what follows it lands", async () => {
    const s = await user(now);
    const id = crypto.randomUUID();
    const r = await s.sync(
      await s.start(id, YEAR_1),
      setOp(id, YEAR_1),
      foodOp(iso(now), "2026-11-04"),
    );
    expect(r.applied).toBe(1);
    expect(r.rejected.map((x) => [x.op, x.error])).toEqual([
      ["session.start", "invalid"],
      ["set.log", "unknown_session"],
    ]);
  });

  it("takes every other op dated then without a throw", async () => {
    const s = await user(now);
    const id = crypto.randomUUID();
    const set = setOp(id, now);
    await s.sync(await s.start(id, now), set);
    const r = await s.sync(
      {
        op: "set.edit",
        id: crypto.randomUUID(),
        setId: set.id,
        loadKg: 45,
        reps: 8,
        rir: 2,
        at: YEAR_1,
      },
      { op: "session.reopen", id, at: YEAR_1 },
      foodOp(YEAR_1, "0001-01-01"),
      {
        op: "sport.log",
        id: crypto.randomUUID(),
        kind: "football",
        startedAt: YEAR_1,
        durationMin: 60,
        srpe: 6,
        outdoor: true,
      },
      { op: "session.abandon", id, at: YEAR_1, reason: "emergency" },
    );
    expect(r.rejected.map((x) => x.op)).toEqual(["food.log", "sport.log"]);
    const d = await s.json<SessionDetail>(`/api/sessions/${id}`);
    expect(d.finishedAt).toBe(iso(now)); // behind the start is the start
  });

  it("a set dated before its session keeps the set, at the session's start", async () => {
    const s = await user(now);
    const id = crypto.randomUUID();
    const r = await s.sync(
      await s.start(id, now),
      setOp(id, YEAR_1),
      setOp(id, at("2026-11-04", "17:00"), { setIndex: 1 }),
    );
    expect(r.applied).toBe(3);
    const d = await s.json<SessionDetail>(`/api/sessions/${id}`);
    expect(d.logs.map((l) => l.completedAt)).toEqual([iso(now), iso(now)]); // was 2001-01-01
  });

  it("a past start since 1970 still lands, in its own week", async () => {
    const s = await user(now);
    const id = crypto.randomUUID();
    const past = at("2026-10-01", "18:00");
    const r = await s.sync(await s.start(id, past), setOp(id, past));
    expect(r.applied).toBe(2);
    expect((await s.json<SessionDetail>(`/api/sessions/${id}`)).startedAt).toBe(iso(past));
  });
});

describe("a load under what its column keeps", () => {
  const now = at("2026-11-04", "18:00");

  it("is refused by set.log and set.edit, and 0.01 kg is the least that stays", async () => {
    const s = await user(now);
    const id = crypto.randomUUID();
    const set = setOp(id, now, { loadKg: 0.01 });
    expect((await s.sync(await s.start(id, now), set)).applied).toBe(2);
    expect((await s.sync(setOp(id, now, { setIndex: 1, loadKg: 0.004 }))).rejected).toHaveLength(1);
    const edit = {
      op: "set.edit",
      id: crypto.randomUUID(),
      setId: set.id,
      reps: 8,
      rir: 2,
      at: iso(now),
    };
    expect((await s.sync({ ...edit, loadKg: 0.004 })).rejected).toHaveLength(1);
    expect((await s.json<SessionDetail>(`/api/sessions/${id}`)).logs[0]?.loadKg).toBe(0.01);
  });

  it("is refused by PUT /api/declared-loads", async () => {
    const s = await user(now);
    const put = (loadKg: number) =>
      s.u.put("/api/declared-loads", { items: [{ exerciseId: BENCH, loadKg, reps: 8 }] });
    expect((await put(0.001)).status).toBe(422);
    expect((await put(0.01)).status).toBe(200);
  });
});

describe("input Postgres cannot hold answers 422, not 500", () => {
  const now = at("2026-11-04", "18:00");

  it("a NUL pasted into a plan", async () => {
    const s = await user(now);
    const res = await s.u.put("/api/plans", {
      action: { ifText: "x\u0000y", thenText: "ok" },
      coping: null,
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "invalid", message: "Thông tin chưa hợp lệ" });
    // The failed save left nothing behind and the next one works.
    const ok = { action: { ifText: "xy", thenText: "ok" }, coping: null };
    expect((await s.u.put("/api/plans", ok)).status).toBe(200);
  });

  it("the month 0000-01", async () => {
    const s = await user(now);
    const res = await s.u.get("/api/progress/food-month?month=0000-01");
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ message: "Tháng phải có dạng YYYY-MM" });
    expect((await s.u.get("/api/progress/food-month?month=0001-01")).status).toBe(200);
  });
});

// ponytail: PGlite runs transactions one at a time, so this cannot reproduce the race (it passes
// without the lock). The 23505 was reproduced and the lock proved on a real Postgres by hand.
describe("two saves at once", () => {
  const now = at("2026-11-04", "18:00");

  it("PUT /api/equipment all answer 200 and one whole list stays", async () => {
    const s = await user(now);
    const lists = [["dumbbells", "bench"], ["barbell"]];
    const res = await Promise.all(
      [0, 1, 0, 1, 0, 1].map((i) => s.u.put("/api/equipment", { equipmentIds: lists[i] })),
    );
    expect(res.map((r) => r.status)).toEqual(Array(6).fill(200));
    const { equipmentIds } = await s.json<{ equipmentIds: string[] }>("/api/equipment");
    expect([["barbell"], ["bench", "dumbbells"]]).toContainEqual(equipmentIds);
  });

  it("PUT /api/declared-loads all answer 200", async () => {
    const s = await user(now);
    const res = await Promise.all(
      [10, 20, 30].map((loadKg) =>
        s.u.put("/api/declared-loads", { items: [{ exerciseId: BENCH, loadKg, reps: 8 }] }),
      ),
    );
    expect(res.map((r) => r.status)).toEqual([200, 200, 200]);
  });
});
