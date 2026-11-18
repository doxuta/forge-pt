import { sleepLogs } from "@forge/db";
import type { TodayTargets } from "@forge/engine";
import { afterEach, expect, it, vi } from "vitest";
import type { ChatMessage } from "../src/ai/gateway.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

async function setup() {
  // Monday 2026-11-02 08:00 in Vietnam: the profile is made; then Thursday the 5th.
  const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
  const u = await authed(env.app, env.db, env.clock);
  await u.put("/api/profile", USER_A);
  await u.get("/api/targets/today");
  env.clock.now = new Date("2026-11-05T01:00:00Z");
  const today = async () => (await (await u.get("/api/targets/today")).json()) as TodayTargets;
  return { ...env, u, today };
}

it("asks for food by default, and stops once log-food is switched off", async () => {
  const { db, u, today } = await setup();
  // Tuesday and Wednesday: no dishes; Wednesday's night is logged, Tuesday's is not.
  await db.insert(sleepLogs).values({
    userId: u.userId,
    day: "2026-11-04",
    bedTime: "23:00",
    wakeTime: "07:00",
    minutes: 480,
  });
  const before = await today();
  expect(before.logFood).toBeUndefined();
  expect(before.unlogged?.filter((d) => d.food).map((d) => d.day)).toEqual(
    expect.arrayContaining(["2026-11-03", "2026-11-04"]),
  );

  const res = await u.put("/api/profile/log-food", { logFood: false });
  expect(res.status).toBe(200);
  expect(((await res.json()) as { profile: { logFood: boolean } }).profile.logFood).toBe(false);
  const after = await today();
  expect(after.logFood).toBe(false);
  // Only a night without its sleep is still missing; no day is missing food.
  expect(after.unlogged?.some((d) => d.food)).toBe(false);
  expect(after.unlogged?.map((d) => d.day)).not.toContain("2026-11-04");
  expect(after.unlogged?.map((d) => d.day)).toContain("2026-11-03");
  // The targets themselves are the same: the check-in's rules do not change.
  expect(after.targetKcal).toBe(before.targetKcal);
  expect(after.macros).toEqual(before.macros);

  await u.put("/api/profile/log-food", { logFood: true });
  expect((await today()).logFood).toBeUndefined();
});

it("keeps the switch through a whole-profile save, and refuses a non-boolean", async () => {
  const { u, today } = await setup();
  await u.put("/api/profile/log-food", { logFood: false });
  // Hồ sơ saved from a page that knows nothing of the switch.
  expect((await u.put("/api/profile", { ...USER_A, heightCm: 176 })).status).toBe(200);
  expect((await today()).logFood).toBe(false);
  expect((await u.put("/api/profile/log-food", { logFood: "no" })).status).toBe(422);
});

it("tells the chat not to ask for food in weigh-only mode", async () => {
  const { deps, u } = await setup();
  const seen: ChatMessage[][] = [];
  vi.spyOn(deps.ai, "chat").mockImplementation(async (_route, messages) => {
    seen.push(messages);
    return JSON.stringify({ reply: "Chào bạn.", actions: [] });
  });
  const ask = () =>
    u.post("/api/assistant", { messages: [{ role: "user", text: "hôm nay thế nào" }] });
  await ask();
  await u.put("/api/profile/log-food", { logFood: false });
  await ask();
  const data = (i: number) => String(seen[i]?.[0]?.content).split("Dữ liệu:")[1];
  expect(data(0)).not.toContain("Chỉ cần cân");
  expect(data(1)).toContain("Người dùng đang ở chế độ Chỉ cần cân");
  // The days-not-logged line no longer lists food ("Hôm nay chưa ghi món nào" is a plain fact).
  expect(data(0)).toMatch(/Ngày chưa ghi[^\n]*chưa ghi món/);
  expect(data(1)).not.toMatch(/Ngày chưa ghi[^\n]*chưa ghi món/);
});
