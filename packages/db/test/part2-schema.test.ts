import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  createTestDb,
  energyTargets,
  intakeReports,
  users,
  waistLogs,
  weighIns,
} from "../src/index.ts";

async function seed() {
  const db = await createTestDb();
  const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
  return { db, userId: u!.id };
}

const targetRow = (userId: string, patch: Partial<typeof energyTargets.$inferInsert> = {}) => ({
  userId,
  kind: "weekly" as const,
  weekStart: "2026-11-09",
  effectiveFrom: "2026-11-09",
  targetKcal: 2360,
  maintenanceKcal: 2801,
  status: "on_track" as const,
  largeChangeDay: "2026-11-02",
  goal: "lose" as const,
  ratePctPerWeek: 0.5,
  inputs: { weightKg: 80 },
  ...patch,
});

describe("part 2 schema", () => {
  it("keeps one weigh-in per user and local day, within 30-250 kg", async () => {
    const { db, userId } = await seed();
    const put = (kg: number, status = "ok") =>
      db.insert(weighIns).values({ userId, day: "2026-11-02", kg, status: status as "ok" });
    await put(80.4);
    const [row] = await db.select().from(weighIns);
    expect(row).toMatchObject({ day: "2026-11-02", kg: 80.4, status: "ok" });
    await expect(put(81)).rejects.toThrow();
    await db
      .insert(weighIns)
      .values({ userId, day: "2026-11-02", kg: 79.9, status: "ok" })
      .onConflictDoUpdate({ target: [weighIns.userId, weighIns.day], set: { kg: 79.9 } });
    const rows = await db.select().from(weighIns);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.kg).toBe(79.9);
    const other = (kg: number, status = "ok") =>
      db.insert(weighIns).values({ userId, day: "2026-11-03", kg, status: status as "ok" });
    await expect(other(29.99)).rejects.toThrow();
    await expect(other(250.01)).rejects.toThrow();
    await expect(other(80, "maybe")).rejects.toThrow();
    await other(30);
    await db.delete(weighIns).where(sql`day = '2026-11-03'`);
    await other(250);
  });

  it("allows one weekly row per week and one start row, and collapses same-day goal changes", async () => {
    const { db, userId } = await seed();
    const ins = (patch: Partial<typeof energyTargets.$inferInsert>) =>
      db.insert(energyTargets).values(targetRow(userId, patch));

    await ins({});
    await ins({ targetKcal: 2400 }).onConflictDoNothing();
    expect(await db.select().from(energyTargets)).toHaveLength(1);
    await expect(ins({ targetKcal: 2400 })).rejects.toThrow();

    await ins({ kind: "start", weekStart: "2026-11-02", effectiveFrom: "2026-11-02" });
    await ins({
      kind: "start",
      weekStart: "2026-11-02",
      effectiveFrom: "2026-11-02",
    }).onConflictDoNothing();
    const starts = (await db.select().from(energyTargets)).filter((r) => r.kind === "start");
    expect(starts).toHaveLength(1);

    const goalChange = (targetKcal: number, effectiveFrom: string) =>
      ins({
        kind: "goal_change",
        weekStart: "2026-11-23",
        effectiveFrom,
        targetKcal,
      }).onConflictDoUpdate({
        target: [energyTargets.userId, energyTargets.effectiveFrom],
        targetWhere: sql`kind = 'goal_change'`,
        set: { targetKcal },
      });
    await goalChange(2300, "2026-11-25");
    await goalChange(2200, "2026-11-25");
    const changes = (await db.select().from(energyTargets)).filter((r) => r.kind === "goal_change");
    expect(changes).toHaveLength(1);
    expect(changes[0]!.targetKcal).toBe(2200);
    await goalChange(2100, "2026-11-26");
    // Ordered by id (heap order is not guaranteed): ids follow insertion order, and the
    // upsert kept the first goal-change row's id.
    const all = await db.select().from(energyTargets).orderBy(energyTargets.id);
    expect(all.map((r) => [r.kind, r.effectiveFrom])).toEqual([
      ["weekly", "2026-11-09"],
      ["start", "2026-11-02"],
      ["goal_change", "2026-11-25"],
      ["goal_change", "2026-11-26"],
    ]);
    expect(new Set(all.map((r) => r.id)).size).toBe(all.length);

    await ins({
      weekStart: "2026-11-16",
      effectiveFrom: "2026-11-16",
      status: "recheck",
      inputs: { readyFrom: "2026-11-23", weightKg: 80 },
    });
    await ins({ weekStart: "2026-11-23", effectiveFrom: "2026-11-23", status: "intake_off" });
    const rechecked = (await db.select().from(energyTargets)).find((r) => r.status === "recheck");
    expect(rechecked!.inputs).toEqual({ readyFrom: "2026-11-23", weightKg: 80 });
    expect(rechecked!.undoneAt).toBeNull();
    expect(rechecked!.createdAt).toBeInstanceOf(Date);
    await expect(ins({ weekStart: "2026-11-30", status: "held" as "on_track" })).rejects.toThrow();
    await expect(ins({ weekStart: "2026-11-30", kind: "other" as "weekly" })).rejects.toThrow();
    await expect(ins({ weekStart: "2026-11-30", targetKcal: 0 })).rejects.toThrow();
    await expect(ins({ weekStart: "2026-11-30", maintenanceKcal: 0 })).rejects.toThrow();
  });

  it("keeps one intake answer per user and week, and one waist per user and local day", async () => {
    const { db, userId } = await seed();
    await db.insert(intakeReports).values({ userId, weekStart: "2026-11-16", answer: "more" });
    const [r] = await db.select().from(intakeReports);
    expect(r!.weekStart).toBe("2026-11-16");
    await db
      .insert(intakeReports)
      .values({ userId, weekStart: "2026-11-16", answer: "about" })
      .onConflictDoUpdate({
        target: [intakeReports.userId, intakeReports.weekStart],
        set: { answer: "about" },
      });
    const reports = await db.select().from(intakeReports);
    expect(reports).toHaveLength(1);
    expect(reports[0]!.answer).toBe("about");
    await expect(
      db
        .insert(intakeReports)
        .values({ userId, weekStart: "2026-11-23", answer: "maybe" as "less" }),
    ).rejects.toThrow();

    const waist = (cm: number, day = "2026-11-02") =>
      db.insert(waistLogs).values({ userId, day, cm });
    await waist(88.5);
    const [w] = await db.select().from(waistLogs);
    expect(w).toMatchObject({ day: "2026-11-02", cm: 88.5 });
    await expect(waist(89)).rejects.toThrow();
    await db
      .insert(waistLogs)
      .values({ userId, day: "2026-11-02", cm: 87 })
      .onConflictDoUpdate({ target: [waistLogs.userId, waistLogs.day], set: { cm: 87 } });
    const logs = await db.select().from(waistLogs);
    expect(logs).toHaveLength(1);
    expect(logs[0]!.cm).toBe(87);
    await expect(waist(9.9, "2026-11-03")).rejects.toThrow();
    await expect(waist(300.1, "2026-11-03")).rejects.toThrow();
  });
});
