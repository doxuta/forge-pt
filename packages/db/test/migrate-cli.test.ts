import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const cli = fileURLToPath(new URL("../src/migrate-cli.ts", import.meta.url));

// The container chains `migrate-cli && exec api`: the CLI must always exit, non-zero on failure.
const run = (env: Record<string, string>) =>
  spawnSync(process.execPath, [cli], {
    env: { PATH: process.env.PATH ?? "", ...env },
    encoding: "utf8",
    timeout: 20_000,
  });

describe("migrate-cli", () => {
  it("exits non-zero without DATABASE_URL", () => {
    const res = run({});
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("DATABASE_URL");
  });

  it("exits non-zero (instead of hanging) when the database is unreachable", () => {
    const res = run({ DATABASE_URL: "postgres://x:y@127.0.0.1:1/x" });
    expect(res.signal).toBeNull(); // not killed by the timeout
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("migrate: failed");
  });
});
