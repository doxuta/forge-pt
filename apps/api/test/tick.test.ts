import { createECDH, randomBytes } from "node:crypto";
import {
  energyTargets,
  profiles,
  programs,
  pushLog,
  pushSubscriptions,
  screenings,
  sessions,
  sleepLogs,
  users,
  weeklyNotes,
} from "@forge/db";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppDeps } from "../src/app.ts";
import { runTick } from "../src/jobs/tick.ts";
import { loadTargets } from "../src/nutrition/targets.ts";
import type { PushSender, PushTarget } from "../src/push/send.ts";
import { adjustedOn1123, seedDays, USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

// Delegates to the real loadTargets; one test makes a single call throw.
vi.mock("../src/nutrition/targets.ts", async (orig) => {
  const real = await orig<typeof import("../src/nutrition/targets.ts")>();
  return { ...real, loadTargets: vi.fn(real.loadTargets) };
});

const ORIGIN = "http://localhost:5173";
const WEIGH_IN = "Cân sau khi dậy nhé: sau khi đi vệ sinh, trước khi ăn.";
const WEEKLY_WEIGH_FIRST = "Cân sau khi dậy rồi xem calo tuần mới nhé.";
const WEEKLY_PLAIN = "Đã có calo tuần mới. Mở tab Tuần để xem và trả lời một câu hỏi.";
const WEEKLY_HOLD = "Calo tuần này giữ như cũ. Mở tab Tuần để xem vì sao và trả lời một câu hỏi.";
const WEEKLY_HOLD_WEIGH =
  "Calo tuần này giữ như cũ: Forge cần thêm lần cân để chỉnh chỉ tiêu. Mở tab Tuần để xem và trả lời một câu hỏi.";
const TRAINING_ONCE = "Hôm nay là ngày tập. Quay lại nhịp thôi, buổi ngắn 25 phút cũng được tính.";
const GOOD = "Chỉ tiêu đổi từ 2360 thành 2240 kcal.";

type Env = { db: AppDeps["db"]; deps: AppDeps; clock: { now: Date } };
type Call = { to: PushTarget; body: string; navigate: string; ttl: number; topic: string };

/** Records every send; answers with `answer` (default "sent"). */
function fakePush(
  order: string[] = [],
  answer: () => Promise<"sent" | "gone"> = async () => "sent",
) {
  const calls: Call[] = [];
  const send: PushSender = async (to, payload, opts) => {
    const { notification } = JSON.parse(payload);
    calls.push({ to, body: notification.body, navigate: notification.navigate, ...opts });
    order.push("push");
    return answer();
  };
  return { calls, send };
}

const subscribe = (env: Env, userId: string, endpoint = `https://web.push.apple.com/${userId}`) =>
  env.db.insert(pushSubscriptions).values({
    userId,
    endpoint,
    p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  });

const at = (env: Env, iso: string) => {
  env.clock.now = new Date(iso);
};

/** USER_A training at 18:00 on a ul4 program started Monday 2026-10-26, with one Apple device. */
async function member(env: Env & { app: Parameters<typeof authed>[0] }, name = "Tài") {
  const u = await authed(env.app, env.db, env.clock, name);
  expect((await u.put("/api/profile", { ...USER_A, preferredTime: "18:00" })).status).toBe(200);
  const [program] = await env.db
    .insert(programs)
    .values({ userId: u.userId, templateKey: "ul4", startedAt: new Date("2026-10-26T03:00:00Z") })
    .returning();
  await subscribe(env, u.userId);
  return { ...u, programId: program!.id };
}

async function memberEnv() {
  const env = await setupApp(new Date("2026-10-26T03:00:00Z"));
  const fake = fakePush();
  env.deps.push = fake.send;
  const u = await member(env);
  return { ...env, fake, u };
}

const logRows = (env: Env) => env.db.select().from(pushLog);

const weeklyRow = async (env: Env, userId: string, weekStart: string) =>
  (
    await env.db
      .select({ id: energyTargets.id })
      .from(energyTargets)
      .where(
        and(
          eq(energyTargets.userId, userId),
          eq(energyTargets.kind, "weekly"),
          eq(energyTargets.weekStart, weekStart),
        ),
      )
  ).length > 0;

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("runTick reminders", () => {
  it("claims once across ticks and restarts", async () => {
    const env = await memberEnv();
    at(env, "2026-11-03T00:00:00Z"); // Tuesday 07:00 +07, no weigh-in today
    // Two overlapping runs: the push_log primary key lets only one of them send.
    await Promise.all([runTick(env.deps), runTick(env.deps)]);
    expect(env.fake.calls).toHaveLength(1);
    expect(env.fake.calls[0]).toMatchObject({
      body: WEIGH_IN,
      navigate: `${ORIGIN}/?ghi=can-nang`,
      ttl: 10800,
      topic: "weigh_in",
    });

    at(env, "2026-11-03T00:05:00Z");
    await runTick(env.deps);
    expect(env.fake.calls).toHaveLength(1);

    // A restarted process: new deps, same database.
    const restarted: AppDeps = {
      ...env.deps,
      now: () => new Date("2026-11-03T00:10:00Z"),
      push: env.fake.send,
    };
    await runTick(restarted);
    expect(env.fake.calls).toHaveLength(1);
    expect(await logRows(env)).toEqual([
      expect.objectContaining({ userId: env.u.userId, kind: "weigh_in", localDate: "2026-11-03" }),
    ]);
  });

  it("sends nothing after the window", async () => {
    const env = await memberEnv();
    at(env, "2026-11-03T04:00:00Z"); // 11:00 +07: the Mac just woke up
    await runTick(env.deps);
    expect(env.fake.calls).toHaveLength(0);
    expect(await logRows(env)).toHaveLength(0);
  });

  // Audit 2026-11-11, finding 5: the morning reminders follow his morning, not 07:00.
  it("starts the morning reminders at the hour the user set", async () => {
    const env = await memberEnv();
    await env.db
      .update(profiles)
      .set({ reminderTime: "10:00" })
      .where(eq(profiles.userId, env.u.userId));
    for (const early of ["2026-11-03T00:00:00Z", "2026-11-03T02:55:00Z"]) {
      at(env, early); // Tuesday 07:00 and 09:55 +07
      await runTick(env.deps);
    }
    expect(env.fake.calls).toHaveLength(0);
    at(env, "2026-11-03T03:00:00Z"); // 10:00 +07
    await runTick(env.deps);
    expect(env.fake.calls).toEqual([
      expect.objectContaining({ body: WEIGH_IN, ttl: 10800, topic: "weigh_in" }),
    ]);
  });

  // Round 3, idea 3: the owner sleeps by day and wakes between 15:30 and 19:30.
  it("follows a day-sleeper's wake time past 14:00, and ends a 20:00 window at the quiet hours", async () => {
    const env = await memberEnv();
    await env.db.insert(sleepLogs).values(
      ["2026-10-31", "2026-11-01", "2026-11-02"].map((day, i) => ({
        userId: env.u.userId,
        day,
        bedTime: "09:00",
        wakeTime: ["15:30", "17:00", "19:30"][i] as string,
        minutes: 390 + 90 * i,
      })),
    );
    for (const asleep of ["2026-11-03T00:00:00Z", "2026-11-03T07:00:00Z", "2026-11-03T09:55:00Z"]) {
      at(env, asleep); // Tuesday 07:00, 14:00 (the old cap) and 16:55 +07
      await runTick(env.deps);
    }
    // The session reminder (he trains at 18:00) is not this test's business.
    const weighIns = () => env.fake.calls.filter((c) => c.topic === "weigh_in");
    expect(weighIns()).toHaveLength(0);
    at(env, "2026-11-03T10:00:00Z"); // 17:00 +07, the middle of his wake times
    await runTick(env.deps);
    expect(weighIns()).toEqual([expect.objectContaining({ body: WEIGH_IN, ttl: 10800 })]);

    // The latest hour he can set: 2 hours are left before 22:00, and the push dies there.
    await env.db
      .update(profiles)
      .set({ reminderTime: "20:00" })
      .where(eq(profiles.userId, env.u.userId));
    at(env, "2026-11-04T12:55:00Z"); // Wednesday 19:55 +07
    await runTick(env.deps);
    expect(weighIns()).toHaveLength(1);
    at(env, "2026-11-04T13:00:00Z"); // 20:00 +07
    await runTick(env.deps);
    expect(weighIns()[1]).toMatchObject({ body: WEIGH_IN, ttl: 7200 });
  });

  it("with no hour set, waits for the usual wake time the sleep logs show, never before 07:00", async () => {
    const env = await memberEnv();
    await env.db.insert(sleepLogs).values(
      ["2026-10-31", "2026-11-01", "2026-11-02"].map((day, i) => ({
        userId: env.u.userId,
        day,
        bedTime: "02:30",
        wakeTime: ["10:00", "10:30", "11:00"][i] as string,
        minutes: 450 + 30 * i,
      })),
    );
    at(env, "2026-11-03T00:00:00Z"); // Tuesday 07:00 +07: he is asleep
    await runTick(env.deps);
    expect(env.fake.calls).toHaveLength(0);
    at(env, "2026-11-03T03:30:00Z"); // 10:30 +07, the middle of his wake times
    await runTick(env.deps);
    expect(env.fake.calls).toEqual([
      expect.objectContaining({ body: WEIGH_IN, ttl: 10800, topic: "weigh_in" }),
    ]);

    // Monday's check-in moves with it: the week's row is computed in his window, not at 07:05.
    const monday = await adjustedOn1123();
    await seedDays(monday.db, monday.u.userId, "2026-11-23", 7);
    await subscribe(monday, monday.u.userId);
    const fake = fakePush();
    monday.deps.push = fake.send;
    await monday.db
      .update(profiles)
      .set({ reminderTime: "10:00" })
      .where(eq(profiles.userId, monday.u.userId));
    at(monday, "2026-11-30T00:05:00Z"); // Monday 07:05 +07
    await runTick(monday.deps);
    expect(fake.calls).toHaveLength(0);
    expect(await weeklyRow(monday, monday.u.userId, "2026-11-30")).toBe(false);
    at(monday, "2026-11-30T03:05:00Z"); // 10:05 +07
    await runTick(monday.deps);
    expect(await weeklyRow(monday, monday.u.userId, "2026-11-30")).toBe(true);
    expect(fake.calls).toEqual([
      expect.objectContaining({ body: WEEKLY_WEIGH_FIRST, ttl: 14100, topic: "weekly" }),
    ]);
  });

  it("monday sends the check-in reminder, not the weigh-in one", async () => {
    const monday = async () => {
      const env = await adjustedOn1123();
      await seedDays(env.db, env.u.userId, "2026-11-23", 7);
      await subscribe(env, env.u.userId);
      const order: string[] = [];
      const fake = fakePush(order);
      env.deps.push = fake.send;
      const chat = vi.spyOn(env.deps.ai, "chat").mockImplementation(async () => {
        order.push("chat");
        throw new Error("AI down");
      });
      return { ...env, fake, order, chat };
    };

    const env = await monday();
    expect(await weeklyRow(env, env.u.userId, "2026-11-30")).toBe(false);
    at(env, "2026-11-30T00:05:00Z"); // Monday 07:05 +07, not weighed yet
    await runTick(env.deps);
    expect(await weeklyRow(env, env.u.userId, "2026-11-30")).toBe(true);
    expect(env.fake.calls).toHaveLength(1);
    expect(env.fake.calls[0]).toMatchObject({
      body: WEEKLY_WEIGH_FIRST,
      navigate: `${ORIGIN}/?ghi=can-nang`, // it asks for the weigh-in first: Nhập cân nặng opens
      ttl: 14100,
      topic: "weekly",
    });
    // The reminder goes out before the AI call, which still runs in the same tick.
    expect(env.order).toEqual(["push", "chat"]);
    expect(env.chat).toHaveBeenCalledTimes(1);

    // Answered before 07:00: the weigh-in reminder comes back.
    const answered = await monday();
    at(answered, "2026-11-29T23:50:00Z"); // Monday 06:50 +07
    expect((await answered.u.get("/api/targets/today")).status).toBe(200);
    expect((await answered.u.put("/api/intake", { answer: "about" })).status).toBe(200);
    at(answered, "2026-11-30T00:05:00Z");
    await runTick(answered.deps);
    expect(answered.fake.calls).toHaveLength(1);
    expect(answered.fake.calls[0]).toMatchObject({ body: WEIGH_IN, ttl: 10500, topic: "weigh_in" });
  });

  it("announces no new calories on a Monday held for weigh-ins", async () => {
    const monday = async (weighInDays: string[]) => {
      const env = await adjustedOn1123(); // daily weigh-ins to 11-22, the 11-23 row adjusted
      for (const day of weighInDays) await seedDays(env.db, env.u.userId, day, 1);
      await subscribe(env, env.u.userId);
      const fake = fakePush();
      env.deps.push = fake.send;
      return { ...env, fake };
    };

    // Three weigh-ins in the week of 11-23 (spec §8.1 wants 4) and one this morning: the 11-30
    // check-in holds the target for few_weighins, and the question is not answered yet.
    const held = await monday(["2026-11-23", "2026-11-25", "2026-11-27", "2026-11-30"]);
    at(held, "2026-11-30T00:30:00Z"); // Monday 07:30 +07
    await runTick(held.deps);
    const [row] = await held.db
      .select({ status: energyTargets.status })
      .from(energyTargets)
      .where(
        and(eq(energyTargets.userId, held.u.userId), eq(energyTargets.weekStart, "2026-11-30")),
      );
    expect(row?.status).toBe("few_weighins");
    expect(held.fake.calls).toHaveLength(1);
    // Weigh-ins are what this week is short of, and the push says so.
    expect(held.fake.calls[0]).toMatchObject({
      body: WEEKLY_HOLD_WEIGH,
      navigate: `${ORIGIN}/tuan-nay`,
      ttl: 12600,
      topic: "weekly",
    });

    // The adjusted week of 11-23, weighed this morning: new calories, said as before.
    const adjusted = await monday(["2026-11-23"]);
    at(adjusted, "2026-11-23T00:30:00Z");
    await runTick(adjusted.deps);
    expect(adjusted.fake.calls).toHaveLength(1);
    expect(adjusted.fake.calls[0]).toMatchObject({
      body: WEEKLY_PLAIN,
      navigate: `${ORIGIN}/tuan-nay`,
      topic: "weekly",
    });

    // Started the Monday before: the first check-in waits for its date (calibrating), which no
    // weigh-in brings forward, so the same push asks for none.
    const fresh = await memberEnv();
    expect((await fresh.u.get("/api/targets/today")).status).toBe(200); // the start row, 10-26
    at(fresh, "2026-11-02T00:30:00Z"); // Monday 07:30 +07
    await runTick(fresh.deps);
    const [first] = await fresh.db
      .select({ status: energyTargets.status })
      .from(energyTargets)
      .where(
        and(eq(energyTargets.userId, fresh.u.userId), eq(energyTargets.weekStart, "2026-11-02")),
      );
    expect(first?.status).toBe("calibrating");
    expect(fresh.fake.calls).toEqual([
      expect.objectContaining({
        body: WEEKLY_HOLD,
        navigate: `${ORIGIN}/tuan-nay`,
        topic: "weekly",
      }),
    ]);
  });

  it("asks for no weigh-in on a day marked ill or away", async () => {
    const env = await memberEnv();
    at(env, "2026-11-02T23:50:00Z"); // Tuesday 06:50 +07
    expect((await env.u.put("/api/day-flag", { kind: "sick" })).status).toBe(200);
    at(env, "2026-11-03T00:00:00Z");
    await runTick(env.deps);
    expect(env.fake.calls).toHaveLength(0);
    expect(await logRows(env)).toHaveLength(0);
  });

  it("drops a gone subscription and keeps the claim", async () => {
    const env = await memberEnv();
    const fake = fakePush([], async () => "gone");
    env.deps.push = fake.send;
    at(env, "2026-11-03T00:00:00Z");
    await runTick(env.deps);
    expect(fake.calls).toHaveLength(1);
    expect(await env.db.select().from(pushSubscriptions)).toHaveLength(0);
    expect(await logRows(env)).toHaveLength(1);

    at(env, "2026-11-03T00:05:00Z");
    await runTick(env.deps);
    expect(fake.calls).toHaveLength(1);
  });

  it("keeps the claim when sending fails", async () => {
    const env = await memberEnv();
    const fake = fakePush([], async () => {
      throw new Error("500");
    });
    env.deps.push = fake.send;
    at(env, "2026-11-03T00:00:00Z");
    await expect(runTick(env.deps)).resolves.toBeUndefined();
    expect(fake.calls).toHaveLength(1);
    expect(await logRows(env)).toHaveLength(1);
    expect(await env.db.select().from(pushSubscriptions)).toHaveLength(1);

    at(env, "2026-11-03T00:05:00Z");
    await runTick(env.deps);
    expect(fake.calls).toHaveLength(1);
  });

  it("sends the training reminder as an invitation after a miss", async () => {
    const train = (env: Awaited<ReturnType<typeof memberEnv>>, days: string[]) =>
      env.db.insert(sessions).values(
        days.map((day) => ({
          id: crypto.randomUUID(),
          userId: env.u.userId,
          programId: env.u.programId,
          templateKey: "ul4" as const,
          slotKey: "upper_a",
          status: "done" as const,
          plan: {},
          startedAt: new Date(`${day}T03:00:00Z`),
        })),
      );

    // H11: trained Monday 11-02 only; Friday 17:30 +07 is in the 17:00–18:00 window.
    const env = await memberEnv();
    await train(env, ["2026-11-02"]);
    at(env, "2026-11-06T10:30:00Z");
    await runTick(env.deps);
    expect(env.fake.calls).toHaveLength(1);
    expect(env.fake.calls[0]).toMatchObject({
      body: TRAINING_ONCE,
      navigate: `${ORIGIN}/`,
      ttl: 1800,
      topic: "training",
    });

    // H2: 11-02 and 11-03, on pace on Friday.
    const onPace = await memberEnv();
    await train(onPace, ["2026-11-02", "2026-11-03"]);
    at(onPace, "2026-11-06T10:30:00Z");
    await runTick(onPace.deps);
    expect(onPace.fake.calls).toHaveLength(0);
  });
});

describe("runTick weekly notes", () => {
  it("spaces AI retries and caps them", async () => {
    const env = await adjustedOn1123(); // Monday 2026-11-23 08:00 +07, the weekly row exists
    const t0 = env.clock.now.getTime();
    const callMinutes: number[] = [];
    vi.spyOn(env.deps.ai, "chat").mockImplementation(async () => {
      callMinutes.push((env.clock.now.getTime() - t0) / 60_000);
      throw new Error("429");
    });
    const tickAt = async (minute: number) => {
      env.clock.now = new Date(t0 + minute * 60_000);
      await runTick(env.deps);
    };

    for (const minute of [0, 5, 60, 120, 180, 240, 300, 360]) await tickAt(minute);
    expect(callMinutes).toEqual([0, 60, 120, 180, 240, 300]);

    // New facts reset the spacing: the next tick (within 5 minutes) writes again.
    env.clock.now = new Date(t0 + 362 * 60_000);
    expect((await env.u.put("/api/intake", { answer: "about" })).status).toBe(200);
    await tickAt(365);
    expect(callMinutes).toEqual([0, 60, 120, 180, 240, 300, 365]);
  });

  it("works without push and without AI", async () => {
    // No push sender: the note is still written.
    const env = await adjustedOn1123();
    await subscribe(env, env.u.userId);
    const chat = vi.spyOn(env.deps.ai, "chat").mockResolvedValue(GOOD);
    expect(env.deps.push).toBeUndefined();
    await expect(runTick(env.deps)).resolves.toBeUndefined();
    expect(chat).toHaveBeenCalledTimes(1);
    const [note] = await env.db.select().from(weeklyNotes);
    expect(note?.text).toBe(GOOD);

    // ai_enabled false: no AI call. Subscribed, so the user is a tick candidate and still gets
    // its reminder; only the AI guard keeps the note from being written.
    const off = await adjustedOn1123();
    await off.db.update(users).set({ aiEnabled: false }).where(eq(users.id, off.u.userId));
    await subscribe(off, off.u.userId);
    const offPush = fakePush();
    off.deps.push = offPush.send;
    const offChat = vi.spyOn(off.deps.ai, "chat").mockResolvedValue(GOOD);
    off.clock.now = new Date("2026-11-23T02:00:00Z"); // Monday 09:00 +07
    await runTick(off.deps);
    expect(offPush.calls).toHaveLength(1);
    expect(offChat).not.toHaveBeenCalled();

    // A user without a profile is skipped; a blocked user (with a weekly row and a device) gets
    // no reminder and no note; the other user is still handled.
    const mixed = await adjustedOn1123();
    const fake = fakePush();
    mixed.deps.push = fake.send;
    const mixedChat = vi.spyOn(mixed.deps.ai, "chat").mockResolvedValue(GOOD);
    const noProfile = await authed(mixed.app, mixed.db, mixed.clock, "Lan");
    await subscribe(mixed, noProfile.userId);
    await subscribe(mixed, mixed.u.userId);
    await mixed.db.insert(screenings).values({
      userId: mixed.u.userId,
      answers: {},
      status: "blocked",
      limits: {},
      createdAt: new Date("2026-11-23T00:30:00Z"),
    });
    const other = await member(mixed, "Minh");
    mixed.clock.now = new Date("2026-11-24T00:00:00Z"); // Tuesday 07:00 +07
    await runTick(mixed.deps);
    expect(fake.calls.map((c) => c.to.endpoint)).toEqual([
      `https://web.push.apple.com/${other.userId}`,
    ]);
    expect(mixedChat).not.toHaveBeenCalled();
    expect((await logRows(mixed)).map((r) => r.userId)).toEqual([other.userId]);

    // loadTargets throwing on a Monday at 07:05: the weigh-in reminder still goes out.
    const failing = await memberEnv();
    vi.mocked(loadTargets).mockRejectedValueOnce(new Error("targets down"));
    at(failing, "2026-11-02T00:05:00Z");
    await runTick(failing.deps);
    expect(failing.fake.calls).toHaveLength(1);
    expect(failing.fake.calls[0]).toMatchObject({ body: WEIGH_IN, ttl: 10500 });
    expect(errors).toHaveBeenCalledWith(
      "forge tick",
      expect.objectContaining({ message: "targets down" }),
    );
  });

  it("sends every user's reminder before any AI call", async () => {
    // Monday 08:00 +07: user A has a weekly row and a slow AI; user B only gets a weigh-in reminder.
    const env = await adjustedOn1123();
    await subscribe(env, env.u.userId);
    const order: string[] = [];
    const fake = fakePush(order);
    env.deps.push = fake.send;
    vi.spyOn(env.deps.ai, "chat").mockImplementation(async () => {
      order.push("chat");
      return GOOD;
    });
    const b = await member(env, "Minh");
    await runTick(env.deps);
    expect(fake.calls.map((c) => c.to.endpoint).sort()).toEqual(
      [
        `https://web.push.apple.com/${env.u.userId}`,
        `https://web.push.apple.com/${b.userId}`,
      ].sort(),
    );
    expect(order.slice(0, 2)).toEqual(["push", "push"]);
    expect(order).toContain("chat");
  });
});
