import { createECDH, randomBytes } from "node:crypto";
import { programs, pushSubscriptions, sessions, users } from "@forge/db";
import { expect, it } from "vitest";
import { notifyOwners, nudgeAfterGame } from "../src/push/ops.ts";
import type { PushSender } from "../src/push/send.ts";
import { setupApp } from "./utils.ts";

it("sends the watcher's line to owners only, cut to 200 characters", async () => {
  const { db } = await setupApp();
  const people = await db
    .insert(users)
    .values([
      { displayName: "Chủ", role: "owner" },
      { displayName: "Khách", role: "member" },
    ])
    .returning();
  await db.insert(pushSubscriptions).values(
    people.map((u) => ({
      userId: u.id,
      endpoint: `https://web.push.apple.com/${u.role}`,
      p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
      auth: randomBytes(16).toString("base64url"),
    })),
  );
  const calls: { endpoint: string; payload: string; topic: string }[] = [];
  const push: PushSender = async (to, payload, opts) => {
    calls.push({ endpoint: to.endpoint, payload, topic: opts.topic });
    return "sent";
  };

  expect(await notifyOwners(db, push, "https://forge.example", ` ${"á".repeat(300)} `)).toBe(1);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.endpoint).toBe("https://web.push.apple.com/owner");
  expect(calls[0]!.topic).toBe("ops");
  const { notification } = JSON.parse(calls[0]!.payload);
  expect(notification).toMatchObject({
    title: "Forge",
    body: "á".repeat(200),
    navigate: "https://forge.example/",
    tag: "ops",
  });
});

it("nudges after a match only when today's session is expected and not done", async () => {
  // Tuesday 2026-10-27 10:00 in Vietnam, the second day of a ul4 programme: the first day of a
  // week is never expected (habit.ts expectedOn), the second is while nothing is trained.
  const { db, clock } = await setupApp(new Date("2026-10-27T03:00:00Z"));
  const [owner] = await db.insert(users).values({ displayName: "Chủ", role: "owner" }).returning();
  await db.insert(pushSubscriptions).values({
    userId: owner!.id,
    endpoint: "https://web.push.apple.com/owner",
    p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  });
  const bodies: string[] = [];
  const push: PushSender = async (_to, payload) => {
    bodies.push(JSON.parse(payload).notification.body);
    return "sent";
  };
  const nudge = () => nudgeAfterGame(db, push, "https://forge.example", clock.now);

  // No programme: nothing is expected.
  expect(await nudge()).toBe(0);

  const [program] = await db
    .insert(programs)
    .values({ userId: owner!.id, templateKey: "ul4", startedAt: new Date("2026-10-26T03:00:00Z") })
    .returning();
  expect(await nudge()).toBe(1);
  expect(bodies).toEqual([
    "Vừa xong trận. Hôm nay là ngày tập: buổi đã sẵn sàng, bản ngắn 25 phút cũng được tính.",
  ]);

  // Trained today: silent.
  await db.insert(sessions).values({
    id: crypto.randomUUID(),
    userId: owner!.id,
    programId: program!.id,
    templateKey: "ul4",
    slotKey: "upper_a",
    status: "done",
    plan: {},
    startedAt: clock.now,
  });
  expect(await nudge()).toBe(0);
});
