import { createTestDb } from "@forge/db";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { parseEnv } from "../src/env.ts";

const env = parseEnv({
  NODE_ENV: "test",
  DATABASE_URL: "postgres://x",
  ORIGIN: "http://localhost:5173",
  RP_ID: "localhost",
  AI_MODEL_DEFAULT: "m",
});
const fakeAi = (state: "up" | "down") => ({ ping: async () => state, chat: async () => "" });
const now = () => new Date("2026-10-28T00:00:00Z");

describe("GET /api/health", () => {
  it("reports db up and ai down without failing", async () => {
    const app = createApp({ db: await createTestDb(), env, ai: fakeAi("down"), now });
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      db: "up",
      ai: "down",
      version: expect.any(String),
    });
  });

  it("reports db down (ok false) yet still answers 200 when the query fails", async () => {
    const db = await createTestDb();
    const broken = new Proxy(db, {
      get: (target, prop, recv) =>
        prop === "execute"
          ? () => Promise.reject(new Error("connection refused"))
          : Reflect.get(target, prop, recv),
    });
    const app = createApp({ db: broken, env, ai: fakeAi("up"), now });
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: false,
      db: "down",
      ai: "up",
      version: expect.any(String),
    });
  });

  it("returns a JSON { error, message } body for unknown routes", async () => {
    const app = createApp({ db: await createTestDb(), env, ai: fakeAi("up"), now });
    const res = await app.request("/api/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found", message: expect.any(String) });
  });

  it("treats a throwing ai ping as down", async () => {
    const throwing = { ping: () => Promise.reject(new Error("boom")), chat: async () => "" };
    const app = createApp({ db: await createTestDb(), env, ai: throwing, now });
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, db: "up", ai: "down" });
  });
});
