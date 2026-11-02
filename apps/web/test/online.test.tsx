import type { TodayTargets } from "@forge/engine";
import { act, fireEvent, renderHook, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { isOnline, useOnline } from "../src/lib/online.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const TARGETS: TodayTargets = {
  day: "2026-11-02",
  sportKcal: 0,
  dayFlag: null,
  recentDayFlags: [],
  sleepMinutes: null,
  targetKcal: 2950,
  maintenanceKcal: 2700,
  status: "on_track",
  macros: {
    proteinG: 112,
    proteinGPerKg: 1.6,
    proteinPerMealG: 28,
    fatG: 89,
    carbG: 427,
    fiberG: 41,
    fiberMinG: 30,
  },
  weekChange: null,
  undoable: false,
  hasEstimate: false,
  warnings: [],
  weighIn: null,
  lastWeighIn: null,
  recentWeighIns: [],
  trendKg: null,
  rateKgPerWeek: null,
  intake: null,
  reasons: [],
};

const offlineEvent = () => act(() => void window.dispatchEvent(new Event("offline")));
const onlineEvent = () => act(() => void window.dispatchEvent(new Event("online")));

it("ignores navigator.onLine and follows the online and offline events", () => {
  // The installed iOS app reads false here while the network works.
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const { result } = renderHook(() => useOnline());
  expect(result.current).toBe(true);
  expect(isOnline()).toBe(true);

  offlineEvent();
  expect(result.current).toBe(false);
  expect(isOnline()).toBe(false);

  onlineEvent();
  expect(result.current).toBe(true);
  expect(isOnline()).toBe(true);
});

it("shows Hôm nay's cards and no offline pill while navigator.onLine wrongly reads false", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/stats": [
      200,
      { streakWeeks: 1, thisWeekDone: 1, weekTarget: 3, totalDone: 5, habit: null, days: [] },
    ],
    "/api/targets/today": [200, TARGETS],
    "/api/plans": [200, { action: { ifText: "tan làm", thenText: "đi thẳng tới phòng tập" } }],
  });
  renderAt("/");
  expect(await screen.findByText("Còn 2 buổi theo kế hoạch")).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Chi tiết chỉ tiêu" }));
  expect(await screen.findByRole("dialog", { name: "Chi tiết chỉ tiêu" })).toBeInTheDocument();
  expect(await screen.findByText("Nếu tan làm thì đi thẳng tới phòng tập.")).toBeInTheDocument();
  expect(document.body.textContent).not.toContain("Đang offline");

  // A real "offline" event still counts: the cards stay on today's saved copy and say so, and
  // drop that line with "online".
  const saved = "Số đã lưu trên máy. Có mạng là Forge cập nhật.";
  offlineEvent();
  expect(await screen.findByText(saved)).toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Chi tiết chỉ tiêu" })).toBeInTheDocument();
  expect(screen.getByText("Còn 2 buổi theo kế hoạch")).toBeInTheDocument();
  expect(document.body.textContent).not.toContain("Đang offline");
  onlineEvent();
  await waitFor(() => expect(screen.queryByText(saved)).toBeNull());
});
