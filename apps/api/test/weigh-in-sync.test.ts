import { weighIns } from "@forge/db";
import type { SyncResult, TodayTargets, WeighIn } from "@forge/engine";
import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

// A weigh-in typed with no connection: the outbox sends it as weighin.log, and the server files it
// as POST /api/weigh-ins would have at the moment it was typed.
const PROFILE = {
  sex: "male",
  birthYear: 2000,
  heightCm: 168,
  weightKg: 80,
  waistCm: 94,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "lose",
  ratePctPerWeek: 0.5,
  level: "novice",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "18:30",
  gymHasAc: true,
};
const at = (day: string, hhmm = "07:30") => new Date(`${day}T${hhmm}:00+07:00`);
const MON = "2026-11-09";
const TUE = "2026-11-10";

async function setup(name = "Tài") {
  const env = await setupApp(at(MON, "06:00"));
  const u = await authed(env.app, env.db, env.clock, name);
  expect((await u.put("/api/profile", PROFILE)).status).toBe(200);
  const rows = () =>
    env.db
      .select({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status })
      .from(weighIns)
      .where(eq(weighIns.userId, u.userId))
      .orderBy(asc(weighIns.day));
  const sync = async (...ops: unknown[]) => {
    const res = await u.post("/api/sync", { ops });
    expect(res.status).toBe(200);
    return (await res.json()) as SyncResult;
  };
  return { ...env, u, rows, sync };
}

const queued = (kg: number, typed: Date, id = crypto.randomUUID()) => ({
  op: "weighin.log",
  id,
  kg,
  at: typed.toISOString(),
});

describe("POST /api/sync with a queued weigh-in", () => {
  it("files it on the day it was typed, and sent twice it is one weigh-in", async () => {
    const { clock, rows, sync, u } = await setup();
    const op = queued(79.6, at(MON));
    // The phone finds the server the next morning.
    clock.now = at(TUE, "08:00");
    expect(await sync(op)).toEqual({ applied: 1, duplicates: 0, rejected: [] });
    expect(await sync(op)).toEqual({ applied: 0, duplicates: 1, rejected: [] });
    expect(await rows()).toEqual([{ day: MON, kg: 79.6, status: "ok" }]);
    const targets = (await (await u.get("/api/targets/today")).json()) as TodayTargets;
    expect(targets.weighIn).toBeNull();
    expect(targets.lastWeighIn).toEqual({ day: MON, kg: 79.6, status: "ok" });
  });

  it("judges it as the online save does: a far-off weight waits for the owner's yes", async () => {
    const online = await setup("Online");
    const offline = await setup("Offline");
    for (const kg of [79.6, 70.5]) {
      online.clock.now = at(MON, "07:30");
      const posted = (await (await online.u.post("/api/weigh-ins", { kg })).json()) as {
        weighIn: WeighIn;
      };
      offline.clock.now = at(MON, "09:00");
      expect((await offline.sync(queued(kg, at(MON, "07:30")))).applied).toBe(1);
      expect(await offline.rows()).toEqual([posted.weighIn]);
      await online.db.delete(weighIns);
      await offline.db.delete(weighIns);
    }
    // 70,5 against a profile weight of 80: left out until confirmed, never counted on its own.
    await offline.sync(queued(70.5, at(MON, "07:30")));
    expect((await offline.rows())[0]?.status).toBe("excluded");
    const targets = (await (await offline.u.get("/api/targets/today")).json()) as TodayTargets;
    expect(targets.lastWeighIn?.status).toBe("excluded");
    expect(targets.recentWeighIns).toEqual([]);
  });

  it("keeps one weigh-in a day: the number typed last stays, whichever arrives last", async () => {
    const { clock, rows, sync, u } = await setup();
    // Typed offline at 07:00, then a new number saved online at 07:20: the late op changes nothing.
    const early = queued(79.9, at(MON, "07:00"));
    clock.now = at(MON, "07:20");
    expect((await u.post("/api/weigh-ins", { kg: 79.4 })).status).toBe(200);
    clock.now = at(MON, "07:25");
    expect(await sync(early)).toEqual({ applied: 0, duplicates: 1, rejected: [] });
    expect(await rows()).toEqual([{ day: MON, kg: 79.4, status: "ok" }]);
    // A number typed after the stored one takes its place.
    clock.now = at(MON, "08:00");
    expect((await sync(queued(79.2, at(MON, "07:40")))).applied).toBe(1);
    expect(await rows()).toEqual([{ day: MON, kg: 79.2, status: "ok" }]);
  });

  it("never takes back a yes: a retry of the op the owner has since confirmed is a duplicate", async () => {
    const { clock, rows, sync, u } = await setup();
    const op = queued(70.5, at(MON, "07:00"));
    clock.now = at(MON, "07:05");
    // Applied, but the answer never reached the phone: the op stays in its outbox.
    expect((await sync(op)).applied).toBe(1);
    clock.now = at(MON, "07:10");
    expect((await u.post("/api/weigh-ins", { kg: 70.5, confirm: true })).status).toBe(200);
    clock.now = at(MON, "07:15");
    expect(await sync(op)).toEqual({ applied: 0, duplicates: 1, rejected: [] });
    expect(await rows()).toEqual([{ day: MON, kg: 70.5, status: "confirmed" }]);
  });

  it("refuses a time that has not come and a day too old to fix, and takes a fast clock as now", async () => {
    const { clock, rows, sync } = await setup();
    clock.now = at(TUE, "08:00");
    const ahead = queued(79.6, at(TUE, "09:30"));
    const old = queued(79.6, at("2026-11-03"));
    const outOfRange = queued(25, at(TUE, "07:00"));
    expect((await sync(ahead, old, outOfRange)).rejected).toEqual([
      { id: ahead.id, op: "weighin.log", error: "invalid" },
      { id: old.id, op: "weighin.log", error: "invalid" },
      { id: outOfRange.id, op: "weighin.log", error: "invalid" },
    ]);
    expect(await rows()).toEqual([]);
    // 40 minutes ahead is a phone clock set by hand: its "now" is the server's now.
    expect((await sync(queued(79.6, at(TUE, "08:40")))).applied).toBe(1);
    // Six days back can still be deleted in the sheet, so it can still land.
    expect((await sync(queued(79.8, at("2026-11-04")))).applied).toBe(1);
    expect(await rows()).toEqual([
      { day: "2026-11-04", kg: 79.8, status: "ok" },
      { day: TUE, kg: 79.6, status: "ok" },
    ]);
  });

  it("refuses one for a user with no profile, and never writes another user's row", async () => {
    const { app, db, clock, rows, sync } = await setup();
    const other = await authed(app, db, clock, "Khách");
    const op = queued(79.6, at(MON, "05:30"));
    const res = await other.post("/api/sync", { ops: [op] });
    // As the online save's 409: with no profile there is no weight to judge it against.
    expect(((await res.json()) as SyncResult).rejected).toEqual([
      { id: op.id, op: "weighin.log", error: "invalid" },
    ]);
    expect(await rows()).toEqual([]);
    expect((await sync(op)).applied).toBe(1);
    expect(await db.select({ userId: weighIns.userId }).from(weighIns)).toHaveLength(1);
  });
});
