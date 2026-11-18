import { screenings } from "@forge/db";
import type { ScreeningAnswers } from "@forge/engine";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AuthVars } from "../src/auth/middleware.ts";
import { requireUser } from "../src/auth/middleware.ts";
import { requireNotBlocked } from "../src/auth/screening-guard.ts";
import { loadEngineInputs } from "../src/training/assemble.ts";
import { authed, setupApp } from "./utils.ts";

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

const answers: ScreeningAnswers = {
  age: 23,
  exercisesRegularly: true,
  knownDisease: false,
  symptoms: false,
  pregnantOrBreastfeeding: false,
  insulinOrSulfonylurea: false,
  kidneyDisease: false,
};

describe("profile", () => {
  it("is null before onboarding and returns what was saved", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    expect(await (await u.get("/api/profile")).json()).toEqual({ profile: null });
    const res = await u.put("/api/profile", profile);
    expect(res.status).toBe(200);
    const saved = {
      ...profile,
      measureCadenceDays: 7, // not asked at onboarding: weekly
      logFood: true, // not asked at onboarding: Hôm nay asks for food
      reminderTime: null, // the morning reminders keep Forge's own hour until one is set
      focusMuscles: null, // Forge picks the priority muscles
      focusSince: null,
      userId: u.userId,
      updatedAt: clock.now.toISOString(),
    };
    expect(await res.json()).toEqual({ profile: saved });
    expect(await (await u.get("/api/profile")).json()).toEqual({ profile: saved });

    clock.now = new Date("2026-10-29T00:00:00Z");
    await u.put("/api/profile", { ...profile, daysPerWeek: 5 });
    expect(await (await u.get("/api/profile")).json()).toMatchObject({
      profile: { daysPerWeek: 5, updatedAt: "2026-10-29T00:00:00.000Z" },
    });
  });

  it("takes 2 to 5 training days and rejects any other with the Vietnamese message", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    for (const daysPerWeek of [2, 3, 4, 5]) {
      const res = await u.put("/api/profile", { ...profile, daysPerWeek });
      expect(res.status, String(daysPerWeek)).toBe(200);
      expect(await res.json()).toMatchObject({ profile: { daysPerWeek } });
    }
    for (const daysPerWeek of [1, 6, 2.5]) {
      const res = await u.put("/api/profile", { ...profile, daysPerWeek });
      expect(res.status, String(daysPerWeek)).toBe(422);
      expect(await res.json()).toMatchObject({
        message: "Forge có giáo án 2, 3, 4 hoặc 5 buổi mỗi tuần",
      });
    }
  });

  it("rejects values the database would refuse", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    for (const bad of [
      { minutesPerSession: 50 },
      { weightKg: 0 },
      { weightKg: 501 },
      { goal: "bulk" },
      { preferredTime: "25:00" },
    ]) {
      const res = await u.put("/api/profile", { ...profile, ...bad });
      expect(res.status, JSON.stringify(bad)).toBe(422);
      expect(await res.json()).toMatchObject({ error: "invalid" });
    }
  });

  it("rejects bodies the calorie targets cannot use (API-1, API-2)", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    const year = Number(clock.now.toISOString().slice(0, 4));
    for (const bad of [
      { weightKg: 29.9 }, // the weigh-in range is 30-250 kg
      { weightKg: 250.1 },
      { heightCm: 99 },
      { heightCm: 251 },
      { birthYear: year - 17 }, // under 18, which the screening blocks
      { birthYear: 2100 },
      { birthYear: year - 131 },
    ]) {
      const res = await u.put("/api/profile", { ...profile, ...bad });
      expect(res.status, JSON.stringify(bad)).toBe(422);
      expect(await res.json()).toMatchObject({ error: "invalid" });
    }
  });

  it("accepts the edges, and the worst-case body still gives a positive maintenance", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    const year = Number(clock.now.toISOString().slice(0, 4));
    for (const edge of [
      { sex: "female", weightKg: 30, heightCm: 100, birthYear: year - 130 },
      { weightKg: 250, heightCm: 250, birthYear: year - 18 },
    ])
      expect((await u.put("/api/profile", { ...profile, ...edge })).status).toBe(200);
    // the first corner, now stored: the start row (CHECK maintenance_kcal > 0) is written, no 500
    await u.put("/api/profile", {
      ...profile,
      sex: "female",
      weightKg: 30,
      heightCm: 100,
      birthYear: year - 130,
    });
    const res = await u.get("/api/targets/today");
    expect(res.status).toBe(200);
    expect(((await res.json()) as { maintenanceKcal: number }).maintenanceKcal).toBeGreaterThan(0);
  });

  it("needs a session", async () => {
    const { app } = await setupApp();
    expect((await app.request("/api/profile")).status).toBe(401);
  });
});

