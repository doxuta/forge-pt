import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  createTestDb,
  declaredLoads,
  energyTargets,
  ifThenPlans,
  intakeReports,
  profiles,
  programs,
  pushLog,
  pushSubscriptions,
  screenings,
  sessions,
  setLogs,
  sportSessions,
  userEquipment,
  users,
  waistLogs,
  weeklyNotes,
  weighIns,
} from "../src/index.ts";

const t0 = new Date("2026-10-28T00:00:00Z");

async function seed() {
  const db = await createTestDb();
  const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
  const userId = u!.id;
  const [p] = await db.insert(programs).values({ userId, templateKey: "ul4" }).returning();
  const sessionId = crypto.randomUUID();
  await db.insert(sessions).values({
    id: sessionId,
    userId,
    programId: p!.id,
    templateKey: "ul4",
    slotKey: "upper-a",
    status: "in_progress",
    plan: { items: [] },
    startedAt: t0,
  });
  return { db, userId, programId: p!.id, sessionId };
}

const profileRow = (userId: string) => ({
  userId,
  sex: "male" as const,
  birthYear: 2000,
  heightCm: 172.5,
  weightKg: 68.25,
  jobActivity: "sedentary" as const,
  goal: "recomp" as const,
  ratePctPerWeek: 0.25,
  level: "novice" as const,
  daysPerWeek: 4,
  minutesPerSession: 60,
});

