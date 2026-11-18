import { createECDH, randomBytes } from "node:crypto";
import { pushLog, pushSubscriptions } from "@forge/db";
import type { ReminderKind, ReminderVariant } from "@forge/engine";
import { describe, expect, it, vi } from "vitest";
import webpush from "web-push";
import { reminderPayload, testPayload } from "../src/push/messages.ts";
import {
  createPushSender,
  isPushEndpoint,
  type PushSender,
  type PushTarget,
  pushOptions,
} from "../src/push/send.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp, testEnv } from "./utils.ts";

const ORIGIN = "https://forge.example";
const INVALID = { error: "invalid", message: "Đăng ký thông báo không hợp lệ" };

/** A browser-shaped subscription: an uncompressed P-256 point and a 16-byte secret. */
const subKeys = () => ({
  p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
  auth: randomBytes(16).toString("base64url"),
});

const vapid = () => webpush.generateVAPIDKeys();

/** The same 65-byte shape with the last byte flipped: almost surely not on P-256. */
const offCurve = (p256dh: string) => {
  const b = Buffer.from(p256dh, "base64url");
  b[64]! ^= 1;
  return b.toString("base64url");
};

type Call = { to: PushTarget; payload: string; opts: { ttl: number; topic: string } };

/** Records each send and answers from `results` in order ("sent" once they run out). */
function fakeSender(results: ("sent" | "gone")[] = []) {
  const calls: Call[] = [];
  const send: PushSender = async (to, payload, opts) => {
    calls.push({ to, payload, opts });
    return results.shift() ?? "sent";
  };
  return { calls, send };
}

async function pushApp() {
  const keys = vapid();
  const env = { ...testEnv, ORIGIN, RP_ID: "forge.example", VAPID: keys };
  const setup = await setupApp(undefined, env);
  const fake = fakeSender();
  setup.deps.push = fake.send;
  return { ...setup, keys, fake };
}

