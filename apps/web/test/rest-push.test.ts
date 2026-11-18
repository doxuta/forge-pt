import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { armRestPush } from "../src/lib/restPush.ts";

const SESSION = "0b0f3a52-6f0e-4c63-9d0a-0d6d3c0e7a11";
let calls: string[];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-18T13:00:00Z"));
  calls = [];
  vi.stubGlobal("Notification", { permission: "granted" });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${path} ${init?.body ?? ""}`.trim());
      return new Response(null, { status: 204 });
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const endsAt = () => Date.now() + 90_000;
const ask = (at: number) => `PUT /api/push/rest {"endsAt":${at},"sessionId":"${SESSION}"}`;

it("asks at the rest's start and takes the ask back when the rest is skipped", async () => {
  const at = endsAt();
  const takeBack = armRestPush(SESSION, at);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(calls).toEqual([ask(at)]);
  takeBack();
  takeBack();
  await vi.advanceTimersByTimeAsync(0);
  expect(calls).toEqual([ask(at), "DELETE /api/push/rest"]);
});

it("a watched screen takes the ask back three seconds before the end", async () => {
  const at = endsAt();
  armRestPush(SESSION, at);
  await vi.advanceTimersByTimeAsync(86_000);
  expect(calls).toEqual([ask(at)]);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(calls).toEqual([ask(at), "DELETE /api/push/rest"]);
});

it("a hidden page leaves the ask standing", async () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const at = endsAt();
  armRestPush(SESSION, at);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(calls).toEqual([ask(at)]);
});

it("does nothing without notifications or with the rest all but over", async () => {
  armRestPush(SESSION, Date.now() + 3_000)();
  vi.stubGlobal("Notification", { permission: "default" });
  armRestPush(SESSION, endsAt())();
  await vi.advanceTimersByTimeAsync(0);
  expect(calls).toEqual([]);
});
