import type { ProgressView } from "@forge/engine";
import { expect, it, vi } from "vitest";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

// The analysis in brief rides on Tiến độ (addendum §11.3); its failure must never take Tiến độ down.
vi.mock("../src/training/body.ts", () => ({
  loadBodyInputs: () => Promise.reject(new Error("analysis broke")),
}));

it("keeps Tiến độ whole, without the analysis, when the analysis cannot be read", async () => {
  const env = await setupApp();
  const u = await authed(env.app, env.db, env.clock);
  expect((await u.put("/api/profile", USER_A)).status).toBe(200);
  const res = await u.get("/api/progress");
  expect(res.status).toBe(200);
  const view = (await res.json()) as ProgressView;
  expect(view.analysis).toBeNull();
  expect(view.weekCheck).toBeTruthy();
});