describe("screening", () => {
  it("stores the result and stamps attestedAt only when attested", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    const res = await u.post("/api/screening", {
      answers: { ...answers, symptoms: true },
      attestedClearance: false,
    });
    expect(await res.json()).toMatchObject({
      status: "see_doctor",
      limits: { startNovice: false },
    });

    clock.now = new Date("2026-10-28T01:00:00Z");
    const again = await u.post("/api/screening", {
      answers: { ...answers, symptoms: true },
      attestedClearance: true,
    });
    expect(await again.json()).toMatchObject({ status: "clear" });

    const rows = await db.select().from(screenings).orderBy(screenings.createdAt);
    expect(rows.map((r) => [r.status, r.attestedAt])).toEqual([
      ["see_doctor", null],
      ["clear", clock.now],
    ]);
    expect(rows[0]).toMatchObject({ userId: u.userId, answers: { ...answers, symptoms: true } });
  });

  it("reads a kidney row stored before kidney disease counted as known disease by today's rules", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    // What screen() stored for this row then: renal disease was not known disease yet.
    await db.insert(screenings).values({
      userId: u.userId,
      answers: { ...answers, exercisesRegularly: false, kidneyDisease: true },
      status: "clear",
      limits: {
        noCalorieDeficit: false,
        deficitCapMild: false,
        noHighProtein: true,
        moderateOnly: false,
        startNovice: true,
      },
      attestedAt: null,
      createdAt: clock.now,
    });
    const res = await u.get("/api/screening/latest");
    expect(await res.json()).toMatchObject({
      screening: {
        status: "see_doctor",
        limits: { moderateOnly: true, noHighProtein: true },
        attested: false,
      },
    });
    // Training reads the same: the plan stays at moderate intensity.
    await u.put("/api/profile", profile);
    await u.put("/api/equipment", { equipmentIds: ["barbell", "bench", "dumbbells"] });
    await u.post("/api/program", {});
    expect((await loadEngineInputs(db, u.userId, clock.now)).input.moderateOnly).toBe(true);
  });

  it("blocks training routes after a blocked screening", async () => {
    const { app, db, clock, deps } = await setupApp();
    const u = await authed(app, db, clock);
    const mini = new Hono<AuthVars>().get("/x", requireUser(deps), requireNotBlocked(deps), (c) =>
      c.json({ ok: true }),
    );
    expect((await mini.request("/x", { headers: { cookie: u.cookie } })).status).toBe(200);
    await u.post("/api/screening", { answers: { ...answers, age: 17 }, attestedClearance: false });
    const res = await mini.request("/x", { headers: { cookie: u.cookie } });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "blocked" });
  });
});

describe("equipment", () => {
  it("rejects unknown equipment ids", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    expect((await u.put("/api/equipment", { equipmentIds: ["rocket"] })).status).toBe(422);
  });

  it("replaces the saved set", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    await u.put("/api/equipment", { equipmentIds: ["barbell", "bench"] });
    const res = await u.put("/api/equipment", { equipmentIds: ["dumbbells", "bench", "bench"] });
    expect(res.status).toBe(200);
    expect(await (await u.get("/api/equipment")).json()).toEqual({
      equipmentIds: ["bench", "dumbbells"],
    });
  });
});

describe("declared loads", () => {
  it("rejects a declared load over 10 reps", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    const res = await u.put("/api/declared-loads", {
      items: [{ exerciseId: "barbell-bench-press", loadKg: 80, reps: 12 }],
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: "invalid" });
  });

  it("rejects unknown exercises, bad loads and duplicates, and accepts a valid list", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    const bench = { exerciseId: "barbell-bench-press", loadKg: 80, reps: 8 };
    for (const items of [
      [{ ...bench, exerciseId: "rocket-press" }],
      [{ ...bench, loadKg: 0 }],
      [{ ...bench, loadKg: 500.5 }],
      [{ ...bench, reps: 0 }],
      [{ ...bench, reps: 7.5 }],
      [bench, bench],
    ]) {
      expect((await u.put("/api/declared-loads", { items })).status, JSON.stringify(items)).toBe(
        422,
      );
    }
    const squat = { exerciseId: "barbell-back-squat", loadKg: 100, reps: 5 };
    const ok = await u.put("/api/declared-loads", { items: [bench, squat] });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ items: [bench, squat] });
  });
});

describe("request handling", () => {
  it("answers 400 invalid_body for broken JSON and keeps 404 for unknown /api paths", async () => {
    const { app, db, clock } = await setupApp();
    const u = await authed(app, db, clock);
    const broken = await app.request("/api/profile", {
      method: "PUT",
      headers: { cookie: u.cookie, "content-type": "application/json" },
      body: "{",
    });
    expect(broken.status).toBe(400);
    expect(await broken.json()).toEqual({ error: "invalid_body" });

    // No cookie: a guard mounted on "*" would answer 401 here instead of 404.
    const missing = await app.request("/api/khong-co");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: "not_found" });
  });
});
