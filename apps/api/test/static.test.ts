import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestDb } from "@forge/db";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { parseEnv } from "../src/env.ts";

const fakeAi = { ping: async () => "up" as const, chat: async () => "" };
const now = () => new Date("2026-10-28T00:00:00Z");

let fixtureDir: string;

beforeAll(() => {
  fixtureDir = mkdtempSync(join(tmpdir(), "forge-web-"));
  writeFileSync(join(fixtureDir, "index.html"), "<!doctype html><title>Forge</title>");
  mkdirSync(join(fixtureDir, "assets"));
  writeFileSync(join(fixtureDir, "assets", "app.js"), "console.log('forge')");
  writeFileSync(join(fixtureDir, "sw.js"), "self.skipWaiting()");
  writeFileSync(join(fixtureDir, "push-sw.js"), "self.addEventListener('push', () => {})");
});

async function appWithWeb() {
  const env = parseEnv({
    NODE_ENV: "test",
    DATABASE_URL: "postgres://x",
    ORIGIN: "http://localhost:5173",
    RP_ID: "localhost",
    AI_MODEL_DEFAULT: "m",
    WEB_DIST: fixtureDir,
  });
  return createApp({ db: await createTestDb(), env, ai: fakeAi, now });
}

describe("serving the web build", () => {
  it("serves index.html for client routes and JSON 404 for unknown API paths", async () => {
    const app = await appWithWeb();
    expect(await (await app.request("/tap/123")).text()).toContain("<title>Forge</title>");
    const api = await app.request("/api/khong-co");
    expect(api.status).toBe(404);
    expect(await api.json()).toEqual({ error: "not_found", message: expect.any(String) });
  });

  it("serves the root and real assets with their own content type", async () => {
    const app = await appWithWeb();
    const root = await app.request("/");
    expect(await root.text()).toContain("<title>Forge</title>");
    expect(root.headers.get("cache-control")).toBe("no-cache");
    const js = await app.request("/assets/app.js");
    expect(js.status).toBe(200);
    expect(js.headers.get("content-type")).toContain("javascript");
    expect((await app.request("/assets/missing.js")).status).toBe(404);
  });

  it("keeps API routes working and never answers /api with the shell", async () => {
    const app = await appWithWeb();
    const health = await app.request("/api/health");
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ ok: true, db: "up" });
    const bare = await app.request("/api");
    expect(bare.status).toBe(404);
    expect(bare.headers.get("content-type")).toContain("application/json");
  });

  it("serves the service worker files without caching", async () => {
    const app = await appWithWeb();
    for (const path of ["/sw.js", "/push-sw.js"]) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-cache");
    }
    expect((await app.request("/assets/app.js")).headers.get("cache-control")).toBeNull();
  });
});
