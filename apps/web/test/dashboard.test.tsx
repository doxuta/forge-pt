import type { PlannedExercise, PlannedSession, TodayTargets } from "@forge/engine";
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
  return { card: await screen.findByRole("region", { name: "Chi tiết chỉ tiêu" }), unmount };
}

const weightCard = () => screen.findByRole("region", { name: "Cân nặng" });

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

it("draws this week's sessions against the plan, with the streak line as a tick", async () => {
  signIn();
  // A 4-session plan: 3 keep the streak. A copy saved before `planned` has only the 3.
  const cases = [
    { done: 1, planned: 4, now: "1", laps: ["75", null], left: "Còn 3 buổi theo kế hoạch" },
    { done: 5, planned: 4, now: "4", laps: ["0", "75"], left: "Đủ buổi tuần này" },
    { done: 0, planned: 4, now: "0", laps: [null, null], left: "Còn 4 buổi theo kế hoạch" },
    {
      done: 1,
      planned: undefined,
      now: "1",
      laps: ["66.7", null],
      left: "Còn 2 buổi theo kế hoạch",
    },
  ];
  for (const { done, planned, now, laps, left } of cases) {
    mockFetch({
      "/api/me": [200, { user: OWNER }],
      "/api/stats": [200, statsOf({ thisWeekDone: done, weekTarget: 3, planned, totalDone: done })],
    });
    const { unmount } = renderAt("/");
    const card = await screen.findByRole("region", { name: "Tóm tắt" });
    const ring = await within(card).findByRole("progressbar", { name: "Buổi tập tuần này" });
    await waitFor(() => expect(ring).toHaveAttribute("aria-valuenow", now));
    const goal = planned ?? 3;
    expect(ring).toHaveAttribute("aria-valuemin", "0");
    expect(ring).toHaveAttribute("aria-valuemax", String(goal));
    expect(ring).toHaveAttribute(
      "aria-valuetext",
      `${done} trên ${goal} buổi, đủ 3 buổi là giữ chuỗi`,
    );
    expect(ring.querySelector("[data-mark]") !== null).toBe(planned === 4);
    // pathLength 100: each lap is drawn by its dash offset, and nothing at 0.
    const arc = (lap: 1 | 2) =>
      ring.querySelector(`[data-arc="${lap}"]`)?.getAttribute("stroke-dashoffset") ?? null;
    expect([arc(1), arc(2)]).toEqual(laps);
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

it("draws this week's minutes as seven columns, and the streak in weeks", async () => {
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
  const week = await screen.findByRole("region", { name: "Tuần này" });
  expect(within(week).getByText("142")).toBeInTheDocument();
  const chart = within(week).getByRole("img");
  expect(chart).toHaveAccessibleName(
    "thứ Hai 52 phút, thứ Ba chưa có, thứ Tư 90 phút, thứ Năm chưa có, thứ Sáu chưa có, thứ Bảy chưa có, Chủ nhật chưa có",
  );
  // Two days with minutes are columns; the five empty days are dots.
  expect(chart.querySelectorAll("rect")).toHaveLength(2);
  expect(chart.querySelectorAll("circle")).toHaveLength(5);
  const streak = screen.getByRole("region", { name: "Chuỗi tuần" });
  expect(within(streak).getByText("3")).toBeInTheDocument();
  // The last six weeks as flames and dots, said in words too.
  expect(
    within(streak).getByRole("img", { name: "6 tuần qua: 3 tuần đủ 3 buổi" }),
  ).toBeInTheDocument();
  expect(within(streak).getByText("tuần liền")).toBeInTheDocument();
  expect(
    within(streak).getByText("Tập đủ 3 buổi một tuần là chuỗi dài thêm 1 tuần."),
  ).toBeInTheDocument();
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
  // Targets only: what was eaten and what is left live in "Tóm tắt".
  expect(card.textContent).not.toMatch(/đã ăn|còn lại/i);
});

it("leads with the number last typed, then the average and which way it is heading", async () => {
  const cases: [number | null, string | null][] = [
    [0.18, "đang tăng 0,18 kg mỗi tuần"],
    [-0.4, "đang giảm 0,4 kg mỗi tuần"],
    [0.004, "gần như không đổi"],
    [null, null],
  ];
  for (const [rate, text] of cases) {
    const { unmount } = await openWithTargets({ ...TARGETS, rateKgPerWeek: rate });
    const card = await weightCard();
    expect(within(card).getByText("Hôm nay")).toBeInTheDocument();
    expect(within(card).getByText("60,4")).toBeInTheDocument();
    expect(within(card).getByText("Cân nặng trung bình: 60,2 kg")).toBeInTheDocument();
    expect(
      within(card).getByText(/^Trung bình của nhiều ngày, nên nó đi chậm hơn số trên cân/),
    ).toBeInTheDocument();
    if (text) expect(within(card).getByText(text)).toBeInTheDocument();
    else expect(within(card).queryByText(/mỗi tuần|không đổi/)).toBeNull();
    expect(within(card).getByRole("button", { name: "Sửa cân nặng hôm nay" })).toBeInTheDocument();
    unmount();
  }
});

it("says the average started again at a confirmed jump, until it has a week of weigh-ins", async () => {
  // The owner's case: six weigh-ins near 70 kg, then 56 kg confirmed today.
  const day = TARGETS.day;
  const old = ["10-27", "10-28", "10-29", "10-30", "10-31", "11-01"].map((d, i) => ({
    day: `2026-${d}`,
    kg: 70 - i * 0.1,
    status: "ok" as const,
  }));
  const jump = { day, kg: 56, status: "confirmed" as const };
  await openWithTargets({
    ...TARGETS,
    weighIn: jump,
    lastWeighIn: jump,
    recentWeighIns: [...old, jump],
    trendKg: 56,
    rateKgPerWeek: null,
  });
  const card = await weightCard();
  expect(within(card).getByText("Cân nặng trung bình: 56 kg")).toBeInTheDocument();
  expect(
    within(card).getByText(
      "Tính lại từ 56 kg vì bạn đã xác nhận số này hôm nay. Từ giờ trung bình sẽ đi chậm theo các lần cân mới.",
    ),
  ).toBeInTheDocument();
  expect(within(card).queryByText(/^Trung bình của nhiều ngày/)).toBeNull();
});

it("goes back to the usual line once the new stretch has a week of weigh-ins", async () => {
  const days = ["10-26", "10-27", "10-28", "10-29", "10-30", "10-31", "11-01"];
  const recent = days.map((d, i) => ({
    day: `2026-${d}`,
    kg: 56 + i * 0.1,
    status: i === 0 ? ("confirmed" as const) : ("ok" as const),
  }));
  await openWithTargets({ ...TARGETS, recentWeighIns: recent });
  const card = await weightCard();
  expect(within(card).getByText(/^Trung bình của nhiều ngày/)).toBeInTheDocument();
  expect(within(card).queryByText(/^Tính lại từ/)).toBeNull();
});

it("shows an older weigh-in with its date, and one left out as waiting for a yes", async () => {
  const left = { day: "2026-10-27", kg: 56, status: "excluded" } as const;
  await openWithTargets({ ...TARGETS, weighIn: null, lastWeighIn: left, trendKg: 68.6 });
  const card = await weightCard();
  expect(within(card).getByText("Lần cân gần nhất · 27/10")).toBeInTheDocument();
  // An older day cannot be confirmed any more: the tap says to weigh again this morning.
  fireEvent.click(within(card).getByRole("button", { name: /Chạm để xác nhận/ }));
  const sheet = await screen.findByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  expect(
    within(sheet).getByText(
      "Lần cân ngày 27/10 (56 kg) chưa được tính vào trung bình. Hãy cân lại sáng nay rồi nhập số mới.",
    ),
  ).toBeInTheDocument();
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("");
});

it("hides every number of the nutrition card under Ẩn số, the bar's split too", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const { card } = await openWithTargets(TARGETS);
  expect(await within(card).findByRole("button", { name: "Hiện số" })).toBeInTheDocument();
  expect(within(card).getByText("Đạm ••• g")).toBeInTheDocument();
  expect(card.textContent).not.toMatch(/\d/);
  // The weight card too: the number, the average and its rate, and no 30-day line at all.
  const weight = await weightCard();
  expect(within(weight).getByText("Cân nặng trung bình: ••• kg")).toBeInTheDocument();
  expect(within(weight).getByText("đang tăng ••• kg mỗi tuần")).toBeInTheDocument();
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

it("opens every quick action from Hôm nay", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/");
  const quick = await screen.findByRole("region", { name: "Lối tắt" });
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
    ["Nhập cân nặng", "Nhập cân nặng hôm nay", "Cân nặng (kg)"],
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
  const quick = await screen.findByRole("region", { name: "Lối tắt" });
  const tile = await within(quick).findByRole("button", { name: "Sửa cân nặng" });
  // Its icon on the same line as its neighbours', and every tile as tall as its row.
  for (const t of within(quick).getAllByRole("button")) {
    expect(t).toHaveClass("justify-start", "h-full");
    expect(t.childNodes).toHaveLength(2);
  }
  fireEvent.click(tile);
  const sheet = await screen.findByRole("dialog", { name: "Sửa cân nặng hôm nay" });
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("60,4");
});

it("previews every exercise of the next session with its sets, photos and guide", async () => {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/sessions/next": [
      200,
      { slotKey: "upper_a", plan: planOf(["barbell-bench-press", "barbell-row"]) },
    ],
  });
  renderAt("/");
  const preview = await screen.findByRole("region", { name: "Các bài trong buổi" });
  const rows = within(preview).getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(within(rows[0] as HTMLElement).getByText("1 hiệp · 6–10 lần · 40 kg")).toBeInTheDocument();
  expect(within(rows[0] as HTMLElement).getAllByRole("img").length).toBeGreaterThan(0);
  const guide = within(rows[1] as HTMLElement).getByRole("button", { name: /^Hướng dẫn – / });
  fireEvent.click(guide);
  expect(
    await screen.findByRole("dialog", { name: guide.getAttribute("aria-label") as string }),
  ).toBeInTheDocument();
});
