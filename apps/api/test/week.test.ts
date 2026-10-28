import { EQUIPMENT } from "@forge/content";
import { type Db, sessions, setLogs } from "@forge/db";
import type { PlannedSession, WeekOverview } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

const WEDNESDAY = new Date("2026-10-28T05:00:00Z");
const BENCH = "barbell-bench-press";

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

/** User with a 4-day intermediate profile, a full gym and an active program. */
async function ready(at = WEDNESDAY) {
  const { app, db, clock } = await setupApp(at);
  const u = await authed(app, db, clock);
  await u.put("/api/profile", profile);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  const res = await u.post("/api/program", {});
  const { programId } = (await res.json()) as { programId: string };
  const week = async () => {
    const r = await u.get("/api/week");
    expect(r.status).toBe(200);
    return (await r.json()) as WeekOverview;
  };
  return { db, u, programId, week };
}

const plan = (slotKey: string): PlannedSession => ({
  templateKey: "ul4",
  slotKey,
  nameVi: slotKey,
  exercises: [],
  estimatedMinutes: 60,
  deload: false,
  reasons: [],
});

/** Inserts a session (and its working sets) straight into the tables, like next-session's seed. */
async function seed(
  db: Db,
  userId: string,
  programId: string,
  x: {
    slotKey: string;
    status: "in_progress" | "done" | "abandoned";
    startedAt: Date;
    finishedAt: Date | null;
    bench?: number;
  },
) {
  const id = crypto.randomUUID();
  await db.insert(sessions).values({
    id,
    userId,
    programId,
    templateKey: "ul4",
    slotKey: x.slotKey,
    status: x.status,
    plan: plan(x.slotKey),
    startedAt: x.startedAt,
    finishedAt: x.finishedAt,
  });
  if (x.bench)
    await db.insert(setLogs).values(
      Array.from({ length: x.bench }, (_, i) => ({
        id: crypto.randomUUID(),
        userId,
        sessionId: id,
        exerciseId: BENCH,
        setIndex: i,
        loadKg: 60,
        reps: 8,
        rir: 2,
        pain: null,
        isWarmup: false,
        completedAt: new Date(x.startedAt.getTime() + (i + 1) * 60_000),
        swappedFrom: null,
      })),
    );
}

const planned = (w: WeekOverview) => w.sessions.filter((s) => s.status === "planned");

describe("GET /api/week", () => {
  it("plans the whole week for a brand-new user", async () => {
    const { week } = await ready();
    const w = await week();
    expect(w.weekStart).toBe("2026-10-26");
    expect(w.sessions.map((s) => s.slotKey)).toEqual(["upper_a", "lower_a", "upper_b", "lower_b"]);
    for (const s of w.sessions) {
      expect(s.status).toBe("planned");
      expect(s.day).toBeNull();
      expect(s.minutes).toBeGreaterThan(0);
      expect(s.nameVi).not.toBe("");
    }
    expect(w.weekTarget).toBe(3);
    expect(w.templateSlots).toBe(4);
    expect(w.deload).toBeNull();
    const chest = w.volume.find((v) => v.muscle === "chest");
    expect(chest).toMatchObject({ done: 0, min: 10, max: 16 });
    expect(chest?.planned).toBeGreaterThan(0);
  });

  it("shows a done session with its real minutes and plans the rest", async () => {
    const { db, u, programId, week } = await ready();
    await seed(db, u.userId, programId, {
      slotKey: "upper_a",
      status: "done",
      startedAt: new Date("2026-10-26T01:00:00Z"),
      finishedAt: new Date("2026-10-26T01:58:00Z"),
      bench: 3,
    });
    const w = await week();
    expect(w.sessions[0]).toEqual({
      slotKey: "upper_a",
      nameVi: "upper_a",
      status: "done",
      day: "2026-10-26",
      minutes: 58,
    });
    expect(planned(w).map((s) => s.slotKey)).toEqual(["lower_a", "upper_b", "lower_b"]);
    expect(w.sessions).toHaveLength(4);
    expect(w.volume.find((v) => v.muscle === "chest")?.done).toBe(3);
  });

  it("lists an abandoned session without counting it and hides one in progress", async () => {
    const { db, u, programId, week } = await ready();
    await seed(db, u.userId, programId, {
      slotKey: "upper_a",
      status: "abandoned",
      startedAt: new Date("2026-10-26T01:00:00Z"),
      finishedAt: new Date("2026-10-26T01:20:00Z"),
    });
    await seed(db, u.userId, programId, {
      slotKey: "lower_a",
      status: "in_progress",
      startedAt: new Date("2026-10-27T01:00:00Z"),
      finishedAt: null,
    });
    const w = await week();
    expect(w.sessions[0]).toMatchObject({ slotKey: "upper_a", status: "abandoned", minutes: 20 });
    expect(w.sessions.some((s) => (s.status as string) === "in_progress")).toBe(false);
    expect(w.sessions.filter((s) => s.status !== "planned")).toHaveLength(1);
    // min(4 - 0 done, 5 days left on Wednesday)
    expect(planned(w)).toHaveLength(4);
  });

  it("plans only one session on Sunday", async () => {
    const { week } = await ready(new Date("2026-11-01T05:00:00Z"));
    const w = await week();
    expect(w.sessions).toHaveLength(1);
    expect(planned(w)).toHaveLength(1);
  });

  it("guards the route", async () => {
    const { app, db, clock } = await setupApp(WEDNESDAY);
    expect((await app.request("/api/week")).status).toBe(401);

    const u = await authed(app, db, clock);
    const noProfile = await u.get("/api/week");
    expect(noProfile.status).toBe(409);
    expect(await noProfile.json()).toMatchObject({ message: "Cần điền hồ sơ trước" });

    await u.put("/api/profile", profile);
    const noProgram = await u.get("/api/week");
    expect(noProgram.status).toBe(409);
    expect(await noProgram.json()).toMatchObject({ message: "Chưa có chương trình tập" });

    const blocked = await authed(app, db, clock, "Bị chặn");
    await blocked.put("/api/profile", profile);
    await blocked.post("/api/screening", {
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
    const res = await blocked.get("/api/week");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "blocked" });
  });
});
