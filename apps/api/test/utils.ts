import { createTestDb, type Db, users } from "@forge/db";
import type { Hono } from "hono";
import { type AppDeps, createApp } from "../src/app.ts";
import { createSession } from "../src/auth/sessions.ts";
import { parseEnv } from "../src/env.ts";

export const testEnv = parseEnv({
  NODE_ENV: "test",
  DATABASE_URL: "postgres://x",
  ORIGIN: "http://localhost:5173",
  RP_ID: "localhost",
  AI_MODEL_DEFAULT: "m",
});

export type Clock = { now: Date };

/** App on a fresh PGlite with a settable clock. `deps` is the exact object given to createApp. */
export async function setupApp(at = new Date("2026-10-28T00:00:00Z"), env = testEnv) {
  const db = await createTestDb();
  const clock: Clock = { now: at };
  const deps: AppDeps = {
    db,
    env,
    ai: { ping: async () => "up" as const, chat: async () => "" },
    now: () => clock.now,
  };
  return { db, app: createApp(deps), clock, deps };
}

/** Creates a user with a live session; the helpers send its cookie and a JSON body. */
export async function authed(app: Hono, db: Db, clock: Clock, displayName = "Tài") {
  const [user] = await db.insert(users).values({ displayName, role: "member" }).returning();
  const { token } = await createSession(db, user!.id, clock.now, testEnv.SESSION_TTL_DAYS);
  const cookie = `forge_session=${token}`;
  const send = (method: string) => (path: string, body: unknown) =>
    app.request(path, {
      method,
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return {
    userId: user!.id,
    cookie,
    get: (path: string) =>
      app.request(path, { headers: { cookie, "content-type": "application/json" } }),
    post: send("POST"),
    put: send("PUT"),
    del: send("DELETE"),
  };
}
