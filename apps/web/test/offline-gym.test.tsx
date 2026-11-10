import type { FoodDay, ProgressView, WeekOverview } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

// Tiến độ and Tuần này in a gym basement: the last copy saved on this device, saying when it came.

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

function signIn() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
}

/** Every request rejects, as with no signal at all, and the browser says it is offline. */
function goOffline() {
  mockFetch({});
  onlineManager.setOnline(false);
}

// 01:30Z is 08:30 on Wednesday 4 November in Vietnam; the week starts on Monday 2 November.
const NOW = new Date("2026-11-04T01:30:00Z");
const SAVED_LINE = "Đang xem bản lưu lúc 08:30 ngày 04/11. Có mạng là Forge cập nhật.";
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

const VIEW: ProgressView = {
  weighIns: Array.from({ length: 10 }, (_, i) => ({
    day: `2026-10-${String(i + 20).padStart(2, "0")}`,
    kg: Math.round((80 - i * 0.1) * 10) / 10,
    status: "ok" as const,
  })),
  trend: Array.from({ length: 8 }, (_, i) => ({
    day: `2026-10-${String(i + 22).padStart(2, "0")}`,
    kg: Math.round((79.9 - i * 0.07) * 100) / 100,
  })),
  rateKgPerWeek: -0.47,
  projection: null,
  projectionHeld: null,
  body: { bmi: 25.7, bmiBand: "obese", heightCm: 175, whtr: null, waistCm: null, waistDay: null },
  waist: [],
  lifts: [
    {
      exerciseId: "bench_press",
      nameVi: "Đẩy ngực ngang",
      points: [
        { day: "2026-10-20", e1rm: 78.7 },
        { day: "2026-10-27", e1rm: 80 },
      ],
      next: { loadKg: 62.5, reps: [6, 10], reasons: [{ ruleId: "progression.double" }] },
      reason: { ruleId: "progress.e1rm_trend", params: { exercise: "Đẩy ngực ngang", e1rm: 80 } },
    },
  ],
  foodDays: [],
  sleep: [],
  weekCheck: {
    flaggedDays: 0,
    steps: { avg: null, prevAvg: null, diffKcal: null },
    foodDaysLogged: 0,
    kcal: { mark: "unknown", avg: null, target: null },
    protein: { mark: "unknown", avg: null, target: null },
    sessions: { mark: "low", done: 0, planned: 4 },
    sleep: { mark: "unknown", nights: 0, avgMinutes: null },
  },
  verdict: {
    kind: "unclear",
    weightChange: null,
    expectedChange: -1.6,
    waistChange: null,
    sitesUp: [],
    liftsUp: [],
    liftsDown: [],
  },
  analysis: null,
  level: "intermediate",
  goal: "lose",
  ratePctPerWeek: 0.5,
  reasons: [],
};

const WEEK: WeekOverview = {
  weekStart: "2026-11-02",
  sessions: [
    { slotKey: "upper_a", nameVi: "Thân trên A", status: "done", day: "2026-11-02", minutes: 58 },
    { slotKey: "lower_a", nameVi: "Thân dưới A", status: "planned", day: null, minutes: 62 },
  ],
  volume: [{ muscle: "chest", done: 4.5, planned: 6, min: 10, max: 16 }],
  deload: null,
  weekTarget: 3,
  templateSlots: 4,
  stalls: [],
};

function online(routes: Record<string, [number, unknown]>) {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    ...routes,
  });
}

const weightChart = () => screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
const strengthChart = "Sức nâng tối đa (ước tính) của Đẩy ngực ngang";

it("opens Tiến độ offline on the copy saved online, saying when it was saved", async () => {
  online({ "/api/progress": [200, VIEW] });
  const first = renderAt("/tien-do");
  expect(await weightChart()).toBeInTheDocument();
  // Fresh from the server: no saved line.
  expect(screen.queryByText(/Đang xem bản lưu/)).toBeNull();
  first.unmount();

  goOffline();
  renderAt("/tien-do");
  expect(await screen.findByText(SAVED_LINE)).toBeInTheDocument();
  expect(await weightChart()).toBeInTheDocument();
  const strength = screen.getByRole("region", { name: "Sức mạnh" });
  expect(within(strength).getByRole("img", { name: strengthChart })).toBeInTheDocument();
  expect(screen.queryByText("Cần mạng để xem tiến độ.")).toBeNull();
  // Số đo has no copy: it says so instead of loading forever.
  expect(screen.getByText("Không tải được số đo.")).toBeInTheDocument();
});

