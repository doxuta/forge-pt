import { foodById } from "@forge/content/foods";
import {
  addDays,
  type FoodLogItem,
  type FoodSize,
  type FoodToday,
  foodTotals,
  localDate,
  nutrientsFor,
  type RecentFood,
  type SyncOp,
  type TodayTargets,
} from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dishIcon } from "../src/components/food/MealsCard.tsx";
import { addedText, UNDO_NOTE_MS, UndoToast } from "../src/components/food/UndoToast.tsx";
import { BowlIcon, CupIcon, MealIcon, RiceIcon } from "../src/components/icons.tsx";
import { openUserDb } from "../src/data/db.ts";
import { foodTodayQueryOptions, mealOf } from "../src/data/food.ts";
import { enqueue, flushOutbox } from "../src/data/outbox.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { bodiesOf, fillShare, mockFetch, pathOf, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: true };
type Owner = typeof OWNER;

const TODAY = localDate(new Date());
const YESTERDAY = new Date(Date.parse(TODAY) - 86_400_000).toISOString().slice(0, 10);

// Every test runs at 12:00 today in Vietnam unless it sets its own clock (only Date is faked):
// before 04:00 the meal sheet opens on yesterday (test/food-night.test.tsx), and this suite, run
// at night, must still be about today's meals.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00+07:00`) });
});
afterEach(() => {
  vi.useRealTimers();
});

const TARGETS: TodayTargets = {
  day: TODAY,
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

/** An instant at hh:mm today in Vietnam (+07). */
const at = (hhmm: string, day = TODAY) => new Date(`${day}T${hhmm}:00+07:00`).toISOString();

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
const own = (name: string, kcal: number, proteinG: number): RecentFood => ({
  foodId: null,
  name,
  size: null,
  quantity: 1,
  kcal,
  proteinG,
  fatG: null,
  carbG: null,
  estimate: false,
});
const eaten = (line: RecentFood, hhmm: string): FoodLogItem => ({
  ...line,
  id: crypto.randomUUID(),
  loggedAt: at(hhmm),
});
const todayOf = (items: FoodLogItem[]): FoodToday => ({
  day: TODAY,
  items,
  totals: foodTotals(items),
});

type Reply = [number, unknown] | ((init?: RequestInit) => [number, unknown]);

function signIn(user: Owner = OWNER) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(user));
  localStorage.setItem("forge.hasProfile.u1", "1");
}

/** Hôm nay for a returning owner; /api/sync is left out, so every queued op stays queued. */
function openToday(routes: Record<string, Reply> = {}, user: Owner = OWNER) {
  signIn(user);
  const fetchMock = mockFetch({
    "/api/me": [200, { user }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, TARGETS],
    "/api/food/today": [200, todayOf([])],
    "/api/food/recent": [200, { items: [] }],
    "/api/food/mine": [200, { items: [] }],
    ...routes,
  });
  return { fetchMock, ...renderAt("/") };
}

const ringsCard = () => screen.findByRole("region", { name: "Chỉ tiêu" });
const mealsCard = () => screen.findByRole("region", { name: "Bữa ăn" });
// With nothing logged today the calorie line is no "Còn 2.360 kcal" (that reads "ate nothing"):
// it is the next step, a button that opens the meal sheet; the protein line says nothing is logged.
const FIRST_MEAL = "Ghi bữa đầu tiên";
const NOT_LOGGED = "Chưa ghi món nào";
const queued = async (): Promise<SyncOp[]> =>
  (await openUserDb("u1").outbox.toArray()).map((row) => row.op);
// The share of the target a bar fills; null when nothing is drawn.
const fillOf = fillShare;

// Logging goes through the + menu in the top bar.
async function openSheet() {
  fireEvent.click(await screen.findByRole("button", { name: "Ghi" }));
  const menu = await screen.findByRole("dialog", { name: "Ghi" });
  fireEvent.click(within(menu).getByRole("button", { name: "Ghi bữa ăn" }));
  return screen.findByRole("dialog", { name: "Ghi bữa ăn" });
}
const typeMeal = (sheet: HTMLElement, text: string) =>
  fireEvent.change(within(sheet).getByLabelText("Bạn đã ăn gì?"), { target: { value: text } });
const candidate = (sheet: HTMLElement, name: string) => within(sheet).findByRole("group", { name });

it("names the meal of a time in Vietnam: before 10:30, 14:30, 17:30, then evening", () => {
  expect(
    ["00:00", "10:29", "10:30", "14:29", "14:30", "17:29", "17:30", "23:59"].map((t) =>
      mealOf(at(t)),
    ),
  ).toEqual(["sang", "sang", "trua", "trua", "chieu", "chieu", "toi", "toi"]);
});

it("rings today's calories and protein against the targets and says what is left", async () => {
  const items = [eaten(dish("pho-bo", "L"), "07:30"), eaten(own("Cơm nhà", 600, 25), "12:00")];
  openToday({ "/api/food/today": [200, todayOf(items)] });
  const card = await ringsCard();
  // 679 + 600 kcal, a store estimate among them; 40,6 + 25 g of protein shown as 66.
  expect(await within(card).findByText("1.279")).toBeInTheDocument();
  expect(within(card).getByText("/ 2.360 kcal")).toBeInTheDocument();
  expect(within(card).getByText("Còn 1.081 kcal")).toBeInTheDocument();
  expect(within(card).getByText("66")).toBeInTheDocument();
  expect(within(card).getByText("/ 160 g")).toBeInTheDocument();
  expect(within(card).getByText("Còn 94 g đạm")).toBeInTheDocument();

  const kcal = within(card).getByRole("progressbar", { name: "Calo hôm nay" });
  expect(kcal).toHaveAttribute("aria-valuemin", "0");
  expect(kcal).toHaveAttribute("aria-valuemax", "2360");
  expect(kcal).toHaveAttribute("aria-valuenow", "1279");
  expect(kcal).toHaveAttribute("aria-valuetext", "khoảng 1.279 trên 2.360 kcal");
  // The bar fills the share eaten.
  expect(fillOf(kcal)).toBe("54.2%");
  const protein = within(card).getByRole("progressbar", { name: "Đạm hôm nay" });
  expect(protein).toHaveAttribute("aria-valuenow", "66");
  expect(fillOf(protein)).toBe("41.3%");
});

it("draws no bar before the first bite and no for typed-in numbers", async () => {
  openToday();
  const card = await ringsCard();
  expect(await within(card).findByRole("button", { name: FIRST_MEAL })).toBeInTheDocument();
  expect(within(card).getByText(NOT_LOGGED)).toBeInTheDocument();
  expect(card.textContent).not.toMatch(/Còn/);
  expect(card.querySelector("[data-fill]")).toBeNull();
  // The empty tracks are the whole picture at zero: drawn strong enough to read as rings.
  for (const track of card.querySelectorAll("circle[stroke-opacity]"))
    expect(Number(track.getAttribute("stroke-opacity"))).toBeGreaterThanOrEqual(0.28);
  // The next step opens the meal sheet.
  fireEvent.click(within(card).getByRole("button", { name: FIRST_MEAL }));
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
  expect(card.textContent).not.toContain("≈");
});

it("fills the bar once a target is met, never saying over", async () => {
  const items = [eaten(own("Cơm nhà", 1300, 25), "12:00"), eaten(own("Lẩu", 1300, 25), "19:00")];
  openToday({ "/api/food/today": [200, todayOf(items)] });
  const card = await ringsCard();
  expect(await within(card).findByText("Đủ chỉ tiêu hôm nay")).toBeInTheDocument();
  expect(within(card).getByText("Còn 110 g đạm")).toBeInTheDocument();
  const kcal = within(card).getByRole("progressbar", { name: "Calo hôm nay" });
  expect(kcal).toHaveAttribute("aria-valuenow", "2360");
  // 2600 / 2360: full, in the same colour; never red, never "vượt".
  expect(fillOf(kcal)).toBe("100%");
  expect(card.innerHTML).not.toMatch(/-red-|vượt|quá/i);
});

it("treats protein as a ceiling for kidney disease and never asks for more", async () => {
  const kidney = { ...TARGETS, macros: { ...TARGETS.macros, proteinGPerKg: 0.8, proteinG: 56 } };
  const first = openToday({
    "/api/targets/today": [200, kidney],
    "/api/food/today": [200, todayOf([eaten(own("Cơm nhà", 600, 41), "12:00")])],
  });
  let card = await ringsCard();
  expect(await within(card).findByText("Còn tối đa 15 g")).toBeInTheDocument();
  expect(within(card).getByText("Đạm (tối đa)")).toBeInTheDocument();
  expect(within(card).getByRole("progressbar", { name: "Đạm tối đa hôm nay" })).toBeInTheDocument();
  first.unmount();

  openToday({
    "/api/targets/today": [200, kidney],
    "/api/food/today": [200, todayOf([eaten(own("Cơm nhà", 600, 60), "12:00")])],
  });
  card = await ringsCard();
  expect(await within(card).findByText("Đã tới mức tối đa hôm nay")).toBeInTheDocument();
  expect(within(card).queryByText("Đủ chỉ tiêu hôm nay")).toBeNull();
  expect(card.textContent).not.toMatch(/Còn tối đa/);
});

it("hides every food number under Ẩn số, the rings' arcs too, but keeps the dish names", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const items = [eaten(dish("pho-bo", "L"), "07:30"), eaten(own("Cơm nhà", 600, 25), "12:00")];
  openToday({ "/api/food/today": [200, todayOf(items)] });
  const card = await ringsCard();
  // Neither a number nor "Đủ chỉ tiêu": every food line just says the numbers are hidden.
  expect(await within(card).findAllByText("Đang ẩn số")).toHaveLength(2);
  expect(card.textContent).not.toMatch(/\d|Còn|Đủ/);
  expect(card.querySelector("[data-fill]")).toBeNull();
  const told = ["style", "title", "aria-label", "aria-valuenow", "aria-valuetext"];
  for (const el of card.querySelectorAll("*"))
    for (const { name, value } of el.attributes)
      if (told.includes(name)) expect(`${name}="${value}"`).not.toMatch(/\d/);

  const meals = await mealsCard();
  expect(within(meals).getByText("Phở bò")).toBeInTheDocument();
  expect(within(meals).getByText("Cơm nhà")).toBeInTheDocument();
  expect(meals.textContent).not.toMatch(/\d\s*(kcal|g)\b/);
});

