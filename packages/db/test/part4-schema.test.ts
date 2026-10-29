import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  createTestDb,
  ifThenPlans,
  pushLog,
  pushSubscriptions,
  users,
  weeklyNotes,
} from "../src/index.ts";

async function seed() {
  const db = await createTestDb();
  const [a] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
  const [b] = await db.insert(users).values({ displayName: "Lan", role: "member" }).returning();
  return { db, a: a!.id, b: b!.id };
}

const ENDPOINT = "https://web.push.apple.com/x";

describe("part 4 schema", () => {
  it("keeps one subscription per endpoint and moves it to the latest user", async () => {
    const { db, a, b } = await seed();
    const sub = (userId: string, endpoint = ENDPOINT) =>
      db.insert(pushSubscriptions).values({ userId, endpoint, p256dh: "p", auth: "a" });
    await sub(a);
    await expect(sub(a)).rejects.toThrow();
    const seen = new Date("2026-11-03T01:00:00Z");
    await db
      .insert(pushSubscriptions)
      .values({ userId: b, endpoint: ENDPOINT, p256dh: "p", auth: "a" })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId: b, lastSeenAt: seen },
      });
    const rows = await db.select().from(pushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: b, endpoint: ENDPOINT });
    expect(rows[0]!.lastSeenAt).toEqual(seen);
    const pad = (n: number) => `${ENDPOINT}${"y".repeat(n - ENDPOINT.length)}`;
    await sub(a, pad(1024));
    await expect(sub(a, pad(1025))).rejects.toThrow();
  });

  it("claims a reminder once per user, kind and local day", async () => {
    const { db, a } = await seed();
    const claim = (kind: string, localDate = "2026-11-03") =>
      db
        .insert(pushLog)
        .values({ userId: a, kind: kind as "weigh_in", localDate })
        .onConflictDoNothing()
        .returning();
    expect(await claim("weigh_in")).toHaveLength(1);
    expect(await claim("weigh_in")).toEqual([]);
    expect(await claim("training")).toHaveLength(1);
    expect(await claim("weekly", "2026-11-04")).toHaveLength(1);
    await expect(
      db.insert(pushLog).values({ userId: a, kind: "nudge" as "weekly", localDate: "2026-11-03" }),
    ).rejects.toThrow();
    const [row] = await db.select().from(pushLog).where(eq(pushLog.kind, "weigh_in"));
    expect(row!.localDate).toBe("2026-11-03");
  });

  it("stores one weekly note per week and one plan per kind", async () => {
    const { db, a } = await seed();
    const note = (patch: Partial<typeof weeklyNotes.$inferInsert> = {}) =>
      db
        .insert(weeklyNotes)
        .values({ userId: a, weekStart: "2026-11-02", factsHash: "h", ...patch });
    await note();
    // A NULL text passes the length check (char_length(NULL) is NULL, and a NULL check passes).
    const [row] = await db.select().from(weeklyNotes);
    expect(row).toMatchObject({ text: null, attempts: 0, lastAttemptAt: null });
    await expect(note()).rejects.toThrow();
    const other = (patch: Partial<typeof weeklyNotes.$inferInsert>) =>
      note({ weekStart: "2026-11-09", ...patch });
    await expect(other({ text: "x".repeat(601) })).rejects.toThrow();
    await expect(other({ attempts: -1 })).rejects.toThrow();
    await other({ text: "x".repeat(600), attempts: 6 });

    const plan = (patch: Partial<typeof ifThenPlans.$inferInsert> = {}) =>
      db.insert(ifThenPlans).values({
        userId: a,
        kind: "action",
        ifText: "nếu trời mưa",
        thenText: "tập ở nhà",
        ...patch,
      });
    await plan();
    await plan({ kind: "coping" });
    expect(await db.select().from(ifThenPlans)).toHaveLength(2);
    await expect(plan()).rejects.toThrow();
    await expect(plan({ kind: "habit" as "action" })).rejects.toThrow();
    await db.delete(ifThenPlans);
    await expect(plan({ ifText: "" })).rejects.toThrow();
    await expect(plan({ thenText: "" })).rejects.toThrow();
    await expect(plan({ ifText: "x".repeat(121) })).rejects.toThrow();
    await expect(plan({ thenText: "x".repeat(121) })).rejects.toThrow();
    await plan({ ifText: "x".repeat(120), thenText: "y" });
  });
});
