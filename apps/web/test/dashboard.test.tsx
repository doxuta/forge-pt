import { imagesFor } from "@forge/content";
import {
  type FoodLogItem,
  localDate,
  type PlannedExercise,
  type PlannedSession,
  type TodayTargets,
} from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { dayLabel } from "../src/lib/today.ts";
import { bodiesOf, calledPaths, fillShare, mockFetch, pathOf, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

function signIn() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
}

const exercise = (i: number, exerciseId: string): PlannedExercise => ({
  itemKey: `upper_a:${i}`,
  exerciseId,
  role: "main",
  sets: [{ targetReps: [6, 10], targetRir: 2, loadKg: 40 }],
  restSec: 120,
  substitutes: [],
  reasons: [],
});

const planOf = (ids: string[]): PlannedSession => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  exercises: ids.map((id, i) => exercise(i, id)),
  estimatedMinutes: 58,
  deload: false,
  reasons: [],
});

const TARGETS: TodayTargets = {
  day: "2026-10-29",
  sportKcal: 0,
  dayFlag: null,
  recentDayFlags: [],
  sleepMinutes: null,
  targetKcal: 2360,
  maintenanceKcal: 2200,
  status: "on_track",
  macros: {
    proteinG: 160,
    proteinGPerKg: 1.6,
    proteinPerMealG: 32,
    fatG: 71,
    carbG: 270,
    fiberG: 33,
    fiberMinG: 21,
  },
  weekChange: null,
  undoable: false,
  hasEstimate: true,
  warnings: [],
  weighIn: { day: "2026-10-29", kg: 60.4, status: "ok" },
  lastWeighIn: { day: "2026-10-29", kg: 60.4, status: "ok" },
  recentWeighIns: [{ day: "2026-10-29", kg: 60.4, status: "ok" }],
  trendKg: 60.2,
  rateKgPerWeek: 0.18,
  intake: null,
  reasons: [],
};

/** GET /api/stats, an empty week unless told otherwise. */
const statsOf = (over: Record<string, unknown> = {}) => ({
  streakWeeks: 0,
  thisWeekDone: 0,
  weekTarget: 3,
  totalDone: 0,
  habit: null,
  days: [],
  ...over,
});

async function openWithTargets(targets: TodayTargets) {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, targets],
  });
  const { unmount } = renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Chi tiết chỉ tiêu" }));
  return { card: await screen.findByRole("dialog", { name: "Chi tiết chỉ tiêu" }), unmount };
}

const weightCard = () => screen.findByRole("region", { name: "Cân nặng" });

it("names the day in Vietnam time", () => {
  expect(dayLabel(new Date("2026-10-29T03:00:00Z"))).toBe("Thứ Năm, 29 tháng 10");
  // 00:30 on Monday 2 November in Vietnam is still Sunday in UTC.
  expect(dayLabel(new Date("2026-11-01T17:30:00Z"))).toBe("Thứ Hai, 2 tháng 11");
  expect(dayLabel(new Date("2026-11-01T03:00:00Z"))).toBe("Chủ nhật, 1 tháng 11");
});

it("heads Hôm nay with the date, no greeting", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/");
  expect(await screen.findByRole("heading", { level: 1, name: "Hôm nay" })).toBeInTheDocument();
  const now = new Date();
  expect(screen.getByText(dayLabel(now))).toBeInTheDocument();
  expect(screen.queryByText(/Chào buổi/)).not.toBeInTheDocument();
});

it("draws this week's sessions against the plan, with the streak line as a tick", async () => {
  signIn();
  // A 4-session plan: 3 keep the streak. A copy saved before `planned` has only the 3.
  const cases = [
    { done: 1, planned: 4, now: "1", laps: "25%", left: "Còn 3 buổi theo kế hoạch" },
    { done: 5, planned: 4, now: "4", laps: "100%", left: "Đủ buổi tuần này" },
    { done: 0, planned: 4, now: "0", laps: null, left: "Còn 4 buổi theo kế hoạch" },
    {
      done: 1,
      planned: undefined,
      now: "1",
      laps: "33.3%",
      left: "Còn 2 buổi theo kế hoạch",
    },
  ];
  for (const { done, planned, now, laps, left } of cases) {
    mockFetch({
      "/api/me": [200, { user: OWNER }],
      "/api/stats": [200, statsOf({ thisWeekDone: done, weekTarget: 3, planned, totalDone: done })],
    });
    const { unmount } = renderAt("/");
    const card = await screen.findByRole("region", { name: "Chỉ tiêu" });
    const ring = await within(card).findByRole("progressbar", { name: "Buổi tập tuần này" });
    await waitFor(() => expect(ring).toHaveAttribute("aria-valuenow", now));
    const goal = planned ?? 3;
    expect(ring).toHaveAttribute("aria-valuemin", "0");
    expect(ring).toHaveAttribute("aria-valuemax", String(goal));
    expect(ring).toHaveAttribute(
      "aria-valuetext",
      `${done} trên ${goal} buổi, đủ 3 buổi là giữ chuỗi`,
    );
    // No tick on the bar: it would read like a rendering glitch.
    expect(ring.querySelector("[data-mark]")).toBeNull();
    // The bar fills the share done (full past the plan), and nothing at 0.
    const fill = fillShare(ring);
    expect(fill).toEqual(laps);
    expect(within(card).getByText(left)).toBeInTheDocument();
    unmount();
  }
});

