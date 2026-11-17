import { foodById } from "@forge/content/foods";
import {
  type FoodLogItem,
  type FoodSize,
  type FoodToday,
  foodTotals,
  mealOf,
  nutrientsFor,
  type RecentFood,
  type SyncOp,
  type TodayTargets,
} from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { openUserDb } from "../src/data/db.ts";
import { flushOutbox } from "../src/data/outbox.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { bodiesOf, mockFetch, pathOf, renderAt } from "./utils.tsx";

// The night owl's meals: dinner written down after midnight, a dish moved to the day it was eaten
// and given its real size, and a line the server refuses. The clock is always faked: what these
// screens do depends on the hour.

const DAY = "2026-11-11";
const YDAY = "2026-11-10";
const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

/** An instant at hh:mm on a Vietnam day (+07). */
const at = (hhmm: string, day = DAY) => new Date(`${day}T${hhmm}:00+07:00`).toISOString();

const TARGETS: TodayTargets = {
  day: DAY,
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
  weighIn: null,
  lastWeighIn: null,
  recentWeighIns: [],
  trendKg: null,
  rateKgPerWeek: null,
  intake: null,
  reasons: [],
};

const dish = (foodId: string, size: FoodSize = "M", quantity = 1): RecentFood => {
  const food = foodById(foodId)!;
  return {
    foodId,
    name: food.nameVi,
    size,
    quantity,
    ...nutrientsFor(food, size, quantity),
    estimate: !food.verified,
  };
};
const eaten = (line: RecentFood, hhmm: string, day = DAY): FoodLogItem => ({
  ...line,
  id: crypto.randomUUID(),
  loggedAt: at(hhmm, day),
});
const dayOf = (day: string, items: FoodLogItem[]): FoodToday => ({
  day,
  items,
  totals: foodTotals(items),
});

type Reply = [number, unknown] | ((init?: RequestInit) => [number, unknown]);

/** Hôm nay with the clock at `hhmm` on DAY; /api/sync is left out unless given, so ops stay queued. */
function openAt(hhmm: string, routes: Record<string, Reply> = {}) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(at(hhmm)) });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, TARGETS],
    "/api/food/today": [200, dayOf(DAY, [])],
    "/api/food/day": [200, dayOf(YDAY, [])],
    "/api/food/recent": [200, { items: [dish("pho-bo")] }],
    "/api/food/mine": [200, { items: [] }],
    ...routes,
  });
  return { fetchMock, ...renderAt("/") };
}

afterEach(() => {
  vi.useRealTimers();
  setLangForTest("vi");
});

const mealsCard = (name = "Bữa ăn") => screen.findByRole("region", { name });
const queued = async (): Promise<SyncOp[]> =>
  (await openUserDb("u1").outbox.toArray()).map((row) => row.op);

async function openSheet() {
  fireEvent.click(await screen.findByRole("button", { name: "Ghi" }));
  const menu = await screen.findByRole("dialog", { name: "Ghi" });
  fireEvent.click(within(menu).getByRole("button", { name: "Ghi bữa ăn" }));
  return screen.findByRole("dialog", { name: "Ghi bữa ăn" });
}
async function tapChip(sheet: HTMLElement) {
  const chips = await within(sheet).findByRole("list", { name: "Món quen" });
  fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}
const LATE_NOTE = "Đã qua nửa đêm nên Forge ghi cho tối hôm qua.";

