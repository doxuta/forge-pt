import { describe, expect, it } from "vitest";
import { addDays, plannedDays, weekCheck, weekStreak } from "../src/index.ts";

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

  it("keeps the streak from the week before through a week away, and an empty one adds nothing", () => {
    expect(weekStreak(sessions, 4, MON_16).streakWeeks).toBe(0);
    const before = sessions.slice(0, 3);
    expect(weekStreak(before, 4, MON_16).streakWeeks).toBe(0);
    expect(weekStreak(before, 4, MON_16, trip)).toMatchObject({ streakWeeks: 1, weekTarget: 3 });
  });

  it("counts a marked week that was trained: marking days never lowers the streak", () => {
    // Two weeks of 3, then 4 sessions Mon-Thu of a week with 0 to 7 days marked away.
    const trained = [
      ...["2026-10-26", "2026-10-28", "2026-10-30"],
      ...["2026-11-02", "2026-11-04", "2026-11-06"],
      ...["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"],
    ].map(at);
    for (let n = 0; n <= 7; n++)
      expect(weekStreak(trained, 4, MON_16, days("2026-11-09", n)).streakWeeks).toBe(3);
    // A single session is enough once nothing is asked, and still not nothing.
    expect(weekStreak([at("2026-11-10")], 4, MON_16, trip).streakWeeks).toBe(1);
    expect(weekStreak([], 4, MON_16, trip).streakWeeks).toBe(0);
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
      // The two earlier weeks, the one away was trained in; this empty one adds nothing.
      streakWeeks: 2,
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
      streakWeeks: 3,
      thisWeekDone: 2,
      weekTarget: 3,
    });
    expect(weekStreak(now.slice(0, -1), 4, thursday, [...trip, "2026-11-16"]).streakWeeks).toBe(2);
  });
});

describe("weekStreak across a change of schedule", () => {
  // Four weeks of 3 sessions from Monday 2026-10-05, read on Monday 11-02.
  const NOV_2 = new Date("2026-11-02T05:00:00Z");
  const threeAWeek = ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"].flatMap((m) =>
    [0, 2, 4].map((n) => new Date(`${addDays(m, n)}T12:00:00+07:00`)),
  );
  const daysOf = (spans: { from: string; daysPerWeek: number }[]) => (week: string) =>
    plannedDays(spans, week, addDays(week, 7)) ?? 4;

  it("judges each week by the plan of that week, in both directions", () => {
    const up = daysOf([
      { from: "2026-10-01", daysPerWeek: 4 },
      { from: "2026-11-02", daysPerWeek: 5 },
    ]);
    // Moved up to 5 today: the weeks trained on 4 keep their streak; today's plan is what is stated.
    expect(weekStreak(threeAWeek, 5, NOV_2, [], up)).toMatchObject({
      streakWeeks: 4,
      weekTarget: 4,
    });
    const down = daysOf([
      { from: "2026-10-01", daysPerWeek: 5 },
      { from: "2026-11-02", daysPerWeek: 4 },
    ]);
    // Moved down to 4 today: weeks that fell short of 5 do not turn into a streak after the fact.
    expect(weekStreak(threeAWeek, 4, NOV_2, [], down).streakWeeks).toBe(0);
  });

  it("asks the lower of two plans of the week the schedule changed in", () => {
    const spans = [
      { from: "2026-10-01", daysPerWeek: 4 },
      { from: "2026-10-28", daysPerWeek: 5 },
    ];
    expect(plannedDays(spans, "2026-10-19", "2026-10-26")).toBe(4);
    expect(plannedDays(spans, "2026-10-26", "2026-11-02")).toBe(4);
    expect(plannedDays(spans, "2026-11-02", "2026-11-09")).toBe(5);
    expect(plannedDays(spans, "2026-09-01", "2026-09-08")).toBe(4); // before the first
    expect(plannedDays([], "2026-10-26", "2026-11-02")).toBeNull();
    // Changed twice on one day: the plan in force for no time at all does not count.
    const twice = [
      { from: "2026-10-01", daysPerWeek: 5 },
      { from: "2026-10-28", daysPerWeek: 4 },
      { from: "2026-10-28", daysPerWeek: 5 },
    ];
    expect(plannedDays(twice, "2026-10-26", "2026-11-02")).toBe(5);
  });
});

describe("weekCheck's sessions row against the streak's rule", () => {
  const check = (sessionsDone: number, flaggedDays = 0, beforeProgram = 0, daysPerWeek = 4) =>
    weekCheck({ days: [], nights: [], sessionsDone, flaggedDays, beforeProgram, daysPerWeek })
      .sessions;

  it("lowers the target by its share of marked days, no more", () => {
    expect(check(0, 1).mark).toBe("low"); // one sick day does not excuse a week of nothing
    expect(check(1, 1).mark).toBe("low");
    expect(check(2, 1).mark).toBe("ok"); // 3 - round(4/7) = 2
    expect(check(0, 7).mark).toBe("unknown"); // nothing asked, nothing done
    expect(check(4, 7).mark).toBe("ok");
    expect(check(2).mark).toBe("low");
    expect(check(3).mark).toBe("ok");
  });

  it("asks nothing of the days before the first program", () => {
    expect(check(0, 0, 7)).toEqual({ mark: "unknown", done: 0, planned: 4, newProgram: true });
    expect(check(0, 0, 5).mark).toBe("unknown"); // 3 - round(20/7) = 0
    expect(check(1, 0, 5).mark).toBe("ok");
    expect(check(0, 0, 3).mark).toBe("low"); // 4 days into the plan and nothing done
    expect(check(0, 0, 0)).toEqual({ mark: "low", done: 0, planned: 4 });
  });
});
