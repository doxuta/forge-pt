import { ingestTokens, sleepLogs, stepLogs, weighIns } from "@forge/db";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

async function setup() {
  // Wednesday 2026-11-18, 20:00 in Vietnam.
  const env = await setupApp(new Date("2026-11-18T13:00:00Z"));
  const u = await authed(env.app, env.db, env.clock);
  await u.put("/api/profile", USER_A);
  const send = (token: string | null, body: unknown) =>
    env.app.request("/api/ingest/health", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
    });
  const make = async (who = u) =>
    ((await (await who.post("/api/ingest/token", {})).json()) as { secret: string }).secret;
  return { ...env, u, send, make };
}

it("keeps only the token's hash, shows it once, and a new one replaces the old", async () => {
  const { db, u, send, make } = await setup();
  expect(await (await u.get("/api/ingest/token")).json()).toEqual({ token: null });
  const first = await make();
  expect(first).toMatch(/^fg_[A-Za-z0-9_-]{43}$/);
  const [row] = await db.select().from(ingestTokens);
  expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(row)).not.toContain(first);
  expect(JSON.stringify(await (await u.get("/api/ingest/token")).json())).not.toContain(first);

  const second = await make();
  expect((await send(first, { stepsWeek: 70000 })).status).toBe(401);
  expect((await send(second, { stepsWeek: 70000 })).status).toBe(200);
  const state = (await (await u.get("/api/ingest/token")).json()) as {
    token: { lastUsedAt: string | null };
  };
  expect(state.token.lastUsedAt).toBe("2026-11-18T13:00:00.000Z");

  // Taken back: the Shortcut's next run is turned away.
  expect(await (await u.del("/api/ingest/token", {})).json()).toEqual({ token: null });
  expect((await send(second, { stepsWeek: 70000 })).status).toBe(401);
});

it("turns away no token, a wrong one and a malformed header, saying nothing more", async () => {
  const { db, send, make } = await setup();
  await make();
  for (const token of [null, `fg_${"A".repeat(43)}`, "nope", "fg_short"]) {
    const res = await send(token, { stepsWeek: 70000 });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  }
  expect(await db.select().from(stepLogs)).toEqual([]);
});

it("saves steps as the daily average, last night's sleep and today's weight for its user only", async () => {
  const { app, db, clock, u, send, make } = await setup();
  const other = await authed(app, db, clock, "Khách");
  const token = await make();
  // As Shortcuts may send them: texts of numbers, the weight with a decimal comma.
  const res = await send(token, {
    stepsWeek: "52507",
    bedTime: "08:10",
    wakeTime: "15:40",
    weightKg: "56,8",
    weightDay: "2026-11-18",
  });
  expect(await res.json()).toEqual({ saved: ["steps", "sleep", "weight"], skipped: [] });
  expect(await db.select().from(stepLogs)).toMatchObject([
    { userId: u.userId, day: "2026-11-18", steps: 7501 },
  ]);
  expect(await db.select().from(sleepLogs)).toMatchObject([
    { userId: u.userId, day: "2026-11-18", bedTime: "08:10", wakeTime: "15:40", minutes: 450 },
  ]);
  expect(await db.select().from(weighIns)).toMatchObject([
    { userId: u.userId, day: "2026-11-18", kg: 56.8 },
  ]);
  expect(await db.select().from(stepLogs).where(eq(stepLogs.userId, other.userId))).toEqual([]);
});

it("skips a weight that is not today's and a broken sleep, and refuses out-of-range numbers", async () => {
  const { db, send, make } = await setup();
  const token = await make();
  const stale = await send(token, {
    stepsWeek: 49000,
    weightKg: 56.8,
    weightDay: "2026-11-15",
    bedTime: "23:00",
    wakeTime: "",
  });
  expect(await stale.json()).toEqual({ saved: ["steps"], skipped: ["sleep", "weight"] });
  expect(await db.select().from(weighIns)).toEqual([]);
  expect(await db.select().from(stepLogs)).toMatchObject([{ steps: 7000 }]);

  expect((await send(token, { weightKg: 56.8 })).status).toBe(200);
  expect(await db.select().from(weighIns)).toEqual([]);
  expect((await send(token, { stepsWeek: -5 })).status).toBe(422);
  // A comma in a step count may group thousands: refused, not read as 52.5 steps.
  expect((await send(token, { stepsWeek: "52,507" })).status).toBe(422);
  expect((await send(token, { stepsWeek: 9_000_000 })).status).toBe(422);
  expect((await send(token, { weightKg: 900, weightDay: "2026-11-18" })).status).toBe(422);
  expect((await send(token, {})).status).toBe(422);
  expect((await send(token, { stepsWeek: "", weightKg: null })).status).toBe(422);
});
