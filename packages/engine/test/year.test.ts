import { expect, it } from "vitest";
import { DONE, doneCount, yearView } from "../src/year.ts";

const none = { weigh: [], eat: [], sleep: [], train: [] };

it("starts 18 weeks back for a new user and ends today", () => {
  // Wednesday 2026-11-18: this week's Monday is 11-16, 17 weeks earlier is 2026-07-20.
  const v = yearView("2026-11-18", none);
  expect(v.start).toBe("2026-07-20");
  expect(v.days).toHaveLength(17 * 7 + 3);
  expect(v.days.every((d) => d === 0)).toBe(true);
});

it("puts each thing on its day and counts them", () => {
  const v = yearView("2026-11-18", {
    weigh: ["2026-11-18", "2026-11-02"],
    eat: ["2026-11-18"],
    sleep: ["2026-11-17"],
    train: ["2026-11-18", "2026-11-19"],
  });
  expect(v.start).toBe("2026-07-20");
  expect(v.days.at(-1)).toBe(DONE.weigh | DONE.eat | DONE.train);
  expect(doneCount(v.days.at(-1) as number)).toBe(3);
  expect(v.days.at(-2)).toBe(DONE.sleep);
  expect(v.days.filter((d) => d !== 0)).toHaveLength(3);
});

it("reaches back to the first day used, 53 weeks at most", () => {
  expect(yearView("2026-11-18", { ...none, weigh: ["2026-05-07"] }).start).toBe("2026-05-04");
  const old = yearView("2026-11-18", { ...none, weigh: ["2024-01-01"] });
  expect(old.start).toBe("2025-11-17");
  expect(old.days).toHaveLength(52 * 7 + 3);
});
