import { foodById } from "@forge/content/foods";
import {
  type FoodLogItem,
  type FoodToday,
  foodTotals,
  nutrientsFor,
  type RecentFood,
  type SyncOp,
  type TodayTargets,
} from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { mockFetch, renderAt } from "./utils.tsx";

// Round 3, idea 3: before 04:00 Hôm nay's food is the day being lived. The owner eats his main
// meal around 02:00; the dish goes to yesterday (FOOD_LATE), and the rings, the checklist's food
// rows, the meals card and the dish suggestions must show that day, against its own targets
// (TodayTargets.living). The clock is always faked: what these screens do depends on the hour.

const DAY = "2026-11-18";
const YDAY = "2026-11-17";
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
// Yesterday had a match: its own target is higher than today's, so the two can be told apart.
const LIVING = { day: YDAY, targetKcal: 2500, proteinG: 150 };
const NIGHT: TodayTargets = { ...TARGETS, living: LIVING };

const PHO = foodById("pho-bo")!;
const pho: RecentFood = {
  foodId: PHO.id,
  name: PHO.nameVi,
  size: "M",
  quantity: 1,
  ...nutrientsFor(PHO, "M", 1),
  estimate: !PHO.verified,
};
const PHO_PROTEIN = Math.round(pho.proteinG);
const eaten = (line: RecentFood, hhmm: string, day: string): FoodLogItem => ({
  ...line,
  id: crypto.randomUUID(),
  loggedAt: at(hhmm, day),
});
const dayOf = (day: string, items: FoodLogItem[]): FoodToday => ({
  day,
  items,
  totals: foodTotals(items),
});
const vi1000 = (n: number) => n.toLocaleString("vi-VN");

type Reply = [number, unknown];

/** Hôm nay with the clock at `hhmm` on DAY; /api/sync is left out, so logged dishes stay queued. */
function openAt(hhmm: string, routes: Record<string, Reply | undefined> = {}) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(at(hhmm)) });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const all: Record<string, Reply | undefined> = {
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, NIGHT],
    "/api/food/today": [200, dayOf(DAY, [])],
    "/api/food/day": [200, dayOf(YDAY, [])],
    "/api/food/recent": [200, { items: [pho] }],
    "/api/food/mine": [200, { items: [] }],
    ...routes,
  };
  // A route set to undefined is a dropped connection.
  const fetchMock = mockFetch(
    Object.fromEntries(Object.entries(all).filter(([, r]) => r)) as Record<string, Reply>,
  );
  return { fetchMock, ...renderAt("/") };
}

afterEach(() => {
  vi.useRealTimers();
  setLangForTest("vi");
  localStorage.removeItem(HIDE_NUMBERS_KEY);
});

const summary = () => screen.findByRole("region", { name: "Chỉ tiêu" });
const meals = () => screen.findByRole("region", { name: "Bữa ăn" });
const checklist = async () =>
  within(await screen.findByRole("region", { name: "Việc cần làm" })).getByRole("list");
const kcalRing = async () =>
  within(await summary()).findByRole("progressbar", { name: "Calo hôm nay" });
const LINE = "Calo và đạm đang tính cho hôm qua (17/11), tới 04:00.";
const queued = async (): Promise<SyncOp[]> =>
  (await openUserDb("u1").outbox.toArray()).map((row) => row.op);