it("opens on Hôm qua at a dinner hour at 00:30, and a Món quen chip lands there in one tap", async () => {
  openAt("00:30");
  const sheet = await openSheet();
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm qua");
  const time = within(sheet).getByLabelText("Giờ ăn");
  expect(time).toHaveValue("21:00");
  // Any time of yesterday has come.
  expect(time).not.toHaveAttribute("max");
  expect(within(sheet).queryByRole("alert")).toBeNull();
  expect(within(sheet).getByText(LATE_NOTE)).toBeInTheDocument();

  await tapChip(sheet);
  const ops = await queued();
  expect(ops).toEqual([
    expect.objectContaining({
      op: "food.log",
      foodId: "pho-bo",
      day: YDAY,
      loggedAt: at("21:00", YDAY),
    }),
  ]);
  expect(mealOf(at("21:00", YDAY))).toBe("toi");
  // The note says where it went: today's card does not show it.
  expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm Phở bò cho hôm qua.");
  expect(within(await mealsCard()).getByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
});

it("switches to today in one tap, and back", async () => {
  openAt("00:30");
  const sheet = await openSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Chuyển sang hôm nay" }));
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm nay");
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("00:30");
  expect(within(sheet).queryByText(LATE_NOTE)).toBeNull();
  expect(within(sheet).queryByRole("alert")).toBeNull();

  fireEvent.click(within(sheet).getByRole("button", { name: "Chuyển sang hôm qua" }));
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("21:00");
  fireEvent.click(within(sheet).getByRole("button", { name: "Chuyển sang hôm nay" }));
  await tapChip(sheet);
  expect(await queued()).toEqual([
    expect.objectContaining({ op: "food.log", day: DAY, loggedAt: at("00:30") }),
  ]);
  expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm Phở bò, khoảng 485 kcal.");
});

it("still opens on Hôm qua at 03:59", async () => {
  openAt("03:59");
  const sheet = await openSheet();
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm qua");
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("21:00");
  // 04:00 comes with the sheet open: what it showed is what the tap logs.
  vi.setSystemTime(new Date(at("04:01")));
  await tapChip(sheet);
  expect(await queued()).toEqual([
    expect.objectContaining({ day: YDAY, loggedAt: at("21:00", YDAY) }),
  ]);
});

it("opens on Hôm nay at the clock's time from 04:00, with no note", async () => {
  openAt("04:00");
  const sheet = await openSheet();
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm nay");
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("04:00");
  expect(within(sheet).queryByText(LATE_NOTE)).toBeNull();
  // Yesterday is still one tap away, at the clock's time as before.
  fireEvent.click(within(sheet).getByRole("button", { name: "Chuyển sang hôm qua" }));
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("04:00");
  expect(within(sheet).queryByText(LATE_NOTE)).toBeNull();
});

it("opens the meal sheet on the day the meals card shows", async () => {
  openAt("12:00");
  const meals = await mealsCard();
  expect(await within(meals).findByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
  fireEvent.change(within(meals).getByLabelText("Ngày"), { target: { value: YDAY } });
  expect(await within(meals).findByText("Chưa ghi món nào ngày này.")).toBeInTheDocument();

  let sheet = await openSheet();
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm qua");
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("12:00");
  await tapChip(sheet);
  expect(await queued()).toEqual([
    expect.objectContaining({ day: YDAY, loggedAt: at("12:00", YDAY) }),
  ]);
  expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm Phở bò cho hôm qua.");
  // The card he is looking at shows it.
  expect(await within(meals).findByRole("button", { name: /^Phở bò/ })).toBeInTheDocument();

  // Back on today, the sheet opens on today again.
  fireEvent.change(within(meals).getByLabelText("Ngày"), { target: { value: DAY } });
  sheet = await openSheet();
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm nay");
});

it('shows a day marked "ăn đủ" as his word, with no dish made up, and takes the mark back', async () => {
  const marked = { ...TARGETS, dayMarks: [{ day: YDAY, food: true, sleep: false }] };
  const { fetchMock } = openAt("12:00", {
    "/api/targets/today": [200, marked],
    "/api/day-marks": [200, { ...TARGETS, dayMarks: [] }],
  });
  const meals = await mealsCard();
  fireEvent.change(within(meals).getByLabelText("Ngày"), { target: { value: YDAY } });
  expect(
    await within(meals).findByText(
      "Bạn đã đánh dấu ngày này ăn đủ chỉ tiêu. Không có món nào được ghi.",
    ),
  ).toBeInTheDocument();
  fireEvent.click(within(meals).getByRole("button", { name: "Bỏ đánh dấu" }));
  await waitFor(() =>
    expect(bodiesOf(fetchMock, "PUT", "/api/day-marks")).toEqual([{ days: [YDAY], food: false }]),
  );
  expect(await within(meals).findByText("Chưa ghi món nào ngày này.")).toBeInTheDocument();
});

it("moves a logged dish to yesterday as an L in three taps, and syncs it once", async () => {
  const pho = eaten(dish("pho-bo"), "00:40");
  const { fetchMock } = openAt("00:45", { "/api/food/today": [200, dayOf(DAY, [pho])] });
  const meals = await mealsCard();
  fireEvent.click(await within(meals).findByRole("button", { name: /^Phở bò/ }));
  const sheet = await screen.findByRole("dialog", { name: "Phở bò" });
  const save = within(sheet).getByRole("button", { name: "Lưu" });
  expect(save).toBeDisabled();
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm nay");

  // Tap 1: the size, once the dish list has loaded.
  const sizes = within(sheet).getByRole("group", { name: "Cỡ phần" });
  expect(within(sizes).getByRole("radio", { name: "M" })).toBeChecked();
  await waitFor(() => expect(within(sizes).getByRole("radio", { name: "L" })).toBeEnabled());
  fireEvent.click(within(sizes).getByRole("radio", { name: "L" }));
  const large = nutrientsFor(foodById("pho-bo")!, "L", 1);
  expect(sheet).toHaveTextContent(`L × 1 · ${large.kcal} kcal`);
  // Tap 2: the day. 00:40 moved back a day is last night's dinner, not yesterday's breakfast.
  fireEvent.click(within(sheet).getByRole("button", { name: "Chuyển sang hôm qua" }));
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm qua");
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("21:00");
  expect(within(sheet).queryByRole("alert")).toBeNull();
  // Tap 3.
  fireEvent.click(save);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  const [edit, ...rest] = await queued();
  expect(rest).toEqual([]);
  expect(edit).toMatchObject({
    op: "food.log",
    replaces: pho.id,
    foodId: "pho-bo",
    size: "L",
    quantity: 1,
    kcal: large.kcal,
    proteinG: large.proteinG,
    day: YDAY,
    loggedAt: at("21:00", YDAY),
  });
  expect(await screen.findByRole("status")).toHaveTextContent("Đã chuyển Phở bò sang hôm qua.");
  expect(await within(meals).findByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();

  // Made with no signal: once the server answers, the edit goes up once and never again.
  const tried = bodiesOf(fetchMock, "POST", "/api/sync").length;
  const plain = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) =>
    pathOf(input) === "/api/sync"
      ? Response.json({ applied: 1, duplicates: 0, rejected: [] })
      : plain(input, init),
  );
  await flushOutbox();
  await flushOutbox();
  const sent = bodiesOf(fetchMock, "POST", "/api/sync").slice(tried);
  expect(sent.flatMap((body) => body.ops)).toEqual([edit]);
  expect(await queued()).toEqual([]);
});

it("puts a moved dish back on its day and size with Hoàn tác", async () => {
  const pho = eaten(dish("pho-bo"), "00:40");
  openAt("00:45", { "/api/food/today": [200, dayOf(DAY, [pho])] });
  const meals = await mealsCard();
  fireEvent.click(await within(meals).findByRole("button", { name: /^Phở bò/ }));
  const sheet = await screen.findByRole("dialog", { name: "Phở bò" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Chuyển sang hôm qua" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const [edit] = await queued();

  fireEvent.click(
    within(await screen.findByRole("status")).getByRole("button", { name: "Hoàn tác" }),
  );
  await waitFor(async () => expect(await queued()).toHaveLength(2));
  expect((await queued()).at(-1)).toMatchObject({
    op: "food.log",
    replaces: edit?.id,
    size: "M",
    day: DAY,
    loggedAt: pho.loggedAt,
  });
  expect(await within(meals).findByRole("button", { name: /^Phở bò/ })).toHaveTextContent("00:40");
});

it("judges a typed time on the day picked: 20:30 is refused on today and taken on yesterday", async () => {
  const pho = eaten(dish("pho-bo"), "00:40");
  openAt("00:45", { "/api/food/today": [200, dayOf(DAY, [pho])] });
  fireEvent.click(await within(await mealsCard()).findByRole("button", { name: /^Phở bò/ }));
  const sheet = await screen.findByRole("dialog", { name: "Phở bò" });
  const save = within(sheet).getByRole("button", { name: "Lưu" });
  fireEvent.change(within(sheet).getByLabelText("Giờ ăn"), { target: { value: "20:30" } });
  expect(within(sheet).getByRole("alert")).toHaveTextContent("Giờ này chưa tới.");
  expect(save).toBeDisabled();

  // The day choice lists the same 8 days as the meal sheet; a typed time stays as typed.
  const day = within(sheet).getByLabelText("Ngày");
  expect(within(day).getAllByRole("option")).toHaveLength(8);
  fireEvent.change(day, { target: { value: YDAY } });
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("20:30");
  expect(within(sheet).queryByRole("alert")).toBeNull();
  fireEvent.click(save);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({
      replaces: pho.id,
      size: "M",
      day: YDAY,
      loggedAt: at("20:30", YDAY),
    }),
  ]);
});

it("moves a dish from yesterday to today at a time that has come", async () => {
  const dinner = eaten(dish("pho-bo"), "21:00", YDAY);
  openAt("00:45", { "/api/food/day": [200, dayOf(YDAY, [dinner])] });
  const meals = await mealsCard();
  fireEvent.change(await within(meals).findByLabelText("Ngày"), { target: { value: YDAY } });
  fireEvent.click(await within(meals).findByRole("button", { name: /^Phở bò/ }));
  const sheet = await screen.findByRole("dialog", { name: "Phở bò" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Chuyển sang hôm nay" }));
  // 21:00 of today is 20 hours away: it is filed at now.
  expect(within(sheet).getByLabelText("Giờ ăn")).toHaveValue("00:45");
  expect(within(sheet).queryByRole("alert")).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({ replaces: dinner.id, day: DAY, loggedAt: at("00:45") }),
  ]);
  expect(await screen.findByRole("status")).toHaveTextContent("Đã chuyển Phở bò sang hôm nay.");
});

it("offers no size for a dish typed in: its numbers are its size", async () => {
  const own: FoodLogItem = {
    id: crypto.randomUUID(),
    loggedAt: at("07:30"),
    foodId: null,
    name: "Cơm nhà",
    size: null,
    quantity: 1,
    kcal: 600,
    proteinG: 25,
    fatG: null,
    carbG: null,
    estimate: false,
  };
  openAt("12:00", { "/api/food/today": [200, dayOf(DAY, [own])] });
  fireEvent.click(await within(await mealsCard()).findByRole("button", { name: /^Cơm nhà/ }));
  const sheet = await screen.findByRole("dialog", { name: "Cơm nhà" });
  expect(within(sheet).queryByRole("group", { name: "Cỡ phần" })).toBeNull();
  expect(within(sheet).getByLabelText("Calo mỗi phần (kcal)")).toHaveValue("600");
  // Its day moves all the same.
  fireEvent.click(within(sheet).getByRole("button", { name: "Chuyển sang hôm qua" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({
      replaces: own.id,
      kcal: 600,
      day: YDAY,
      loggedAt: at("07:30", YDAY),
    }),
  ]);
});

/** A server that refuses every food.log it is sent, as it does a time over an hour ahead. */
const refusing = (init?: RequestInit): [number, unknown] => {
  const { ops } = JSON.parse(String(init?.body)) as { ops: SyncOp[] };
  const bad = ops.filter((op) => op.op === "food.log");
  return [
    200,
    {
      applied: ops.length - bad.length,
      duplicates: 0,
      rejected: bad.map((op) => ({ id: op.id, op: op.op, error: "invalid" })),
    },
  ];
};

it("says a dish the server refused was not saved, and keeps it in sight to send again or drop", async () => {
  let refuse = true;
  const { fetchMock } = openAt("12:00", {
    "/api/sync": (init) =>
      refuse ? refusing(init) : [200, { applied: 1, duplicates: 0, rejected: [] }],
  });
  const sheet = await openSheet();
  await tapChip(sheet);

  // The note stops saying "Đã thêm": no Hoàn tác for a line that never was.
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Chưa lưu được Phở bò. Món này chưa được tính.",
    ),
  );
  expect(within(screen.getByRole("status")).queryByRole("button", { name: "Hoàn tác" })).toBeNull();
  const meals = await mealsCard();
  const unsaved = await within(meals).findByRole("region", { name: "Chưa lưu được" });
  expect(unsaved).toHaveTextContent("Phở bò");
  expect(unsaved).toHaveTextContent("Hôm nay 12:00 · M × 1 · 485 kcal");
  expect(unsaved).toHaveTextContent("Máy chủ không nhận nên các món này chưa được tính");
  // Not a meal of the day, and not in its numbers.
  expect(within(meals).queryByRole("region", { name: "Bữa trưa" })).toBeNull();
  // A day with nothing counted reads "Ghi bữa đầu tiên" under 0 / 2.360 kcal (it read "Còn 2.360
  // kcal" before the polish pass): the refused dish has not moved the figure.
  const targets = within(await screen.findByRole("region", { name: "Chỉ tiêu" }));
  expect(targets.getByText("/ 2.360 kcal")).toBeInTheDocument();
  expect(targets.getByRole("button", { name: "Ghi bữa đầu tiên" })).toBeInTheDocument();
  const db = openUserDb("u1");
  expect(await db.deadLetter.count()).toBe(1);

  // Ghi lại: sent again under a new id; this time the server takes it.
  refuse = false;
  fireEvent.click(within(unsaved).getByRole("button", { name: "Ghi lại Phở bò" }));
  await waitFor(() =>
    expect(within(meals).queryByRole("region", { name: "Chưa lưu được" })).toBeNull(),
  );
  expect(await db.deadLetter.count()).toBe(0);
  const sent = bodiesOf(fetchMock, "POST", "/api/sync").flatMap((body) => body.ops as SyncOp[]);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({
    op: "food.log",
    foodId: "pho-bo",
    day: DAY,
    loggedAt: at("12:00"),
  });
  expect(sent[1]?.id).not.toBe(sent[0]?.id);
});