it("keeps the card offline with today's saved targets, and a dash without them", async () => {
  // Online once: the targets of today are saved on this device.
  const first = openToday();
  expect(
    await within(await ringsCard()).findByRole("button", { name: FIRST_MEAL }),
  ).toBeInTheDocument();
  first.unmount();

  onlineManager.setOnline(false);
  mockFetch({}); // every request fails
  const second = renderAt("/");
  let card = await ringsCard();
  expect(await within(card).findByRole("button", { name: FIRST_MEAL })).toBeInTheDocument();
  expect(within(card).queryByText("Chỉ tiêu sẽ hiện khi có mạng.")).toBeNull();
  second.unmount();

  // Saved yesterday: not today's targets, so the rings show their tracks and a dash.
  localStorage.clear();
  onlineManager.setOnline(true);
  const third = openToday({ "/api/targets/today": [200, { ...TARGETS, day: YESTERDAY }] });
  expect(
    await within(await ringsCard()).findByRole("button", { name: FIRST_MEAL }),
  ).toBeInTheDocument();
  third.unmount();
  onlineManager.setOnline(false);
  mockFetch({});
  renderAt("/");
  card = await ringsCard();
  expect(await within(card).findByText("Chỉ tiêu sẽ hiện khi có mạng.")).toBeInTheDocument();
  expect(within(card).getByText("/ — kcal")).toBeInTheDocument();
  // No log button in the card: the + in the top bar is the one way in.
  expect(within(card).queryByRole("button", { name: "Ghi bữa ăn" })).toBeNull();
});

it("logs a Món quen dish in two taps and takes it back with Hoàn tác", async () => {
  openToday({
    "/api/food/recent": [200, { items: [dish("pho-bo"), own("Cơm mẹ nấu", 650, 30)] }],
  });
  const sheet = await openSheet();
  const chips = await within(sheet).findByRole("list", { name: "Món quen" });
  fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  const note = await screen.findByRole("status");
  expect(note).toHaveTextContent("Đã thêm Phở bò, khoảng 485 kcal.");
  const ops = await queued();
  expect(ops).toHaveLength(1);
  const [log] = ops;
  if (log?.op !== "food.log") throw new Error(`expected food.log, got ${log?.op}`);
  expect(log).toMatchObject({
    foodId: "pho-bo",
    name: "Phở bò",
    size: "M",
    quantity: 1,
    kcal: 485,
    proteinG: 29,
    day: TODAY,
  });
  const card = await ringsCard();
  expect(await within(card).findByText("485")).toBeInTheDocument();
  expect(within(card).getByText("Còn 1.875 kcal")).toBeInTheDocument();
  expect(await within(await mealsCard()).findByText("Phở bò")).toBeInTheDocument();

  fireEvent.click(within(note).getByRole("button", { name: "Hoàn tác" }));
  expect(await within(card).findByRole("button", { name: FIRST_MEAL })).toBeInTheDocument();
  expect((await queued()).at(-1)).toMatchObject({ op: "food.delete", id: log.id });
  expect(screen.queryByRole("status")).toBeNull();
  expect(
    await within(await mealsCard()).findByText("Chưa ghi món nào hôm nay."),
  ).toBeInTheDocument();
});

it("counts a dish logged while today's list is still on its way", async () => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { fetchMock } = openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
  const plain = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    if (pathOf(input) === "/api/food/today") await gate;
    return plain(input, init);
  });
  const sheet = await openSheet();
  const chips = await within(sheet).findByRole("list", { name: "Món quen" });
  fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  // The first answer read the outbox before the dish was queued: it must not be the last word.
  release();
  expect(await within(await ringsCard()).findByText("485")).toBeInTheDocument();
});

it("finds a dish as it is typed, with its size and servings, and adds it", async () => {
  openToday();
  const sheet = await openSheet();
  typeMeal(sheet, "pho bo");
  const pho = await candidate(sheet, "Phở bò");
  expect(within(pho).getByText("1 tô · 485 kcal · 29 g đạm")).toBeInTheDocument();
  expect(within(pho).getByRole("checkbox", { name: "Phở bò" })).not.toBeChecked();
  // Nothing ticked yet: nothing to add, and the portion controls wait for a tick.
  expect(within(sheet).queryByRole("button", { name: /^Thêm \d/ })).toBeNull();
  expect(within(pho).queryByRole("radio")).toBeNull();

  fireEvent.click(within(pho).getByRole("checkbox", { name: "Phở bò" }));
  expect(within(pho).getByRole("radio", { name: "M" })).toBeChecked();
  fireEvent.click(within(pho).getByRole("radio", { name: "L" }));
  fireEvent.click(within(pho).getByRole("button", { name: "Thêm nửa phần" }));
  fireEvent.click(within(pho).getByRole("button", { name: "Thêm nửa phần" }));
  expect(within(pho).getByRole("checkbox", { name: "Phở bò" })).toBeChecked();
  expect(within(pho).getByText("1 tô · 1.358 kcal · 81 g đạm")).toBeInTheDocument();
  for (const control of [
    ...within(pho).getAllByRole("button"),
    ...within(pho)
      .getAllByRole("radio")
      .map((r) => r.closest("label")!),
  ])
    expect(control.className).toMatch(/min-h-11/);

  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm 1 món · 1.358 kcal" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm Phở bò, khoảng 1.358 kcal.");
  expect(await queued()).toEqual([
    expect.objectContaining({
      op: "food.log",
      foodId: "pho-bo",
      size: "L",
      quantity: 2,
      kcal: 1358,
      proteinG: 81.2,
    }),
  ]);
});

it("gives a typed weight to each dish found in its own servings", async () => {
  openToday();
  const sheet = await openSheet();
  typeMeal(sheet, "200g cơm");
  // 200 g is 1,5 bowls of plain rice (150 g) but half a plate of cơm tấm sườn (400 g).
  fireEvent.click(within(await candidate(sheet, "Cơm trắng")).getByRole("checkbox"));
  fireEvent.click(within(await candidate(sheet, "Cơm tấm sườn")).getByRole("checkbox"));
  fireEvent.click(within(sheet).getByRole("button", { name: /^Thêm 2 món · / }));
  await waitFor(async () =>
    expect((await queued()).map((op) => op.op === "food.log" && [op.foodId, op.quantity])).toEqual([
      ["com-trang", 1.5],
      ["com-tam-suon", 0.5],
    ]),
  );
});

it("keeps the ticked dishes while the next one is typed", async () => {
  openToday();
  const sheet = await openSheet();
  typeMeal(sheet, "pho bo");
  fireEvent.click(within(await candidate(sheet, "Phở bò")).getByRole("checkbox"));
  typeMeal(sheet, "tra da");
  const tea = await candidate(sheet, "Trà đá");
  expect(within(tea).getByRole("checkbox")).not.toBeChecked();
  expect(within(await candidate(sheet, "Phở bò")).getByRole("checkbox")).toBeChecked();
  fireEvent.click(within(tea).getByRole("checkbox"));
  fireEvent.click(within(sheet).getByRole("button", { name: /^Thêm 2 món · / }));
  await waitFor(async () =>
    expect((await queued()).map((op) => op.op === "food.log" && op.foodId)).toEqual([
      "pho-bo",
      "tra-da",
    ]),
  );
  expect(await screen.findByRole("status")).toHaveTextContent(/^Đã thêm 2 món, khoảng /);
});

it("splits a typed meal into its dishes on the device, with no AI button when AI is off", async () => {
  openToday({}, { ...OWNER, aiEnabled: false });
  const sheet = await openSheet();
  typeMeal(sheet, "1 tô phở bò thêm trứng");
  expect(within(await candidate(sheet, "Phở bò")).getByRole("checkbox")).not.toBeChecked();
  expect(within(await candidate(sheet, "Trứng chần")).getByRole("checkbox")).not.toBeChecked();
  expect(within(sheet).queryByRole("button", { name: "Đọc món" })).toBeNull();
  expect(within(sheet).queryByRole("button", { name: "Tìm bằng AI" })).toBeNull();
});

it("says Đọc món in words from the start, ready once there is text to read", async () => {
  openToday();
  const sheet = await openSheet();
  expect(within(sheet).getByLabelText("Bạn đã ăn gì?")).toHaveAttribute(
    "placeholder",
    "Ví dụ: 1 tô phở bò thêm trứng",
  );
  // Words on the button, not a microphone: in sight before anything is typed (spec §5.4).
  const read = within(sheet).getByRole("button", { name: "Đọc món" });
  expect(read).toHaveTextContent("Đọc món");
  expect(read.className).toMatch(/min-h-11/);
  expect(read).toBeDisabled();
  typeMeal(sheet, "phở");
  expect(within(sheet).getByRole("button", { name: "Đọc món" })).toBeEnabled();
  typeMeal(sheet, "   ");
  expect(within(sheet).getByRole("button", { name: "Đọc món" })).toBeDisabled();
});

it("reads a typed meal with AI and ticks what it picked", async () => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { fetchMock } = openToday({
    "/api/food/parse": [
      200,
      {
        source: "ai",
        items: [
          { foodId: "pho-bo", size: "M", quantity: 1 },
          { foodId: "trung-chan", size: "M", quantity: 1 },
        ],
      },
    ],
  });
  const plain = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    if (pathOf(input) === "/api/food/parse") await gate;
    return plain(input, init);
  });
  const timeout = vi.spyOn(AbortSignal, "timeout");
  const sheet = await openSheet();
  typeMeal(sheet, "1 tô phở bò thêm trứng");
  fireEvent.click(within(sheet).getByRole("button", { name: "Đọc món" }));
  expect(await within(sheet).findByText("Đang đọc món…")).toBeInTheDocument();
  // The server reads a meal in 12 s at most: the phone waits 15.
  expect(timeout).toHaveBeenCalledWith(15_000);
  expect(bodiesOf(fetchMock, "POST", "/api/food/parse")).toEqual([
    { text: "1 tô phở bò thêm trứng", mode: "read", lang: "vi" },
  ]);
  release();
  expect(within(await candidate(sheet, "Trứng chần")).getByRole("checkbox")).toBeChecked();
  expect(within(await candidate(sheet, "Phở bò")).getByRole("checkbox")).toBeChecked();
  expect(within(sheet).queryByText("Đang đọc món…")).toBeNull();
  // 485 + 75 kcal
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm 2 món · 560 kcal" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm 2 món, khoảng 560 kcal.");
  expect((await queued()).map((op) => op.op === "food.log" && op.foodId)).toEqual([
    "pho-bo",
    "trung-chan",
  ]);
});

