import { expect, it } from "vitest";
import { expectedOn, habitStatus, weekStreak } from "../src/index.ts";

// Week Monday 2026-11-02 … Sunday 11-08; the program started 10-26, so `since` is 10-27.
const WEEK = [
  "2026-11-02",
  "2026-11-03",
  "2026-11-04",
  "2026-11-05",
  "2026-11-06",
  "2026-11-07",
  "2026-11-08",
];
const SINCE = "2026-10-27";
const H1 = ["2026-11-02", "2026-11-03", "2026-11-05", "2026-11-07"];
const H9 = ["2026-11-02", "2026-11-04", "2026-11-06", "2026-11-07"];

const status = (trainedDays: string[], today: string, since = SINCE) =>
  habitStatus({ trainedDays, daysPerWeek: 4, today, since });

it("spaces 4 and 5 sessions evenly across the week", () => {
  const row = (trained: string[], d: number) => WEEK.map((day) => expectedOn(day, trained, d));
  expect(row([], 4)).toEqual([false, true, true, true, true, true, true]);
  expect(row(H1, 4)).toEqual([false, false, false, false, false, false, false]);
  expect(row(H9, 4)).toEqual([false, false, false, false, false, false, false]);
  expect(row(["2026-11-02"], 4)).toEqual([false, false, false, true, true, true, true]);
  expect(row(["2026-11-02", "2026-11-04"], 5)).toEqual([
    false,
    false,
    true,
    false,
    true,
    true,
    true,
  ]);
});

it("reports one miss as once and never counts further", () => {
  expect(status(["2026-11-02"], "2026-11-06")).toMatchObject({
    missState: "once",
    expectedToday: true,
    reasons: [{ ruleId: "habit.missed_once" }, { ruleId: "habit.minimum_session" }],
  }); // H11
  expect(status(["2026-10-12"], "2026-11-02", "2026-10-05")).toMatchObject({
    missState: "twice_plus",
    expectedToday: false,
    reasons: [{ ruleId: "habit.never_miss_twice" }, { ruleId: "habit.minimum_session" }],
  }); // H6
  expect(status(["2026-11-02", "2026-11-03"], "2026-11-06")).toMatchObject({
    missState: "none",
    expectedToday: false,
    reasons: [],
  }); // H2
  expect(status(["2026-11-02", "2026-11-03"], "2026-11-07")).toMatchObject({
    missState: "none",
    expectedToday: true,
  }); // H3
});

it("treats a session in progress today as trained and ignores days before the program", () => {
  // H7: the API adds the day of today's in_progress session to trainedDays.
  expect(status(["2026-11-02", "2026-11-03", "2026-11-05"], "2026-11-05")).toEqual({
    trainedToday: true,
    expectedToday: false,
    missState: "none",
    reasons: [],
  });
  expect(status([], "2026-11-05", "2026-11-04")).toMatchObject({
    missState: "once",
    expectedToday: true,
  }); // H8
  expect(status(["2026-11-02", "2026-11-03", "2026-11-07"], "2026-11-08")).toMatchObject({
    missState: "none",
    expectedToday: false,
  }); // H4
  expect(status(H1, "2026-11-09")).toMatchObject({ missState: "none", expectedToday: false }); // H5
});

it("never marks a miss in a week that meets the forgiving target, whatever the weekdays", () => {
  for (const trained of [H1, H9]) {
    for (const today of WEEK.slice(1)) {
      expect(status(trained, today)).toMatchObject({ missState: "none", expectedToday: false });
    }
  }
  expect(status(["2026-11-02", "2026-11-03", "2026-11-04"], "2026-11-09")).toMatchObject({
    missState: "none",
    expectedToday: false,
  }); // H10
});

it("counts training days, not sessions", () => {
  // Two sessions on 11-02 are one training day: on 11-05, 1 < 2 (counting sessions would give 2 < 2).
  expect(expectedOn("2026-11-05", ["2026-11-02", "2026-11-02"], 4)).toBe(true);
});

