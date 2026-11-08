import { EQUIPMENT, exerciseById } from "@forge/content";
import { type Db, programs, sessions, setLogs } from "@forge/db";
import type { PlannedSession, WeekOverview } from "@forge/engine";
import { eq } from "drizzle-orm";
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
async function ready(at = WEDNESDAY, level: string = profile.level) {
  const { app, db, clock } = await setupApp(at);
  const u = await authed(app, db, clock);
  await u.put("/api/profile", { ...profile, level });
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  const res = await u.post("/api/program", {});
  const { programId } = (await res.json()) as { programId: string };
  const week = async () => {
    const r = await u.get("/api/week");
    expect(r.status).toBe(200);
    return (await r.json()) as WeekOverview;
  };
  return { db, u, programId, week, clock };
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

const vn = (iso: string) => new Date(`${iso}+07:00`);
const plyoOf = (p: PlannedSession) =>
  p.exercises.filter((e) => e.role === "plyo").map((e) => e.exerciseId);
const coreOf = (p: PlannedSession) =>
  p.exercises
    .filter((e) => exerciseById(e.exerciseId)?.pattern === "core")
    .map((e) => e.exerciseId);

/**
 * Stores the plan the card offers at `startedAt` as the lifter starts it, with one set logged of
 * its first jump and of its core lift (a flexion one on lower_a).
 */
function starter({ db, u, clock, programId }: Awaited<ReturnType<typeof ready>>) {
  return async (startedAt: string, status: "in_progress" | "done") => {
    clock.now = vn(startedAt);
    const { plan: p } = (await (await u.get("/api/sessions/next")).json()) as {
      plan: PlannedSession;
    };
    const id = crypto.randomUUID();
    await db.insert(sessions).values({
      id,
      userId: u.userId,
      programId,
      templateKey: "ul4",
      slotKey: p.slotKey,
      status,
      plan: p,
      startedAt: clock.now,
      finishedAt: status === "done" ? new Date(clock.now.getTime() + 3_600_000) : null,
    });
    const firsts = [plyoOf(p)[0], coreOf(p)[0]].filter((x) => x !== undefined);
    if (firsts.length > 0)
      await db.insert(setLogs).values(
        firsts.map((exerciseId, i) => ({
          id: crypto.randomUUID(),
          userId: u.userId,
          sessionId: id,
          exerciseId,
          setIndex: 0,
          loadKg: null,
          reps: 4,
          rir: null,
          pain: null,
          isWarmup: false,
          completedAt: new Date(clock.now.getTime() + (i + 1) * 60_000),
          swappedFrom: null,
        })),
      );
    return { id, plan: p };
  };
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
      // Its first exercise, for the photo on Tuần.
      expect(s.firstExerciseId).toBeTypeOf("string");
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
      id: expect.any(String),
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

  it("lists a stalled main lift with the action the next session takes (spec §7.7)", async () => {
    // A novice: 3 flat sessions over 14 days are a stall at that level (STALL in @forge/engine).
    const { db, u, programId, week } = await ready(WEDNESDAY, "novice");
    expect((await week()).stalls).toEqual([]);
    const DAY = 86_400_000;
    const day = (n: number) => new Date(WEDNESDAY.getTime() - (16.5 - n) * DAY);
    await db
      .update(programs)
      .set({ startedAt: new Date(day(0).getTime() - 3_600_000) })
      .where(eq(programs.id, programId));
    const withBench = (slotKey: string, itemKey: string): PlannedSession => ({
      ...plan(slotKey),
      exercises: [
        {
          itemKey,
          exerciseId: BENCH,
          role: itemKey.endsWith(":0") ? "main" : "secondary",
          sets: [{ targetReps: [6, 10], targetRir: 2, loadKg: 60 }],
          restSec: 120,
          substitutes: [],
          reasons: [],
        },
      ],
    });
    // Flat bench (60 kg x 8 @ RIR 2) on days 0, 4, 9 and 15: a stall on a recomp goal.
    for (const [d, slotKey] of [
      [0, "upper_a"],
      [1, "lower_a"],
      [4, "upper_b"],
      [5, "lower_b"],
      [9, "upper_a"],
      [10, "lower_a"],
      [15, "upper_b"],
      [16, "lower_b"],
    ] as const) {
      await seed(db, u.userId, programId, {
        slotKey,
        status: "done",
        startedAt: day(d),
        finishedAt: new Date(day(d).getTime() + 3_600_000),
        bench: slotKey.startsWith("upper") ? 3 : 0,
      });
      if (slotKey.startsWith("upper"))
        await db
          .update(sessions)
          .set({ plan: withBench(slotKey, slotKey === "upper_a" ? "upper_a:0" : "upper_b:1") })
          .where(eq(sessions.startedAt, day(d)));
    }
    expect((await week()).stalls).toEqual([
      {
        itemKey: "upper_a:0",
        exerciseId: BENCH,
        nameVi: exerciseById(BENCH)?.nameVi,
        action: "reduce",
        reason: { ruleId: "stall.detected", params: { step: "reduce" } },
      },
    ]);
  });

  it("names each session's plyo and core lifts and counts the planned jumps (spec §4.1)", async () => {
    const { week } = await ready();
    const w = await week();
    const lower = w.sessions.find((s) => s.slotKey === "lower_a");
    const upper = w.sessions.find((s) => s.slotKey === "upper_a");
    expect(lower?.plyoIds?.every((id) => exerciseById(id)?.pattern === "plyometric")).toBe(true);
    expect(lower?.plyoIds?.length).toBeGreaterThan(0);
    expect(lower?.coreIds?.every((id) => exerciseById(id)?.pattern === "core")).toBe(true);
    expect(upper?.plyoIds).toBeUndefined(); // jumps are a lower-body block in E1
    const [low, high] = w.plyoContacts ?? [0, 0];
    expect(low).toBeGreaterThan(0);
    expect(high).toBeGreaterThan(low);
  });

  it("plans the owner 30 to 50 jumps a week at 60 minutes (spec §4.4)", async () => {
    const { u, week } = await ready();
    await u.put("/api/profile", { ...profile, goal: "gain", ratePctPerWeek: 0.25, daysPerWeek: 5 });
    await u.post("/api/program", {});
    const w = await week();
    expect(w.sessions.map((s) => s.slotKey)).toEqual(["upper", "lower", "push", "pull", "legs"]);
    expect(w.plyoContacts).toEqual([30, 50]);
  });

  it("names the lift a done session did after a swap, and counts its jumps as logged", async () => {
    const { db, u, programId, week } = await ready();
    // Monday 08:00 Vietnam time, plus d days (all before Wednesday noon).
    const at = (d: number) => new Date(Date.parse("2026-10-26T01:00:00Z") + d * 86_400_000);
    for (const [d, slotKey] of [
      [0, "upper_a"],
      [1, "lower_a"],
      [1.5, "upper_b"],
      [2, "lower_b"],
    ] as const)
      await seed(db, u.userId, programId, {
        slotKey,
        status: "done",
        startedAt: at(d),
        finishedAt: new Date(at(d).getTime() + 3_600_000),
      });
    // lower_a planned box-jump; broad-jump was done in its place (4 + 3 jumps).
    await db
      .update(sessions)
      .set({
        plan: {
          ...plan("lower_a"),
          exercises: [
            {
              itemKey: "lower_a:plyo:0",
              exerciseId: "box-jump",
              role: "plyo",
              sets: [{ targetReps: [3, 5], targetRir: null, loadKg: null }],
              restSec: 60,
              substitutes: ["broad-jump"],
              reasons: [],
            },
          ],
        },
      })
      .where(eq(sessions.startedAt, at(1)));
    const [lowerA] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.startedAt, at(1)));
    await db.insert(setLogs).values([
      // SessionPlayer's pain report: a 0-rep warm-up row on the lift the pain came on, before the
      // swap away from it. No jump of box-jump was done, so Tuần does not name it.
      {
        id: crypto.randomUUID(),
        userId: u.userId,
        sessionId: lowerA?.id ?? "",
        exerciseId: "box-jump",
        setIndex: 0,
        loadKg: null,
        reps: 0,
        rir: null,
        pain: 2,
        painKind: "acute",
        isWarmup: true,
        completedAt: new Date(at(1).getTime() + 30_000),
      },
      ...[4, 3].map((reps, i) => ({
        id: crypto.randomUUID(),
        userId: u.userId,
        sessionId: lowerA?.id ?? "",
        exerciseId: "broad-jump",
        setIndex: i,
        loadKg: null,
        reps,
        rir: null,
        pain: null,
        isWarmup: false,
        completedAt: new Date(at(1).getTime() + (i + 1) * 60_000),
        swappedFrom: "box-jump",
      })),
    ]);
    const w = await week();
    expect(w.sessions[1]).toMatchObject({ slotKey: "lower_a", plyoIds: ["broad-jump"] });
    // All 4 slots done, nothing planned: the count is exactly what was logged.
    expect(w.sessions.filter((s) => s.status === "planned")).toEqual([]);
    expect(w.plyoContacts).toEqual([7, 7]);
  });

  it("keeps the jumps of the lower day in progress on its own row (the 48 h gap, the weekly two)", async () => {
    const r = await ready(vn("2026-10-26T18:30:00"));
    const { db, week, clock } = r;
    const start = starter(r);
    // Twenty minutes in, Tuần shows the session being done as planned, not one gapped by itself.
    const midway = async (id: string, p: PlannedSession) => {
      clock.now = new Date(clock.now.getTime() + 20 * 60_000);
      const row = planned(await week())[0];
      expect(row?.slotKey).toBe(p.slotKey);
      expect(row?.plyoIds).toEqual(plyoOf(p));
      expect(row?.coreIds).toEqual(coreOf(p));
      expect(row?.minutes).toBe(p.estimatedMinutes);
      await db
        .update(sessions)
        .set({ status: "done", finishedAt: new Date(clock.now.getTime() + 2_400_000) })
        .where(eq(sessions.id, id));
    };
    await start("2026-10-26T18:30:00", "done"); // upper_a
    const lowerA = await start("2026-10-27T18:30:00", "in_progress");
    expect(plyoOf(lowerA.plan).length).toBe(2);
    expect(coreOf(lowerA.plan).map((id) => exerciseById(id)?.coreType)).toEqual(["hip_flexion"]);
    await midway(lowerA.id, lowerA.plan);
    await start("2026-10-28T18:30:00", "done"); // upper_b
    // 49 h after lower_a: lower_b has its own jumps, and is the week's second jump session.
    const lowerB = await start("2026-10-29T19:30:00", "in_progress");
    expect(plyoOf(lowerB.plan).length).toBe(2);
    await midway(lowerB.id, lowerB.plan);
  });

  it("judges the next session's 48 h gaps on its day once today's session is done", async () => {
    const r = await ready(vn("2026-10-26T18:30:00"));
    const start = starter(r);
    await start("2026-10-26T18:30:00", "done"); // upper_a
    const lowerA = await start("2026-10-27T18:30:00", "done");
    expect(plyoOf(lowerA.plan).length).toBe(2);
    await start("2026-10-28T18:30:00", "done"); // upper_b
    // Wednesday night: lower_b falls on Thursday, 48 h after lower_a at the preferred time.
    r.clock.now = vn("2026-10-28T20:00:00");
    const row = planned(await r.week())[0];
    const next = async () =>
      ((await (await r.u.get("/api/sessions/next")).json()) as { plan: PlannedSession }).plan;
    // The plan built now, the one a lifter would start tonight, keeps both gaps.
    const tonight = await next();
    expect(tonight.slotKey).toBe("lower_b");
    expect(plyoOf(tonight)).toEqual([]);
    // Tuần shows the session Thursday's card builds.
    r.clock.now = vn("2026-10-29T18:30:00");
    const thursday = await next();
    expect(plyoOf(thursday).length).toBe(2);
    expect(row).toMatchObject({
      slotKey: "lower_b",
      plyoIds: plyoOf(thursday),
      coreIds: coreOf(thursday),
      minutes: thursday.estimatedMinutes,
    });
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
    expect(await noProgram.json()).toMatchObject({ message: "Chưa có giáo án" });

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
