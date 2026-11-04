import { type Db, energyTargets, weighIns } from "@forge/db";
import { addDays, type ProgressView, type TodayTargets, type WeighIn } from "@forge/engine";
import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

// The friend of the typo simulation: installs on Monday evening, weighs most mornings near 80 kg,
// then types 87,4 for 79,4 and taps "Đúng, lưu".
const FRIEND = {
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
const START = "2026-11-09";
const TYPO_DAY = "2026-11-15";
const at = (day: string, hhmm = "07:30") => new Date(`${day}T${hhmm}:00+07:00`);

type Posted = { weighIn: WeighIn; refKg: number; suspect?: { day: string; kg: number } };
// The real mornings after the typo: each one left out against 87,4.
const LATER = [
  ["2026-11-16", 79.7],
  ["2026-11-17", 79.2],
  ["2026-11-18", 79.3],
] as const;
const calibrating = (t: TodayTargets) =>
  t.reasons.find((r) => r.ruleId === "checkin.calibrating")?.params;
/** A user's target rows, oldest first, without what differs between two users. */
const rowsOf = async (db: Db, userId: string) =>
  (
    await db
      .select()
      .from(energyTargets)
      .where(eq(energyTargets.userId, userId))
      .orderBy(asc(energyTargets.id))
  ).map(({ id: _id, userId: _userId, createdAt: _createdAt, ...row }) => row);

/**
 * The friend up to the confirmed typo; `mornings` are the weigh-ins from 11-10 on before it.
 * Without `typo` the friend skips that morning: what deleting it should come back to.
 */
async function friend(mornings = [79.8, 80.1, 79.6, 79.9, 79.5], typo = true) {
  const env = await setupApp(at(START, "21:00"));
  const u = await authed(env.app, env.db, env.clock, "Bạn");
  expect((await u.put("/api/profile", FRIEND)).status).toBe(200);
  const json = async <T>(res: Response, status = 200) => {
    expect(res.status).toBe(status);
    return (await res.json()) as T;
  };
  const targets = async () => json<TodayTargets>(await u.get("/api/targets/today"));
  /** One morning: the weigh-in, then Hôm nay refreshing its targets, as the app does. */
  const weigh = async (day: string, body: { kg: number; confirm?: true }) => {
    env.clock.now = at(day);
    const posted = await json<Posted>(await u.post("/api/weigh-ins", body));
    await targets();
    return posted;
  };
  const del = async (day: string) => u.del(`/api/weigh-ins/${day}`, undefined);
  const statuses = async () =>
    Object.fromEntries(
      (await env.db.select().from(weighIns).where(eq(weighIns.userId, u.userId))).map((w) => [
        w.day,
        w.status,
      ]),
    );
  const targetRows = () => rowsOf(env.db, u.userId);
  for (const [i, kg] of mornings.entries()) await weigh(`2026-11-1${i}`, { kg });
  const before = await targets();
  if (typo) {
    // The typo, confirmed with the big button.
    expect((await weigh(TYPO_DAY, { kg: 87.4 })).weighIn.status).toBe("excluded");
    expect((await weigh(TYPO_DAY, { kg: 87.4, confirm: true })).weighIn.status).toBe("confirmed");
  }
  return { ...env, u, json, targets, weigh, del, statuses, targetRows, before };
}

describe("DELETE /api/weigh-ins/:day", () => {
  it("removes a confirmed typo: the real weigh-ins after it count again and the target comes back", async () => {
    const f = await friend();
    expect(f.before.targetKcal).toBe(2320);
    expect((await f.targets()).targetKcal).toBe(2400); // restarted from 87,4 kg
    for (const [day, kg] of LATER)
      expect((await f.weigh(day, { kg })).weighIn.status).toBe("excluded");

    const after = await f.json<TodayTargets>(await f.del(TYPO_DAY));
    expect(await f.statuses()).toMatchObject({
      "2026-11-16": "ok",
      "2026-11-17": "ok",
      "2026-11-18": "ok",
    });
    expect(await f.statuses()).not.toHaveProperty(TYPO_DAY);
    // No learned maintenance yet: the target restarts from the weight that is left.
    expect(after.targetKcal).toBe(2320);
    expect(after.weighIn).toEqual({ day: "2026-11-18", kg: 79.3, status: "ok" });
    expect(after.recentWeighIns.map((w) => w.kg)).toEqual([
      79.8, 80.1, 79.6, 79.9, 79.5, 79.7, 79.2, 79.3,
    ]);
    expect(after.reasons.find((r) => r.ruleId === "weight.trend")?.params).not.toHaveProperty(
      "restartKg",
    );
    // One average line, no restart, carrying on near 79,5 kg.
    const progress = await f.json<ProgressView>(await f.u.get("/api/progress"));
    expect(progress.trend.some((p) => p.restart)).toBe(false);
    expect(progress.trend.at(-1)?.day).toBe("2026-11-18");
    for (const p of progress.trend) expect(p.kg).toBeGreaterThan(79.4);
    for (const p of progress.trend) expect(p.kg).toBeLessThan(80);
    expect(after.trendKg).toBeCloseTo(79.7, 1);
  });

  it("takes the target rows the jump caused with it: the check-in goes on as if never typed", async () => {
    const typed = await friend();
    const skipped = await friend(undefined, false); // never weighed on 11-15
    for (const f of [typed, skipped]) for (const [day, kg] of LATER) await f.weigh(day, { kg });
    const after = await typed.json<TodayTargets>(await typed.del(TYPO_DAY));
    // The calibration keeps the date it had before the typo; it does not start over today.
    expect(calibrating(after)).toEqual(calibrating(typed.before));
    expect(calibrating(after)).toEqual({ readyFrom: "2026-12-07" });
    const rows = await typed.targetRows();
    expect(rows).toEqual(await skipped.targetRows());
    // No goal change from 87,4 kg, and Monday's check-in weighs the friend as before the typo.
    expect(rows.map((r) => [r.kind, r.effectiveFrom])).toEqual([
      ["start", "2026-11-10"],
      ["weekly", "2026-11-16"],
    ]);
    expect(Number(rows[1]?.inputs.weightKg)).toBeCloseTo(79.8, 1);
  });

  it("runs again a check-in the jump held, once Forge has learned a maintenance", async () => {
    // Two friends weigh a slow loss every morning from 11-10, and the check-in of 11-30 learns a
    // maintenance for each. One types 87,4 on Saturday 12-05 and deletes it on Tuesday; the other
    // skips that morning.
    const env = await setupApp(at(START, "21:00"));
    const friendOf = async (name: string, typo: boolean) => ({
      u: await authed(env.app, env.db, env.clock, name),
      typo,
      status: {} as Record<string, string>,
    });
    const typed = await friendOf("Bạn", true);
    const skipped = await friendOf("Bạn khác", false);
    for (const { u } of [typed, skipped]) {
      expect((await u.put("/api/profile", FRIEND)).status).toBe(200);
      await u.get("/api/targets/today");
    }
    const noise = [0.2, -0.1, 0.1, -0.2, 0];
    for (let i = 0; i < 29; i++) {
      const day = addDays("2026-11-10", i);
      env.clock.now = at(day);
      for (const { u, typo, status } of [typed, skipped]) {
        if (day !== "2026-12-05")
          await u.post("/api/weigh-ins", {
            kg: Math.round((80 - 0.06 * i + (noise[i % 5] ?? 0)) * 10) / 10,
          });
        else if (typo) await u.post("/api/weigh-ins", { kg: 87.4, confirm: true });
        if (typo && day === "2026-12-08")
          expect((await u.del("/api/weigh-ins/2026-12-05", undefined)).status).toBe(200);
        status[day] = ((await (await u.get("/api/targets/today")).json()) as TodayTargets).status;
      }
    }
    expect(["on_track", "adjusted", "recheck"]).toContain(typed.status["2026-11-30"]);
    // The jump restarted Monday's window: that check-in held for it.
    expect(typed.status["2026-12-07"]).toBe("calibrating");
    expect(skipped.status["2026-12-07"]).not.toBe("calibrating");
    // Deleted on Tuesday: this week's check-in runs again, as if 87,4 was never typed.
    expect(typed.status["2026-12-08"]).toBe(skipped.status["2026-12-08"]);
    expect(await rowsOf(env.db, typed.u.userId)).toEqual(await rowsOf(env.db, skipped.u.userId));
  });

  it("keeps a goal change filed since the jump, and restarts the target from the weight left", async () => {
    const f = await friend();
    // Monday: a slower pace chosen in Hồ sơ, and a real morning left out against 87,4.
    f.clock.now = at("2026-11-16");
    expect((await f.u.put("/api/profile", { ...FRIEND, ratePctPerWeek: 0.25 })).status).toBe(200);
    await f.weigh("2026-11-16", { kg: 79.7 });
    f.clock.now = at("2026-11-17");
    await f.json<TodayTargets>(await f.del(TYPO_DAY));
    const rows = await f.targetRows();
    expect(rows.map((r) => [r.kind, r.effectiveFrom, r.ratePctPerWeek])).toEqual([
      ["start", "2026-11-10", 0.5],
      ["goal_change", TYPO_DAY, 0.5],
      ["goal_change", "2026-11-16", 0.25],
      ["goal_change", "2026-11-17", 0.25],
    ]);
    expect(Number(rows.at(-1)?.inputs.weightKg)).toBeCloseTo(79.8, 0);
  });

  it("judges each later weigh-in with the ones before it that count again", async () => {
    // One morning before the typo: the reference is the mean of the earlier weigh-ins.
    const f = await friend([80]);
    expect((await f.weigh("2026-11-16", { kg: 82 })).weighIn.status).toBe("excluded");
    expect((await f.weigh("2026-11-17", { kg: 83.4 })).weighIn.status).toBe("excluded");
    await f.json<TodayTargets>(await f.del(TYPO_DAY));
    // 83,4 is 3,4 kg from 80 alone, but 2,4 from the mean of 80 and 82.
    expect(await f.statuses()).toEqual({
      "2026-11-10": "ok",
      "2026-11-16": "ok",
      "2026-11-17": "ok",
    });
  });

  it("reaches back to today and the 6 days before only", async () => {
    const f = await friend();
    f.clock.now = at("2026-11-18");
    for (const day of ["2026-11-10", "2026-11-11", "2026-11-19", "2026-02-30", "18-11-2026"]) {
      const res = await f.del(day);
      expect(res.status, day).toBe(422);
      expect(await res.json()).toEqual({
        error: "invalid",
        message: "Chỉ xoá được lần cân hôm nay hoặc tối đa 6 ngày trước",
      });
    }
    expect(Object.keys(await f.statuses())).toHaveLength(6);
    expect((await f.del("2026-11-12")).status).toBe(200); // 6 days before
    expect(await f.statuses()).not.toHaveProperty("2026-11-12");
  });

  it("answers 404 for a day without a weigh-in, and leaves the target alone for an ok one", async () => {
    const f = await friend();
    f.clock.now = at("2026-11-16");
    const none = await f.del("2026-11-16");
    expect(none.status).toBe(404);
    expect(await none.json()).toMatchObject({ error: "not_found" });

    // An ok weigh-in restarted nothing, so deleting it writes no target row.
    const rows = () =>
      f.db.select().from(energyTargets).where(eq(energyTargets.userId, f.u.userId));
    await f.targets(); // Monday's check-in row first
    const kept = await rows();
    expect((await f.del("2026-11-13")).status).toBe(200);
    expect(await f.statuses()).toMatchObject({ "2026-11-14": "ok", "2026-11-15": "confirmed" });
    expect(await rows()).toEqual(kept);
  });

  it("keeps the status of the counted ones after it, even one that fitted only with it", async () => {
    // 83,6 counted against the mean of 80 and 82,4 (81,2); against 80 alone it is 3,6 kg off.
    const f = await friend([80, 82.4, 83.6]);
    expect((await f.del("2026-11-11")).status).toBe(200);
    expect(await f.statuses()).toEqual({
      "2026-11-10": "ok",
      "2026-11-12": "ok",
      "2026-11-15": "confirmed",
    });
  });
});

describe("POST /api/weigh-ins after a confirmed jump", () => {
  it("names the jump as a possible typo when the new number fits the average before it", async () => {
    const f = await friend();
    const asked = await f.weigh("2026-11-16", { kg: 79.7 });
    expect(asked.weighIn.status).toBe("excluded");
    expect(asked.suspect).toEqual({ day: TYPO_DAY, kg: 87.4 });

    await f.json<TodayTargets>(await f.del(TYPO_DAY));
    const again = await f.weigh("2026-11-16", { kg: 79.7 });
    expect(again.weighIn.status).toBe("ok");
    expect(again).not.toHaveProperty("suspect");
  });

  it("names no typo for a number far from both averages, or once a weigh-in counted after the jump", async () => {
    const far = await friend();
    const lower = await far.weigh("2026-11-16", { kg: 70 });
    expect(lower.weighIn.status).toBe("excluded");
    expect(lower).not.toHaveProperty("suspect");

    // 87,2 the next morning backs the jump up: it was real.
    const real = await friend();
    expect((await real.weigh("2026-11-16", { kg: 87.2 })).weighIn.status).toBe("ok");
    const back = await real.weigh("2026-11-17", { kg: 79.7 });
    expect(back.weighIn.status).toBe("excluded");
    expect(back).not.toHaveProperty("suspect");
  });

  it("names no typo for a jump more than 6 days back: it can no longer be deleted", async () => {
    const f = await friend();
    // Away a week without weighing, then back near the old average.
    const late = await f.weigh("2026-11-22", { kg: 79.6 });
    expect(late.weighIn.status).toBe("excluded");
    expect(late).not.toHaveProperty("suspect");
  });
});

describe("a small Hồ sơ edit after a learned maintenance (restart, not a jump)", () => {
  it("holds no check-in, and deleting it keeps the check-ins that ran since", async () => {
    // The friend weighs a slow loss every morning and the 11-30 check-in learns a maintenance. On
    // Wednesday 12-02 they retype the weight 0,1 kg lower in Hồ sơ (the web posts restart).
    const env = await setupApp(at(START, "21:00"));
    const u = await authed(env.app, env.db, env.clock, "Bạn");
    expect((await u.put("/api/profile", FRIEND)).status).toBe(200);
    await u.get("/api/targets/today");
    const noise = [0.2, -0.1, 0.1, -0.2, 0];
    const status: Record<string, string> = {};
    for (let i = 0; i < 36; i++) {
      const day = addDays("2026-11-10", i);
      env.clock.now = at(day);
      const kg = Math.round((80 - 0.06 * i + (noise[i % 5] ?? 0)) * 10) / 10;
      const res = await u.post(
        "/api/weigh-ins",
        day === "2026-12-02" ? { kg: kg - 0.1, restart: true } : { kg },
      );
      expect(((await res.json()) as Posted).weighIn.status).toBe(
        day === "2026-12-02" ? "confirmed" : "ok",
      );
      status[day] = ((await (await u.get("/api/targets/today")).json()) as TodayTargets).status;
      if (day === "2026-12-08") {
        // Deleted 6 days on: the 12-07 check-in ran on real weigh-ins and stays as it is.
        const before = await rowsOf(env.db, u.userId);
        expect((await u.del("/api/weigh-ins/2026-12-02", undefined)).status).toBe(200);
        expect(await rowsOf(env.db, u.userId)).toEqual(before);
      }
    }
    for (const monday of ["2026-11-30", "2026-12-07", "2026-12-14"])
      expect(["on_track", "adjusted", "recheck"]).toContain(status[monday]);
  });
});
