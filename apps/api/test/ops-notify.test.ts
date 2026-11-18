import { createECDH, randomBytes } from "node:crypto";
import { pushSubscriptions, users } from "@forge/db";
import { expect, it } from "vitest";
import { notifyOwners } from "../src/push/ops.ts";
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