it("ends the week's expected days once its sessions meet the weekStreak target", () => {
  // Two sessions on Monday and one on Tuesday: weekStreak counts 3 of 3, so nothing is missed.
  const twoOnMonday = ["2026-11-02", "2026-11-02", "2026-11-03"];
  expect(
    weekStreak(
      twoOnMonday.map((d) => new Date(`${d}T01:00:00Z`)),
      4,
      new Date("2026-11-08T02:00:00Z"),
    ),
  ).toMatchObject({ thisWeekDone: 3, weekTarget: 3 });
  for (const today of WEEK.slice(2))
    expect(status(twoOnMonday, today)).toMatchObject({ missState: "none", expectedToday: false });
});

it("paces a program that starts mid-week from its first day", () => {
  // Started Thursday 11-05; trained Friday and Saturday, rested Sunday.
  const trained = ["2026-11-06", "2026-11-07"];
  const since = "2026-11-06";
  expect(status([], "2026-11-05", since)).toMatchObject({ expectedToday: false });
  expect(status(trained, "2026-11-08", since)).toMatchObject({
    missState: "none",
    expectedToday: false,
  });
  expect(status(trained, "2026-11-10", since)).toMatchObject({ missState: "none" });
  // A full week from Monday still counts every day: with no session, Wednesday is a miss.
  expect(status([], "2026-11-04", "2026-11-03")).toMatchObject({ missState: "once" });
});

it("never counts a day marked ill or away as a miss, nor expects training on it", () => {
  // Same as H11 (a miss on 11-05), but 11-05 was marked ill.
  expect(
    habitStatus({
      trainedDays: ["2026-11-02"],
      daysPerWeek: 4,
      today: "2026-11-06",
      since: SINCE,
      excusedDays: ["2026-11-03", "2026-11-04", "2026-11-05"],
    }),
    // 3 marked days on 4 a week: 3 - round(12/7) = 1, so Monday's session has met the week.
  ).toMatchObject({ missState: "none", expectedToday: false });
  expect(
    habitStatus({
      trainedDays: [],
      daysPerWeek: 4,
      today: "2026-11-06",
      since: SINCE,
      excusedDays: ["2026-11-03", "2026-11-04", "2026-11-05"],
    }),
  ).toMatchObject({ expectedToday: true });
  expect(
    habitStatus({
      trainedDays: ["2026-11-02"],
      daysPerWeek: 4,
      today: "2026-11-06",
      since: SINCE,
      excusedDays: ["2026-11-06"],
    }),
  ).toMatchObject({ expectedToday: false });
});

it("does not ask for the sessions of a sick stretch afterwards", () => {
  // Sick Mon-Thu, one session on Friday: the streak has this week met (3 - round(16/7) = 1).
  const sick = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"];
  const week = (trainedDays: string[], today: string) =>
    habitStatus({ trainedDays, daysPerWeek: 4, today, since: SINCE, excusedDays: sick });
  expect(week(["2026-11-06"], "2026-11-07")).toMatchObject({ expectedToday: false });
  expect(
    weekStreak([new Date("2026-11-06T05:00:00Z")], 4, new Date("2026-11-07T05:00:00Z"), sick),
  ).toMatchObject({ streakWeeks: 1 });
  // Nothing trained: Friday asks nothing, Saturday and Sunday keep the lowered target in reach.
  expect(expectedOn("2026-11-06", [], 4, "", sick)).toBe(false);
  expect(expectedOn("2026-11-07", [], 4, "", sick)).toBe(true);
  // Two rest days after the illness are one miss at most, never "twice in a row".
  const metBefore = ["2026-10-26", "2026-10-28", "2026-10-30"];
  expect(week(metBefore, "2026-11-08")).toMatchObject({ missState: "once", expectedToday: true });
  // A week marked through asks for nothing at all.
  const all = ["2026-11-02", ...sick.slice(1), "2026-11-06", "2026-11-07", "2026-11-08"];
  expect(WEEK.some((day) => expectedOn(day, [], 4, "", all))).toBe(false);
});

it("asks no second session of a week its marked days cut to one", () => {
  const sick = ["2026-11-02", "2026-11-03", "2026-11-04"];
  // 4 days a week, 3 of them marked: the week asks one, and Thursday gave it.
  expect(expectedOn("2026-11-08", ["2026-11-05"], 4, "", sick)).toBe(false);
  expect(expectedOn("2026-11-08", [], 4, "", sick)).toBe(true);
});
