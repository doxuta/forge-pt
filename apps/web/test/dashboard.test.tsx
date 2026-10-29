import type { PlannedExercise, PlannedSession, TodayTargets } from "@forge/engine";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { dayLabel, greeting } from "../src/lib/today.ts";
import { calledPaths, mockFetch, pathOf, renderAt } from "./utils.tsx";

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
  surplusHeld: false,
  warnings: [],
  weighIn: { day: "2026-10-29", kg: 60.4, status: "ok" },
  lastWeighIn: { day: "2026-10-29", kg: 60.4, status: "ok" },
  recentWeighIns: [{ day: "2026-10-29", kg: 60.4, status: "ok" }],
  trendKg: 60.2,
  rateKgPerWeek: 0.18,
  intake: null,
  reasons: [],
};

async function openWithTargets(targets: TodayTargets) {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, targets],
  });
  const { unmount } = renderAt("/");
  return { card: await screen.findByRole("region", { name: "Chỉ tiêu hôm nay" }), unmount };
}

it("names the day and greets by the hour, both in Vietnam time", () => {
  expect(dayLabel(new Date("2026-10-29T03:00:00Z"))).toBe("Thứ Năm, 29/10");
  // 00:30 on Monday 2 November in Vietnam is still Sunday in UTC.
  expect(dayLabel(new Date("2026-11-01T17:30:00Z"))).toBe("Thứ Hai, 02/11");
  expect(dayLabel(new Date("2026-11-01T03:00:00Z"))).toBe("Chủ nhật, 01/11");
  // h:30 in Vietnam (+07).
  const at = (h: number) => new Date(Date.UTC(2026, 9, 29, (h + 17) % 24, 30));
  expect([3, 4, 10, 11, 12, 13, 17, 18, 23].map((h) => greeting(at(h)))).toEqual([
    "Chào buổi tối",
    "Chào buổi sáng",
    "Chào buổi sáng",
    "Chào buổi trưa",
    "Chào buổi trưa",
    "Chào buổi chiều",
    "Chào buổi chiều",
    "Chào buổi tối",
    "Chào buổi tối",
  ]);
});

it("heads Hôm nay with the date and a greeting by name", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/");
  expect(await screen.findByRole("heading", { level: 1, name: "Hôm nay" })).toBeInTheDocument();
  const now = new Date();
  expect(screen.getByText(dayLabel(now))).toBeInTheDocument();
  expect(screen.getByText(`${greeting(now)}, Tài.`)).toBeInTheDocument();
});

it("draws this week's sessions as a ring, full once the target is met", async () => {
  signIn();
  const cases = [
    { done: 1, target: 3, now: "1", arc: "33.3 100" },
    { done: 4, target: 3, now: "3", arc: "100 100" },
    { done: 0, target: 3, now: "0", arc: null },
    { done: 0, target: 0, now: "0", arc: null },
  ];
  for (const { done, target, now, arc } of cases) {
    mockFetch({
      "/api/me": [200, { user: OWNER }],
      "/api/stats": [
        200,
        { streakWeeks: 0, thisWeekDone: done, weekTarget: target, totalDone: done, habit: null },
      ],
    });
    const { unmount } = renderAt("/");
    const ring = await screen.findByRole("progressbar", { name: "Buổi tập tuần này" });
    expect(ring).toHaveAttribute("aria-valuemin", "0");
    expect(ring).toHaveAttribute("aria-valuemax", String(target));
    expect(ring).toHaveAttribute("aria-valuenow", now);
    expect(ring).toHaveAttribute("aria-valuetext", `${done}/${target} buổi`);
    // pathLength 100: the dash is the share of the target, never past a full turn.
    const drawn = ring.querySelector("[data-arc]");
    if (arc === null) expect(drawn).toBeNull();
    else expect(drawn).toHaveAttribute("stroke-dasharray", arc);
    expect(screen.getByText(`Tuần này ${done}/${target} buổi`)).toBeInTheDocument();
    unmount();
  }
});

it("holds the week card's place while the stats load, and drops it on an error", async () => {
  signIn();
  const stats = { streakWeeks: 0, thisWeekDone: 1, weekTarget: 3, totalDone: 1, habit: null };
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const fetchMock = mockFetch({ "/api/me": [200, { user: OWNER }], "/api/stats": [200, stats] });
  const plain = fetchMock.getMockImplementation();
  fetchMock.mockImplementation(async (input, init) => {
    if (pathOf(input) === "/api/stats") await gate;
    return (plain as NonNullable<typeof plain>)(input, init);
  });
  const first = renderAt("/");
  expect(await screen.findByTestId("week-card-placeholder")).toBeInTheDocument();
  expect(screen.queryByRole("progressbar", { name: "Buổi tập tuần này" })).toBeNull();
  release();
  expect(await screen.findByRole("progressbar", { name: "Buổi tập tuần này" })).toBeInTheDocument();
  expect(screen.queryByTestId("week-card-placeholder")).toBeNull();
  first.unmount();

  const failing = mockFetch({ "/api/me": [200, { user: OWNER }], "/api/stats": [500, {}] });
  renderAt("/");
  await waitFor(() => expect(calledPaths(failing)).toContain("/api/stats"));
  await waitFor(() => expect(screen.queryByTestId("week-card-placeholder")).toBeNull());
  expect(screen.queryByRole("progressbar", { name: "Buổi tập tuần này" })).toBeNull();
});