describe("training schema", () => {
  it("ignores a duplicate set log id (idempotent insert)", async () => {
    const { db, sessionId, userId } = await seed();
    const row = {
      id: crypto.randomUUID(),
      sessionId,
      userId,
      exerciseId: "barbell-bench-press",
      setIndex: 0,
      loadKg: 80,
      reps: 8,
      rir: 2,
      isWarmup: false,
      completedAt: new Date("2026-10-28T00:00:00Z"),
    };
    await db.insert(setLogs).values(row).onConflictDoNothing();
    await db.insert(setLogs).values(row).onConflictDoNothing();
    expect(await db.select().from(setLogs)).toHaveLength(1);
  });

  it("rejects an sRPE outside 1..10 and only allows 2 to 5 days", async () => {
    const { db, userId, programId } = await seed();
    const session = (srpe: number) =>
      db.insert(sessions).values({
        id: crypto.randomUUID(),
        userId,
        programId,
        templateKey: "ul4",
        slotKey: "lower-a",
        status: "done",
        plan: {},
        startedAt: t0,
        finishedAt: t0,
        srpe,
      });
    await expect(session(0)).rejects.toThrow();
    await expect(session(11)).rejects.toThrow();
    await session(10);
    const sport = (srpe: number) =>
      db.insert(sportSessions).values({
        id: crypto.randomUUID(),
        userId,
        kind: "run",
        startedAt: t0,
        durationMin: 30,
        srpe,
        outdoor: true,
      });
    await expect(sport(0)).rejects.toThrow();
    await expect(sport(11)).rejects.toThrow();
    await sport(1);

    // Migration 0022: one programme each for 2, 3, 4 and 5 days, nothing outside them.
    for (const daysPerWeek of [1, 6])
      await expect(
        db.insert(profiles).values({ ...profileRow(userId), daysPerWeek }),
      ).rejects.toThrow();
    await db.insert(profiles).values({ ...profileRow(userId), daysPerWeek: 5 });
    for (const daysPerWeek of [2, 3, 4])
      await db.update(profiles).set({ daysPerWeek }).where(eq(profiles.userId, userId));
  });

  it("rejects a profile with a bad minutes, level, sex or goal", async () => {
    const { db, userId } = await seed();
    const bad = (patch: object) => db.insert(profiles).values({ ...profileRow(userId), ...patch });
    await expect(bad({ minutesPerSession: 50 })).rejects.toThrow();
    await expect(bad({ level: "elite" })).rejects.toThrow();
    await expect(bad({ sex: "other" })).rejects.toThrow();
    await expect(bad({ goal: "bulk" })).rejects.toThrow();
    await expect(bad({ jobActivity: "athlete" })).rejects.toThrow();
    for (const m of [45, 60, 75, 90]) {
      await db
        .insert(profiles)
        .values({ ...profileRow(userId), minutesPerSession: m })
        .onConflictDoUpdate({ target: profiles.userId, set: { minutesPerSession: m } });
    }
  });

  it("returns numeric columns as numbers and timestamps as Dates", async () => {
    const { db, userId } = await seed();
    await db.insert(profiles).values(profileRow(userId));
    const [p] = await db.select().from(profiles);
    expect(p).toMatchObject({
      heightCm: 172.5,
      weightKg: 68.25,
      ratePctPerWeek: 0.25,
      waistCm: null,
      neckCm: null,
      preferredTime: null,
      gymHasAc: null,
    });
    expect(p!.updatedAt).toBeInstanceOf(Date);
    await db.insert(declaredLoads).values({
      userId,
      exerciseId: "barbell-squat",
      loadKg: 62.5,
      reps: 5,
      declaredAt: t0,
    });
    const [d] = await db.select().from(declaredLoads);
    expect(d).toMatchObject({ loadKg: 62.5, reps: 5, declaredAt: t0 });
  });

  it("checks set log ranges and the session status, feeling and sport kind enums", async () => {
    const { db, userId, programId, sessionId } = await seed();
    const set = (patch: object) =>
      db.insert(setLogs).values({
        id: crypto.randomUUID(),
        sessionId,
        userId,
        exerciseId: "barbell-bench-press",
        setIndex: 0,
        loadKg: 80,
        reps: 8,
        rir: 2,
        isWarmup: false,
        completedAt: t0,
        ...patch,
      });
    await expect(set({ reps: -1 })).rejects.toThrow();
    await expect(set({ reps: 101 })).rejects.toThrow();
    await expect(set({ rir: 11 })).rejects.toThrow();
    await expect(set({ pain: -1 })).rejects.toThrow();
    await expect(set({ pain: 11 })).rejects.toThrow();
    await expect(set({ painKind: "sharp" as "acute" })).rejects.toThrow();
    await set({ pain: 7, painKind: "chronic" });
    await set({ pain: 3, painKind: "acute" });
    await expect(set({ painSite: "neck" as "knee" })).rejects.toThrow();
    for (const painSite of [
      "shoulder",
      "elbow",
      "wrist",
      "lower_back",
      "knee",
      "hip",
      "ankle",
      "unknown",
    ])
      await set({ pain: 4, painKind: "acute", painSite: painSite as "knee" });
    await db.delete(setLogs);
    await set({ reps: 0, rir: null, pain: 10, loadKg: null, swappedFrom: "dumbbell-press" });
    const [row] = await db.select().from(setLogs);
    expect(row).toMatchObject({ loadKg: null, reps: 0, rir: null, pain: 10 });

    const session = (patch: object) =>
      db.insert(sessions).values({
        id: crypto.randomUUID(),
        userId,
        programId,
        templateKey: "ulppl5",
        slotKey: "push",
        status: "done",
        plan: {},
        startedAt: t0,
        ...patch,
      });
    await expect(session({ status: "paused" })).rejects.toThrow();
    await expect(session({ feeling: "great" })).rejects.toThrow();
    await session({ feeling: "hard", jointPain: false });

    const sport = (patch: object) =>
      db.insert(sportSessions).values({
        id: crypto.randomUUID(),
        userId,
        kind: "football",
        startedAt: t0,
        durationMin: 90,
        srpe: 7,
        outdoor: true,
        ...patch,
      });
    await expect(sport({ kind: "tennis" })).rejects.toThrow();
    await expect(sport({ durationMin: 0 })).rejects.toThrow();
    await expect(sport({ durationMin: 601 })).rejects.toThrow();
    await sport({ durationMin: 600 });
  });

  it("stores screening jsonb and equipment, and cascades everything when a user is deleted", async () => {
    const { db, userId, sessionId } = await seed();
    await db.insert(profiles).values(profileRow(userId));
    await db.insert(screenings).values({
      userId,
      answers: { knownDisease: false },
      status: "clear",
      limits: [],
      attestedAt: t0,
    });
    await expect(
      db.insert(screenings).values({ userId, answers: {}, status: "maybe" as "clear", limits: [] }),
    ).rejects.toThrow();
    await db.insert(userEquipment).values({ userId, equipmentId: "barbell" });
    await expect(
      db.insert(userEquipment).values({ userId, equipmentId: "barbell" }),
    ).rejects.toThrow();
    await db.insert(declaredLoads).values({
      userId,
      exerciseId: "barbell-squat",
      loadKg: 60,
      reps: 5,
      declaredAt: t0,
    });
    await db.insert(setLogs).values({
      id: crypto.randomUUID(),
      sessionId,
      userId,
      exerciseId: "barbell-squat",
      setIndex: 0,
      loadKg: 60,
      reps: 5,
      isWarmup: false,
      completedAt: t0,
    });
    await db.insert(sportSessions).values({
      id: crypto.randomUUID(),
      userId,
      kind: "badminton",
      startedAt: t0,
      durationMin: 60,
      srpe: 6,
      outdoor: false,
    });
    await db.insert(weighIns).values({ userId, day: "2026-11-02", kg: 80, status: "ok" });
    await db.insert(energyTargets).values({
      userId,
      kind: "start",
      weekStart: "2026-11-02",
      effectiveFrom: "2026-11-02",
      targetKcal: 2360,
      maintenanceKcal: 2801,
      status: "calibrating",
      largeChangeDay: "2026-11-02",
      goal: "lose",
      ratePctPerWeek: 0.5,
      inputs: { weightKg: 80 },
    });
    await db.insert(intakeReports).values({ userId, weekStart: "2026-11-02", answer: "about" });
    await db.insert(waistLogs).values({ userId, day: "2026-11-02", cm: 88 });
    await db
      .insert(pushSubscriptions)
      .values({ userId, endpoint: "https://web.push.apple.com/x", p256dh: "p", auth: "a" });
    await db.insert(pushLog).values({ userId, kind: "weigh_in", localDate: "2026-11-03" });
    await db.insert(weeklyNotes).values({ userId, weekStart: "2026-11-02", factsHash: "h" });
    await db
      .insert(ifThenPlans)
      .values({ userId, kind: "action", ifText: "nếu trời mưa", thenText: "tập ở nhà" });
    const [s] = await db.select().from(screenings);
    expect(s).toMatchObject({ answers: { knownDisease: false }, limits: [], attestedAt: t0 });
    expect(s!.createdAt).toBeInstanceOf(Date);

    await db.delete(users).where(eq(users.id, userId));
    for (const table of [
      profiles,
      screenings,
      userEquipment,
      declaredLoads,
      programs,
      sessions,
      setLogs,
      sportSessions,
      weighIns,
      energyTargets,
      intakeReports,
      waistLogs,
      pushSubscriptions,
      pushLog,
      weeklyNotes,
      ifThenPlans,
    ]) {
      expect(await db.select().from(table)).toHaveLength(0);
    }
  });

  it("cascades set logs when their session is deleted", async () => {
    const { db, userId, sessionId } = await seed();
    await db.insert(setLogs).values({
      id: crypto.randomUUID(),
      sessionId,
      userId,
      exerciseId: "barbell-squat",
      setIndex: 0,
      reps: 5,
      isWarmup: true,
      completedAt: t0,
    });
    await db.delete(sessions).where(eq(sessions.id, sessionId));
    expect(await db.select().from(setLogs)).toHaveLength(0);
  });
});
