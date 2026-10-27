import { createDb } from "@forge/db";
import { createInvite, parseInviteArgs } from "../src/auth/invites.ts";
import { parseEnv } from "../src/env.ts";

const args = parseInviteArgs(process.argv.slice(2));
if (!args) {
  console.error('Usage: invite:create -- --role <owner|member> [--note "..."]');
  process.exit(1);
}

const env = parseEnv(process.env);
const { code } = await createInvite(createDb(env.DATABASE_URL), { ...args, now: new Date() });
console.log(`${env.ORIGIN}/moi/${code}`);
// The postgres-js pool keeps the event loop alive.
process.exit(0);