it("drops a refused dish on Bỏ without asking the server to delete what it never had", async () => {
  const { fetchMock } = openAt("12:00", { "/api/sync": refusing });
  await tapChip(await openSheet());
  const meals = await mealsCard();
  const unsaved = await within(meals).findByRole("region", { name: "Chưa lưu được" });
  fireEvent.click(within(unsaved).getByRole("button", { name: "Bỏ Phở bò" }));
  await waitFor(() =>
    expect(within(meals).queryByRole("region", { name: "Chưa lưu được" })).toBeNull(),
  );
  const db = openUserDb("u1");
  expect(await db.deadLetter.count()).toBe(0);
  expect(await queued()).toEqual([]);
  const sent = bodiesOf(fetchMock, "POST", "/api/sync").flatMap((body) => body.ops as SyncOp[]);
  expect(sent.map((op) => op.op)).toEqual(["food.log"]);
});

it("shows a refused dish found on this device when Hôm nay opens, whatever its day", async () => {
  const refused = eaten(dish("pho-bo"), "21:00", YDAY);
  const { id, loggedAt, ...line } = refused;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(at("12:00")) });
  await openUserDb("u1").deadLetter.add({
    op: { op: "food.log", id, loggedAt, day: YDAY, ...line },
    error: "invalid",
    at: Date.now(),
  });
  openAt("12:00");
  const unsaved = await within(await mealsCard()).findByRole("region", { name: "Chưa lưu được" });
  expect(unsaved).toHaveTextContent("Hôm qua 21:00 · M × 1 · 485 kcal");
});

it("speaks English on the late note, the day switch and a refused dish", async () => {
  setLangForTest("en");
  openAt("00:30", { "/api/sync": refusing });
  fireEvent.click(await screen.findByRole("button", { name: "Log" }));
  const menu = await screen.findByRole("dialog", { name: "Log" });
  fireEvent.click(within(menu).getByRole("button", { name: "Log meal" }));
  const sheet = await screen.findByRole("dialog", { name: "Log meal" });
  expect(
    within(sheet).getByText("It's past midnight, so Forge logs this for last night."),
  ).toBeInTheDocument();
  expect(within(sheet).getByRole("button", { name: "Switch to today" })).toBeInTheDocument();
  const chips = await within(sheet).findByRole("list", { name: "Recent" });
  fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't save Phở bò. It isn't counted yet.",
    ),
  );
  const unsaved = await screen.findByRole("region", { name: "Not saved" });
  expect(within(unsaved).getByRole("button", { name: "Send Phở bò again" })).toBeInTheDocument();
  expect(within(unsaved).getByRole("button", { name: "Drop Phở bò" })).toBeInTheDocument();
});