describe("push sender", () => {
  it("maps gone subscriptions", async () => {
    const keys = { ...vapid(), subject: ORIGIN };
    const target = { endpoint: "https://web.push.apple.com/x", ...subKeys() };
    const opts = { ttl: 300, topic: "weigh_in" };
    const seen: unknown[][] = [];
    const answer = (outcome: () => Promise<never> | Promise<unknown>) =>
      createPushSender(keys, (async (...args: unknown[]) => {
        seen.push(args);
        return outcome();
      }) as typeof webpush.sendNotification);

    expect(await answer(async () => ({ statusCode: 201 }))(target, "{}", opts)).toBe("sent");
    const [sub, payload, options] = seen[0]!;
    expect(sub).toEqual({
      endpoint: target.endpoint,
      keys: { p256dh: target.p256dh, auth: target.auth },
    });
    expect(payload).toBe("{}");
    expect(options).toMatchObject({
      TTL: 300,
      urgency: "high",
      topic: "weigh_in",
      timeout: 5_000,
      vapidDetails: { subject: ORIGIN, publicKey: keys.publicKey, privateKey: keys.privateKey },
    });

    const reject = (err: object) => answer(() => Promise.reject(err))(target, "{}", opts);
    expect(await reject({ statusCode: 410 })).toBe("gone");
    expect(await reject({ statusCode: 404 })).toBe("gone");
    expect(await reject({ statusCode: 403, body: '{"reason":"VapidPkHashMismatch"}' })).toBe(
      "gone",
    );
    await expect(reject({ statusCode: 403, body: '{"reason":"BadJwtToken"}' })).rejects.toEqual({
      statusCode: 403,
      body: '{"reason":"BadJwtToken"}',
    });
    await expect(reject({ statusCode: 500 })).rejects.toEqual({ statusCode: 500 });
  });

  it("gives up on a stalled push service at the deadline", async () => {
    const keys = { ...vapid(), subject: ORIGIN };
    const target = { endpoint: "https://web.push.apple.com/x", ...subKeys() };
    const hang = (() => new Promise(() => {})) as typeof webpush.sendNotification;
    const started = Date.now();
    await expect(
      createPushSender(keys, hang, 50)(target, "{}", { ttl: 60, topic: "test" }),
    ).rejects.toThrow("no answer in 50 ms");
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("builds a request Apple accepts, without the network", () => {
    const keys = vapid();
    const before = Date.now() / 1000;
    const details = webpush.generateRequestDetails(
      { endpoint: "https://web.push.apple.com/x", keys: subKeys() },
      reminderPayload("weigh_in", "plain", ORIGIN, "2026-11-03"),
      pushOptions({ ...keys, subject: ORIGIN }, { ttl: 300, topic: "weigh_in" }),
    );
    expect(details.headers.TTL).toBe(300);
    expect(details.headers.Urgency).toBe("high");
    expect(details.headers.Topic).toBe("weigh_in");
    const auth = String(details.headers.Authorization);
    expect(auth.startsWith("vapid t=")).toBe(true);
    const jwt = auth.slice("vapid t=".length).split(",")[0]!;
    const claims = JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString("utf8"));
    expect(claims.aud).toBe("https://web.push.apple.com");
    expect(claims.sub).toBe(ORIGIN);
    expect(claims.exp - before).toBeLessThanOrEqual(86_400);
    expect(details.body!.byteLength).toBeLessThanOrEqual(4096);
  });

  it("rejects endpoints outside the push services", async () => {
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushEndpoint("https://api.push.apple.com/x")).toBe(true);
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    for (const url of [
      "http://web.push.apple.com/x",
      "https://web.push.apple.com:8443/x",
      "https://evil.example/x",
      "https://push.apple.com.evil.example/x",
      "https://169.254.169.254/",
      `https://web.push.apple.com/${"a".repeat(1024)}`,
      "not a url",
    ]) {
      expect(isPushEndpoint(url), url).toBe(false);
    }

    const { app, db, clock } = await pushApp();
    const u = await authed(app, db, clock);
    const keys = subKeys();
    for (const body of [
      { endpoint: "https://evil.example/x", keys },
      { endpoint: "https://web.push.apple.com/x" },
      { endpoint: "https://web.push.apple.com/x", keys: { ...keys, p256dh: "short" } },
      { endpoint: "https://web.push.apple.com/x", keys: { ...keys, auth: "a+b/c" } },
      // Right characters, but web-push could never encrypt to them.
      { endpoint: "https://web.push.apple.com/x", keys: { ...keys, p256dh: "A".repeat(88) } },
      {
        endpoint: "https://web.push.apple.com/x",
        keys: { ...keys, p256dh: offCurve(keys.p256dh) },
      },
      { endpoint: "https://web.push.apple.com/x", keys: { ...keys, auth: "A".repeat(16) } },
      { endpoint: "https://web.push.apple.com/x", expirationTime: "soon", keys },
    ]) {
      const res = await u.post("/api/push/subscriptions", body);
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual(INVALID);
    }
    expect(await db.select().from(pushSubscriptions)).toHaveLength(0);
  });
});

