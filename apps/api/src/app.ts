import type { Db } from "@forge/db";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import type { AiGateway } from "./ai/gateway.ts";
import type { WebAuthnVerifier } from "./auth/webauthn.ts";
import type { Env } from "./env.ts";
import { sqlState } from "./http/sql-state.ts";
import type { PushSender } from "./push/send.ts";
import { analysisRoutes } from "./routes/analysis.ts";
import { assistantRoutes } from "./routes/assistant.ts";
import { authRoutes } from "./routes/auth.ts";
import { bodyRoutes } from "./routes/body.ts";
import { checkinRoutes } from "./routes/checkin.ts";
import { declaredLoadRoutes } from "./routes/declared-loads.ts";
import { equipmentRoutes } from "./routes/equipment.ts";
import { foodRoutes } from "./routes/food.ts";
import { foodPhotoRoutes } from "./routes/food-photo.ts";
import { habitRoutes } from "./routes/habits.ts";
import { healthRoutes } from "./routes/health.ts";
import { inbodyRoutes } from "./routes/inbody.ts";
import { ingestRoutes } from "./routes/ingest.ts";
import { inviteRoutes } from "./routes/invites.ts";
import { nutritionRoutes } from "./routes/nutrition.ts";
import { profileRoutes } from "./routes/profile.ts";
import { programRoutes } from "./routes/program.ts";
import { progressRoutes } from "./routes/progress.ts";
import { pushRoutes } from "./routes/push.ts";
import { restPushRoutes } from "./routes/rest-push.ts";
import { screeningRoutes } from "./routes/screening.ts";
import { sessionRoutes } from "./routes/sessions.ts";
import { syncRoutes } from "./routes/sync.ts";
import { weekRoutes } from "./routes/week.ts";
import { yearRoutes } from "./routes/year.ts";
import { serveWeb } from "./static.ts";

export type AppDeps = {
  db: Db;
  env: Env;
  ai: AiGateway;
  now: () => Date;
  /** Defaults to the real @simplewebauthn/server verifier; tests inject a fake. */
  webauthn?: WebAuthnVerifier;
  /** Set when VAPID keys are configured; push routes answer 404 `push_off` without it. */
  push?: PushSender;
};

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  // Before the 64 KB cap, which never runs for a route that has answered: the InBody photo and the
  // meal photo are the large bodies, and their routes cap themselves.
  app.route("/api", inbodyRoutes(deps));
  app.route("/api", foodPhotoRoutes(deps));
  // Public via Funnel: cap buffering before any handler calls c.req.json(). WebAuthn payloads are
  // a few KB.
  // ponytail: no rate limiter. Behind Tailscale serve every peer is the tailscale container, so
  // if abuse shows up add a per-IP limiter keyed on X-Forwarded-For.
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: 64 * 1024,
      onError: (c) => c.json({ error: "payload_too_large" }, 413),
    }),
  );

  app.route("/api", healthRoutes(deps));
  app.route("/api", inviteRoutes(deps));
  app.route("/api", authRoutes(deps));
  app.route("/api", profileRoutes(deps));
  app.route("/api", screeningRoutes(deps));
  app.route("/api", equipmentRoutes(deps));
  app.route("/api", declaredLoadRoutes(deps));
  app.route("/api", programRoutes(deps));
  app.route("/api", sessionRoutes(deps));
  app.route("/api", syncRoutes(deps));
  app.route("/api", progressRoutes(deps));
  app.route("/api", yearRoutes(deps));
  app.route("/api", nutritionRoutes(deps));
  app.route("/api", bodyRoutes(deps));
  app.route("/api", analysisRoutes(deps));
  app.route("/api", foodRoutes(deps));
  app.route("/api", weekRoutes(deps));
  app.route("/api", habitRoutes(deps));
  app.route("/api", checkinRoutes(deps));
  app.route("/api", pushRoutes(deps));
  app.route("/api", restPushRoutes(deps));
  app.route("/api", ingestRoutes(deps));
  app.route("/api", assistantRoutes(deps));
  if (deps.env.WEB_DIST) serveWeb(app, deps.env.WEB_DIST);

  app.notFound((c) => c.json({ error: "not_found", message: "Không tìm thấy" }, 404));
  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json({ error: "http_error", message: err.message }, err.status);
    }
    console.error(err);
    // A value Postgres cannot hold (a NUL in a text, year 0) fails every retry, so it is bad input
    // wherever it got past a schema. Class 23 stays a 500: a unique violation can be a race.
    if (sqlState(err)?.startsWith("22"))
      return c.json({ error: "invalid", message: "Thông tin chưa hợp lệ" }, 422);
    return c.json({ error: "internal", message: "Lỗi máy chủ" }, 500);
  });

  return app;
}
