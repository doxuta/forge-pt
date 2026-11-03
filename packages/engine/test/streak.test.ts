import { describe, expect, it } from "vitest";
import { addDays, weekStreak } from "../src/index.ts";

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

// scratchpad sim/office: 3 sessions in the week of 02/11, then a trip 09–15/11 marked away all
// week with 2 hotel sessions, on a 4-day plan (3 keep the streak).
describe("weekStreak with days marked ill or away", () => {
  const MON_16 = new Date("2026-11-16T01:00:00Z"); // Monday 08:00 +07
  const at = (day: string) => new Date(`${day}T12:00:00+07:00`);
  const sessions = ["2026-11-02", "2026-11-04", "2026-11-07", "2026-11-10", "2026-11-12"].map(at);
  const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
  const trip = days("2026-11-09", 7);

  it("keeps the streak from the week before through a week away (16/11 shows 1, not 0)", () => {
    expect(weekStreak(sessions, 4, MON_16).streakWeeks).toBe(0);
    expect(weekStreak(sessions, 4, MON_16, trip)).toMatchObject({ streakWeeks: 1, weekTarget: 3 });
  });

  it("still breaks it on a week with no flag and 2 of 3 sessions", () => {
    // A flag in another week does not help.
    expect(weekStreak(sessions, 4, MON_16, ["2026-11-03"]).streakWeeks).toBe(0);
  });

  it("lowers a week's target by its share of marked days", () => {
    // 2 sick days on a 4-day plan: round(2 × 4 / 7) = 1 session off, so 2 pass.
    expect(weekStreak(sessions, 4, MON_16, ["2026-11-11", "2026-11-12"]).streakWeeks).toBe(2);
  });

  it("does not let this week, marked away through, extend the streak", () => {
    const sunday = new Date("2026-11-22T05:00:00Z"); // 12:00 +07, week of 16/11, no session
    expect(weekStreak(sessions, 4, sunday, [...trip, ...days("2026-11-16", 7)])).toMatchObject({
      streakWeeks: 1,
      thisWeekDone: 0,
      // What the screens state stays the plan's: never "0 keep the streak".
      weekTarget: 3,
    });
  });

  it("counts this week once its lowered target is met", () => {
    // Ill Monday and Tuesday of the week of 16/11, two sessions since: 2 keep the streak.
    const thursday = new Date("2026-11-19T05:00:00Z");
    const now = [...sessions, at("2026-11-18"), at("2026-11-19")];
    expect(weekStreak(now, 4, thursday, [...trip, "2026-11-16", "2026-11-17"])).toMatchObject({
      streakWeeks: 2,
      thisWeekDone: 2,
      weekTarget: 3,
    });
    expect(weekStreak(now.slice(0, -1), 4, thursday, [...trip, "2026-11-16"]).streakWeeks).toBe(1);
  });
});
