import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { FakeAudioContext, fakeAudio, fakeWakeLock, renderAt, resetFakeAudio } from "./utils.tsx";

// /thu-nghiem sits behind the login guard; a cached user renders it without waiting for /api/me.
const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const diag = (name: string) => screen.getByTestId(name).textContent;
const timerText = () => screen.getByRole("timer").textContent;

// The fake context (test/utils.tsx) records every oscillator so tests can count beeps.
const { oscillators, resume } = fakeAudio;

beforeEach(() => {
  resetFakeAudio();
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
  renderAt("/thu-nghiem?chan-doan=1");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  await screen.findByText("đang giữ sáng");
  return wake;
}

it("shows the owner a draining ring and no diagnostics without ?chan-doan=1", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  expect(await screen.findByRole("heading", { name: "Đồng hồ nghỉ" })).toBeInTheDocument();
  expect(timerText()).toBe("Nghỉ 1:30");
  // The button lines up with the card above it (the page margin, not Konsta's 16 px block).
  const card = screen.getByText("Chưa bắt đầu").closest("section");
  expect(card).toHaveClass("mx-[var(--margin)]");
  expect(screen.getByRole("button", { name: "Bắt đầu" }).parentElement).toHaveClass(
    "mx-[var(--margin)]",
  );
  expect(screen.queryByText(/Chẩn đoán/)).toBeNull();
  expect(screen.queryByTestId("AudioContext")).toBeNull();
  expect(document.body.textContent).not.toMatch(/AudioContext|audioSession/);
});

it("reports unsupported APIs instead of failing", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem?chan-doan=1");
  expect(await screen.findByRole("heading", { name: "Đồng hồ nghỉ" })).toBeInTheDocument();
  expect(diag("audioSession.type")).toBe("không hỗ trợ");
  expect(screen.getByLabelText(/audioSession = playback/)).toBeDisabled();
  expect(timerText()).toBe("Nghỉ 1:30");
});

it("unlocks audio and the wake lock inside the Bắt đầu tap and shows their state", async () => {
  const wake = fakeWakeLock();
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request: wake.request } });

  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem?chan-doan=1");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));

  expect(await screen.findByRole("button", { name: "Xong hiệp" })).toBeInTheDocument();
  expect(resume).toHaveBeenCalledOnce();
  expect(wake.request).toHaveBeenCalledWith("screen");
  expect(await screen.findByText("đang giữ sáng")).toBeInTheDocument();
  expect(diag("AudioContext")).toBe("đang chạy (running)");
});

it("still asks for the wake lock when AudioContext is missing", async () => {
  const wake = fakeWakeLock();
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request: wake.request } });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem?chan-doan=1");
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
  renderAt("/thu-nghiem?chan-doan=1");
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  expect(await screen.findByText("bị từ chối: NotAllowedError")).toBeInTheDocument();
});

