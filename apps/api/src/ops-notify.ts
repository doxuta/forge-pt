// Sends one line to the owner's phone, then exits. The host's watcher (scripts/watch.sh) runs it
// inside the api container, where the VAPID keys and the database already are:
//   docker compose exec -T api node apps/api/src/ops-notify.ts "Forge vừa chạy lại."
// Exit 0 when at least one device took it.
import { closeDb, createDb } from "@forge/db";
import { parseEnv } from "./env.ts";
import { notifyOwners } from "./push/ops.ts";
import { createPushSender } from "./push/send.ts";

const body = process.argv[2]?.trim();
const env = parseEnv(process.env);
if (!body || !env.VAPID) {
  console.error(body ? "ops-notify: VAPID keys are not set" : "ops-notify: no text given");
  process.exit(2);
}
const db = createDb(env.DATABASE_URL);
try {
  const push = createPushSender({ ...env.VAPID, subject: env.ORIGIN });
  const sent = await notifyOwners(db, push, env.ORIGIN, body);
  console.log(`ops-notify: ${sent} device(s)`);
  if (sent === 0) process.exitCode = 1;
} catch (err) {
  console.error("ops-notify: failed", err);
  process.exitCode = 1;
} finally {
  await closeDb(db);
}