it("shows the day being lived at 01:00: its dishes against its own targets, and says so", async () => {
  const dinner = eaten(pho, "20:00", YDAY);
  const { fetchMock } = openAt("01:00", { "/api/food/day": [200, dayOf(YDAY, [dinner])] });

  const ring = await kcalRing();
  await waitFor(() => expect(ring).toHaveAttribute("aria-valuenow", String(pho.kcal)));
  // Yesterday's target (2.500, its match included), not today's 2.360.
  expect(ring).toHaveAttribute("aria-valuemax", "2500");
  const card = within(await summary());
  expect(card.getByText("/ 2.500 kcal")).toBeInTheDocument();
  expect(card.getByText(`Còn ${vi1000(2500 - pho.kcal)} kcal`)).toBeInTheDocument();
  expect(card.getByText("/ 150 g")).toBeInTheDocument();
  expect(card.getByText(`Còn ${150 - PHO_PROTEIN} g đạm`)).toBeInTheDocument();
  expect(card.getByText(LINE)).toBeInTheDocument();
  // The list asked for is that day's.
  expect(
    fetchMock.mock.calls.some(([input]) => String(input).includes(`/api/food/day?day=${YDAY}`)),
  ).toBe(true);

  // The checklist's food rows count the same day; the others stay on the calendar day.
  const list = await checklist();
  const rows = within(list)
    .getAllByRole("listitem")
    .map((li) => li.textContent);
  expect(rows).toContain(`Chưa: Ăn đủ đạmcòn ${150 - PHO_PROTEIN} g`);
  expect(rows).toContain(`Chưa: Ăn đủ calocòn ${vi1000(2500 - pho.kcal)} kcal`);
  expect(rows).toContain("Chưa: Cân sau khi dậy");

  // The meals card opens on that day, which its switch calls Hôm qua.
  const food = await meals();
  expect(within(food).getByLabelText("Ngày")).toHaveDisplayValue("Hôm qua");
  expect(await within(food).findByRole("button", { name: /^Phở bò/ })).toHaveTextContent("20:00");
  // Today is one pick away, and empty.
  fireEvent.change(within(food).getByLabelText("Ngày"), { target: { value: DAY } });
  expect(await within(food).findByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
});

it("moves the rings when a dish is logged at 01:00", async () => {
  openAt("01:00");
  const ring = await kcalRing();
  await waitFor(() => expect(ring).toHaveAttribute("aria-valuemax", "2500"));
  expect(ring).toHaveAttribute("aria-valuenow", "0");
  const card = within(await summary());
  // Nothing logged on the lived day yet: the first meal is offered, on that day.
  expect(card.getByRole("button", { name: "Ghi bữa đầu tiên" })).toBeInTheDocument();
  expect(within(await meals()).getByText("Chưa ghi món nào ngày này.")).toBeInTheDocument();

  fireEvent.click(card.getByRole("button", { name: "Ghi bữa đầu tiên" }));
  const sheet = await screen.findByRole("dialog", { name: "Ghi bữa ăn" });
  expect(within(sheet).getByLabelText("Ngày")).toHaveDisplayValue("Hôm qua");
  const chips = await within(sheet).findByRole("list", { name: "Món quen" });
  fireEvent.click(within(chips).getByRole("button", { name: /^Phở bò/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await queued()).toEqual([
    expect.objectContaining({ op: "food.log", day: YDAY, loggedAt: at("21:00", YDAY) }),
  ]);

  // What he sees moves: the rings, the checklist rows and the meals card.
  await waitFor(() => expect(ring).toHaveAttribute("aria-valuenow", String(pho.kcal)));
  expect(card.getByText(`Còn ${vi1000(2500 - pho.kcal)} kcal`)).toBeInTheDocument();
  const list = await checklist();
  expect(within(list).getByText(`còn ${vi1000(2500 - pho.kcal)} kcal`)).toBeInTheDocument();
  expect(await within(await meals()).findByRole("button", { name: /^Phở bò/ })).toHaveTextContent(
    "21:00",
  );
});

it("is still the lived day at 03:59, and today from 04:00", async () => {
  const dinner = eaten(pho, "20:00", YDAY);
  const first = openAt("03:59", { "/api/food/day": [200, dayOf(YDAY, [dinner])] });
  const ring = await kcalRing();
  await waitFor(() => expect(ring).toHaveAttribute("aria-valuenow", String(pho.kcal)));
  expect(ring).toHaveAttribute("aria-valuemax", "2500");
  expect(within(await summary()).getByText(LINE)).toBeInTheDocument();
  first.unmount();
  localStorage.clear();

  // 04:00: the server sends no `living`, and Hôm nay is the new day's.
  const second = openAt("04:00", {
    "/api/targets/today": [200, TARGETS],
    "/api/food/day": [200, dayOf(YDAY, [dinner])],
  });
  const day = await kcalRing();
  await waitFor(() => expect(day).toHaveAttribute("aria-valuemax", "2360"));
  expect(day).toHaveAttribute("aria-valuenow", "0");
  expect(within(await summary()).queryByText(LINE)).toBeNull();
  expect(within(await meals()).getByLabelText("Ngày")).toHaveDisplayValue("Hôm nay");
  second.unmount();
  localStorage.clear();

  // A copy fetched at 03:59 and read at 04:00 still carries `living`: the clock decides.
  openAt("04:00", { "/api/food/day": [200, dayOf(YDAY, [dinner])] });
  const stale = await kcalRing();
  await waitFor(() => expect(stale).toHaveAttribute("aria-valuemax", "2360"));
  expect(stale).toHaveAttribute("aria-valuenow", "0");
  expect(within(await summary()).queryByText(LINE)).toBeNull();
});

it("falls back to today's when the lived day cannot be read, with no wait that does not end", async () => {
  // No connection for that day's list (a past day has no copy on the device).
  openAt("01:00", { "/api/food/day": undefined });
  const ring = await kcalRing();
  await waitFor(() => expect(ring).toHaveAttribute("aria-valuemax", "2360"));
  expect(ring).toHaveAttribute("aria-valuenow", "0");
  expect(ring).not.toHaveAttribute("aria-valuetext", "Đang tải");
  expect(within(await summary()).queryByText(LINE)).toBeNull();
  const food = await meals();
  expect(within(food).getByLabelText("Ngày")).toHaveDisplayValue("Hôm nay");
  expect(within(food).getByText("Chưa ghi món nào hôm nay.")).toBeInTheDocument();
});

it("ticks the food rows from an 'ăn đủ' mark of the lived day, never from today's", async () => {
  openAt("01:00", {
    "/api/targets/today": [200, { ...NIGHT, dayMarks: [{ day: YDAY, food: true, sleep: true }] }],
  });
  const list = await checklist();
  await waitFor(() =>
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(
      expect.arrayContaining([
        "Xong: Ăn đủ đạmđã đánh dấu ăn đủ",
        "Xong: Ăn đủ calođã đánh dấu ăn đủ",
        // Yesterday's "ngủ đủ" says nothing of the night that ended today.
        "Chưa: Ghi giấc ngủ đêm qua",
      ]),
    ),
  );
  expect(
    within(await meals()).getByText(
      "Bạn đã đánh dấu ngày này ăn đủ chỉ tiêu. Không có món nào được ghi.",
    ),
  ).toBeInTheDocument();
});

/** What he ate earlier on the lived day: 1.300 kcal are left of its 2.500, so a phở fits. */
const EARLIER: FoodLogItem = {
  id: crypto.randomUUID(),
  loggedAt: at("19:00", YDAY),
  foodId: null,
  name: "Cơm nhà",
  size: null,
  quantity: 1,
  kcal: 1200,
  proteinG: 60,
  fatG: null,
  carbG: null,
  estimate: false,
};

it("offers the usual dishes against what is left of the lived day, and logs them on it", async () => {
  // Against today's empty day (2.360 left) a 485 kcal phở would close too little to be offered.
  openAt("01:00", { "/api/food/day": [200, dayOf(YDAY, [EARLIER])] });
  const food = await meals();
  const offer = await within(food).findByRole("region", { name: "Món quen vừa với phần còn lại" });
  fireEvent.click(within(offer).getByRole("button", { name: "Ghi Phở bò" }));
  await waitFor(async () => expect(await queued()).toHaveLength(1));
  // On that day at the dinner hour, as the meal sheet files it.
  expect(await queued()).toEqual([
    expect.objectContaining({ op: "food.log", day: YDAY, loggedAt: at("21:00", YDAY) }),
  ]);
  expect(await screen.findByRole("status")).toHaveTextContent("Đã thêm Phở bò cho hôm qua.");
  const ring = await kcalRing();
  await waitFor(() => expect(ring).toHaveAttribute("aria-valuenow", String(1200 + pho.kcal)));
});

it("keeps a protein ceiling a ceiling and hidden numbers hidden on the lived day", async () => {
  const kidney = { ...NIGHT, macros: { ...NIGHT.macros, proteinG: 56, proteinGPerKg: 0.8 } };
  const dinner = eaten(pho, "20:00", YDAY);
  const first = openAt("01:00", {
    "/api/targets/today": [200, { ...kidney, living: { ...LIVING, proteinG: 56 } }],
    "/api/food/day": [200, dayOf(YDAY, [dinner])],
  });
  const card = within(await summary());
  expect(await card.findByText(`Còn tối đa ${56 - PHO_PROTEIN} g`)).toBeInTheDocument();
  // No row and no line asks for more protein.
  const list = await checklist();
  expect(within(list).queryByText("Ăn đủ đạm")).toBeNull();
  expect(document.body.textContent).not.toMatch(/g đạm để|Ăn đủ đạm/);
  first.unmount();
  localStorage.clear();

  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openAt("01:00", { "/api/food/day": [200, dayOf(YDAY, [dinner])] });
  const hidden = within(await summary());
  expect(await hidden.findByText(LINE)).toBeInTheDocument();
  await waitFor(() => expect(hidden.getAllByText("Đang ẩn số").length).toBeGreaterThan(0));
  expect(hidden.queryByText(/2\.500|2\.015/)).toBeNull();
  expect(hidden.getByText("/ ••• kcal")).toBeInTheDocument();
});

it("speaks English on the lived day's line and suggestions", async () => {
  setLangForTest("en");
  openAt("01:00", { "/api/food/day": [200, dayOf(YDAY, [EARLIER])] });
  expect(
    await screen.findByText("Calories and protein are counted for yesterday (Nov 17) until 04:00."),
  ).toBeInTheDocument();
  expect(
    await screen.findByRole("region", { name: "Usual dishes that fit what's left" }),
  ).toBeInTheDocument();
});