it("offers a dish the store lacks as an AI estimate the user can change before adding", async () => {
  openToday({
    "/api/food/parse": [
      200,
      {
        source: "ai",
        items: [{ foodId: "trung-chan", size: "M", quantity: 1 }],
        estimates: [
          {
            name: "cơm cháy mắm hành",
            portion: "1 đĩa ~150 g",
            kcal: 600,
            proteinG: 15,
            fatG: 24,
            carbG: 80,
          },
        ],
      },
    ],
  });
  const sheet = await openSheet();
  typeMeal(sheet, "cơm cháy mắm hành thêm trứng");
  fireEvent.click(within(sheet).getByRole("button", { name: "Đọc món" }));
  const row = await candidate(sheet, "Cơm cháy mắm hành");
  expect(within(row).getByRole("checkbox")).toBeChecked();
  expect(within(row).getByText("AI ước tính · 1 đĩa ~150 g")).toBeInTheDocument();
  expect(
    within(sheet).getByText(
      "Số của AI tính theo phần quán bình thường, có thể lệch nhiều, nhất là dầu mỡ và cỡ phần. Biết rõ hơn thì sửa số.",
    ),
  ).toBeInTheDocument();
  // 600 + 75 kcal
  expect(within(sheet).getByRole("button", { name: "Thêm 2 món · 675 kcal" })).toBeEnabled();

  // Numbers that cannot be logged hold the add button back.
  const kcal = within(row).getByLabelText("Calo mỗi phần (kcal)");
  fireEvent.change(kcal, { target: { value: "abc" } });
  expect(within(row).getByRole("alert")).toBeInTheDocument();
  expect(within(sheet).getByRole("button", { name: /^Thêm 2 món/ })).toBeDisabled();

  // The user knows better: 450 kcal and 12 g a plate, two plates.
  fireEvent.change(kcal, { target: { value: "450" } });
  fireEvent.change(within(row).getByLabelText("Đạm mỗi phần (g)"), { target: { value: "12" } });
  fireEvent.click(within(row).getByRole("button", { name: "Thêm nửa phần" }));
  fireEvent.click(within(row).getByRole("button", { name: "Thêm nửa phần" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm 2 món · 975 kcal" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const ops = await queued();
  expect(ops).toEqual([
    expect.objectContaining({
      op: "food.log",
      foodId: null,
      name: "Cơm cháy mắm hành",
      size: null,
      quantity: 2,
      kcal: 900,
      proteinG: 24,
      // The AI's fat and carb no longer fit numbers the user changed.
      fatG: null,
      carbG: null,
      estimate: true,
    }),
    expect.objectContaining({ op: "food.log", foodId: "trung-chan" }),
  ]);
  // An estimate makes the day's total approximate.
  expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm 2 món, khoảng 975 kcal.");
});

it("keeps the AI's numbers, fat and carb included, when the user leaves them be", async () => {
  openToday({
    "/api/food/parse": [
      200,
      {
        source: "ai",
        items: [],
        estimates: [
          {
            name: "Bánh mơ",
            portion: "1 khay 10 cái",
            kcal: 400,
            proteinG: 12,
            fatG: 10,
            carbG: 65,
          },
        ],
      },
    ],
  });
  const sheet = await openSheet();
  typeMeal(sheet, "bánh mơ");
  fireEvent.click(within(sheet).getByRole("button", { name: "Đọc món" }));
  await candidate(sheet, "Bánh mơ");
  expect(within(sheet).queryByText(/^Không thấy món nào khớp/)).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm 1 món · 400 kcal" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({
      foodId: null,
      name: "Bánh mơ",
      quantity: 1,
      kcal: 400,
      proteinG: 12,
      fatG: 10,
      carbG: 65,
      estimate: true,
    }),
  ]);
});

it("says the guesses are a text search when the fetch never left the phone", async () => {
  openToday();
  // The browser still says online, but the request fails like it does with no signal.
  const sheet = await openSheet();
  mockFetch({}); // every request fails from here on
  typeMeal(sheet, "1 tô phở bò thêm trứng");
  fireEvent.click(within(sheet).getByRole("button", { name: "Đọc món" }));
  expect(within(await candidate(sheet, "Phở bò")).getByRole("checkbox")).toBeChecked();
  // Ticked guesses always say where they came from (review RR-4), without blaming the AI.
  expect(
    within(sheet).getByText(
      "Không gửi được cho AI. Đây là các món tìm theo chữ bạn gõ, xem lại trước khi thêm.",
    ),
  ).toBeInTheDocument();
  expect(within(sheet).queryByText(/^AI chưa hiểu/)).toBeNull();
});

it("falls back to the on-device search when AI cannot read the meal", async () => {
  for (const reply of [
    [503, { error: "http_error" }],
    [200, { source: "search", items: [{ foodId: "pho-bo", size: "M", quantity: 1 }] }],
  ] as [number, unknown][]) {
    const { unmount } = openToday({ "/api/food/parse": reply });
    const sheet = await openSheet();
    typeMeal(sheet, "1 tô phở bò thêm trứng");
    fireEvent.click(within(sheet).getByRole("button", { name: "Đọc món" }));
    expect(
      await within(sheet).findByText(
        "AI chưa đọc được câu này. Đây là các món tìm theo chữ bạn gõ, xem lại trước khi thêm.",
      ),
    ).toBeInTheDocument();
    expect(within(await candidate(sheet, "Phở bò")).getByRole("checkbox")).toBeChecked();
    unmount();
  }
});

it("drops an AI answer that comes back after the text changed", async () => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { fetchMock } = openToday({
    "/api/food/parse": [
      200,
      { source: "ai", items: [{ foodId: "trung-chan", size: "M", quantity: 1 }] },
    ],
  });
  const plain = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    if (pathOf(input) === "/api/food/parse") await gate;
    return plain(input, init);
  });
  const sheet = await openSheet();
  typeMeal(sheet, "trứng");
  fireEvent.click(within(sheet).getByRole("button", { name: "Đọc món" }));
  await within(sheet).findByText("Đang đọc món…");
  typeMeal(sheet, "tra da");
  expect(within(sheet).queryByText("Đang đọc món…")).toBeNull();
  release();
  await candidate(sheet, "Trà đá");
  await new Promise((r) => setTimeout(r, 20));
  expect(within(sheet).queryByRole("group", { name: "Trứng chần" })).toBeNull();
});

it("logs offline: search and Tự nhập still work, the AI button waits for the network", async () => {
  onlineManager.setOnline(false);
  signIn();
  mockFetch({}); // every request fails
  renderAt("/");
  const sheet = await openSheet();
  expect(within(sheet).getByText("Cần mạng để AI đọc câu")).toBeInTheDocument();
  typeMeal(sheet, "ca phe sua da");
  expect(within(sheet).getByRole("button", { name: "Đọc món" })).toBeDisabled();
  fireEvent.click(within(await candidate(sheet, "Cà phê sữa đá")).getByRole("checkbox"));
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm 1 món · 130 kcal" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  // Queued for the network, and counted at once.
  expect(await queued()).toEqual([
    expect.objectContaining({ op: "food.log", foodId: "ca-phe-sua-da" }),
  ]);
  expect(await within(await ringsCard()).findByText("130")).toBeInTheDocument();
  expect(await within(await mealsCard()).findByText("Cà phê sữa đá")).toBeInTheDocument();
});