it("swaps in the saved copy when Tiến độ is opened again after the signal drops", async () => {
  online({ "/api/progress": [200, VIEW] });
  const { router } = renderAt("/tien-do");
  expect(await weightChart()).toBeInTheDocument();

  goOffline();
  await router.navigate({ to: "/" });
  await router.navigate({ to: "/tien-do" });
  expect(await screen.findByText(SAVED_LINE)).toBeInTheDocument();
  expect(await weightChart()).toBeInTheDocument();
  expect(screen.getByRole("img", { name: strengthChart })).toBeInTheDocument();
});

it("opens Tuần này offline on this week's saved copy, never last week's", async () => {
  online({ "/api/week": [200, WEEK] });
  const first = renderAt("/tuan-nay");
  expect(await screen.findByRole("region", { name: "Buổi tập" })).toBeInTheDocument();
  expect(screen.queryByText(/Đang xem bản lưu/)).toBeNull();
  first.unmount();

  goOffline();
  const second = renderAt("/tuan-nay");
  expect(await screen.findByText(SAVED_LINE)).toBeInTheDocument();
  const sessions = screen.getByRole("region", { name: "Buổi tập" });
  expect(
    within(sessions)
      .getAllByRole("listitem")
      .map((li) => li.textContent),
  ).toEqual([
    "Thân trên AĐã tập thứ Hai · 58 phút",
    "Tiếp theoThân dưới ASắp tới · khoảng 62 phút",
  ]);
  expect(screen.getByRole("region", { name: "Số hiệp mỗi nhóm cơ" })).toBeInTheDocument();
  expect(screen.queryByText("Cần có mạng để xem kế hoạch tuần.")).toBeNull();
  second.unmount();

  // A week later the copy is last week's: its sessions are not this week's.
  vi.setSystemTime(new Date("2026-11-11T01:30:00Z"));
  renderAt("/tuan-nay");
  expect(await screen.findByText("Cần có mạng để xem kế hoạch tuần.")).toBeInTheDocument();
  expect(screen.queryByText(/Đang xem bản lưu/)).toBeNull();
  expect(screen.queryByRole("region", { name: "Buổi tập" })).toBeNull();
});

it("asks for the network on Tiến độ offline when nothing was saved", async () => {
  signIn();
  goOffline();
  renderAt("/tien-do");
  expect(await screen.findByText("Cần mạng để xem tiến độ.")).toBeInTheDocument();
  expect(screen.queryByText(/Đang xem bản lưu/)).toBeNull();
});

it("never judges the last food day of a copy saved on an earlier day", async () => {
  const targets = { approx: false, targetKcal: 2580, targetProteinG: 160 };
  const foodDays: FoodDay[] = [
    { day: "2026-11-02", kcal: 2400, proteinG: 150, ...targets },
    // Saved at 08:30 that day, with only breakfast logged.
    { day: "2026-11-03", kcal: 485, proteinG: 30, ...targets },
  ];
  vi.setSystemTime(new Date("2026-11-03T01:30:00Z"));
  online({ "/api/progress": [200, { ...VIEW, foodDays }] });
  const first = renderAt("/tien-do");
  expect(await screen.findByRole("region", { name: "Ăn uống từng ngày" })).toBeInTheDocument();
  first.unmount();

  // Offline later that day the copy's last day is today: shown, and never judged.
  goOffline();
  vi.setSystemTime(new Date("2026-11-03T05:00:00Z"));
  const second = renderAt("/tien-do");
  const sameDay = await screen.findByRole("region", { name: "Ăn uống từng ngày" });
  expect(
    within(sameDay).getByRole("button", { name: "Hôm nay: 485 / 2.580 kcal, 30 / 160 g đạm" }),
  ).toBeInTheDocument();
  second.unmount();

  // Opened offline the next morning: 3 November never ended on this copy.
  vi.setSystemTime(NOW);
  renderAt("/tien-do");
  expect(
    await screen.findByText("Đang xem bản lưu lúc 08:30 ngày 03/11. Có mạng là Forge cập nhật."),
  ).toBeInTheDocument();
  const food = screen.getByRole("region", { name: "Ăn uống từng ngày" });
  expect(within(food).queryByRole("button", { name: /03\/11/ })).toBeNull();
  expect(food.textContent).not.toContain("485");
  // A day that did end keeps its marks and is the average's only day.
  expect(
    within(food).getByRole("button", {
      name: "T2 02/11: 2.400 / 2.580 kcal đủ, 150 / 160 g đạm đủ",
    }),
  ).toBeInTheDocument();
  expect(
    within(food).getByText(
      "Trung bình 1 ngày đã ghi (trừ hôm nay): 2.400 kcal và 150 g đạm mỗi ngày.",
    ),
  ).toBeInTheDocument();
});

