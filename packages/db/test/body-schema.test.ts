import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { bodyMeasurements, createTestDb, type GirthSite, profiles, users } from "../src/index.ts";

async function seed() {
  const db = await createTestDb();
  const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
  return { db, userId: u!.id };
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

describe("body_measurements", () => {
  it("keeps one value per user, day and site, a re-measure replacing it", async () => {
    const { db, userId } = await seed();
    const row = { userId, day: "2026-12-01", site: "chest" as const, cm: 92.5 };
    await db.insert(bodyMeasurements).values(row);
    await expect(db.insert(bodyMeasurements).values(row)).rejects.toThrow();
    await db
      .insert(bodyMeasurements)
      .values({ ...row, cm: 93 })
      .onConflictDoUpdate({
        target: [bodyMeasurements.userId, bodyMeasurements.day, bodyMeasurements.site],
        set: { cm: 93 },
      });
    expect(await db.select().from(bodyMeasurements)).toMatchObject([
      { day: "2026-12-01", site: "chest", cm: 93 },
    ]);
  });

  it("takes the ten sites besides the waist, and centimetres in 10–300", async () => {
    const { db, userId } = await seed();
    const sites: GirthSite[] = [
      "chest",
      "hip",
      "shoulder",
      "arm",
      "forearm",
      "wrist",
      "neck",
      "thigh",
      "calf",
      "ankle",
    ];
    await db
      .insert(bodyMeasurements)
      .values(sites.map((site) => ({ userId, day: "2026-12-01", site, cm: 30 })));
    for (const site of ["waist", "belly"])
      await expect(
        db
          .insert(bodyMeasurements)
          .values({ userId, day: "2026-12-02", site: site as GirthSite, cm: 30 }),
      ).rejects.toThrow();
    await expect(
      db.insert(bodyMeasurements).values({ userId, day: "2026-12-02", site: "arm", cm: 9.9 }),
    ).rejects.toThrow();
  });

  it("goes with its user", async () => {
    const { db, userId } = await seed();
    await db.insert(bodyMeasurements).values({ userId, day: "2026-12-01", site: "arm", cm: 33 });
    await db.delete(users).where(eq(users.id, userId));
    expect(await db.select().from(bodyMeasurements)).toHaveLength(0);
  });
});

describe("profiles.measure_cadence_days", () => {
  it("is weekly by default, takes every 3 days, nothing else", async () => {
    const { db, userId } = await seed();
    const [p] = await db.insert(profiles).values(profileRow(userId)).returning();
    expect(p!.measureCadenceDays).toBe(7);
    await db.update(profiles).set({ measureCadenceDays: 3 }).where(eq(profiles.userId, userId));
    await expect(
      db
        .update(profiles)
        .set({ measureCadenceDays: 5 as 3 })
        .where(eq(profiles.userId, userId)),
    ).rejects.toThrow();
  });
});

describe("profiles.focus_muscles", () => {
  it("is Forge's choice (null) by default and takes none or up to three focusable muscles", async () => {
    const { db, userId } = await seed();
    const [p] = await db.insert(profiles).values(profileRow(userId)).returning();
    expect(p).toMatchObject({ focusMuscles: null, focusSince: null });
    const set = (focusMuscles: string[] | null) =>
      db
        .update(profiles)
        .set({ focusMuscles: focusMuscles as never, focusSince: "2026-11-04" })
        .where(eq(profiles.userId, userId));
    await set([]);
    await set(["chest", "triceps", "biceps"]);
    const [q] = await db.select().from(profiles);
    expect(q).toMatchObject({
      focusMuscles: ["chest", "triceps", "biceps"],
      focusSince: "2026-11-04",
    });
    await expect(set(["chest", "triceps", "biceps", "abs"])).rejects.toThrow();
    await expect(set(["forearms"])).rejects.toThrow();
    await set(null);
  });
});
