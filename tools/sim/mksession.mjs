// Mints sign-in sessions for existing users on the SIM database only (never production).
// Usage: node tools/sim/mksession.mjs <out.json> <name>=<userId> ...   (tokens go to the file, never to stdout)

import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../packages/db/package.json", import.meta.url));
const postgres = require("postgres");
const env = Object.fromEntries(
  readFileSync((process.env.FORGE_SIM ?? process.env.HOME + "/.cache/forge-e2e") + "/a.env", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
if (!/127\.0\.0\.1:54339\//.test(env.DATABASE_URL))
  throw new Error("refusing: not the sim database");
const sql = postgres(env.DATABASE_URL, { max: 1 });
const [, , out, ...pairs] = process.argv;
const res = {};
for (const p of pairs) {
  const [name, userId] = p.split("=");
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  await sql`insert into auth_sessions (user_id, token_hash, expires_at) values (${userId}, ${hash}, now() + interval '7 days')`;
  res[name] = { userId, token };
  console.log("session for", name, userId);
}
writeFileSync(out, JSON.stringify(res));
await sql.end();
