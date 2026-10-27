import { createDb } from "@forge/db";
import { serve } from "@hono/node-server";
import { createAiGateway } from "./ai/gateway.ts";
import { createApp } from "./app.ts";
import { parseEnv } from "./env.ts";

const env = parseEnv(process.env);
const app = createApp({
  db: createDb(env.DATABASE_URL),
  env,
  ai: createAiGateway({
    baseUrl: env.AI_BASE_URL,
    apiKey: env.AI_API_KEY,
    models: env.AI_MODELS,
  }),
  now: () => new Date(),
});

// 0.0.0.0: Tailscale serve reaches the container over the compose network (http://api:3000).
serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, ({ port }) => {
  console.log(`forge api listening on :${port}`);
});
