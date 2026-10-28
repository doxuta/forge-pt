import { describe, expect, it } from "vitest";
import { weekStreak } from "../src/index.ts";

// 2026-10-28 is a Wednesday; its week starts Monday 2026-10-26 (+07).
const NOW = new Date("2026-10-28T05:00:00Z");
const DAY_MS = 86_400_000;

/** `n` sessions in the week that starts `weeksAgo` weeks before the current week (Tuesday noon +07). */
const week = (weeksAgo: number, n: number): Date[] =>
  Array.from(
    { length: n },
    (_, i) => new Date(Date.parse("2026-10-27T05:00:00Z") - weeksAgo * 7 * DAY_MS + i * 3_600_000),
  );

describe("weekStreak", () => {
  it("counts consecutive passed weeks back from last week", () => {
    const sessions = [...week(1, 3), ...week(2, 3), ...week(3, 3), ...week(0, 1)];
    expect(weekStreak(sessions, 4, NOW)).toEqual({
      streakWeeks: 3,
      thisWeekDone: 1,
      weekTarget: 3,
      totalDone: 10,
    });
  });

  it("adds this week once it passes", () => {
    const sessions = [...week(1, 3), ...week(2, 3), ...week(3, 3), ...week(0, 3)];
    expect(weekStreak(sessions, 4, NOW).streakWeeks).toBe(4);
  });

  it("restarts the count after a week that fell short", () => {
    const sessions = [...week(1, 3), ...week(2, 2), ...week(3, 3), ...week(4, 3)];
    expect(weekStreak(sessions, 4, NOW).streakWeeks).toBe(1);
  });

  it("does not break the streak while this week is still short", () => {
    const result = weekStreak([...week(1, 3), ...week(2, 3)], 4, NOW);
    expect(result.streakWeeks).toBe(2);
    expect(result.thisWeekDone).toBe(0);
  });

  it("puts Sunday 23:30 (+07) in the week that started on Monday 2026-10-19", () => {
    const lateSunday = new Date("2026-10-25T16:30:00Z");
    // clock still inside that week: counted as this week
    expect(weekStreak([lateSunday], 4, new Date("2026-10-25T16:45:00Z")).thisWeekDone).toBe(1);
    // clock moved to the next week (Monday 2026-10-26): it is last week's session
    expect(weekStreak([lateSunday], 4, NOW).thisWeekDone).toBe(0);
    expect(weekStreak([lateSunday], 1, NOW).streakWeeks).toBe(1);
  });

  it("is all zero with a target of 3 when nothing was done", () => {
    expect(weekStreak([], 4, NOW)).toEqual({
      streakWeeks: 0,
      thisWeekDone: 0,
      weekTarget: 3,
      totalDone: 0,
    });
  });

  it("never asks for less than one session a week", () => {
    expect(weekStreak([], 1, NOW).weekTarget).toBe(1);
    expect(weekStreak(week(1, 1), 1, NOW).streakWeeks).toBe(1);
  });
});