it("keeps the sessions ring in place while the stats load, and the week tiles away on an error", async () => {
  signIn();
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/stats": [200, statsOf({ streakWeeks: 2, thisWeekDone: 1 })],
  });
  const plain = fetchMock.getMockImplementation();
  fetchMock.mockImplementation(async (input, init) => {
    if (pathOf(input) === "/api/stats") await gate;
    return (plain as NonNullable<typeof plain>)(input, init);
  });
  const first = renderAt("/");
  // The ring and its row are there at once, with a dash until the numbers come.
  const ring = await screen.findByRole("progressbar", { name: "Buổi tập tuần này" });
  expect(ring).not.toHaveAttribute("aria-valuenow");
  expect(ring).toHaveAttribute("aria-valuetext", "Đang tải");
  expect(screen.queryByRole("region", { name: "Chuỗi tuần" })).toBeNull();
  release();
  await waitFor(() => expect(ring).toHaveAttribute("aria-valuenow", "1"));
  expect(await screen.findByRole("region", { name: "Chuỗi tuần" })).toBeInTheDocument();
  first.unmount();

  // A failed refresh keeps today's copy saved on this device; with none, a dash and no tiles.
  const failing = mockFetch({ "/api/me": [200, { user: OWNER }], "/api/stats": [500, {}] });
  const second = renderAt("/");
  await waitFor(() => expect(calledPaths(failing)).toContain("/api/stats"));
  expect(await screen.findByRole("region", { name: "Chuỗi tuần" })).toBeInTheDocument();
  second.unmount();
  localStorage.removeItem("forge.saved.u1.stats");
  renderAt("/");
  const after = await screen.findByRole("progressbar", { name: "Buổi tập tuần này" });
  await waitFor(() =>
    expect(calledPaths(failing).filter((p) => p === "/api/stats")).toHaveLength(2),
  );
  expect(after).not.toHaveAttribute("aria-valuenow");
  expect(screen.queryByRole("region", { name: "Tuần này" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Chuỗi tuần" })).toBeNull();
});

it("shows the streak in weeks as a number with one footnote", async () => {
  signIn();
  // This week in Vietnam, Monday first.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(),
  );
  const monday = new Date(`${today}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setUTCDate(d.getUTCDate() + i);
    return { day: d.toISOString().slice(0, 10), minutes: i === 0 ? 52 : i === 2 ? 90 : 0 };
  });
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/stats": [
      200,
      statsOf({
        streakWeeks: 3,
        thisWeekDone: 2,
        totalDone: 9,
        days,
        lastWeeks: [0, 1, 3, 4, 3, 2].map((done, i) => ({ week: `w${i}`, done })),
      }),
    ],
  });
  renderAt("/");
  // The minutes tile is gone: this week's sessions are a row of "Chỉ tiêu".
  const streak = await screen.findByRole("region", { name: "Chuỗi tuần" });
  expect(screen.queryByRole("region", { name: "Tuần này" })).toBeNull();
  expect(within(streak).getByText("3")).toBeInTheDocument();
  // One number, its unit and one footnote, like the weight tile beside it.
  expect(within(streak).getByText("tuần")).toBeInTheDocument();
  expect(within(streak).getByText("cần 3 buổi mỗi tuần")).toBeInTheDocument();
});

it("names the muscles the next session trains, and copes with exercises it does not know", async () => {
  signIn();
  const ids = ["barbell-bench-press", "barbell-row", "lat-pulldown", "barbell-curl"];
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: planOf(ids) }],
  });
  const first = renderAt("/");
  let hero = await screen.findByRole("region", { name: "Buổi tiếp theo: Thân trên A" });
  expect(within(hero).getByText("4 bài · khoảng 58 phút")).toBeInTheDocument();
  // Each primary muscle once, in the order the session reaches it.
  // Plain words in the subtitle, not chips.
  expect(within(hero).getByText("Ngực, Lưng trên, Xô, Tay trước")).toBeInTheDocument();
  expect(within(hero).getByRole("button", { name: "Bắt đầu" })).toBeInTheDocument();
  first.unmount();

  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: planOf(["bench_press"]) }],
  });
  renderAt("/");
  hero = await screen.findByRole("region", { name: "Buổi tiếp theo: Thân trên A" });
  expect(within(hero).queryByRole("list")).toBeNull();
  expect(within(hero).getByRole("button", { name: "Bắt đầu" })).toBeInTheDocument();
});

it("shows today's energy split into protein, fat and carbs, with a legend", async () => {
  const { card } = await openWithTargets(TARGETS);
  expect(within(card).getByText("Chỉ tiêu 2.360 kcal, chia ra:")).toBeInTheDocument();
  expect(within(card).getByText("Đạm 160 g")).toBeInTheDocument();
  expect(within(card).getByText("Béo 71 g")).toBeInTheDocument();
  expect(within(card).getByText("Tinh bột 270 g")).toBeInTheDocument();
  expect(within(card).getByText("Chất xơ 21–33 g")).toBeInTheDocument();
  // Shares of the energy, not of the grams: 160 g × 4, 71 g × 9 and 270 g × 4 of 2359 kcal.
  const bar = within(card).getByTestId("macro-bar");
  expect([...bar.children].map((s) => (s as HTMLElement).style.width)).toEqual([
    "27.1%",
    "27.1%",
    "45.8%",
  ]);
  // Protein in its own hue, as on Chỉ tiêu hôm nay; fat and carbs in two shades of the nutrition
  // colour; never the training blue.
  expect([...bar.children].map((s) => s.className.match(/bg-\S+/)?.[0])).toEqual([
    "bg-protein",
    "bg-nutrition/60",
    "bg-nutrition/30",
  ]);
  expect(card.innerHTML).not.toContain("bg-training");
  // Targets only: what was eaten and what is left live in "Tóm tắt".
  expect(card.textContent).not.toMatch(/đã ăn|còn lại/i);
});

it("shows the number last typed with one footnote, and the whole tile opens the weigh-in", async () => {
  const cases: [Partial<TodayTargets>, string][] = [
    [{ trendKg: 60.2 }, "Trung bình 60,2 kg"],
    [{ trendKg: null }, "Cân thêm 2 lần để có số trung bình"],
  ];
  for (const [over, note] of cases) {
    const { unmount } = await openWithTargets({ ...TARGETS, ...over });
    const card = await weightCard();
    expect(within(card).getByText("60,4")).toBeInTheDocument();
    expect(within(card).getByText("kg")).toBeInTheDocument();
    expect(within(card).getByText(note)).toBeInTheDocument();
    // The explanation lives on Tiến độ and in the sheet, not in the tile.
    expect(within(card).queryByText(/^Trung bình nhiều ngày/)).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: "Sửa cân nặng hôm nay" }));
    const sheet = await screen.findByRole("dialog", { name: "Sửa cân nặng hôm nay" });
    expect(
      within(sheet).getByRole("button", { name: "Tìm hiểu thêm về số trung bình" }),
    ).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
    unmount();
  }
});

it("counts the weigh-ins still needed for an average: the 3rd counted one starts it", async () => {
  const day = (d: number) => ({ day: `2026-10-${d}`, kg: 60.4, status: "ok" as const });
  const cases: [TodayTargets["recentWeighIns"], string][] = [
    [[], "Cân thêm 3 lần để có số trung bình"],
    [[day(29)], "Cân thêm 2 lần để có số trung bình"],
    [[day(28), day(29)], "Cân thêm 1 lần để có số trung bình"],
  ];
  for (const [recentWeighIns, note] of cases) {
    const last = recentWeighIns.at(-1) ?? null;
    const { unmount } = await openWithTargets({
      ...TARGETS,
      weighIn: last,
      lastWeighIn: last,
      recentWeighIns,
      trendKg: null,
    });
    expect((await weightCard()).textContent).toContain(note);
    unmount();
  }
});

it("shows an older weigh-in with its date, and one left out as waiting for a yes", async () => {
  const left = { day: "2026-10-27", kg: 56, status: "excluded" } as const;
  await openWithTargets({ ...TARGETS, weighIn: null, lastWeighIn: left, trendKg: 68.6 });
  const card = await weightCard();
  expect(within(card).getByText("27/10 · Chưa tính vào trung bình")).toBeInTheDocument();
  // An older day cannot be confirmed any more: the tap says to weigh again this morning.
  fireEvent.click(within(card).getByRole("button", { name: "Nhập cân nặng hôm nay" }));
  const sheet = await screen.findByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  expect(
    within(sheet).getByText(
      "Lần cân ngày 27/10 (56 kg) chưa được tính vào trung bình. Hãy cân lại hôm nay rồi nhập số mới.",
    ),
  ).toBeInTheDocument();
  // The field opens on the last weight that counted, never on the one left out.
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("60,4");
});

it("hides every number of the nutrition card under Ẩn số, the bar's split too", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const { card } = await openWithTargets(TARGETS);
  expect(await within(card).findByRole("button", { name: "Hiện số" })).toBeInTheDocument();
  expect(within(card).getByText("Đạm ••• g")).toBeInTheDocument();
  expect(card.textContent).not.toMatch(/\d/);
  // The weight card too: the number, the average and its rate, and no 30-day line at all.
  const weight = await weightCard();
  expect(within(weight).getByText("Trung bình ••• kg")).toBeInTheDocument();
  expect(weight.textContent).not.toMatch(/\d/);
  expect(within(weight).queryByRole("img")).toBeNull();
  // Nor anything the eye cannot read: no widths, labels or values with digits (element ids, as
  // in aria-labelledby, are not the user's numbers).
  expect(within(card).getByTestId("macro-bar").children).toHaveLength(0);
  const told = [
    "style",
    "title",
    "aria-label",
    "aria-valuenow",
    "aria-valuetext",
    "aria-description",
  ];
  for (const el of card.querySelectorAll("*"))
    for (const { name, value } of el.attributes)
      if (told.includes(name)) expect(`${name}="${value}"`).not.toMatch(/\d/);

  fireEvent.click(within(card).getByRole("button", { name: "Hiện số" }));
  expect(await within(card).findByText("Đạm 160 g")).toBeInTheDocument();
  expect(within(card).getByTestId("macro-bar").children).toHaveLength(3);
});

// The glass "+" in the top bar: Hôm nay's one way in for logging.
async function openLogMenu() {
  fireEvent.click(await screen.findByRole("button", { name: "Ghi" }));
  return within(await screen.findByRole("dialog", { name: "Ghi" }));
}

it("opens every log sheet from the + menu in the top bar", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/");
  await screen.findByRole("heading", { level: 1, name: "Hôm nay" });
  // The old shortcut tiles are gone.
  expect(screen.queryByRole("region", { name: "Lối tắt" })).toBeNull();
  // A one-number sheet opens on its field (outlined, so it shows on the white sheet).
  const items: [item: string, sheet: string, field: string | null][] = [
    ["Ghi bữa ăn", "Ghi bữa ăn", null],
    ["Nhập cân nặng", "Nhập cân nặng hôm nay", "Cân nặng (kg)"],
    ["Ghi thể thao", "Ghi buổi thể thao", null],
    // The time pickers would pop up on focus, so the sleep sheet focuses itself.
    ["Ghi giấc ngủ", "Ghi giấc ngủ", null],
    ["Ghi bước chân", "Ghi bước chân", "Bước mỗi ngày"],
    ["Ngày ốm hoặc đi xa", "Ngày khác thường", null],
  ];
  for (const [item, sheet, field] of items) {
    const menu = await openLogMenu();
    fireEvent.click(menu.getByRole("button", { name: item }));
    const dialog = await screen.findByRole("dialog", { name: sheet });
    if (field) expect(within(dialog).getByLabelText(field)).toHaveFocus();
    else expect(dialog).toHaveFocus();
    fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  }
});

it("takes the tape measurements to their own page from the + menu", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  const { router } = renderAt("/");
  const menu = await openLogMenu();
  fireEvent.click(menu.getByRole("button", { name: "Nhập số đo" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/so-do"));
});

it("opens the InBody add sheet straight from the + menu", async () => {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/inbody": [200, { scans: [], advice: null }],
  });
  const { router } = renderAt("/");
  const menu = await openLogMenu();
  fireEvent.click(menu.getByRole("button", { name: "Thêm kết quả InBody" }));
  expect(await screen.findByRole("dialog", { name: "Thêm kết quả InBody" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/inbody");
});

it("shows a row to the measuring page on a measuring day", async () => {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/stats": [200, statsOf({ measureDue: true })],
  });
  const { router } = renderAt("/");
  fireEvent.click(await screen.findByRole("link", { name: /Đến lịch đo số đo/ }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/so-do"));
});

it("shows no measuring row on other days", async () => {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/stats": [200, statsOf({ measureDue: false })],
  });
  renderAt("/");
  await screen.findByText("Chuỗi tuần");
  expect(screen.queryByRole("link", { name: /Đến lịch đo số đo/ })).toBeNull();
});

it("labels the weigh-in item like the card's button once today's weight is in", async () => {
  await openWithTargets(TARGETS); // weighIn is set
  const menu = await openLogMenu();
  fireEvent.click(menu.getByRole("button", { name: "Sửa cân nặng" }));
  const sheet = await screen.findByRole("dialog", { name: "Sửa cân nặng hôm nay" });
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("60,4");
});

it("keeps the exercise list off Hôm nay: one cover photo, of the first main lift", async () => {
  signIn();
  // A core move opens the session: the cover is the first main lift after it.
  const ids = [
    "plank",
    "barbell-bench-press",
    "barbell-row",
    "lat-pulldown",
    "barbell-curl",
    "push-up",
  ];
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: planOf(ids) }],
  });
  renderAt("/");
  const hero = await screen.findByRole("region", { name: "Buổi tiếp theo: Thân trên A" });
  expect(screen.queryByRole("region", { name: "Các bài trong buổi" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Hướng dẫn/ })).toBeNull();
  const covers = hero.querySelectorAll("img");
  expect(covers).toHaveLength(1);
  expect(covers[0]).toHaveAttribute("src", imagesFor("barbell-bench-press")[0]);
  // Decorative: the session's name is beside it.
  expect(covers[0]).toHaveAttribute("alt", "");
});

it("puts the next session first on Hôm nay, above the day's list", async () => {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, { ...TARGETS, day: localDate(new Date()) }],
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: planOf(["barbell-bench-press"]) }],
  });
  renderAt("/");
  const hero = await screen.findByRole("region", { name: "Buổi tiếp theo: Thân trên A" });
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  expect(hero.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(hero).getByRole("button", { name: "Bắt đầu" })).toBeInTheDocument();
});

it("marks today ill from the + menu and says so under the targets", async () => {
  signIn();
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, TARGETS],
    "/api/day-flag": [200, { ...TARGETS, dayFlag: "sick" }],
  });
  renderAt("/");
  await screen.findByRole("button", { name: "Chi tiết chỉ tiêu" });
  const menu = await openLogMenu();
  fireEvent.click(menu.getByRole("button", { name: "Ngày ốm hoặc đi xa" }));
  const sheet = await screen.findByRole("dialog", { name: "Ngày khác thường" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Ốm" }));
  // One short line on the screen; what the flag changes is a library card behind a learn-more row.
  expect(await screen.findByText("Hôm nay bạn đánh dấu: Ốm.")).toBeInTheDocument();
  expect(screen.queryByText(/không dùng số cân hôm nay/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về ngày khác thường" }));
  const why = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(why).getByText("Ngày ốm, ngày đi xa")).toBeInTheDocument();
  expect(why.textContent).toMatch(/không dùng số cân của ngày được đánh dấu/);
  fireEvent.click(within(why).getByRole("button", { name: "Đóng" }));
  expect(bodiesOf(fetchMock, "PUT", "/api/day-flag")).toEqual([
    { kind: "sick", day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
  ]);
});

it("reads steps typed with a dot, a comma or a space", async () => {
  const { parseSteps } = await import("../src/components/StepsSheet.tsx");
  expect(["7.500", "7,500", "7 500", "7500"].map(parseSteps)).toEqual([7500, 7500, 7500, 7500]);
  expect(["100.000", "12,345", " 7.500 "].map(parseSteps)).toEqual([100000, 12345, 7500]);
  for (const text of ["", "abc", "-5", "100.001", "7.5k"]) expect(parseSteps(text)).toBeNull();
  // A separator only groups thousands: a decimal or a wrong group is never another whole number.
  for (const text of ["7.5", "7,5", "8.000,5", "10.000.0", "1.0000", "1.00.000"])
    expect(parseSteps(text)).toBeNull();
});

it("keeps the field focused when a sheet's ✓ is pressed, so one tap saves on iOS", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/");
  await screen.findByRole("heading", { level: 1, name: "Hôm nay" });
  const menu = await openLogMenu();
  fireEvent.click(menu.getByRole("button", { name: "Ghi bước chân" }));
  const sheet = await screen.findByRole("dialog", { name: "Ghi bước chân" });
  const field = within(sheet).getByLabelText("Bước mỗi ngày");
  expect(field).toHaveFocus();
  fireEvent.change(field, { target: { value: "8000" } });
  // fireEvent returns false when the handler called preventDefault: the press does not blur.
  expect(fireEvent.mouseDown(within(sheet).getByRole("button", { name: "Lưu bước chân" }))).toBe(
    false,
  );
});

/** A meal logged today: 500 kcal and 30 g of protein. */
const MEAL: FoodLogItem = {
  id: "f1",
  loggedAt: new Date().toISOString(),
  foodId: null,
  name: "Cơm gà",
  size: null,
  quantity: 1,
  kcal: 500,
  proteinG: 30,
  fatG: null,
  carbG: null,
  estimate: false,
};

/**
 * Hôm nay at `path` on a day the plan asks for a session: today's targets as given (no weigh-in,
 * no sleep by default), today's food lines, and the next session; `routes` answer in their place.
 */
function openToday(
  over: Partial<TodayTargets> = {},
  items: FoodLogItem[] = [],
  path = "/",
  routes: Parameters<typeof mockFetch>[0] = {},
) {
  signIn();
  const today = localDate(new Date());
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, { ...TARGETS, day: today, weighIn: null, ...over }],
    "/api/stats": [
      200,
      statsOf({
        habit: { expectedToday: true, trainedToday: false, missState: "none", reasons: [] },
      }),
    ],
    "/api/food/today": [
      200,
      { day: today, items, totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0, approx: false } },
    ],
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: planOf(["barbell-bench-press"]) }],
    ...routes,
  });
  return renderAt(path);
}

/** GET /api/stats with today's habit state: a session planned today, and one started today. */
const habitOf = (expectedToday: boolean, trainedToday: boolean) => ({
  "/api/stats": [
    200,
    statsOf({ habit: { expectedToday, trainedToday, missState: "none", reasons: [] } }),
  ] as [number, unknown],
});

it("lists the day's few things at the top, ticked from what was logged", async () => {
  const today = localDate(new Date());
  const first = openToday(
    { weighIn: { day: today, kg: 60.4, status: "ok" }, sleepMinutes: 330 },
    [],
    "/",
    {
      "/api/sessions/next": [
        200,
        {
          slotKey: "upper_a",
          plan: planOf(["barbell-bench-press"]),
          readiness: { reason: "short_sleep", minutes: 330 },
        },
      ],
    },
  );
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  // The habit state comes with the week's stats, after the targets.
  await within(list).findByText("Tập hôm nay");
  const rows = within(list).getAllByRole("listitem");
  // Nothing logged yet is not "nothing eaten": the food rows say so, with no figure.
  expect(rows.map((r) => r.textContent)).toEqual([
    "Xong: Cân sau khi dậy60,4 kg",
    "Xong: Ghi giấc ngủ đêm quangủ 5 giờ 30",
    "Chưa: Tập hôm nayđể giữ nhịp tuần này",
    "Chưa: Ăn đủ đạmchưa ghi",
    "Chưa: Ăn đủ calochưa ghi",
  ]);
  expect(within(list).getByText("2/5 xong")).toBeInTheDocument();
  // The line over the list joins last night's short sleep to today's session.
  expect(
    await within(list).findByText(
      "Đêm qua bạn ngủ 5 giờ 30. Buổi hôm nay có bản nhẹ hơn nếu thấy mệt.",
    ),
  ).toBeInTheDocument();
  first.unmount();

  // One meal logged: what is left of each.
  openToday({ weighIn: { day: today, kg: 60.4, status: "ok" }, sleepMinutes: 330 }, [MEAL]);
  const after = await screen.findByRole("region", { name: "Việc cần làm" });
  expect(await within(after).findByText("còn 130 g")).toBeInTheDocument();
  expect(within(after).getByText("còn 1.860 kcal")).toBeInTheDocument();
  expect(after.textContent).not.toContain("chưa ghi");
});

it('ticks today off from an "ăn đủ, ngủ đủ" mark, saying it is his word', async () => {
  const today = localDate(new Date());
  openToday({ dayMarks: [{ day: today, food: true, sleep: true }] });
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  await within(list).findByText("Tập hôm nay");
  const rows = within(list).getAllByRole("listitem");
  expect(rows.map((r) => r.textContent)).toEqual([
    "Chưa: Cân sau khi dậy",
    "Xong: Ghi giấc ngủ đêm quađã đánh dấu ngủ đủ",
    "Chưa: Tập hôm nayđể giữ nhịp tuần này",
    "Xong: Ăn đủ đạmđã đánh dấu ăn đủ",
    "Xong: Ăn đủ calođã đánh dấu ăn đủ",
  ]);
});

it("speaks of the protein left over the list only once a meal is logged, on a rest day", async () => {
  const first = openToday({ sleepMinutes: 450 }, [], "/", habitOf(false, false));
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  await within(list).findByText("hôm nay nghỉ cũng được");
  // Nothing logged is not "nothing eaten": no grams left to eat.
  expect(
    within(list).getByText("Hôm nay nghỉ tập. Ngày nghỉ là lúc cơ phục hồi và lớn lên."),
  ).toBeInTheDocument();
  first.unmount();

  openToday({ sleepMinutes: 450 }, [MEAL], "/", habitOf(false, false));
  const after = await screen.findByRole("region", { name: "Việc cần làm" });
  expect(await within(after).findByText("còn 130 g")).toBeInTheDocument();
  expect(
    within(after).getByText("Hôm nay nghỉ tập. Còn 130 g đạm để cơ phục hồi sau các buổi trước."),
  ).toBeInTheDocument();
});

it("says a session is done without calling an unlogged day fed, then the protein left", async () => {
  const now = new Date().toISOString();
  const trained = {
    ...habitOf(true, true),
    "/api/sessions/today": [
      200,
      [{ id: "s1", status: "done", startedAt: now, finishedAt: now, nameVi: "Thân trên A" }],
    ] as [number, unknown],
  };
  const first = openToday({}, [], "/", trained);
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  // Today's sessions come after the stats: until then the session reads as only started.
  await within(list).findByText("đã xong");
  expect(
    within(list).getByText("Đã tập xong. Đêm nay ngủ sớm để cơ phục hồi."),
  ).toBeInTheDocument();
  first.unmount();

  openToday({}, [MEAL], "/", trained);
  const after = await screen.findByRole("region", { name: "Việc cần làm" });
  await within(after).findByText("đã xong");
  expect(await within(after).findByText("còn 130 g")).toBeInTheDocument();
  expect(within(after).getByText("Đã tập xong. Còn 130 g đạm để cơ phục hồi.")).toBeInTheDocument();
});

it("opens what a row still to do asks for, and leaves done rows plain", async () => {
  const scroll = vi.fn();
  const before = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = scroll;
  try {
    openToday({ sleepMinutes: 450 });
    const list = await screen.findByRole("region", { name: "Việc cần làm" });
    await within(list).findByText("Tập hôm nay");
    // Last night's sleep is in: a plain row, nothing to open.
    expect(within(list).getByText("Ghi giấc ngủ đêm qua").closest("button")).toBeNull();
    // Four rows still to do, and the card's one button for the next of them: not weighed and
    // nothing eaten yet, so the weigh-in.
    expect(within(list).getAllByRole("button")).toHaveLength(5);
    fireEvent.click(within(list).getByRole("button", { name: "Nhập cân nặng" }));
    const first = await screen.findByRole("dialog", { name: "Nhập cân nặng hôm nay" });
    fireEvent.click(within(first).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(within(list).getByRole("button", { name: /Cân sau khi dậy/ }));
    let sheet = await screen.findByRole("dialog", { name: "Nhập cân nặng hôm nay" });
    // Opened on the last weight, to nudge: the sheet has the focus, so no keyboard comes up.
    expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("60,4");
    expect(sheet).toHaveFocus();
    fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    for (const row of [/Ăn đủ đạm/, /Ăn đủ calo/]) {
      fireEvent.click(within(list).getByRole("button", { name: row }));
      sheet = await screen.findByRole("dialog", { name: "Ghi bữa ăn" });
      fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }

    // The session row brings the session card up, just under the top bar.
    const card = await screen.findByRole("region", { name: "Buổi tiếp theo: Thân trên A" });
    fireEvent.click(within(list).getByRole("button", { name: /Tập hôm nay/ }));
    expect(scroll).toHaveBeenCalledWith({ block: "start" });
    expect((scroll.mock.contexts[0] as Element).nextElementSibling).toBe(card);
  } finally {
    Element.prototype.scrollIntoView = before;
  }
});

it("opens the sleep sheet from its row, the same sheet as the + menu's", async () => {
  openToday();
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  fireEvent.click(await within(list).findByRole("button", { name: /Ghi giấc ngủ đêm qua/ }));
  const sheet = await screen.findByRole("dialog", { name: "Ghi giấc ngủ" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("opens the weigh-in sheet when the morning reminder opens Hôm nay", async () => {
  const { router } = openToday({}, [], "/?ghi=can-nang");
  const sheet = await screen.findByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toBeInTheDocument();
  // Closed, the link is spent: a reload or a step back does not open it again.
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("opens the meal sheet when Phân tích cơ thể's food row opens Hôm nay", async () => {
  const { router } = openToday({}, [], "/?ghi=an");
  const sheet = await screen.findByRole("dialog", { name: "Ghi bữa ăn" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(router.state.location.search).toEqual({}));
});

it("hides the checklist's figures with the Ẩn số button in the top bar", async () => {
  const today = localDate(new Date());
  openToday({ weighIn: { day: today, kg: 60.4, status: "ok" } }, [MEAL]);
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  expect(await within(list).findByText("còn 130 g")).toBeInTheDocument();
  expect(within(list).getByText("60,4 kg")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Ẩn số" }));
  expect(localStorage.getItem(HIDE_NUMBERS_KEY)).toBe("1");
  await waitFor(() => expect(list.textContent).not.toMatch(/60,4|còn \d|\d+ g\b|kcal/));
  // Back on: the same button, now "Hiện số".
  fireEvent.click(screen.getByRole("button", { name: "Hiện số" }));
  expect(await within(list).findByText("còn 130 g")).toBeInTheDocument();
  expect(localStorage.getItem(HIDE_NUMBERS_KEY)).toBeNull();
});

it("asks for no more protein when it is a ceiling (kidney disease)", async () => {
  signIn();
  const today = localDate(new Date());
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [
      200,
      { ...TARGETS, day: today, macros: { ...TARGETS.macros, proteinG: 48, proteinGPerKg: 0.8 } },
    ],
    "/api/stats": [
      200,
      statsOf({
        habit: { expectedToday: false, trainedToday: false, missState: "none", reasons: [] },
      }),
    ],
    "/api/food/today": [
      200,
      { day: today, items: [], totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0, approx: false } },
    ],
  });
  renderAt("/");
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  await within(list).findByText("Ăn đủ calo");
  expect(within(list).queryByText("Ăn đủ đạm")).toBeNull();
  expect(list.textContent).not.toMatch(/đạm/);
});

it("says training is unfinished, not done, when today's session is only started", async () => {
  signIn();
  const today = localDate(new Date());
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, { ...TARGETS, day: today, weighIn: null }],
    "/api/stats": [
      200,
      statsOf({
        habit: { expectedToday: false, trainedToday: true, missState: "none", reasons: [] },
      }),
    ],
    "/api/sessions/today": [200, []],
  });
  renderAt("/");
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  expect(await within(list).findByText("đang tập dở")).toBeInTheDocument();
  expect(within(list).queryByText("đã xong")).toBeNull();
  expect(
    within(list).getByText("Buổi tập đang dở. Vào tiếp khi bạn sẵn sàng."),
  ).toBeInTheDocument();
});

// Letters only Vietnamese spelling uses: none may be left in what Hôm nay's own cards say.
const VI_MARK = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

it("speaks English on Hôm nay when English is on", async () => {
  setLangForTest("en");
  try {
    signIn();
    const today = localDate(new Date());
    mockFetch({
      "/api/me": [200, { user: OWNER }],
      "/api/profile": [200, { profile: { sex: "male" } }],
      "/api/targets/today": [
        200,
        {
          ...TARGETS,
          day: today,
          weighIn: { day: today, kg: 60.4, status: "ok" },
          lastWeighIn: { day: today, kg: 60.4, status: "ok" },
        },
      ],
      "/api/stats": [
        200,
        statsOf({
          streakWeeks: 2,
          habit: { expectedToday: true, trainedToday: false, missState: "none", reasons: [] },
        }),
      ],
      "/api/food/today": [
        200,
        {
          day: today,
          items: [],
          totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0, approx: false },
        },
      ],
      "/api/sessions/today": [200, []],
      "/api/sessions/next": [200, { slotKey: "upper_a", plan: planOf(["barbell-bench-press"]) }],
    });
    renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Today" })).toBeInTheDocument();

    const list = await screen.findByRole("region", { name: "To do" });
    await within(list).findByText("Work out today");
    expect(
      within(list).getByText(
        "Workout day. Log last night's sleep so Forge knows if you're up for it.",
      ),
    ).toBeInTheDocument();
    expect(within(list).getByText("Weigh in after waking")).toBeInTheDocument();
    expect(within(list).getByText("1/5 done")).toBeInTheDocument();

    const rings = screen.getByRole("region", { name: "Targets" });
    expect(within(rings).getByText("Calories are estimates.")).toBeInTheDocument();
    expect(within(rings).getByRole("progressbar", { name: "Calories today" })).toBeInTheDocument();
    expect(await within(rings).findByText("3 more workouts planned")).toBeInTheDocument();
    expect(within(rings).getByText("Workouts this week", { selector: "dt" })).toBeInTheDocument();

    const streak = await screen.findByRole("region", { name: "Weekly streak" });
    expect(within(streak).getByText("weeks")).toBeInTheDocument();
    expect(within(streak).getByText("3 workouts a week keep it")).toBeInTheDocument();
    const weight = await screen.findByRole("region", { name: "Weight" });
    expect(within(weight).getByText(/^Average 60[.,]2 kg$/)).toBeInTheDocument();

    expect(await screen.findByRole("button", { name: "Start" })).toBeInTheDocument();
    expect(screen.getByText("1 exercise · about 58 min")).toBeInTheDocument();

    for (const region of [list, rings, streak, weight])
      expect(region.textContent, region.textContent ?? "").not.toMatch(VI_MARK);

    fireEvent.click(within(rings).getByRole("button", { name: "Target details" }));
    const details = await screen.findByRole("dialog", { name: "Target details" });
    expect(within(details).getByText(/^2[.,]360 kcal target, split into:$/)).toBeInTheDocument();
    expect(within(details).getByText("Protein 160 g")).toBeInTheDocument();
    expect(within(details).getByText("How Forge sets today's targets")).toBeInTheDocument();
    expect(details.textContent).not.toMatch(VI_MARK);
  } finally {
    setLangForTest("vi");
  }
});

describe("Việc cần làm on a marked day", () => {
  const done = { weighIn: null, sleepMinutes: 450 };
  /** Everything else ticked: protein and calories from a meal over the targets. */
  const FULL = {
    items: [{ ...MEAL, kcal: 9000, proteinG: 900 }],
    totals: { kcal: 9000, proteinG: 900, fatG: 0, carbG: 0, approx: false },
  };
  const open = (over: Partial<TodayTargets>, stats: Record<string, unknown>, sessions: unknown[]) =>
    openToday(over, [MEAL], "/", {
      "/api/food/today": [200, { ...FULL, day: localDate(new Date()) }],
      "/api/stats": [
        200,
        statsOf({
          habit: { expectedToday: false, trainedToday: false, missState: "none", reasons: [] },
          ...stats,
        }),
      ],
      "/api/sessions/today": [200, sessions],
    });

  it("asks no weigh-in that nothing would use, and a day away can still be all done", async () => {
    open({ ...done, dayFlag: "travel" }, {}, []);
    const list = await screen.findByRole("region", { name: "Việc cần làm" });
    expect(await within(list).findByText("3/3 xong")).toBeInTheDocument();
    expect(within(list).getByText("hôm nay không cần")).toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: /Cân sau khi dậy/ })).toBeNull();
    expect(
      within(list).getByText("Xong hết việc hôm nay. Ngủ đủ 7 tiếng để mai cơ thể hồi phục."),
    ).toBeInTheDocument();
  });

  it("still ticks a weigh-in made anyway", async () => {
    const today = localDate(new Date());
    open({ ...done, dayFlag: "sick", weighIn: { day: today, kg: 60.4, status: "ok" } }, {}, []);
    const list = await screen.findByRole("region", { name: "Việc cần làm" });
    expect(await within(list).findByText("4/4 xong")).toBeInTheDocument();
  });

  it("keeps a session finished before the day was marked ill", async () => {
    const at = new Date().toISOString();
    open({ ...done, dayFlag: "sick" }, {}, [
      { id: "s1", status: "done", startedAt: at, finishedAt: at, nameVi: "Thân trên A" },
    ]);
    const list = await screen.findByRole("region", { name: "Việc cần làm" });
    expect(await within(list).findByText("đã xong")).toBeInTheDocument();
    expect(within(list).queryByText("không cần tập")).toBeNull();
    expect(within(list).getByText("4/4 xong")).toBeInTheDocument();
    expect(
      within(list).getByText("Đã tập xong. Giờ nghỉ cho khoẻ, ăn đủ và ngủ sớm."),
    ).toBeInTheDocument();
  });

  it("names the kind marked, whichever it is, on Chỉ tiêu hôm nay", async () => {
    open({ ...done, dayFlag: "other" }, {}, []);
    expect(await screen.findByText("Hôm nay bạn đánh dấu: Nghỉ vì việc khác.")).toBeInTheDocument();
  });
});

it("says when a wake time still to come goes under the night before", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-04T05:07:00+07:00"));
  try {
    openToday();
    const list = await screen.findByRole("region", { name: "Việc cần làm" });
    fireEvent.click(await within(list).findByRole("button", { name: /Ghi giấc ngủ đêm qua/ }));
    const sheet = await screen.findByRole("dialog", { name: "Ghi giấc ngủ" });
    const wake = within(sheet).getByLabelText("Thức dậy");
    const NOTE = "Giờ dậy chưa tới nên Forge sẽ ghi cho đêm trước.";
    fireEvent.change(wake, { target: { value: "09:00" } });
    expect(within(sheet).getByText(NOTE)).toBeInTheDocument();
    fireEvent.change(wake, { target: { value: "05:00" } });
    expect(within(sheet).queryByText(NOTE)).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it("in Chỉ cần cân asks for no food: the week's weigh-ins, the trend and the change in a usual dish", async () => {
  const today = localDate(new Date());
  openToday(
    {
      logFood: false,
      recentWeighIns: [{ day: today, kg: 56.8, status: "ok" }],
      trendKg: 56.74,
      rateKgPerWeek: 0.2,
      weekChange: { fromKcal: 2360, toKcal: 2480, undone: false },
    },
    [],
    "/",
    {
      "/api/food/recent": [
        200,
        {
          items: [
            {
              foodId: null,
              name: "Bún bò Huế",
              size: null,
              quantity: 1,
              kcal: 550,
              proteinG: 27,
              fatG: 16,
              carbG: 70,
              estimate: true,
            },
            {
              foodId: null,
              name: "Bánh mì đen",
              size: null,
              quantity: 1,
              kcal: 119,
              proteinG: 4,
              fatG: 1,
              carbG: 23,
              estimate: true,
            },
          ],
        },
      ],
    },
  );
  const week = await screen.findByRole("region", { name: "Tuần này" });
  expect(within(week).getByText("1/4 lần")).toBeInTheDocument();
  expect(
    within(week).getByText("Thêm 3 lần nữa thì thứ Hai Forge chỉnh được calo."),
  ).toBeInTheDocument();
  expect(within(week).getByText("56,7 kg")).toBeInTheDocument();
  expect(within(week).getByText("đang tăng 0,2 kg mỗi tuần")).toBeInTheDocument();
  expect(
    await within(week).findByText("Thứ Hai Forge tăng 120 kcal: khoảng thêm Bánh mì đen mỗi ngày."),
  ).toBeInTheDocument();
  // No rings, no food rows, no empty meals card asking for a first meal.
  expect(screen.queryByRole("region", { name: "Chỉ tiêu" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Bữa ăn" })).toBeNull();
  const list = await screen.findByRole("region", { name: "Việc cần làm" });
  expect(within(list).queryByText("Ăn đủ đạm")).toBeNull();
  expect(within(list).queryByText("Ăn đủ calo")).toBeNull();
  // Once the week's stats are in, the session is the third thing; no food row is counted.
  expect(await within(list).findByText("0/3 xong")).toBeInTheDocument();
  expect(within(list).queryByText("Ăn đủ đạm")).toBeNull();
  expect(screen.queryByText(/Ghi bữa đầu tiên/)).toBeNull();
});
