import { parseArgs } from "node:util";
import { createDb } from "@forge/db";
import { createInvite } from "../src/auth/invites.ts";
import { parseEnv } from "../src/env.ts";

// pnpm forwards the `--` separator; parseArgs would treat it as "end of options".
const argv = process.argv.slice(2).filter((a) => a !== "--");
const { values } = parseArgs({
  args: argv,
  options: { role: { type: "string" }, note: { type: "string" } },
});

if (values.role !== "owner" && values.role !== "member") {
  console.error('Usage: invite:create -- --role <owner|member> [--note "..."]');
  process.exit(1);
}

const env = parseEnv(process.env);
const { code } = await createInvite(createDb(env.DATABASE_URL), {
  role: values.role,
  note: values.note,
  now: new Date(),
});
console.log(`${env.ORIGIN}/moi/${code}`);
// The postgres-js pool keeps the event loop alive.
process.exit(0);
