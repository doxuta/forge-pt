import { expect, it, vi } from "vitest";
import { requestWakeLock, type WakeState } from "../src/lib/wakeLock.ts";
import { fakeWakeLock } from "./utils.tsx";

it("sends one request and adds one listener while a lock is held or pending", async () => {
  const wake = fakeWakeLock();
  vi.stubGlobal("navigator", { wakeLock: { request: wake.request } });
  const add = vi.spyOn(document, "addEventListener");
  const states: WakeState[] = [];
  const first = requestWakeLock((s) => states.push(s)); // pending
  const second = await requestWakeLock(); // joins the pending request
  await first;
  await requestWakeLock(); // already held
  expect(wake.request).toHaveBeenCalledOnce();
  expect(add.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);
  expect(states).toEqual(["held"]);

  const remove = vi.spyOn(document, "removeEventListener");
  second();
  expect(wake.sentinels[0]?.release).toHaveBeenCalledOnce();
  expect(remove.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);
});

it("drops a lock that arrives after its release was called", async () => {
  const wake = fakeWakeLock();
  let resolve: (s: unknown) => void = () => {};
  wake.request.mockImplementationOnce(() => new Promise((r) => (resolve = r)) as never);
  vi.stubGlobal("navigator", { wakeLock: { request: wake.request } });
  const states: WakeState[] = [];
  const first = requestWakeLock((s) => states.push(s));
  (await requestWakeLock())(); // release while the request is still pending
  const late = { addEventListener: vi.fn(), release: vi.fn(async () => {}) };
  resolve(late);
  await first;
  expect(late.release).toHaveBeenCalledOnce();
  expect(states).toEqual([]);
});

it("reports a refused or missing wake lock without throwing", async () => {
  vi.stubGlobal("navigator", {
    wakeLock: {
      request: vi.fn(async () => Promise.reject(new DOMException("x", "NotAllowedError"))),
    },
  });
  const states: WakeState[] = [];
  (await requestWakeLock((s) => states.push(s)))();
  vi.stubGlobal("navigator", {});
  await requestWakeLock((s) => states.push(s));
  expect(states).toEqual(["refused:NotAllowedError", "unsupported"]);
});