/** A session ended on this device at `finishedAt`, kept under "last" as endSession keeps it. */
const endedHere = (slotKey: string, nameVi: string, finishedAt: string) =>
  openUserDb("u1").activeSession.put(
    {
      sessionId: crypto.randomUUID(),
      slotKey,
      templateKey: "ul4",
      plan: {
        templateKey: "ul4",
        slotKey,
        nameVi,
        exercises: [],
        estimatedMinutes: 60,
        deload: false,
        reasons: [],
      },
      startedAt: new Date(Date.parse(finishedAt) - 3_600_000).toISOString(),
      logs: [],
      swaps: {},
      nextLoads: {},
      pendingPain: null,
      restStartedAt: null,
      status: "done",
      finishedAt,
    },
    "last",
  );

it("leaves Tuần này's copy once a session ends on this device after it was saved", async () => {
  // Monday's session ended before the copy was saved: the copy already lists it.
  await endedHere("upper_a", "Thân trên A", "2026-11-02T12:00:00Z");
  online({ "/api/week": [200, WEEK] });
  const first = renderAt("/tuan-nay");
  expect(await screen.findByRole("region", { name: "Buổi tập" })).toBeInTheDocument();
  first.unmount();
  goOffline();
  const second = renderAt("/tuan-nay");
  expect(await screen.findByText(SAVED_LINE)).toBeInTheDocument();
  second.unmount();

  // An hour later Thân dưới A ends in the basement: the copy would still list it as to come.
  vi.setSystemTime(new Date("2026-11-04T02:30:00Z"));
  await endedHere("lower_a", "Thân dưới A", new Date().toISOString());
  renderAt("/tuan-nay");
  expect(await screen.findByText("Cần có mạng để xem kế hoạch tuần.")).toBeInTheDocument();
  expect(screen.queryByText(/Sắp tới/)).toBeNull();
  expect(screen.queryByText(/Đang xem bản lưu/)).toBeNull();
});

it("leaves the week's copy at midnight on Sunday, Vietnam time", async () => {
  // 16:50Z is 23:50 on Sunday 8 November in Vietnam: still the week of 2 November.
  vi.setSystemTime(new Date("2026-11-08T16:50:00Z"));
  online({ "/api/week": [200, WEEK] });
  const first = renderAt("/tuan-nay");
  expect(await screen.findByRole("region", { name: "Buổi tập" })).toBeInTheDocument();
  first.unmount();

  goOffline();
  vi.setSystemTime(new Date("2026-11-08T16:55:00Z"));
  const second = renderAt("/tuan-nay");
  expect(
    await screen.findByText("Đang xem bản lưu lúc 23:50 ngày 08/11. Có mạng là Forge cập nhật."),
  ).toBeInTheDocument();
  second.unmount();

  // 00:10 on Monday in Vietnam, the same UTC day: a new week, so the copy is last week's.
  vi.setSystemTime(new Date("2026-11-08T17:10:00Z"));
  renderAt("/tuan-nay");
  expect(await screen.findByText("Cần có mạng để xem kế hoạch tuần.")).toBeInTheDocument();
  expect(screen.queryByText(/Đang xem bản lưu/)).toBeNull();
});
