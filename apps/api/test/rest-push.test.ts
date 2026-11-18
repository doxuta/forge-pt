import { createECDH, randomBytes } from "node:crypto";
import { pushSubscriptions } from "@forge/db";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PushSender } from "../src/push/send.ts";
import { authed, setupApp } from "./utils.ts";

const SESSION = "0b0f3a52-6f0e-4c63-9d0a-0d6d3c0e7a11";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
});

async function restApp() {
  const env = await setupApp(new Date("2026-11-18T13:00:00Z"));
  const bodies: { body: string; navigate: string; topic: string; ttl: number }[] = [];
  const push: PushSender = async (_to, payload, opts) => {
    const { notification } = JSON.parse(payload);
    bodies.push({ body: notification.body, navigate: notification.navigate, ...opts });
    return "sent";
  };
  env.deps.push = push;
  const u = await authed(env.app, env.db, env.clock);
  await env.db.insert(pushSubscriptions).values({
    userId: u.userId,
    endpoint: "https://web.push.apple.com/a",
    p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  });
  const ask = (inMs: number) =>
    u.put("/api/push/rest", { endsAt: env.clock.now.getTime() + inMs, sessionId: SESSION });
  const takeBack = () =>
    env.app.request("/api/push/rest", { method: "DELETE", headers: { cookie: u.cookie } });
  return { ...env, u, bodies, ask, takeBack };
}

it("pushes when the rest ends, once", async () => {
  const { ask, bodies, deps } = await restApp();
  expect((await ask(90_000)).status).toBe(204);
  await vi.advanceTimersByTimeAsync(89_000);
  expect(bodies).toEqual([]);
  await vi.advanceTimersByTimeAsync(1_000);
  await vi.waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toEqual({
    body: "Hết giờ nghỉ. Vào hiệp tiếp theo thôi.",
    navigate: `${deps.env.ORIGIN}/tap/${SESSION}`,
    topic: "rest",
    ttl: 60,
  });
  await vi.advanceTimersByTimeAsync(600_000);
  expect(bodies).toHaveLength(1);
});

it("a skipped rest or a new one takes the old ask back", async () => {
  const { ask, takeBack, bodies } = await restApp();
  await ask(60_000);
  expect((await takeBack()).status).toBe(204);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(bodies).toEqual([]);

  await ask(60_000);
  await vi.advanceTimersByTimeAsync(30_000);
  await ask(120_000);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(bodies).toEqual([]);
  await vi.advanceTimersByTimeAsync(60_000);
  await vi.waitFor(() => expect(bodies).toHaveLength(1));
});

it("refuses a rest in the past, one too far ahead, a bad body and a stranger", async () => {
  const { app, ask, u } = await restApp();
  expect((await ask(-1)).status).toBe(422);
  expect((await ask(15 * 60_000 + 1)).status).toBe(422);
  expect((await u.put("/api/push/rest", { endsAt: "soon", sessionId: SESSION })).status).toBe(422);
  expect((await u.put("/api/push/rest", { endsAt: Date.now(), sessionId: "../x" })).status).toBe(
    422,
  );
  expect((await app.request("/api/push/rest", { method: "PUT", body: "{}" })).status).toBe(401);
});
