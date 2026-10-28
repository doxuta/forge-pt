import { closeDb, createDb } from "@forge/db";
import { serve } from "@hono/node-server";
import { createAiGateway } from "./ai/gateway.ts";
import { createApp } from "./app.ts";
import { parseEnv } from "./env.ts";
import { createPushSender } from "./push/send.ts";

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
  push: env.VAPID ? createPushSender({ ...env.VAPID, subject: env.ORIGIN }) : undefined,
});

let stopping = false;

// 0.0.0.0: Tailscale serve reaches the container over the compose network (http://api:3000).
const server = serve(
  {
    fetch: async (req, bindings) => {
      const res = await app.fetch(req, bindings);
      // server.close() leaves busy keep-alive sockets open (Tailscale serve reuses them), so
      // once stopping, each answer closes its socket and the shutdown can finish. HTTP/1 only:
      // this server never speaks HTTP/2, where a connection header is not allowed.
      if (stopping) bindings.outgoing.setHeader("connection", "close");
      return res;
    },
    port: env.PORT,
    hostname: "0.0.0.0",
  },
  ({ port }) => {
    console.log(`forge api listening on :${port}`);
  },
);

// docker stop / deploy / Ctrl-C: stop accepting, let requests in flight finish, close the DB
// pool, exit 0. Without this, SIGTERM killed the process mid-request (exit 143). The 8 s
// fallback stays inside Docker's 10 s grace period; repeated signals wait for it instead of
// killing requests in flight.
function shutdown(signal: NodeJS.Signals) {
  if (stopping) return;
  stopping = true;
  console.log(`forge api: ${signal}, shutting down`);
  setTimeout(() => process.exit(1), 8000).unref();
  // A response whose head went out before the signal still says keep-alive: close its socket as
  // soon as it goes idle instead of waiting out the 5 s keep-alive timeout.
  setInterval(() => {
    if ("closeIdleConnections" in server) server.closeIdleConnections();
  }, 250).unref();
  server.close(() => {
    closeDb(db)
      .catch((err: unknown) => {
        console.error("forge api: closing the database failed", err);
        process.exitCode = 1;
      })
      .finally(() => process.exit());
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
