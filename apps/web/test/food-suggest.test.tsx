import type { RecentFood } from "@forge/engine";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FoodSuggest } from "../src/components/food/FoodSuggest.tsx";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";

// Logging goes through the outbox (its own tests): here only what is offered and what a tap sends.
const log = vi.hoisted(() => ({ add: vi.fn(), remove: vi.fn() }));
vi.mock("../src/data/food.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/data/food.ts")>()),
  useFoodLog: () => log,
}));

const DAY = "2026-11-11";
const at = (hhmm: string) => new Date(`${DAY}T${hhmm}:00+07:00`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at("19:30"));
  log.add.mockImplementation(async (lines: RecentFood[]) =>
    lines.map((line) => ({ ...line, id: "new", loggedAt: new Date().toISOString() })),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  log.add.mockReset();
  log.remove.mockReset();
  localStorage.clear();
});

const dish = (name: string, kcal: number, proteinG: number): RecentFood => ({
  foodId: null,
  name,
  size: null,
  quantity: 1,
  kcal,
  proteinG,
  fatG: 0,
  carbG: 0,
  estimate: false,
});
// Most often eaten first, as the server sends "Món quen".
const RECENT = [
  dish("Cà phê sữa", 120, 2),
  dish("Cơm tấm sườn", 695, 33),
  dish("Phở bò", 485, 30),
  dish("Lẩu nướng", 1400, 80),
];
const targets = (over: Record<string, unknown> = {}) => ({
  day: DAY,
  targetKcal: 2500,
  sportKcal: 0,
  status: "on_track",
  macros: { proteinG: 117, proteinGPerKg: 2 },
  ...over,
});

const YDAY = "2026-11-10";

/** `lived`: what was eaten on the day before, as the small hours read it (TodayTargets.living). */
function show(
  eaten = { kcal: 1685, proteinG: 33 },
  t: Record<string, unknown> | null = targets(),
  lived?: { kcal: number; proteinG: number },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(["food", "today"], {
    day: DAY,
    items: [],
    totals: { ...eaten, approx: false },
  });
  if (lived)
    client.setQueryData(["food", "day", YDAY], {
      day: YDAY,
      items: [],
      totals: { ...lived, approx: false },
    });
  client.setQueryData(["food", "recent"], { items: RECENT });
  if (t) client.setQueryData(["targets", "today"], t);
  const onNote = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <FoodSuggest onNote={onNote} />
    </QueryClientProvider>,
  );
  return onNote;
}
const offered = () => screen.queryAllByRole("button").map((b) => b.textContent);

it("offers, in the evening, his usual dishes that best close the calories and protein left", () => {
  // 815 kcal and 84 g of protein to go.
  show();
  expect(
    screen.getByRole("heading", { name: "Món quen vừa với phần còn lại hôm nay" }),
  ).toBeInTheDocument();
  // Best fit first; the hot pot is far over what is left, a coffee far under it.
  expect(offered()).toEqual(["Cơm tấm sườn695 kcal · 33 g đạm", "Phở bò485 kcal · 30 g đạm"]);
});

it("logs a dish in one tap, with a note that can undo it", async () => {
  const onNote = show();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Ghi Cơm tấm sườn" }));
  });
  expect(log.add).toHaveBeenCalledWith([RECENT[1]]);
  const note = onNote.mock.calls[0]?.[0] as { text: string; undo: () => void };
  expect(note.text).toContain("Cơm tấm sườn");
  note.undo();
  expect(log.remove).toHaveBeenCalledWith([
    expect.objectContaining({ id: "new", name: "Cơm tấm sườn" }),
  ]);
});

it("stays out of the way earlier in the day, in the small hours, and when little is left", () => {
  vi.setSystemTime(at("12:00"));
  show();
  expect(offered()).toEqual([]);
  cleanup();
  vi.setSystemTime(at("00:40"));
  show();
  expect(offered()).toEqual([]);
  cleanup();
  vi.setSystemTime(at("19:30"));
  show({ kcal: 2400, proteinG: 110 });
  expect(offered()).toEqual([]);
});

it("in the small hours closes the day being lived, and logs on it at the dinner hour", async () => {
  // 01:00: today has nothing and all of its 2.500 to go; yesterday has 815 kcal and 84 g left.
  const night = targets({ living: { day: YDAY, targetKcal: 2500, proteinG: 117 } });
  const eatenYesterday = { kcal: 1685, proteinG: 33 };
  for (const hhmm of ["01:00", "03:59"]) {
    vi.setSystemTime(at(hhmm));
    show({ kcal: 0, proteinG: 0 }, night, eatenYesterday);
    // No "hôm nay": the card above it says Hôm qua.
    expect(
      screen.getByRole("heading", { name: "Món quen vừa với phần còn lại" }),
      hhmm,
    ).toBeInTheDocument();
    expect(offered(), hhmm).toEqual([
      "Cơm tấm sườn695 kcal · 33 g đạm",
      "Phở bò485 kcal · 30 g đạm",
    ]);
    cleanup();
  }

  vi.setSystemTime(at("01:00"));
  const onNote = show({ kcal: 0, proteinG: 0 }, night, eatenYesterday);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Ghi Cơm tấm sườn" }));
  });
  // FOOD_LATE.time on that day, as the meal sheet files a dinner written down past midnight.
  expect(log.add).toHaveBeenCalledWith([RECENT[1]], new Date(`${YDAY}T21:00:00+07:00`));
  expect(onNote).toHaveBeenCalledWith(
    expect.objectContaining({ text: "Đã thêm Cơm tấm sườn cho hôm qua." }),
  );
  cleanup();

  // 04:00: that day is over, and today's list waits for the evening as before.
  vi.setSystemTime(at("04:00"));
  show({ kcal: 1685, proteinG: 33 }, night, eatenYesterday);
  expect(offered()).toEqual([]);
  cleanup();
  // A kidney user's lived day: calories only, as on today.
  vi.setSystemTime(at("01:00"));
  show(
    { kcal: 0, proteinG: 0 },
    targets({
      macros: { proteinG: 47, proteinGPerKg: 0.8 },
      living: { day: YDAY, targetKcal: 2500, proteinG: 47 },
    }),
    eatenYesterday,
  );
  expect(offered()[0]).toBe("Cơm tấm sườn695 kcal");
  expect(document.body.textContent).not.toContain("đạm");
});

it("offers nothing without a calorie target, and counts calories only under a protein ceiling", () => {
  // Pregnant or breastfeeding: no calorie target to close.
  show(undefined, targets({ status: "paused_screening" }));
  expect(offered()).toEqual([]);
  cleanup();
  // No targets read yet: nothing to measure against.
  show(undefined, null);
  expect(offered()).toEqual([]);
  cleanup();
  // Kidney disease: protein is a ceiling, so it is neither ranked by nor shown.
  show(undefined, targets({ macros: { proteinG: 47, proteinGPerKg: 0.8 } }));
  expect(offered()[0]).toBe("Cơm tấm sườn695 kcal");
  expect(document.body.textContent).not.toContain("đạm");
});

it("hides the numbers with Ẩn số on", () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  show();
  expect(offered()[0]).toBe("Cơm tấm sườn••• kcal · ••• g đạm");
});
