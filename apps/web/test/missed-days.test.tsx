import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MissedDays } from "../src/components/MissedDays.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";

// The request goes through PUT /api/day-marks (the API's own tests): here only what is offered and
// what one tap asks for.
const marks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("../src/data/dayMarks.ts", () => ({ saveDayMarks: marks.save }));

const TODAY = "2026-11-17";
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T09:00:00+07:00`));
  marks.save.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  marks.save.mockReset();
  localStorage.clear();
  setLangForTest("vi");
});

const day = (d: string, food = true, sleep = true) => ({ day: d, food, sleep });
// 12/11 to 16/11: nothing logged; 11/11 had a breakfast and a night.
const FIVE = ["2026-11-16", "2026-11-15", "2026-11-14", "2026-11-13", "2026-11-12"];

function show(unlogged: unknown[], targetsDay = TODAY) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(["targets", "today"], { day: targetsDay, unlogged, dayMarks: [] });
  const onNote = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <MissedDays onNote={onNote} />
    </QueryClientProvider>,
  );
  return onNote;
}

it("offers one tap for the days with nothing logged, each day getting only the mark it lacks", async () => {
  const onNote = show([...FIVE.map((d) => day(d)), day("2026-11-11", false, true)]);
  expect(screen.getByRole("heading", { name: "Mấy ngày chưa ghi" })).toBeInTheDocument();
  expect(screen.getByText("Chưa ghi món và giấc ngủ: 11/11 – hôm qua.")).toBeInTheDocument();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Ăn đủ, ngủ đủ" }));
  });
  // 11/11 had food: it gets the sleep mark only.
  expect(marks.save).toHaveBeenCalledWith(expect.anything(), FIVE, { food: true });
  expect(marks.save).toHaveBeenCalledWith(expect.anything(), [...FIVE, "2026-11-11"], {
    sleep: true,
  });
  const note = onNote.mock.calls[0]?.[0] as { text: string; undo: () => Promise<void> };
  expect(note.text).toBe("Đã đánh dấu ăn đủ, ngủ đủ cho 6 ngày.");
  // Hoàn tác takes back exactly what was set.
  marks.save.mockClear();
  await note.undo();
  expect(marks.save).toHaveBeenCalledWith(expect.anything(), FIVE, { food: false });
  expect(marks.save).toHaveBeenCalledWith(expect.anything(), [...FIVE, "2026-11-11"], {
    sleep: false,
  });
});

it("names only what is missing, and says nothing when all is logged or marked", () => {
  show([day("2026-11-16", true, false)]);
  expect(screen.getByText("Chưa ghi món: hôm qua.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ăn đủ" })).toBeInTheDocument();
  cleanup();
  show([]);
  expect(screen.queryByRole("heading", { name: "Mấy ngày chưa ghi" })).toBeNull();
  cleanup();
  // A copy of yesterday's targets: its days are not today's to ask about.
  show(
    FIVE.map((d) => day(d)),
    "2026-11-16",
  );
  expect(screen.queryByRole("heading", { name: "Mấy ngày chưa ghi" })).toBeNull();
});

it("goes away for the rest of the day with Để sau", () => {
  // "Để sau" is kept per user, as the other saved copies.
  localStorage.setItem(
    ME_STORAGE_KEY,
    JSON.stringify({ id: "u1", displayName: "Tài", role: "owner", aiEnabled: false }),
  );
  show(FIVE.map((d) => day(d)));
  fireEvent.click(screen.getByRole("button", { name: "Để sau" }));
  expect(screen.queryByRole("heading", { name: "Mấy ngày chưa ghi" })).toBeNull();
  cleanup();
  show(FIVE.map((d) => day(d)));
  expect(screen.queryByRole("heading", { name: "Mấy ngày chưa ghi" })).toBeNull();
  // The next day it asks again.
  cleanup();
  vi.setSystemTime(new Date("2026-11-18T09:00:00+07:00"));
  show(
    ["2026-11-17", ...FIVE.slice(0, 4)].map((d) => day(d)),
    "2026-11-18",
  );
  expect(screen.getByRole("heading", { name: "Mấy ngày chưa ghi" })).toBeInTheDocument();
});

it("says so when the marks could not be saved, and keeps the card", async () => {
  marks.save.mockRejectedValue(new TypeError("Failed to fetch"));
  const onNote = show(FIVE.map((d) => day(d)));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Ăn đủ, ngủ đủ" }));
  });
  expect(onNote).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Mấy ngày chưa ghi" })).toBeInTheDocument();
});

it("speaks English when the owner picked it", () => {
  setLangForTest("en");
  show(FIVE.map((d) => day(d)));
  expect(screen.getByRole("heading", { name: "Days not logged" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ate and slept enough" })).toBeInTheDocument();
});
