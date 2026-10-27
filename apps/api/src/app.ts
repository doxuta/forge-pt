import type { Db } from "@forge/db";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AiGateway } from "./ai/gateway.ts";
import type { Env } from "./env.ts";
import { healthRoutes } from "./routes/health.ts";
import { inviteRoutes } from "./routes/invites.ts";

export type AppDeps = { db: Db; env: Env; ai: AiGateway; now: () => Date };

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.route("/api", healthRoutes(deps));
  app.route("/api", inviteRoutes(deps));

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