it("beeps exactly once when the rest reaches 0", async () => {
  await startWithFakeTimers();
  await act(async () => {
    vi.advanceTimersByTime(89_000);
  });
  expect(timerText()).toBe("Nghỉ 0:01");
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
  fakeAudio.state = "suspended";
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
  fakeAudio.state = "suspended";
  resume.mockImplementationOnce(async () => {
    fakeAudio.state = "running";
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
  fakeAudio.state = "interrupted";
  resume.mockClear();
  fireEvent.pointerUp(document.body);
  expect(resume).toHaveBeenCalledOnce();
  expect(timerText()).toBe("Nghỉ 1:00");
  expect(screen.getByRole("button", { name: "Xong hiệp" })).toBeInTheDocument();
});

it("also re-arms audio on touchend, and ignores pointerdown", async () => {
  await startWithFakeTimers();
  fakeAudio.state = "interrupted";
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
  renderAt("/thu-nghiem?chan-doan=1");
  fireEvent.click(await screen.findByLabelText(/Nghỉ ngắn 10 giây/));
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  expect(timerText()).toBe("Nghỉ 0:10");

  fireEvent.click(screen.getByLabelText(/Nghỉ ngắn 10 giây/)); // untick while resting
  expect(timerText()).toBe("Nghỉ 0:10");
  fireEvent.click(screen.getByRole("button", { name: "Xong hiệp" }));
  expect(timerText()).toBe("Nghỉ 1:30");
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
  renderAt("/thu-nghiem?chan-doan=1");
  fireEvent.click(await screen.findByLabelText(/Nghỉ ngắn 10 giây/));
  fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu" }));
  await act(async () => {
    vi.advanceTimersByTime(10_000);
  });
  expect(screen.getByText("Hết giờ nghỉ")).toBeInTheDocument();

  fireEvent.click(screen.getByLabelText(/Nghỉ ngắn 10 giây/));
  expect(screen.getByText("Hết giờ nghỉ")).toBeInTheDocument();
  expect(timerText()).toBe("Nghỉ 0:00");
  expect(oscillators).toHaveLength(1);
});

it("keeps the diagnostics folded away and in Vietnamese", async () => {
  vi.stubGlobal("navigator", { onLine: true, audioSession: { type: "auto" } });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem?chan-doan=1");
  await screen.findByRole("heading", { name: "Đồng hồ nghỉ" });
  expect(screen.queryByText("Thử nghiệm đồng hồ nghỉ")).toBeNull();
  const details = screen.getByTestId("Mạng").closest("details");
  expect(details).not.toBeNull();
  expect(details?.open).toBe(false);
  expect(details?.querySelector("summary")?.textContent).toBe(
    "Chẩn đoán (cho bài thử ở phòng gym)",
  );
  expect(details).toContainElement(screen.getByLabelText(/audioSession = playback/));
  expect(diag("Mạng")).toBe("đang có mạng");
  expect(diag("Trang")).toMatch(/^đang (hiện|ẩn), 0 lần đổi hiển thị$/);
  expect(diag("audioSession.type")).toBe("tự động (auto)");
  fireEvent.click(screen.getByLabelText(/audioSession = playback/));
  expect(diag("audioSession.type")).toBe("phát nhạc (playback)");
});

it("draws the rest ring in the tint with the time in the text colour, not in the training blue", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  renderAt("/thu-nghiem");
  const timer = await screen.findByRole("timer");
  expect(timer.className).toContain("text-text");
  expect(timer.className).not.toContain("training");
  const strokes = [...(timer.parentElement?.querySelectorAll("circle") ?? [])].map(
    (c) => c.getAttribute("class") ?? "",
  );
  expect(strokes.length).toBeGreaterThan(0);
  for (const cls of strokes) {
    expect(cls).toContain("stroke-tint");
    expect(cls).not.toContain("training");
  }
});

it("words the rest timer and its diagnostics in English when English is on", async () => {
  setLangForTest("en");
  try {
    const wake = fakeWakeLock();
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal("navigator", {
      onLine: true,
      wakeLock: { request: wake.request },
      audioSession: { type: "auto" },
    });
    localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
    renderAt("/thu-nghiem?chan-doan=1");
    expect(await screen.findByRole("heading", { name: "Rest timer" })).toBeInTheDocument();
    expect(screen.getByText("Not started")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(await screen.findByRole("button", { name: "Log set" })).toBeInTheDocument();
    expect(await screen.findByText("keeping the screen on")).toBeInTheDocument();
    expect(diag("AudioContext")).toBe("running (running)");
    expect(diag("audioSession.type")).toBe("automatic (auto)");
    expect(diag("Mạng")).toBe("online");
    expect(diag("Trang")).toMatch(/^(visible|hidden), 0 visibility changes$/);
    expect(screen.getByText("Diagnostics (for the gym test)")).toBeInTheDocument();
    // RestRing's "Nghỉ" belongs to the workout screens, so the ring is left out of this check.
    const page = document.querySelector(".k-page")?.cloneNode(true) as HTMLElement;
    page.querySelector('[role="timer"]')?.remove();
    const labels = [...page.querySelectorAll("[aria-label]")].map((el) =>
      el.getAttribute("aria-label"),
    );
    expect(`${page.textContent} ${labels.join(" ")}`).not.toMatch(
      /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i,
    );
  } finally {
    setLangForTest("vi");
  }
});
