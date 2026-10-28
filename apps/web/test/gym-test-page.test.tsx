import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { renderAt } from "./utils.tsx";

// /thu-nghiem sits behind the login guard; a cached user renders it without waiting for /api/me.
const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const diag = (name: string) => screen.getByTestId(name).textContent;
const timerText = () => screen.getByRole("timer").textContent;

// The fake context records every oscillator so tests can count beeps.
let ctxState = "running";
const oscillators: { start: ReturnType<typeof vi.fn> }[] = [];
const resume = vi.fn(async () => {});
const statechange: (() => void)[] = [];

class FakeAudioContext {
  currentTime = 0;
  destination = {};
  get state() {
    return ctxState;
  }
  resume = resume;
  close = async () => {};
  addEventListener = (_type: string, cb: () => void) => void statechange.push(cb);
  createGain = () => ({
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
  });
  createOscillator = () => {
    const osc = {
      frequency: { value: 0 },
      start: vi.fn(),
      stop: vi.fn(),
      connect: vi.fn((gain: unknown) => gain),
    };
    oscillators.push(osc);
    return osc;
  };
}

function fakeWakeLock() {
  const listeners: (() => void)[] = [];
  const sentinels: { release: () => Promise<void> }[] = [];
  const request = vi.fn(async () => {
    const sentinel = {
      addEventListener: (_t: string, cb: () => void) => void listeners.push(cb),
      release: vi.fn(async () => {}),
    };
    sentinels.push(sentinel);
    return sentinel;
  });
  return { request, listeners, sentinels };
}

beforeEach(() => {
  ctxState = "running";
  oscillators.length = 0;
  statechange.length = 0;
  resume.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function startWithFakeTimers() {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  const wake = fakeWakeLock();
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request: wake.request } });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  await screen.findByText("đang giữ sáng");
  return wake;
}

it("reports unsupported APIs instead of failing", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  expect(
    await screen.findByRole("heading", { name: "Thử nghiệm đồng hồ nghỉ" }),
  ).toBeInTheDocument();
  expect(diag("audioSession.type")).toBe("không hỗ trợ");
  expect(screen.getByLabelText(/audioSession = playback/)).toBeDisabled();
  expect(timerText()).toBe("90 giây");
});

it("unlocks audio and the wake lock inside the Bắt đầu tap and shows their state", async () => {
  const wake = fakeWakeLock();
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request: wake.request } });

  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));

  expect(await screen.findByRole("button", { name: "Xong hiệp" })).toBeInTheDocument();
  expect(resume).toHaveBeenCalledOnce();
  expect(wake.request).toHaveBeenCalledWith("screen");
  expect(await screen.findByText("đang giữ sáng")).toBeInTheDocument();
  expect(diag("AudioContext")).toBe("running");
});

it("still asks for the wake lock when AudioContext is missing", async () => {
  const wake = fakeWakeLock();
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request: wake.request } });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  expect(await screen.findByText("đang giữ sáng")).toBeInTheDocument();
  expect(diag("AudioContext")).toBe("không hỗ trợ");
});

it("shows a refused wake lock", async () => {
  vi.stubGlobal("navigator", {
    onLine: true,
    wakeLock: {
      request: async () => {
        throw new DOMException("no", "NotAllowedError");
      },
    },
  });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  expect(await screen.findByText("bị từ chối: NotAllowedError")).toBeInTheDocument();
});

it("beeps exactly once when the rest reaches 0", async () => {
  await startWithFakeTimers();
  await act(async () => {
    vi.advanceTimersByTime(89_000);
  });
  expect(timerText()).toBe("1 giây");
  expect(oscillators).toHaveLength(0);

  await act(async () => {
    vi.advanceTimersByTime(1_000);
  });
  expect(screen.getByText("Hết giờ nghỉ")).toBeInTheDocument();
  expect(oscillators).toHaveLength(1);
  expect(oscillators[0]?.start).toHaveBeenCalledOnce();
  expect(diag("Bíp gần nhất")).toContain("đã phát");

  await act(async () => {
    vi.advanceTimersByTime(30_000);
  });
  expect(oscillators).toHaveLength(1);
});