it("adds a dish that is not in the list exactly as typed", async () => {
  openToday();
  const sheet = await openSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Tự nhập món…" }));
  const name = within(sheet).getByLabelText("Tên món");
  const kcal = within(sheet).getByLabelText("Calo (kcal)");
  const protein = within(sheet).getByLabelText("Đạm (g)");
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món" }));
  expect(within(sheet).getByText("Nhập tên món, tối đa 60 ký tự.")).toBeInTheDocument();
  expect(within(sheet).getByText("Nhập calo là số nguyên từ 0 đến 3.000.")).toBeInTheDocument();
  // Each error sits under its own field and is tied to it.
  expect(within(sheet).getByLabelText("Calo (kcal)")).toHaveAttribute("aria-invalid", "true");
  expect(within(sheet).getByLabelText("Calo (kcal)")).toHaveAccessibleDescription(
    "Nhập calo là số nguyên từ 0 đến 3.000.",
  );
  expect(within(sheet).getByLabelText("Đạm (g)")).not.toHaveAttribute("aria-invalid");
  fireEvent.change(name, { target: { value: "  cơm mẹ nấu " } });
  fireEvent.change(kcal, { target: { value: "3500" } });
  fireEvent.change(protein, { target: { value: "abc" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món" }));
  expect(within(sheet).getByText("Nhập calo là số nguyên từ 0 đến 3.000.")).toBeInTheDocument();
  expect(within(sheet).getByText("Nhập đạm từ 0 đến 300 g, hoặc để trống.")).toBeInTheDocument();
  expect(await queued()).toEqual([]);

  fireEvent.change(kcal, { target: { value: "650" } });
  fireEvent.change(protein, { target: { value: "30,5" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm Cơm mẹ nấu, 650 kcal.");
  expect(await queued()).toEqual([
    expect.objectContaining({
      op: "food.log",
      foodId: null,
      name: "Cơm mẹ nấu",
      size: null,
      quantity: 1,
      kcal: 650,
      proteinG: 30.5,
    }),
  ]);
  // Typed numbers are exact: no ≈.
  expect(await within(await ringsCard()).findByText("650")).toBeInTheDocument();
});

it("reads calories typed the Vietnamese way, with a dot between the thousands", async () => {
  openToday();
  const sheet = await openSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Tự nhập món…" }));
  fireEvent.change(within(sheet).getByLabelText("Tên món"), { target: { value: "Lẩu nhà" } });
  fireEvent.change(within(sheet).getByLabelText("Calo (kcal)"), { target: { value: "1.200" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({ op: "food.log", name: "Lẩu nhà", kcal: 1200, proteinG: 0 }),
  ]);
});

it("reads calories typed the English way too, with a comma between the thousands", async () => {
  openToday();
  const sheet = await openSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Tự nhập món…" }));
  fireEvent.change(within(sheet).getByLabelText("Tên món"), { target: { value: "Lẩu nhà" } });
  fireEvent.change(within(sheet).getByLabelText("Calo (kcal)"), { target: { value: "1,200" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({ op: "food.log", name: "Lẩu nhà", kcal: 1200, proteinG: 0 }),
  ]);
});

it("keeps the rings card's height while today's numbers load", async () => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { fetchMock } = openToday();
  const plain = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    if (["/api/food/today", "/api/targets/today"].includes(pathOf(input))) await gate;
    return plain(input, init);
  });
  const card = await ringsCard();
  // Every "what is left" line holds its place, a line high, before there is anything to say
  // (the sessions line too: /api/stats is not answered here).
  const slots = within(card).getAllByTestId("ring-left");
  expect(slots.map((s) => s.textContent)).toEqual(["\u00a0", "\u00a0", "\u00a0"]);
  for (const slot of slots) expect(slot).toHaveClass("min-h-5");
  release();
  // Nothing logged: the calorie slot turns into the next step, a 44pt target on the same line
  // height (-my-3), and the protein slot stays the same element.
  const first = await within(card).findByRole("button", { name: FIRST_MEAL });
  expect(first).toHaveAttribute("data-testid", "ring-left");
  expect(first).toHaveClass("min-h-11", "-my-3");
  expect(within(card).getByText(NOT_LOGGED)).toBe(slots[1]);
});

it("lists today's dishes by meal and deletes one with Hoàn tác", async () => {
  const pho = eaten(dish("pho-bo", "L"), "07:30");
  const coffee = eaten(dish("ca-phe-sua-da"), "09:00");
  const lunch = eaten(own("Cơm nhà", 600, 25), "12:15");
  const tea = eaten(dish("tra-sua-tran-chau", "S"), "16:00");
  const dinner = eaten(dish("bun-cha", "M", 1.5), "19:30");
  openToday({ "/api/food/today": [200, todayOf([pho, coffee, lunch, tea, dinner])] });
  const meals = await mealsCard();
  expect(
    (await within(meals).findAllByRole("heading", { level: 3 })).map((h) => h.textContent),
  ).toEqual(["Bữa sáng", "Bữa trưa", "Bữa chiều", "Bữa tối"]);
  const phoRow = within(meals).getByRole("button", { name: /^Phở bò/ });
  expect(phoRow).toHaveTextContent("L × 1 · 679 kcal · 41 g đạm");
  expect(within(meals).getByRole("button", { name: /^Cơm nhà/ })).toHaveTextContent(
    "600 kcal · 25 g đạm",
  );
  expect(within(meals).getByRole("button", { name: /^Bún chả/ })).toHaveTextContent("M × 1,5");

  fireEvent.click(phoRow);
  const sheet = await screen.findByRole("dialog", { name: "Phở bò" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Xóa khỏi hôm nay" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const note = await screen.findByRole("status");
  expect(note).toHaveTextContent("Đã xóa Phở bò.");
  expect(await queued()).toEqual([expect.objectContaining({ op: "food.delete", id: pho.id })]);
  await waitFor(() => expect(within(meals).queryByText("Phở bò")).toBeNull());

  // Hoàn tác logs a copy under a new id, at the same time, so it lands in the same meal.
  fireEvent.click(within(note).getByRole("button", { name: "Hoàn tác" }));
  expect(await within(meals).findByText("Phở bò")).toBeInTheDocument();
  const copy = (await queued()).at(-1);
  expect(copy).toMatchObject({
    op: "food.log",
    foodId: "pho-bo",
    size: "L",
    quantity: 1,
    loggedAt: pho.loggedAt,
    day: TODAY,
  });
  expect(copy?.id).not.toBe(pho.id);
});

it("groups today's dishes by meal with each meal's calories, no colour per meal", async () => {
  const items = [
    eaten(dish("pho-bo"), "07:30"),
    eaten(dish("ca-phe-sua-da"), "09:00"),
    eaten(own("Cơm nhà", 600, 25), "12:00"),
  ];
  openToday({ "/api/food/today": [200, todayOf(items)] });
  const meals = await mealsCard();
  expect(
    within(meals)
      .getAllByRole("button")
      .map((b) => b.textContent),
  ).toHaveLength(3);
  // Each meal's calories in its header row, in secondary text; no share bar, no tinted bubbles.
  expect(
    within(meals).getAllByText(/^\d[\d.]* kcal$/, { selector: "span" }).length,
  ).toBeGreaterThan(0);
  expect(meals.innerHTML).not.toMatch(/bg-(kcal|protein|workout|streak|nutrition|training)/);
  expect(dishIcon("Phở bò")).toBe(BowlIcon);
  expect(dishIcon("Cà phê sữa đá")).toBe(CupIcon);
  expect(dishIcon("Cơm nhà")).toBe(RiceIcon);
  expect(dishIcon("Bánh mì thịt")).toBe(MealIcon);
});

it("says nothing is logged yet and offers the first meal, the one action of an empty day", async () => {
  openToday();
  const meals = await mealsCard();
  expect(await within(meals).findByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
  // The day switch is a select; the empty state's own action is the only button.
  const buttons = within(meals).getAllByRole("button");
  expect(buttons.map((b) => b.textContent)).toEqual([FIRST_MEAL]);
  expect(buttons[0]).toHaveClass("min-h-11", "text-ink");
  fireEvent.click(buttons[0] as HTMLElement);
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
});

it("counts dishes still waiting to be sent, but none the server refused", async () => {
  const sent = eaten(dish("pho-bo"), "07:30");
  const refused = eaten(dish("banh-mi-thit"), "08:00");
  const yesterday = { ...eaten(dish("xoi-ga"), "20:00"), loggedAt: at("20:00", YESTERDAY) };
  const opOf = (item: FoodLogItem, day = TODAY) => ({
    op: "food.log" as const,
    id: item.id,
    loggedAt: item.loggedAt,
    day,
    foodId: item.foodId,
    name: item.name,
    size: item.size,
    quantity: item.quantity,
    kcal: item.kcal,
    proteinG: item.proteinG,
    fatG: item.fatG,
    carbG: item.carbG,
  });
  const db = openUserDb("u1");
  for (const op of [opOf(sent), opOf(refused), opOf(yesterday, YESTERDAY)])
    await db.outbox.add({ op, createdAt: Date.now() });
  // The sync goes through for one and refuses the other; then today's list cannot be fetched.
  openToday({
    "/api/sync": [
      200,
      {
        applied: 2,
        duplicates: 0,
        rejected: [{ id: refused.id, op: "food.log", error: "invalid" }],
      },
    ],
    "/api/food/today": [500, { error: "http_error" }],
  });
  const meals = await mealsCard();
  expect(await within(meals).findByText("Phở bò")).toBeInTheDocument();
  // The refused dish is no meal of the day: it is listed apart, as not saved.
  const breakfast = within(meals).getByRole("region", { name: "Bữa sáng" });
  expect(within(breakfast).queryByText("Bánh mì thịt")).toBeNull();
  const unsaved = await within(meals).findByRole("region", { name: "Chưa lưu được" });
  expect(within(unsaved).getByText("Bánh mì thịt")).toBeInTheDocument();
  expect(within(meals).queryByText("Xôi gà")).toBeNull();
  // A store dish waiting on this device is an estimate like any other.
  expect(within(await ringsCard()).getByText("485")).toBeInTheDocument();
});

it("hides a dish whose delete is still waiting to be sent", async () => {
  const pho = eaten(dish("pho-bo"), "07:30");
  const coffee = eaten(dish("ca-phe-sua-da"), "09:00");
  await openUserDb("u1").outbox.add({
    op: { op: "food.delete", id: pho.id, at: new Date().toISOString() },
    createdAt: Date.now(),
  });
  openToday({ "/api/food/today": [200, todayOf([pho, coffee])] });
  const meals = await mealsCard();
  expect(await within(meals).findByText("Cà phê sữa đá")).toBeInTheDocument();
  expect(within(meals).queryByText("Phở bò")).toBeNull();
});

// The queryFn on its own, as Hôm nay calls it.
const fetchToday = () => (foodTodayQueryOptions.queryFn as () => Promise<FoodToday>)();

it("still counts a line the flush sent when the GET after it fails", async () => {
  signIn();
  openUserDb("u1");
  let up = true;
  mockFetch({
    "/api/sync": [200, { applied: 1, duplicates: 0, rejected: [] }],
    "/api/food/today": () => (up ? [200, todayOf([])] : [503, { error: "http_error" }]),
  });
  expect((await fetchToday()).items).toEqual([]); // saves today's empty copy
  up = false;
  const line = eaten(own("Cơm nhà", 700, 30), "12:00");
  await enqueue({ op: "food.log", day: TODAY, ...line });
  await flushOutbox(); // the line leaves the outbox here
  expect(await queued()).toEqual([]);
  const today = await fetchToday();
  expect(today.items.map((item) => item.id)).toEqual([line.id]);
  expect(today.totals.kcal).toBe(700);
});

it("never shows yesterday's saved meals as today's when offline", async () => {
  signIn();
  openUserDb("u1");
  const old = { ...eaten(own("Bún bò", 600, 30), "12:00"), loggedAt: at("12:00", YESTERDAY) };
  localStorage.setItem(
    "forge.saved.u1.food.today",
    JSON.stringify({ day: YESTERDAY, items: [old] }),
  );
  mockFetch({ "/api/food/today": [503, { error: "http_error" }] });
  const today = await fetchToday();
  expect(today).toMatchObject({ day: TODAY, items: [] });
  expect(today.totals.kcal).toBe(0);
});

it("offers the saved Món quen offline", async () => {
  const first = openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
  let sheet = await openSheet();
  await within(sheet).findByRole("list", { name: "Món quen" });
  first.unmount();

  onlineManager.setOnline(false);
  mockFetch({});
  renderAt("/");
  sheet = await openSheet();
  const chips = await within(sheet).findByRole("list", { name: "Món quen" });
  expect(within(chips).getByRole("button", { name: /^Phở bò/ })).toBeInTheDocument();
});

it("says dish numbers are estimates in one line, the ranges in the library card", async () => {
  openToday();
  const sheet = await openSheet();
  expect(within(sheet).getByText("Số calo của món là ước tính.")).toBeInTheDocument();
  expect(within(sheet).queryByText(/±35%/)).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Tìm hiểu thêm về số calo của món" }));
  const why = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(why).getByText("Số calo của món ăn là ước tính")).toBeInTheDocument();
  expect(within(why).getByText(/món chưa kiểm chứng có thể lệch khoảng ±35%/i)).toBeInTheDocument();
  fireEvent.click(within(why).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Tìm hiểu thêm" })).toBeNull());
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

// Letters only Vietnamese spelling uses: none may be left on a screen in English.
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

it("speaks English on the meals list, a logged dish's sheet and the undo note", async () => {
  setLangForTest("en");
  try {
    // A dish typed in English: the name is the user's own words, shown as typed.
    const rice = eaten(own("Rice", 600, 25), "12:15");
    openToday({ "/api/food/today": [200, todayOf([rice])] });
    const meals = await screen.findByRole("region", { name: "Meals" });
    expect(await within(meals).findByRole("heading", { level: 3 })).toHaveTextContent("Lunch");
    const row = within(meals).getByRole("button", { name: /^Rice/ });
    expect(row).toHaveTextContent("12:15 · 600 kcal · 25 g protein");
    expect(meals.textContent).not.toMatch(VI_MARKS);

    fireEvent.click(row);
    const sheet = await screen.findByRole("dialog", { name: "Rice" });
    expect(within(sheet).getByLabelText("Eaten at")).toBeInTheDocument();
    expect(within(sheet).getByLabelText("Calories per serving (kcal)")).toBeInTheDocument();
    expect(within(sheet).getByLabelText("Protein per serving (g)")).toBeInTheDocument();
    // The row's label and the stepper's legend.
    expect(within(sheet).getAllByText("Servings")).toHaveLength(2);
    expect(within(sheet).getByRole("button", { name: "Add half a serving" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Save" })).toBeDisabled();
    expect(sheet.textContent).not.toMatch(VI_MARKS);

    fireEvent.click(within(sheet).getByRole("button", { name: "Remove from today" }));
    const note = await screen.findByRole("status");
    expect(note).toHaveTextContent("Removed Rice.");
    expect(within(note).getByRole("button", { name: "Undo" })).toBeInTheDocument();
    expect(note.textContent).not.toMatch(VI_MARKS);
    expect(addedText([rice], false)).toBe("Added Rice, 600 kcal.");
    expect(addedText([rice, rice], true)).toBe("Added 2 dishes.");
  } finally {
    setLangForTest("vi");
  }
});

it("speaks English on the meal sheet: servings, numbers, notes and Tự nhập", async () => {
  setLangForTest("en");
  try {
    openToday();
    fireEvent.click(await screen.findByRole("button", { name: "Log" }));
    const menu = await screen.findByRole("dialog", { name: "Log" });
    fireEvent.click(within(menu).getByRole("button", { name: "Log meal" }));
    const sheet = await screen.findByRole("dialog", { name: "Log meal" });
    fireEvent.change(within(sheet).getByLabelText("What did you eat?"), {
      target: { value: "pho bo" },
    });
    const pho = await candidate(sheet, "Phở bò");
    expect(within(pho).getByText("1 bowl · 485 kcal · 29 g protein")).toBeInTheDocument();
    fireEvent.click(within(pho).getByRole("checkbox", { name: "Phở bò" }));
    expect(within(pho).getByRole("group", { name: "Portion size" })).toBeInTheDocument();
    expect(within(pho).getByRole("button", { name: "Add half a serving" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Add 1 dish · 485 kcal" })).toBeEnabled();
    expect(within(sheet).getByText("Dish calories are estimates.")).toBeInTheDocument();
    // Dish names are Vietnamese dishes, kept as stored: every other word must be English.
    const names = within(sheet)
      .getAllByRole("group")
      .flatMap((g) => document.getElementById(g.getAttribute("aria-labelledby") ?? "") ?? [])
      .map((name) => name.textContent ?? "")
      .sort((a, b) => b.length - a.length); // "Phở bò viên" before "Phở bò"
    const rest = names.reduce((text, name) => text.replaceAll(name, ""), sheet.textContent ?? "");
    expect(rest).not.toMatch(VI_MARKS);

    fireEvent.click(within(sheet).getByRole("button", { name: "Add your own dish…" }));
    // The ticked phở is logged with it, and the button says so.
    fireEvent.click(within(sheet).getByRole("button", { name: "Add this and the 1 ticked dish" }));
    expect(within(sheet).getByLabelText("Dish name")).toBeInTheDocument();
    // numberVi picks its format once per page load (a switch reloads): here it stays "3.000".
    expect(
      within(sheet).getByText(/^Enter calories as a whole number from 0 to 3[.,]000\.$/),
    ).toBeInTheDocument();
    expect(sheet.textContent).not.toMatch(VI_MARKS);
  } finally {
    setLangForTest("vi");
  }
});

it("words the undo note without numbers under Ẩn số, and lets it go after a while", () => {
  const pho = eaten(dish("pho-bo"), "07:30");
  const rice = eaten(own("Cơm nhà", 600, 25), "12:00");
  expect(addedText([pho], false)).toBe("Đã thêm Phở bò, khoảng 485 kcal.");
  expect(addedText([rice], false)).toBe("Đã thêm Cơm nhà, 600 kcal.");
  expect(addedText([pho, rice], false)).toBe("Đã thêm 2 món, khoảng 1.085 kcal.");
  expect(addedText([pho], true)).toBe("Đã thêm Phở bò.");
  expect(addedText([pho, rice], true)).toBe("Đã thêm 2 món.");

  vi.useFakeTimers();
  const host = document.createElement("div");
  host.id = "toasts";
  document.body.append(host);
  try {
    const undo = vi.fn(async () => {});
    const onDone = vi.fn();
    const { rerender } = render(
      <UndoToast note={{ text: "Đã xóa Phở bò.", undo }} onDone={onDone} />,
    );
    expect(within(host).getByRole("status")).toHaveTextContent("Đã xóa Phở bò.");
    vi.advanceTimersByTime(UNDO_NOTE_MS - 1);
    expect(onDone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDone).toHaveBeenCalledTimes(1);

    // A newer note restarts the countdown; Hoàn tác runs the undo once and closes the note.
    rerender(<UndoToast note={{ text: "Đã thêm Phở bò.", undo }} onDone={onDone} />);
    fireEvent.click(within(host).getByRole("button", { name: "Hoàn tác" }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
    host.remove();
  }
});

/** Runs `body` with the clock at 12:00 today in Vietnam; only Date is faked. */
async function atNoon(body: () => Promise<void>) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(at("12:00")) });
  try {
    await body();
  } finally {
    vi.useRealTimers();
  }
}

it("logs a dish at the time it was eaten, never a time still to come", () =>
  atNoon(async () => {
    openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
    const sheet = await openSheet();
    const time = within(sheet).getByLabelText("Giờ ăn");
    expect(time).toHaveAttribute("type", "time");
    expect(time).toHaveValue("12:00");

    fireEvent.change(time, { target: { value: "12:30" } });
    expect(within(sheet).getByRole("alert")).toHaveTextContent(
      "Giờ này chưa tới. Chọn giờ bạn đã ăn.",
    );
    const chips = await within(sheet).findByRole("list", { name: "Món quen" });
    fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
    expect(await queued()).toEqual([]);

    fireEvent.change(time, { target: { value: "07:15" } });
    expect(within(sheet).queryByRole("alert")).toBeNull();
    fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await queued()).toEqual([
      expect.objectContaining({
        op: "food.log",
        foodId: "pho-bo",
        loggedAt: at("07:15"),
        day: TODAY,
      }),
    ]);
    // Filed under breakfast, with its time.
    const breakfast = await within(await mealsCard()).findByRole("region", { name: "Bữa sáng" });
    expect(within(breakfast).getByRole("button", { name: /^Phở bò/ })).toHaveTextContent(
      "07:15 · M × 1 · 485 kcal",
    );
  }));

it("changes a logged store dish's servings and time, and Hoàn tác puts it back", () =>
  atNoon(async () => {
    const pho = eaten(dish("pho-bo"), "07:30");
    openToday({ "/api/food/today": [200, todayOf([pho])] });
    const meals = await mealsCard();
    fireEvent.click(await within(meals).findByRole("button", { name: /^Phở bò/ }));
    const sheet = await screen.findByRole("dialog", { name: "Phở bò" });
    const save = within(sheet).getByRole("button", { name: "Lưu" });
    expect(save).toBeDisabled(); // nothing changed yet
    // A store dish's numbers come from the store: no fields to type them.
    expect(within(sheet).queryByLabelText("Calo mỗi phần (kcal)")).toBeNull();

    fireEvent.change(within(sheet).getByLabelText("Giờ ăn"), { target: { value: "13:00" } });
    expect(within(sheet).getByRole("alert")).toHaveTextContent("Giờ này chưa tới.");
    expect(save).toBeDisabled();
    fireEvent.change(within(sheet).getByLabelText("Giờ ăn"), { target: { value: "08:00" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Thêm nửa phần" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Thêm nửa phần" }));
    expect(sheet).toHaveTextContent("M × 2 · 970 kcal");
    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const note = await screen.findByRole("status");
    expect(note).toHaveTextContent("Đã sửa Phở bò.");
    // One op: the new line replaces the old one, so the server never drops it without its edit.
    const [log, ...rest] = await queued();
    expect(rest).toEqual([]);
    expect(log).toMatchObject({
      op: "food.log",
      replaces: pho.id,
      foodId: "pho-bo",
      size: "M",
      quantity: 2,
      loggedAt: at("08:00"),
      day: TODAY,
    });
    expect(log?.id).not.toBe(pho.id);
    // Shown at once, counted once.
    expect(await within(meals).findByText(/^08:00 · M × 2 · 970 kcal/)).toBeInTheDocument();
    expect(within(meals).getAllByRole("button")).toHaveLength(1);
    expect(await within(await ringsCard()).findByText("970")).toBeInTheDocument();

    fireEvent.click(within(note).getByRole("button", { name: "Hoàn tác" }));
    expect(await within(meals).findByText(/^07:30 · M × 1 · 485 kcal/)).toBeInTheDocument();
    const ops = await queued();
    expect(ops.at(-1)).toEqual(
      expect.objectContaining({
        op: "food.log",
        replaces: log?.id,
        quantity: 1,
        loggedAt: pho.loggedAt,
      }),
    );
  }));

it("changes the numbers of a dish the AI estimated, which stays an estimate", () =>
  atNoon(async () => {
    const guess: RecentFood = {
      foodId: null,
      name: "Cơm cháy chà bông",
      size: null,
      quantity: 2,
      kcal: 1200,
      proteinG: 30,
      fatG: 48,
      carbG: 160,
      estimate: true,
    };
    const line = eaten(guess, "10:45");
    openToday({ "/api/food/today": [200, todayOf([line])] });
    fireEvent.click(await within(await mealsCard()).findByRole("button", { name: /^Cơm cháy/ }));
    const sheet = await screen.findByRole("dialog", { name: "Cơm cháy chà bông" });
    // One serving of the two logged.
    const kcal = within(sheet).getByLabelText("Calo mỗi phần (kcal)");
    expect(kcal).toHaveValue("600");
    expect(within(sheet).getByLabelText("Đạm mỗi phần (g)")).toHaveValue("15");
    fireEvent.change(kcal, { target: { value: "500" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Bớt nửa phần" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await queued()).at(-1)).toMatchObject({
      op: "food.log",
      foodId: null,
      name: "Cơm cháy chà bông",
      quantity: 1.5,
      kcal: 750,
      proteinG: 22.5,
      fatG: null,
      carbG: null,
      estimate: true,
      loggedAt: line.loggedAt,
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Đã sửa Cơm cháy chà bông.");
  }));

it("keeps a dish's exact time when only its servings change", () =>
  atNoon(async () => {
    const pho = { ...eaten(dish("pho-bo"), "07:30"), loggedAt: `${TODAY}T00:30:42.123Z` };
    openToday({ "/api/food/today": [200, todayOf([pho])] });
    fireEvent.click(await within(await mealsCard()).findByRole("button", { name: /^Phở bò/ }));
    const sheet = await screen.findByRole("dialog", { name: "Phở bò" });
    const save = within(sheet).getByRole("button", { name: "Lưu" });
    expect(save).toBeDisabled();
    fireEvent.click(within(sheet).getByRole("button", { name: "Thêm nửa phần" }));
    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await queued()).at(-1)).toMatchObject({ op: "food.log", loggedAt: pho.loggedAt });
  }));

it("logs a meal on yesterday at the time picked, and today's numbers never count it", () =>
  atNoon(async () => {
    // Today's list is answered once; a later fetch waits, so what shows is what the log wrote.
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let todays = 0;
    const { fetchMock } = openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
    const plain = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      if (pathOf(input) === "/api/food/today" && todays++ > 0) await gate;
      return plain(input, init);
    });
    const card = await ringsCard();
    expect(await within(card).findByRole("button", { name: FIRST_MEAL })).toBeInTheDocument();

    const sheet = await openSheet();
    const day = within(sheet).getByLabelText("Ngày");
    expect(day).toHaveDisplayValue("Hôm nay");
    // Today and the 7 days before: what the server still takes and Tuần qua counts.
    expect(within(day).getAllByRole("option")).toHaveLength(8);
    fireEvent.change(day, { target: { value: YESTERDAY } });
    expect(day).toHaveDisplayValue("Hôm qua");
    const time = within(sheet).getByLabelText("Giờ ăn");
    // Any time of yesterday has come: no latest time, no "not yet".
    expect(time).not.toHaveAttribute("max");
    fireEvent.change(time, { target: { value: "20:00" } });
    expect(within(sheet).queryByRole("alert")).toBeNull();
    const chips = await within(sheet).findByRole("list", { name: "Món quen" });
    fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(await queued()).toEqual([
      expect.objectContaining({
        op: "food.log",
        foodId: "pho-bo",
        day: YESTERDAY,
        loggedAt: at("20:00", YESTERDAY),
      }),
    ]);
    // Today's rings and list are as they were, not even for a moment.
    expect(within(card).getByRole("button", { name: FIRST_MEAL })).toBeInTheDocument();
    expect(within(await mealsCard()).getByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
    release();
  }));

it("logs on a past day at the time shown when no time is picked", () =>
  atNoon(async () => {
    openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
    const sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Ngày"), { target: { value: YESTERDAY } });
    const chips = await within(sheet).findByRole("list", { name: "Món quen" });
    fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await queued()).toEqual([
      expect.objectContaining({ day: YESTERDAY, loggedAt: at("12:00", YESTERDAY) }),
    ]);
  }));

it("lists yesterday's dishes from the day switch, to change or delete them there", () =>
  atNoon(async () => {
    const dinner = { ...eaten(dish("bun-cha"), "20:00"), loggedAt: at("20:00", YESTERDAY) };
    const { fetchMock } = openToday({
      "/api/food/day": [200, { day: YESTERDAY, items: [dinner], totals: foodTotals([dinner]) }],
    });
    const meals = await mealsCard();
    expect(await within(meals).findByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
    const day = within(meals).getByLabelText("Ngày");
    expect(day).toHaveDisplayValue("Hôm nay");
    fireEvent.change(day, { target: { value: YESTERDAY } });
    const row = await within(meals).findByRole("button", { name: /^Bún chả/ });
    expect(row).toHaveTextContent("20:00 · M × 1 · 585 kcal");
    expect(within(meals).getByRole("heading", { level: 2 })).toHaveTextContent("Bữa ăn");
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toContain(
      `/api/food/day?day=${YESTERDAY}`,
    );

    // An edit stays on its own day; 20:00 is no later than now there.
    fireEvent.click(row);
    let sheet = await screen.findByRole("dialog", { name: "Bún chả" });
    expect(within(sheet).getByLabelText("Giờ ăn")).not.toHaveAttribute("max");
    fireEvent.change(within(sheet).getByLabelText("Giờ ăn"), { target: { value: "21:00" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Thêm nửa phần" }));
    expect(within(sheet).queryByRole("alert")).toBeNull();
    fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [edit] = await queued();
    expect(edit).toMatchObject({
      op: "food.log",
      replaces: dinner.id,
      quantity: 1.5,
      day: YESTERDAY,
      loggedAt: at("21:00", YESTERDAY),
    });
    const changed = await within(meals).findByRole("button", { name: /^Bún chả/ });
    expect(changed).toHaveTextContent("21:00 · M × 1,5");

    // Deleted there: gone from that day's list, and today's never moved.
    fireEvent.click(changed);
    sheet = await screen.findByRole("dialog", { name: "Bún chả" });
    expect(within(sheet).queryByRole("button", { name: "Xóa khỏi hôm nay" })).toBeNull();
    fireEvent.click(within(sheet).getByRole("button", { name: "Xóa món này" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((await queued()).at(-1)).toMatchObject({ op: "food.delete", id: edit?.id });
    expect(await within(meals).findByText("Chưa ghi món nào ngày này.")).toBeInTheDocument();
    expect(within(meals).queryByText("Bún chả")).toBeNull();
    expect(within(await ringsCard()).getByRole("button", { name: FIRST_MEAL })).toBeInTheDocument();

    // Back on Hôm nay.
    fireEvent.change(day, { target: { value: TODAY } });
    expect(await within(meals).findByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
    expect(within(meals).getByRole("heading", { level: 2 })).toHaveTextContent("Bữa ăn");
  }));

it("says a past day needs the network when it cannot be read", async () => {
  openToday(); // no /api/food/day: it fails like a lost connection
  const meals = await mealsCard();
  expect(await within(meals).findByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
  fireEvent.change(within(meals).getByLabelText("Ngày"), { target: { value: YESTERDAY } });
  expect(
    await within(meals).findByText("Cần mạng để xem các món của ngày này."),
  ).toBeInTheDocument();
  expect(within(meals).queryByText("Chưa ghi món nào ngày này.")).toBeNull();
});

it("goes back to Hôm nay once midnight takes the picked day out of the week", () =>
  atNoon(async () => {
    const weekBack = addDays(TODAY, -7);
    const { queryClient } = openToday({
      "/api/food/day": [200, { day: weekBack, items: [], totals: foodTotals([]) }],
    });
    const meals = await mealsCard();
    fireEvent.change(within(meals).getByLabelText("Ngày"), { target: { value: weekBack } });
    expect(await within(meals).findByText("Chưa ghi món nào ngày này.")).toBeInTheDocument();
    // Past midnight that day is a week old, which the switch no longer lists; the next answer
    // for today's list shows today.
    vi.setSystemTime(new Date(at("00:01", addDays(TODAY, 1))));
    act(() =>
      queryClient.setQueryData(
        foodTodayQueryOptions.queryKey,
        todayOf([eaten(dish("pho-bo"), "00:00")]),
      ),
    );
    expect(await within(meals).findByRole("button", { name: /^Phở bò/ })).toBeInTheDocument();
    expect(within(meals).getByRole("heading", { level: 2 })).toHaveTextContent("Bữa ăn");
    expect(within(meals).getByLabelText("Ngày")).toHaveDisplayValue("Hôm nay");
  }));

it("logs on today, as the day choice then says, a meal sheet left open past midnight", () =>
  atNoon(async () => {
    openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
    const sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Ngày"), {
      target: { value: addDays(TODAY, -7) },
    });
    fireEvent.change(within(sheet).getByLabelText("Giờ ăn"), { target: { value: "20:00" } });
    vi.setSystemTime(new Date(at("00:01", addDays(TODAY, 1))));
    typeMeal(sheet, "phở");
    expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm nay");
    // 20:00 of the new day has not come: the field says so and nothing is logged.
    expect(within(sheet).getByRole("alert")).toHaveTextContent(
      "Giờ này chưa tới. Chọn giờ bạn đã ăn.",
    );
    const chips = await within(sheet).findByRole("list", { name: "Món quen" });
    fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
    expect(await queued()).toEqual([]);
  }));

it("asks once when the protein typed is already more than the calories, then logs as typed", async () => {
  openToday();
  const sheet = await openSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Tự nhập món…" }));
  fireEvent.change(within(sheet).getByLabelText("Tên món"), { target: { value: "Ức gà" } });
  fireEvent.change(within(sheet).getByLabelText("Calo (kcal)"), { target: { value: "30" } });
  fireEvent.change(within(sheet).getByLabelText("Đạm (g)"), { target: { value: "30" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món" }));
  expect(within(sheet).getByLabelText("Calo (kcal)")).toHaveAccessibleDescription(
    "Đạm 30 g đã là 120 kcal. Kiểm tra lại calo rồi bấm lần nữa.",
  );
  expect(await queued()).toEqual([]);
  // A second tap on the same numbers: the user knows better.
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({ op: "food.log", name: "Ức gà", kcal: 30, proteinG: 30 }),
  ]);
});

it("never asks about lean food whose protein fits its calories", async () => {
  openToday();
  const sheet = await openSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Tự nhập món…" }));
  fireEvent.change(within(sheet).getByLabelText("Tên món"), { target: { value: "Whey" } });
  fireEvent.change(within(sheet).getByLabelText("Calo (kcal)"), { target: { value: "110" } });
  fireEvent.change(within(sheet).getByLabelText("Đạm (g)"), { target: { value: "25" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toHaveLength(1);
});

it("prefills Tự nhập with the text cut at 60, never through an emoji", async () => {
  openToday();
  const sheet = await openSheet();
  typeMeal(sheet, `${"x".repeat(59)}🍜 phở bò`);
  fireEvent.click(within(sheet).getByRole("button", { name: "Tự nhập món…" }));
  expect(within(sheet).getByLabelText("Tên món")).toHaveValue("x".repeat(59));
});

it("says a line holds at most 10 servings when an amount is cut to it", async () => {
  openToday();
  const sheet = await openSheet();
  typeMeal(sheet, "12 lòng trắng trứng");
  expect(
    await within(sheet).findByText(
      "Mỗi dòng tối đa 10 phần. Ăn nhiều hơn thì thêm dòng này, rồi ghi phần còn lại thêm một lần nữa.",
    ),
  ).toBeInTheDocument();
  typeMeal(sheet, "2 lòng trắng trứng");
  await within(sheet).findByRole("group", { name: "Lòng trắng trứng" });
  expect(within(sheet).queryByText(/Mỗi dòng tối đa/)).toBeNull();
});

it("logs a 23:50 dinner tapped at 00:01 on the day the time was picked", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(at("23:55")) });
  try {
    openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
    const sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Giờ ăn"), { target: { value: "23:50" } });
    vi.setSystemTime(new Date(at("00:01", addDays(TODAY, 1))));
    const chips = await within(sheet).findByRole("list", { name: "Món quen" });
    fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await queued()).toEqual([
      expect.objectContaining({ op: "food.log", loggedAt: at("23:50"), day: TODAY }),
    ]);
  } finally {
    vi.useRealTimers();
  }
});

it("says enough from 90 % on the rings, as Việc cần làm ticks it", async () => {
  openToday({ "/api/food/today": [200, todayOf([eaten(own("Cơm nhà", 2150, 150), "12:00")])] });
  const card = await ringsCard();
  expect(await within(card).findByText("Đã đủ, còn 210 kcal tới chỉ tiêu")).toBeInTheDocument();
  expect(within(card).getByText("Đã đủ, còn 10 g đạm tới chỉ tiêu")).toBeInTheDocument();
});

const BANH_CAN = {
  name: "Bánh mơ",
  portion: "1 khay 10 cái",
  quantity: 1,
  nhom: "kho",
  parts: [
    { n: "bột gạo", g: 150 },
    { n: "trứng cút", g: 40 },
    { n: "dầu", g: 10 },
  ],
  grams: 200,
  kcal: 400,
  proteinG: 12,
  fatG: 10,
  carbG: 65,
  alcoholG: 0,
};
const results = (sheet: HTMLElement) => within(sheet).getByRole("list", { name: "Món tìm được" });
const aiRow = (sheet: HTMLElement) => within(sheet).queryByRole("button", { name: "Tìm bằng AI" });
const ticks = (sheet: HTMLElement) =>
  within(results(sheet))
    .queryAllByRole("checkbox")
    .map((box) => box.closest("fieldset")?.querySelector("[id]")?.textContent);

it("asks AI for one dish only on a tap of Tìm bằng AI, and adds its answer unticked", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  const { fetchMock } = openToday({
    "/api/food/parse": [
      200,
      {
        source: "ai",
        items: [{ foodId: "trung-chan", size: "M", quantity: 1 }],
        estimates: [BANH_CAN],
      },
    ],
  });
  const sheet = await openSheet();
  await within(sheet).findByRole("list", { name: "Nhóm món" }); // the dish list has loaded
  expect(aiRow(sheet)).toBeNull();
  // Under three letters, or a whole label of the store (an alias, any case, with or without its
  // marks): the list already has it.
  for (const text of ["1 tô", "phở", "PHO BO", "Cá kho"]) {
    typeMeal(sheet, text);
    expect(aiRow(sheet), text).toBeNull();
  }
  // Typed with other marks it is another name: "cà kho" is no Cá kho tộ.
  typeMeal(sheet, "cà kho");
  expect(aiRow(sheet)).not.toBeNull();
  typeMeal(sheet, "bánh mơ");
  // The row right above Tự nhập, as words.
  const rows = [...results(sheet).children].map((li) => li.textContent);
  expect(rows.slice(-2)).toEqual(["Tìm bằng AI", "Tự nhập món…"]);
  const before = ticks(sheet);
  expect(bodiesOf(fetchMock, "POST", "/api/food/parse")).toEqual([]);

  fireEvent.click(aiRow(sheet)!);
  expect(bodiesOf(fetchMock, "POST", "/api/food/parse")).toEqual([
    { text: "bánh mơ", mode: "dish", lang: "vi" },
  ]);
  // The server gives it 20 s: the phone waits 25, longer than Đọc món's 15.
  expect(timeout).toHaveBeenCalledWith(25_000);
  expect(within(sheet).getByRole("status")).toHaveTextContent("AI đang tìm món…");

  const row = await candidate(sheet, "Bánh mơ");
  // Nothing ticked, nothing taken off the list: he asked, he picks.
  expect(within(row).getByRole("checkbox")).not.toBeChecked();
  expect(within(await candidate(sheet, "Trứng chần")).getByRole("checkbox")).not.toBeChecked();
  expect(ticks(sheet)).toEqual(expect.arrayContaining(before));
  expect(within(sheet).queryByRole("button", { name: /^Thêm \d/ })).toBeNull();
  expect(within(row).getByText("AI ước tính · 1 khay 10 cái")).toBeInTheDocument();
  expect(within(row).getByText("bột gạo 150 g · trứng cút 40 g · dầu 10 g")).toBeInTheDocument();
  expect(within(row).getByText("400 kcal · 12 g đạm")).toBeInTheDocument();
  expect(
    within(sheet).getByText(
      "Số của AI tính theo phần quán bình thường, có thể lệch nhiều, nhất là dầu mỡ và cỡ phần. Biết rõ hơn thì sửa số.",
    ),
  ).toBeInTheDocument();
  // Asked once for this text: a second call would only spend one of the day's.
  expect(aiRow(sheet)).toBeNull();

  // Ticked, a large one: every number of the line is 1,4 times the AI's, fat and carb included.
  fireEvent.click(within(row).getByRole("checkbox"));
  fireEvent.click(within(row).getByRole("radio", { name: "L" }));
  expect(within(row).getByLabelText("Calo mỗi phần (kcal)")).toHaveValue("560");
  expect(within(row).getByLabelText("Đạm mỗi phần (g)")).toHaveValue("16,8");
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm 1 món · 560 kcal" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({
      foodId: null,
      name: "Bánh mơ",
      size: null,
      quantity: 1,
      kcal: 560,
      proteinG: 16.8,
      fatG: 14,
      carbG: 91,
      estimate: true,
    }),
  ]);
});

it("never turns a failed Tìm bằng AI into a text search, and lets him ask again", async () => {
  openToday({ "/api/food/parse": [200, { source: "search", items: [] }] });
  const sheet = await openSheet();
  typeMeal(sheet, "bánh mơ");
  const before = ticks(sheet);
  fireEvent.click(await within(sheet).findByRole("button", { name: "Tìm bằng AI" }));
  // AI off, resting or out of time: the server read nothing, and nothing is ticked.
  expect(
    await within(sheet).findByText(
      "AI chưa trả lời được lúc này. Thử lại sau, hoặc bấm Tự nhập món.",
    ),
  ).toBeInTheDocument();
  expect(ticks(sheet)).toEqual(before);
  expect(within(results(sheet)).queryAllByRole("checkbox", { checked: true })).toEqual([]);
  // No signal: said as such, still no guess.
  mockFetch({});
  fireEvent.click(aiRow(sheet)!);
  expect(
    await within(sheet).findByText("Không gửi được cho AI. Kiểm tra mạng rồi thử lại."),
  ).toBeInTheDocument();
  expect(within(results(sheet)).queryAllByRole("checkbox", { checked: true })).toEqual([]);
  // Offline, the row goes.
  act(() => onlineManager.setOnline(false));
  expect(aiRow(sheet)).toBeNull();
});

// Doubted for its energy (15-25 % off its macros) or for being far from store dishes: one note true
// of both.
it("shows a doubted AI estimate unticked, saying to check it", async () => {
  openToday({
    "/api/food/parse": [
      200,
      { source: "ai", items: [], estimates: [{ ...BANH_CAN, kcal: 1150, flagged: true }] },
    ],
  });
  const sheet = await openSheet();
  typeMeal(sheet, "bánh mơ");
  fireEvent.click(within(sheet).getByRole("button", { name: "Đọc món" }));
  const row = await candidate(sheet, "Bánh mơ");
  expect(within(row).getByRole("checkbox")).not.toBeChecked();
  expect(
    within(row).getByText("Số này có thể chưa đúng. Xem lại rồi hãy thêm."),
  ).toBeInTheDocument();
});

it("keeps a Tìm bằng AI answer while the text is the same, and offers the row again once it goes", async () => {
  const { fetchMock } = openToday({
    "/api/food/parse": [200, { source: "ai", items: [], estimates: [BANH_CAN] }],
  });
  const sheet = await openSheet();
  await within(sheet).findByRole("list", { name: "Nhóm món" });
  typeMeal(sheet, "bánh mơ");
  fireEvent.click(aiRow(sheet)!);
  await candidate(sheet, "Bánh mơ");
  // A space an iOS suggestion adds: the same text, the same answer, no second call.
  typeMeal(sheet, "bánh mơ ");
  expect(within(sheet).getByRole("group", { name: "Bánh mơ" })).toBeInTheDocument();
  expect(aiRow(sheet)).toBeNull();
  // A typo and back: the answer went with the typo, so he may ask again.
  typeMeal(sheet, "bánh că");
  typeMeal(sheet, "bánh mơ");
  expect(within(sheet).queryByRole("group", { name: "Bánh mơ" })).toBeNull();
  expect(aiRow(sheet)).not.toBeNull();
  expect(bodiesOf(fetchMock, "POST", "/api/food/parse")).toHaveLength(1);
});

it("says when Tìm bằng AI found no dish, and does not offer the same question again", async () => {
  openToday({ "/api/food/parse": [200, { source: "ai", items: [] }] });
  const sheet = await openSheet();
  await within(sheet).findByRole("list", { name: "Nhóm món" });
  typeMeal(sheet, "cái bàn gỗ");
  fireEvent.click(aiRow(sheet)!);
  expect(
    await within(sheet).findByText("Không thấy món nào khớp. Thử tên khác, hoặc bấm Tự nhập món."),
  ).toBeInTheDocument();
  expect(aiRow(sheet)).toBeNull();
});

it("never swaps his own dish for an AI estimate of the same name on Đọc món", async () => {
  openToday({
    "/api/food/mine": [200, { items: [own("Bánh mơ", 300, 9), own("Bánh mơ mực", 350, 15)] }],
    "/api/food/parse": [200, { source: "ai", items: [], estimates: [{ ...BANH_CAN, kcal: 600 }] }],
  });
  const sheet = await openSheet();
  typeMeal(sheet, "bánh mơ");
  const mine = await within(sheet).findAllByRole("group", { name: "Bánh mơ" });
  fireEvent.click(within(mine[0]!).getByRole("checkbox"));
  expect(within(sheet).getByRole("button", { name: "Thêm 1 món · 300 kcal" })).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Đọc món" }));
  // The AI's Bánh mơ comes unticked beside his: he picks his number or the AI's.
  await waitFor(() =>
    expect(within(sheet).getAllByRole("group", { name: "Bánh mơ" })).toHaveLength(2),
  );
  expect(within(sheet).getByRole("button", { name: "Thêm 1 món · 300 kcal" })).toBeInTheDocument();
  // His unticked dishes stay too.
  expect(within(sheet).getByRole("group", { name: "Bánh mơ mực" })).toBeInTheDocument();
  expect(within(sheet).getAllByText("Món của bạn")).toHaveLength(2);
});

const MINE: RecentFood[] = [
  own("Cơm mẹ nấu", 650, 30),
  {
    foodId: null,
    name: "Bánh bơ",
    size: null,
    quantity: 2,
    kcal: 600,
    proteinG: 10,
    fatG: 20,
    carbG: 90,
    estimate: true,
  },
];

it("finds his own dishes on the device as Món của bạn, and asks no AI for one", async () => {
  const { fetchMock } = openToday({ "/api/food/mine": [200, { items: MINE }] });
  const sheet = await openSheet();
  typeMeal(sheet, "com me");
  const mine = await candidate(sheet, "Cơm mẹ nấu");
  expect(within(mine).getByText("Món của bạn")).toBeInTheDocument();
  expect(within(mine).getByText("650 kcal · 30 g đạm")).toBeInTheDocument();
  // His own name, typed whole: the list has it, no AI row. Marks hold: Bánh bờ is not his (Bánh
  // bò would be no test: the store has it, so no AI row either).
  typeMeal(sheet, "Cơm mẹ nấu");
  await candidate(sheet, "Cơm mẹ nấu");
  expect(aiRow(sheet)).toBeNull();
  typeMeal(sheet, "bánh bơ");
  const cake = await candidate(sheet, "Bánh bơ");
  expect(aiRow(sheet)).toBeNull();
  expect(within(cake).getByText("Món của bạn")).toBeInTheDocument();
  typeMeal(sheet, "bánh bờ");
  expect(aiRow(sheet)).not.toBeNull();

  // As he logged it: two servings of 300 kcal, an AI estimate still; no shop size to pick.
  const again = await candidate(sheet, "Bánh bơ");
  fireEvent.click(within(again).getByRole("checkbox"));
  const cakeRow = await candidate(sheet, "Bánh bơ");
  expect(within(cakeRow).queryByRole("radio")).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm 1 món · 600 kcal" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({
      foodId: null,
      name: "Bánh bơ",
      size: null,
      quantity: 2,
      kcal: 600,
      proteinG: 10,
      fatG: 20,
      carbG: 90,
      estimate: true,
    }),
  ]);
  expect(bodiesOf(fetchMock, "POST", "/api/food/parse")).toEqual([]);
});

it("names the gap for a dish typed in without protein, and keeps an AI estimate's real 0 g", async () => {
  const tea: RecentFood = { ...own("Trà tắc nhà", 90, 0), estimate: true };
  openToday({ "/api/food/mine": [200, { items: [own("Xôi nhà", 400, 0), tea] }] });
  const sheet = await openSheet();
  typeMeal(sheet, "xoi nha");
  const sticky = await candidate(sheet, "Xôi nhà");
  // Protein left empty is stored as 0 g: not a figure of the dish, so it is not shown as one.
  expect(within(sticky).getByText("400 kcal · chưa nhập đạm")).toBeInTheDocument();
  expect(sticky.textContent).not.toContain("0 g đạm");
  // Ticked, a protein typed for it shows as grams again.
  fireEvent.click(within(sticky).getByRole("checkbox"));
  fireEvent.change(within(await candidate(sheet, "Xôi nhà")).getByLabelText(/Đạm mỗi phần/), {
    target: { value: "8" },
  });
  expect(
    within(await candidate(sheet, "Xôi nhà")).getByText("400 kcal · 8 g đạm"),
  ).toBeInTheDocument();
  typeMeal(sheet, "tra tac nha");
  expect(
    within(await candidate(sheet, "Trà tắc nhà")).getByText("90 kcal · 0 g đạm"),
  ).toBeInTheDocument();
});

it("offers the groups and the store's size on an empty field, a group's dishes on a tap", async () => {
  openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
  const sheet = await openSheet();
  // Món quen first, then the groups.
  const chips = await within(sheet).findByRole("list", { name: "Món quen" });
  const groups = await within(sheet).findByRole("list", { name: "Nhóm món" });
  expect(chips.compareDocumentPosition(groups) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(sheet).getByText("Kho có 1.368 món")).toBeInTheDocument();
  // Only groups with dishes: since spec §5.8 every one of the 17 has some.
  expect(within(groups).getAllByRole("button")).toHaveLength(17);
  expect(within(groups).getByRole("button", { name: "Lẩu, nướng, nhậu" })).toBeInTheDocument();
  for (const button of within(groups).getAllByRole("button"))
    expect(button.className).toMatch(/min-h-11/);

  fireEvent.click(within(groups).getByRole("button", { name: "Món thêm" }));
  expect(within(groups).getByRole("button", { name: "Món thêm" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // 28 add-ons: 12, 12 more behind "Xem thêm", then the last 4, and "Xem thêm" goes.
  await candidate(sheet, "Trứng chần");
  expect(ticks(sheet)).toHaveLength(12);
  fireEvent.click(within(sheet).getByRole("button", { name: "Xem thêm" }));
  expect(ticks(sheet)).toHaveLength(24);
  fireEvent.click(within(sheet).getByRole("button", { name: "Xem thêm" }));
  expect(ticks(sheet)).toHaveLength(28);
  expect(within(sheet).queryByRole("button", { name: "Xem thêm" })).toBeNull();
  fireEvent.click(within(await candidate(sheet, "Trứng chần")).getByRole("checkbox"));

  // 151 noodle dishes: 12 at a time; the ticked egg stays, on top.
  fireEvent.click(within(groups).getByRole("button", { name: "Bún, phở, mì" }));
  await candidate(sheet, "Phở bò");
  expect(ticks(sheet)).toHaveLength(13);
  expect(ticks(sheet)[0]).toBe("Trứng chần");
  fireEvent.click(within(sheet).getByRole("button", { name: "Xem thêm" }));
  expect(ticks(sheet)).toHaveLength(25);

  // Typing searches the whole store, 12 rows and "Xem thêm"; the groups step aside.
  typeMeal(sheet, "bún");
  expect(within(sheet).queryByRole("list", { name: "Nhóm món" })).toBeNull();
  await candidate(sheet, "Bún bò Huế");
  expect(ticks(sheet)).toHaveLength(13);
  expect(within(sheet).getByRole("button", { name: "Xem thêm" })).toBeInTheDocument();
});

it("logs the ticked dishes with a Món quen chip, never leaving them behind", async () => {
  openToday({ "/api/food/recent": [200, { items: [dish("pho-bo")] }] });
  const sheet = await openSheet();
  typeMeal(sheet, "tra da");
  fireEvent.click(within(await candidate(sheet, "Trà đá")).getByRole("checkbox"));
  const chips = within(sheet).getByRole("list", { name: "Món quen" });
  fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect((await queued()).map((op) => op.op === "food.log" && op.foodId)).toEqual([
    "tra-da",
    "pho-bo",
  ]);
  expect(await screen.findByRole("status")).toHaveTextContent(/^Đã thêm 2 món, khoảng /);
});

it("logs the ticked dishes with one typed in Tự nhập, never leaving them behind", async () => {
  openToday();
  const sheet = await openSheet();
  typeMeal(sheet, "tra da");
  fireEvent.click(within(await candidate(sheet, "Trà đá")).getByRole("checkbox"));
  fireEvent.click(within(sheet).getByRole("button", { name: "Tự nhập món…" }));
  fireEvent.change(within(sheet).getByLabelText("Tên món"), { target: { value: "Cơm mẹ nấu" } });
  fireEvent.change(within(sheet).getByLabelText("Calo (kcal)"), { target: { value: "650" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Thêm món này và 1 món đã chọn" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect((await queued()).map((op) => op.op === "food.log" && (op.foodId ?? op.name))).toEqual([
    "tra-da",
    "Cơm mẹ nấu",
  ]);
});

it("shows no food number in the meal sheet under Ẩn số: chips, list, his dishes, AI's", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openToday({
    "/api/food/recent": [200, { items: [dish("pho-bo")] }],
    "/api/food/mine": [200, { items: MINE }],
    "/api/food/parse": [200, { source: "ai", items: [], estimates: [BANH_CAN] }],
  });
  const sheet = await openSheet();
  typeMeal(sheet, "pho bo");
  fireEvent.click(within(await candidate(sheet, "Phở bò")).getByRole("checkbox"));
  typeMeal(sheet, "com me");
  fireEvent.click(within(await candidate(sheet, "Cơm mẹ nấu")).getByRole("checkbox"));
  typeMeal(sheet, "bánh mơ");
  fireEvent.click(within(sheet).getByRole("button", { name: "Tìm bằng AI" }));
  const cake = await candidate(sheet, "Bánh mơ");
  fireEvent.click(within(cake).getByRole("checkbox"));
  // The fields would show the numbers: closed. S/M/L and servings still work.
  expect(within(cake).queryByLabelText("Calo mỗi phần (kcal)")).toBeNull();
  fireEvent.click(within(cake).getByRole("radio", { name: "L" }));
  // Grams of a portion or a part say how much, not how many calories: they stay.
  expect(within(cake).getByText("bột gạo 150 g · trứng cút 40 g · dầu 10 g")).toBeInTheDocument();
  const text = sheet.textContent ?? "";
  expect(text).not.toMatch(/\d\s*kcal/);
  expect(text).not.toMatch(/\d\s*g đạm/);
  expect(within(sheet).getByRole("button", { name: "Thêm 3 món · ••• kcal" })).toBeEnabled();
});