describe("push routes", () => {
  it("subscribes, re-subscribes and unsubscribes", async () => {
    const { app, db, clock, deps, keys } = await pushApp();
    const first = await authed(app, db, clock, "Tài");
    const second = await authed(app, db, clock, "Lan");

    const key = await first.get("/api/push/key");
    expect(key.status).toBe(200);
    expect(await key.json()).toEqual({ publicKey: keys.publicKey });

    const endpoint = "https://web.push.apple.com/QGx1Y2t5";
    const sub = { endpoint, keys: subKeys() };
    expect((await first.post("/api/push/subscriptions", sub)).status).toBe(204);
    let rows = await db.select().from(pushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: first.userId, endpoint, ...sub.keys });

    // iPhone's PushSubscription.toJSON() always carries expirationTime: null.
    const fresh = subKeys();
    clock.now = new Date("2026-10-28T01:00:00Z");
    const again = { endpoint, expirationTime: null, keys: fresh };
    expect((await first.post("/api/push/subscriptions", again)).status).toBe(204);
    rows = await db.select().from(pushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ...fresh, lastSeenAt: clock.now });

    expect((await second.post("/api/push/subscriptions", again)).status).toBe(204);
    rows = await db.select().from(pushSubscriptions);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBe(second.userId);

    expect((await first.del("/api/push/subscriptions", { endpoint })).status).toBe(204);
    expect(await db.select().from(pushSubscriptions)).toHaveLength(1);
    expect((await second.del("/api/push/subscriptions", { endpoint })).status).toBe(204);
    expect(await db.select().from(pushSubscriptions)).toHaveLength(0);

    deps.push = undefined;
    const off = await first.get("/api/push/key");
    expect(off.status).toBe(404);
    expect(await off.json()).toEqual({
      error: "push_off",
      message: "Thông báo đẩy chưa bật trên máy chủ",
    });
  });

  it("keeps the morning reminder hour the user sets, inside 04:00–20:00", async () => {
    const { app, db, clock } = await pushApp();
    const u = await authed(app, db, clock);
    const read = async () => (await u.get("/api/push/reminder-time")).json();
    // Before the profile exists there is nothing to set it on.
    expect(await read()).toEqual({ reminderTime: null });
    expect((await u.put("/api/push/reminder-time", { reminderTime: "10:00" })).status).toBe(409);

    expect((await u.put("/api/profile", USER_A)).status).toBe(200);
    expect(await read()).toEqual({ reminderTime: null });
    const set = await u.put("/api/push/reminder-time", { reminderTime: "10:00" });
    expect(set.status).toBe(200);
    expect(await set.json()).toEqual({ reminderTime: "10:00" });
    expect(await read()).toEqual({ reminderTime: "10:00" });
    // Saving the profile again (Hồ sơ, Lịch tập) leaves the hour alone.
    expect((await u.put("/api/profile", { ...USER_A, preferredTime: "20:00" })).status).toBe(200);
    expect(await read()).toEqual({ reminderTime: "10:00" });

    for (const bad of ["03:55", "20:05", "25:00", "10h", "", 10]) {
      const res = await u.put("/api/push/reminder-time", { reminderTime: bad });
      expect(res.status, String(bad)).toBe(422);
      expect(await res.json()).toEqual({
        error: "invalid",
        message: "Chọn giờ nhắc từ 04:00 tới 20:00",
      });
    }
    expect(await read()).toEqual({ reminderTime: "10:00" });
    // A day-sleeper's hour: after the old 14:00 cap, up to 20:00.
    for (const late of ["14:05", "17:30", "20:00"]) {
      const res = await u.put("/api/push/reminder-time", { reminderTime: late });
      expect(await res.json(), late).toEqual({ reminderTime: late });
    }
    expect((await u.put("/api/push/reminder-time", { reminderTime: "10:00" })).status).toBe(200);
    // null goes back to Forge's own hour.
    expect((await u.put("/api/push/reminder-time", { reminderTime: null })).status).toBe(200);
    expect(await read()).toEqual({ reminderTime: null });
  });

  it("is off without VAPID keys even with a sender", async () => {
    const { app, db, clock, deps } = await setupApp();
    deps.push = fakeSender().send;
    const u = await authed(app, db, clock);
    for (const res of [
      await u.get("/api/push/key"),
      await u.post("/api/push/subscriptions", { endpoint: "x" }),
      await u.del("/api/push/subscriptions", { endpoint: "x" }),
      await u.post("/api/push/test", {}),
    ]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ error: "push_off" });
    }
    expect((await app.request("/api/push/key")).status).toBe(401);
  });

  it("sends a test notification and drops gone subscriptions", async () => {
    const { app, db, clock, deps } = await pushApp();
    const fake = fakeSender(["sent", "gone"]);
    deps.push = fake.send;
    const u = await authed(app, db, clock);
    for (const endpoint of ["https://web.push.apple.com/a", "https://fcm.googleapis.com/fcm/b"]) {
      expect((await u.post("/api/push/subscriptions", { endpoint, keys: subKeys() })).status).toBe(
        204,
      );
    }

    const res = await u.post("/api/push/test", {});
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 1 });
    expect(fake.calls).toHaveLength(2);
    for (const call of fake.calls) {
      expect(call.payload).toBe(testPayload(ORIGIN));
      expect(call.opts).toEqual({ ttl: 60, topic: "test" });
    }
    const left = await db.select().from(pushSubscriptions);
    expect(left).toHaveLength(1);
    expect(left[0]!.endpoint).toBe(fake.calls[0]!.to.endpoint);
    expect(await db.select().from(pushLog)).toHaveLength(0);
  });

  it("sends to all devices at once, so a slow one does not hold the others", async () => {
    const { app, db, clock, deps } = await pushApp();
    const started: string[] = [];
    let release = () => {};
    const slow = new Promise<void>((r) => {
      release = r;
    });
    deps.push = async (to) => {
      started.push(new URL(to.endpoint).host);
      if (to.endpoint.includes("apple")) await slow;
      return "sent";
    };
    const u = await authed(app, db, clock);
    for (const endpoint of ["https://web.push.apple.com/a", "https://fcm.googleapis.com/fcm/b"])
      await u.post("/api/push/subscriptions", { endpoint, keys: subKeys() });
    const pending = u.post("/api/push/test", {});
    await vi.waitFor(() => expect(started).toHaveLength(2));
    release();
    expect(await (await pending).json()).toEqual({ sent: 2 });
  });

  it("logs a failing device by host and keeps its subscription", async () => {
    const { app, db, clock, deps } = await pushApp();
    deps.push = async () => {
      throw new Error("Socket timeout");
    };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const u = await authed(app, db, clock);
    const endpoint = "https://web.push.apple.com/secret-path";
    await u.post("/api/push/subscriptions", { endpoint, keys: subKeys() });
    try {
      expect(await (await u.post("/api/push/test", {})).json()).toEqual({ sent: 0 });
      expect(await db.select().from(pushSubscriptions)).toHaveLength(1);
      expect(errors).toHaveBeenCalledWith(
        "forge push: sending to web.push.apple.com failed: Socket timeout",
      );
    } finally {
      errors.mockRestore();
    }
  });
});