it("reports KHÔNG phát when the context cannot be resumed at 0", async () => {
  await startWithFakeTimers();
  ctxState = "suspended";
  await act(async () => {
    vi.advanceTimersByTime(90_000);
  });
  expect(oscillators).toHaveLength(0);
  expect(diag("Bíp gần nhất")).toContain("KHÔNG phát");
  expect(diag("Bíp gần nhất")).toContain("suspended");
  // one resume() in the tap, one more tried outside a tap at 0
  expect(resume).toHaveBeenCalledTimes(2);
});

it("beeps after a resume outside a tap succeeds", async () => {
  await startWithFakeTimers();
  ctxState = "suspended";
  resume.mockImplementationOnce(async () => {
    ctxState = "running";
  });
  await act(async () => {
    vi.advanceTimersByTime(90_000);
  });
  expect(oscillators).toHaveLength(1);
  expect(diag("Bíp gần nhất")).toContain("resume ngoài chạm: OK");
});

it("re-arms audio on any touch without restarting the timer", async () => {
  await startWithFakeTimers();
  await act(async () => {
    vi.advanceTimersByTime(30_000);
  });
  ctxState = "interrupted";
  resume.mockClear();
  fireEvent.pointerUp(document.body);
  expect(resume).toHaveBeenCalledOnce();
  expect(timerText()).toBe("60 giây");
  expect(screen.getByRole("button", { name: "Xong hiệp" })).toBeInTheDocument();
});

it("also re-arms audio on touchend, and ignores pointerdown", async () => {
  await startWithFakeTimers();
  ctxState = "interrupted";
  resume.mockClear();
  fireEvent.pointerDown(document.body);
  expect(resume).not.toHaveBeenCalled();
  fireEvent.touchEnd(document.body);
  expect(resume).toHaveBeenCalledOnce();
});

it("keeps the running context quiet on touch", async () => {
  await startWithFakeTimers();
  resume.mockClear();
  fireEvent.pointerUp(document.body);
  expect(resume).not.toHaveBeenCalled();
});

it("applies the short-rest box to the next rest, not the one that just ran", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request: fakeWakeLock().request } });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  fireEvent.click(await screen.findByLabelText(/Nghỉ ngắn 10 giây/));
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  expect(timerText()).toBe("10 giây");

  fireEvent.click(screen.getByLabelText(/Nghỉ ngắn 10 giây/)); // untick while resting
  expect(timerText()).toBe("10 giây");
  fireEvent.click(screen.getByRole("button", { name: "Xong hiệp" }));
  expect(timerText()).toBe("90 giây");
});

it("asks for the wake lock again when shown after the system released it", async () => {
  const wake = await startWithFakeTimers();
  expect(wake.request).toHaveBeenCalledTimes(1);

  act(() => {
    for (const cb of wake.listeners) cb(); // system releases the lock when the page is hidden
  });
  expect(screen.getByText(/đã nhả/)).toBeInTheDocument();

  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(wake.request).toHaveBeenCalledTimes(2);
  expect(await screen.findByText("đang giữ sáng")).toBeInTheDocument();
});

it("keeps a finished 10 s rest finished when the short-rest box is unticked", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request: fakeWakeLock().request } });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  fireEvent.click(await screen.findByLabelText(/Nghỉ ngắn 10 giây/));
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  await act(async () => {
    vi.advanceTimersByTime(10_000);
  });
  expect(screen.getByText("Hết giờ nghỉ")).toBeInTheDocument();

  fireEvent.click(screen.getByLabelText(/Nghỉ ngắn 10 giây/));
  expect(screen.getByText("Hết giờ nghỉ")).toBeInTheDocument();
  expect(timerText()).toBe("0 giây");
  expect(oscillators).toHaveLength(1);
});
