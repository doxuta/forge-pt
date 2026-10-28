import { closeDb, createDb } from "@forge/db";
import { serve } from "@hono/node-server";
import { createAiGateway } from "./ai/gateway.ts";
import { createApp } from "./app.ts";
import { parseEnv } from "./env.ts";

const env = parseEnv(process.env);
const db = createDb(env.DATABASE_URL);
const app = createApp({
  db,
  env,
  ai: createAiGateway({
    baseUrl: env.AI_BASE_URL,
    apiKey: env.AI_API_KEY,
    models: env.AI_MODELS,
  }),
  now: () => new Date(),
});

// 0.0.0.0: Tailscale serve reaches the container over the compose network (http://api:3000).
const server = serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, ({ port }) => {
  console.log(`forge api listening on :${port}`);
});

// docker stop / deploy / Ctrl-C: stop accepting, let requests in flight finish, close the DB
// pool, exit 0. Without this, SIGTERM killed the process mid-request (exit 143). The 8 s
// fallback stays inside Docker's 10 s grace period.
let stopping = false;
function shutdown(signal: NodeJS.Signals) {
  if (stopping) return;
  stopping = true;
  console.log(`forge api: ${signal}, shutting down`);
  setTimeout(() => process.exit(1), 8000).unref();
  server.close(() => {
    void closeDb(db).finally(() => process.exit(0));
  });
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