describe("push messages", () => {
  it("builds small declarative payloads", () => {
    const table: [ReminderKind, ReminderVariant, string, string][] = [
      [
        "weigh_in",
        "plain",
        "Cân sau khi dậy nhé: sau khi đi vệ sinh, trước khi ăn.",
        "/?ghi=can-nang",
      ],
      [
        "weekly",
        "plain",
        "Đã có calo tuần mới. Mở tab Tuần để xem và trả lời một câu hỏi.",
        "/tuan-nay",
      ],
      ["weekly", "weigh_first", "Cân sau khi dậy rồi xem calo tuần mới nhé.", "/?ghi=can-nang"],
      [
        "weekly",
        "hold",
        "Calo tuần này giữ như cũ. Mở tab Tuần để xem vì sao và trả lời một câu hỏi.",
        "/tuan-nay",
      ],
      ["training", "none", "Hôm nay là ngày tập. Buổi tập đã sẵn sàng.", "/"],
      [
        "training",
        "once",
        "Hôm nay là ngày tập. Quay lại nhịp thôi, buổi ngắn 25 phút cũng được tính.",
        "/",
      ],
      [
        "training",
        "twice_plus",
        "Quay lại thôi, không cần bù. Buổi ngắn 25 phút hôm nay cũng được tính.",
        "/",
      ],
    ];
    for (const [kind, variant, body, path] of table) {
      const payload = reminderPayload(kind, variant, ORIGIN, "2026-11-03");
      expect(JSON.parse(payload)).toEqual({
        web_push: 8030,
        notification: {
          title: "Forge",
          body,
          navigate: ORIGIN + path,
          lang: "vi",
          tag: `${kind}-2026-11-03`,
        },
      });
      expect(payload).not.toContain("mutable");
      expect(Buffer.byteLength(payload)).toBeLessThan(1024);
    }
    // The morning weigh-in reminder opens Nhập cân nặng on Hôm nay, not just Hôm nay.
    const weighIn = JSON.parse(reminderPayload("weigh_in", "plain", ORIGIN, "2026-11-03"));
    expect(weighIn.notification.navigate).toMatch(/\/\?ghi=can-nang$/);
    expect(JSON.parse(testPayload(ORIGIN))).toEqual({
      web_push: 8030,
      notification: {
        title: "Forge",
        body: "Thông báo thử của Forge đã tới.",
        navigate: `${ORIGIN}/cai-dat`,
        lang: "vi",
        tag: "test",
      },
    });
  });
});
