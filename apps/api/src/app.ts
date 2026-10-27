import type { Db } from "@forge/db";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AiGateway } from "./ai/gateway.ts";
import type { WebAuthnVerifier } from "./auth/webauthn.ts";
import type { Env } from "./env.ts";
import { authRoutes } from "./routes/auth.ts";
import { healthRoutes } from "./routes/health.ts";
import { inviteRoutes } from "./routes/invites.ts";
import { serveWeb } from "./static.ts";

export type AppDeps = {
  db: Db;
  env: Env;
  ai: AiGateway;
  now: () => Date;
  /** Defaults to the real @simplewebauthn/server verifier; tests inject a fake. */
  webauthn?: WebAuthnVerifier;
};

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.route("/api", healthRoutes(deps));
  app.route("/api", inviteRoutes(deps));
  app.route("/api", authRoutes(deps));
  if (deps.env.WEB_DIST) serveWeb(app, deps.env.WEB_DIST);

  app.notFound((c) => c.json({ error: "not_found", message: "Không tìm thấy" }, 404));
  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json({ error: "http_error", message: err.message }, err.status);
    }
    console.error(err);
    return c.json({ error: "internal", message: "Lỗi máy chủ" }, 500);
  });

  return app;
}