it("drops the week placeholder at the first failed try, not after every retry", async () => {
  signIn();
  const fetchMock = mockFetch({ "/api/me": [200, { user: OWNER }] }); // /api/stats: network error
  // The app's own retries (TanStack's default 3, 1 s apart and up).
  const queryClient = new QueryClient();
  renderAt("/", queryClient);
  await waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/stats"));
  await waitFor(() => expect(screen.queryByTestId("week-card-placeholder")).toBeNull());
  expect(queryClient.getQueryState(["stats"])?.status).toBe("pending");
  queryClient.clear();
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
  expect(within(hero).getByText("Khoảng 58 phút · 4 bài")).toBeInTheDocument();
  // Each primary muscle once, in the order the session reaches it.
  const chips = within(hero).getByRole("list", { name: "Nhóm cơ chính" });
  expect(
    within(chips)
      .getAllByRole("listitem")
      .map((li) => li.textContent),
  ).toEqual(["Ngực", "Lưng trên", "Xô", "Tay trước"]);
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
  expect(within(card).getByText("2360")).toBeInTheDocument();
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
  // Targets only: what was eaten and what is left live in "Ăn uống hôm nay".
  expect(card.textContent).not.toMatch(/đã ăn|còn lại/i);
});

it("says which way the trend weight is heading", async () => {
  const cases: [number | null, string | null][] = [
    [0.18, "tăng 0,18 kg mỗi tuần"],
    [-0.4, "giảm 0,4 kg mỗi tuần"],
    [0.004, "gần như không đổi"],
    [null, null],
  ];
  for (const [rate, text] of cases) {
    const { card, unmount } = await openWithTargets({ ...TARGETS, rateKgPerWeek: rate });
    expect(within(card).getByText("Cân xu hướng: 60,2 kg")).toBeInTheDocument();
    if (text) expect(within(card).getByText(text)).toBeInTheDocument();
    else expect(within(card).queryByText(/mỗi tuần|không đổi/)).toBeNull();
    unmount();
  }
});

it("hides every number of the nutrition card under Ẩn số, the bar's split too", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const { card } = await openWithTargets(TARGETS);
  expect(await within(card).findByRole("button", { name: "Hiện số" })).toBeInTheDocument();
  expect(within(card).getByText("Đạm ••• g")).toBeInTheDocument();
  expect(within(card).getByText("tăng ••• kg mỗi tuần")).toBeInTheDocument();
  expect(card.textContent).not.toMatch(/\d/);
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

it("opens every quick action from Hôm nay", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/");
  const quick = await screen.findByRole("region", { name: "Thao tác nhanh" });
  expect(within(quick).getByRole("link", { name: "Nếu… thì…" })).toHaveAttribute(
    "href",
    "/cai-dat#ke-hoach",
  );
  expect(within(quick).getByRole("link", { name: "Đồng hồ nghỉ" })).toHaveAttribute(
    "href",
    "/thu-nghiem",
  );
  // Thư viện is a tab: the six tiles start with logging a meal.
  expect(within(quick).queryByRole("link", { name: "Thư viện" })).toBeNull();
  expect(within(quick).getAllByRole("listitem")[0]).toHaveTextContent("Ghi bữa");
  // A one-number sheet opens on its field (outlined, so it shows on the white sheet).
  const tiles: [tile: string, sheet: string, field: string | null][] = [
    ["Ghi bữa", "Ghi bữa ăn", null],
    ["Cân hôm nay", "Cân hôm nay", "Cân nặng (kg)"],
    ["Ghi thể thao", "Ghi buổi thể thao", null],
    ["Đo vòng eo", "Đo vòng eo", "Vòng eo (cm)"],
  ];
  for (const [tile, sheet, field] of tiles) {
    const button = within(quick).getByRole("button", { name: tile });
    expect(button).toHaveAttribute("type", "button");
    fireEvent.click(button);
    const dialog = await screen.findByRole("dialog", { name: sheet });
    if (field) {
      const input = within(dialog).getByLabelText(field);
      expect(input).toHaveFocus();
      expect(input.closest(".k-list")).toHaveClass("border");
    } else expect(dialog).toHaveFocus();
    fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  }
  for (const el of [
    ...within(quick).getAllByRole("button"),
    ...within(quick).getAllByRole("link"),
  ]) {
    expect(el.className).toMatch(/min-h-/);
    // One flex item for the icon, one for the whole label: a label split into several items
    // stacks its words with the gap. Every tile fills its grid row, so a row shares one height.
    expect(el.childNodes).toHaveLength(2);
    expect(el).toHaveClass("h-full");
  }
});

it("labels the weigh-in tile like the card's button once today's weight is in", async () => {
  await openWithTargets(TARGETS); // weighIn is set
  const quick = await screen.findByRole("region", { name: "Thao tác nhanh" });
  const tile = await within(quick).findByRole("button", { name: "Sửa cân hôm nay" });
  // Short enough not to split "hôm nay", and its icon on the same line as its neighbours'.
  expect(within(tile).getByText("hôm nay")).toHaveClass("whitespace-nowrap");
  for (const t of within(quick).getAllByRole("button")) {
    expect(t).toHaveClass("justify-start", "h-full");
    expect(t.childNodes).toHaveLength(2);
  }
  fireEvent.click(within(quick).getByRole("button", { name: "Sửa cân hôm nay" }));
  const sheet = await screen.findByRole("dialog", { name: "Cân hôm nay" });
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("60,4");
});
