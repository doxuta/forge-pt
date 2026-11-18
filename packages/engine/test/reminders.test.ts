import { expect, it } from "vitest";
import {
  dueReminders,
  type HabitStatus,
  inWindow,
  localMinutes,
  morningStart,
  trainingWindow,
  weeklyWindow,
} from "../src/index.ts";

const at = (local: string) => new Date(`${local}+07:00`);
const NOT_EXPECTED: HabitStatus = {
  expectedToday: false,
  trainedToday: false,
  missState: "none",
  reasons: [],
};
const EXPECTED: HabitStatus = { ...NOT_EXPECTED, expectedToday: true };

const due = (x: Partial<Parameters<typeof dueReminders>[0]> & { now: Date }) =>
  dueReminders({
    preferredTime: null,
    weighedToday: false,
    excusedToday: false,
    habit: NOT_EXPECTED,
    weeklyReady: false,
    weeklyHeld: false,
    sentToday: [],
    ...x,
  });

it("reads local minutes and half-open windows", () => {
  expect(localMinutes(at("2026-11-03T07:05:59"))).toBe(425);
  expect(localMinutes(new Date("2026-11-02T17:00:00Z"))).toBe(0); // 00:00 +07 on 11-03
  expect(inWindow(at("2026-11-03T07:00:00"), { from: "07:00", to: "10:00" })).toBe(true);
  expect(inWindow(at("2026-11-03T10:00:00"), { from: "07:00", to: "10:00" })).toBe(false);
  expect(inWindow(at("2026-11-03T23:30:00"), { from: "21:00", to: "06:00" })).toBe(true);
  expect(inWindow(at("2026-11-03T05:59:00"), { from: "21:00", to: "06:00" })).toBe(true);
  expect(inWindow(at("2026-11-03T06:00:00"), { from: "21:00", to: "06:00" })).toBe(false);
});

it("sends the weigh-in reminder only inside 07:00–10:00", () => {
  expect(due({ now: at("2026-11-03T07:00:00") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 10800 },
  ]); // R1
  expect(due({ now: at("2026-11-03T09:59:30") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 30 },
  ]); // R2
  expect(due({ now: at("2026-11-03T10:00:00") })).toEqual([]);
  expect(due({ now: at("2026-11-03T08:10:00") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 6600 },
  ]); // R3
  expect(due({ now: at("2026-11-03T11:00:00") })).toEqual([]);
  expect(due({ now: at("2026-11-03T07:00:00"), weighedToday: true })).toEqual([]);
});

it("merges Monday's weigh-in into the check-in reminder", () => {
  expect(due({ now: at("2026-11-02T07:05:00"), weeklyReady: true })).toEqual([
    { kind: "weekly", variant: "weigh_first", ttlSeconds: 14100 },
  ]); // R4
  expect(due({ now: at("2026-11-02T07:05:00") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 10500 },
  ]); // R4b
  expect(due({ now: at("2026-11-02T07:05:00"), weeklyReady: true, weighedToday: true })).toEqual([
    { kind: "weekly", variant: "plain", ttlSeconds: 14100 },
  ]);
  // The check-in reminder already went out: no weigh-in reminder later that morning.
  expect(due({ now: at("2026-11-02T07:10:00"), weeklyReady: true, sentToday: ["weekly"] })).toEqual(
    [],
  );
  // The check-in is only ever a Monday reminder.
  expect(due({ now: at("2026-11-03T07:05:00"), weeklyReady: true })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 10500 },
  ]);
});

it("asks for no weigh-in on a day marked ill or away", () => {
  // Those weigh-ins are left out of the check-in, so the morning reminder would ask for nothing.
  expect(due({ now: at("2026-11-03T07:30:00"), excusedToday: true })).toEqual([]);
  // Monday's check-in reminder still goes out, without asking to weigh first.
  expect(due({ now: at("2026-11-02T07:30:00"), weeklyReady: true, excusedToday: true })).toEqual([
    { kind: "weekly", variant: "plain", ttlSeconds: 12600 },
  ]);
  // The training reminder is not the weigh-in's business.
  expect(due({ now: at("2026-11-03T17:30:00"), excusedToday: true, habit: EXPECTED })).toEqual([
    { kind: "training", variant: "none", ttlSeconds: 1800 },
  ]);
});

it("announces no new calories on a week held for weigh-ins", () => {
  for (const weighedToday of [false, true])
    expect(
      due({ now: at("2026-11-02T07:30:00"), weeklyReady: true, weeklyHeld: true, weighedToday }),
    ).toEqual([{ kind: "weekly", variant: "hold", ttlSeconds: 12600 }]);
  // The question is answered: no check-in reminder, the weigh-in one comes back.
  expect(due({ now: at("2026-11-02T07:30:00"), weeklyHeld: true })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 9000 },
  ]);
});

it("never sends more than two a day or inside quiet hours", () => {
  const r5 = { now: at("2026-11-03T17:30:00"), preferredTime: "18:00", habit: EXPECTED };
  expect(due({ ...r5, sentToday: ["weigh_in"] })).toEqual([
    { kind: "training", variant: "none", ttlSeconds: 1800 },
  ]); // R5
  expect(due({ ...r5, sentToday: ["weigh_in", "weekly"] })).toEqual([]); // R6
  const r7 = { preferredTime: "06:30", habit: EXPECTED };
  expect(due({ ...r7, now: at("2026-11-03T06:00:00") })).toEqual([
    { kind: "training", variant: "none", ttlSeconds: 1800 },
  ]); // R7
  expect(due({ ...r7, now: at("2026-11-03T05:59:00") })).toEqual([]);
});

it("times the training reminder from the preferred time", () => {
  expect(trainingWindow("18:00")).toEqual({ from: "17:00", to: "18:00" });
  expect(trainingWindow("20:00")).toEqual({ from: "19:00", to: "20:00" });
  expect(trainingWindow("06:30")).toEqual({ from: "06:00", to: "06:30" });
  expect(trainingWindow("05:00")).toEqual({ from: "06:00", to: "06:30" });
  // Quiet hours start at 22:00: a late trainer is reminded the hour before them.
  expect(trainingWindow("23:00")).toEqual({ from: "21:00", to: "22:00" });
  expect(trainingWindow("21:30")).toEqual({ from: "20:30", to: "21:30" });
  expect(trainingWindow(null)).toEqual({ from: "17:00", to: "18:00" });
  expect(due({ now: at("2026-11-03T21:30:00"), preferredTime: "23:00", habit: EXPECTED })).toEqual([
    { kind: "training", variant: "none", ttlSeconds: 1800 },
  ]); // R8
  // An hour after midnight is a late evening, never a 06:00 reminder (audit 2026-11-11, finding 5).
  for (const late of ["00:00", "01:00", "03:59"])
    expect(trainingWindow(late), late).toEqual({ from: "21:00", to: "22:00" });
  expect(trainingWindow("04:00")).toEqual({ from: "06:00", to: "06:30" });
  expect(due({ now: at("2026-11-03T06:00:00"), preferredTime: "01:00", habit: EXPECTED })).toEqual(
    [],
  );
  // Nothing at all from 22:00 on.
  for (const now of ["2026-11-03T22:00:00", "2026-11-03T23:30:00", "2026-11-04T00:30:00"])
    expect(due({ now: at(now), preferredTime: "23:00", habit: EXPECTED }), now).toEqual([]);
  expect(
    due({ now: at("2026-11-03T17:30:00"), habit: { ...EXPECTED, missState: "once" } }),
  ).toEqual([{ kind: "training", variant: "once", ttlSeconds: 1800 }]); // R9
  expect(due({ now: at("2026-11-03T17:30:00"), habit: NOT_EXPECTED })).toEqual([]);
});

it("starts the morning at the hour the user set, else 07:00 or a later usual wake time", () => {
  const start = (reminderTime: string | null, wakeTimes: string[] = []) =>
    morningStart({ reminderTime, wakeTimes });
  expect(start(null)).toBe("07:00");
  expect(start("10:00")).toBe("10:00");
  // His choice wins over what the nights say, earlier or later.
  expect(start("05:30", ["10:00", "10:30", "11:00"])).toBe("05:30");
  // Unset: the middle of the wake times he logged, when that is later than 07:00.
  expect(start(null, ["10:00", "10:40", "11:30"])).toBe("10:40");
  expect(start(null, ["09:00", "10:00", "10:30", "12:00"])).toBe("10:15");
  expect(start(null, ["05:30", "06:00", "06:15"])).toBe("07:00");
  // Two nights say too little.
  expect(start(null, ["11:00", "11:30"])).toBe("07:00");
  // A day-sleeper's wake times are followed as they are (the owner's logs: 15:30 to 19:30).
  expect(start(null, ["15:30", "17:00", "19:30"])).toBe("17:00");
  expect(start("20:00")).toBe("20:00");
  // Never before 04:00 nor after 20:00, whatever is stored or logged.
  expect(start("02:00")).toBe("04:00");
  expect(start("21:00")).toBe("20:00");
  expect(start(null, ["20:30", "21:00", "23:00"])).toBe("20:00");
});

it("cuts a late morning window at the quiet hours: from 20:00 the weigh-in has 2 hours, not 3", () => {
  const late = { morningStart: "20:00" };
  expect(due({ ...late, now: at("2026-11-03T19:55:00") })).toEqual([]);
  // The push's life ends at 22:00 too: a phone back online at 22:30 shows nothing.
  expect(due({ ...late, now: at("2026-11-03T20:00:00") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 7200 },
  ]);
  expect(due({ ...late, now: at("2026-11-03T21:59:30") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 30 },
  ]);
  for (const now of ["2026-11-03T22:00:00", "2026-11-03T22:30:00", "2026-11-04T00:30:00"])
    expect(due({ ...late, now: at(now) }), now).toEqual([]);
  // Monday's check-in (4 hours by default) ends there as well.
  expect(weeklyWindow("20:00")).toEqual({ from: "20:00", to: "22:00" });
  expect(weeklyWindow("19:00")).toEqual({ from: "19:00", to: "22:00" });
  expect(due({ ...late, now: at("2026-11-02T20:05:00"), weeklyReady: true })).toEqual([
    { kind: "weekly", variant: "weigh_first", ttlSeconds: 6900 },
  ]);
  // A window that ends before 22:00 keeps its length.
  expect(due({ morningStart: "17:00", now: at("2026-11-03T17:00:00") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 10800 },
  ]);
  // He trains at 20:00: the session reminder (from 19:00) and the weigh-in are the day's two.
  expect(
    due({
      ...late,
      now: at("2026-11-03T20:00:00"),
      preferredTime: "20:00",
      habit: EXPECTED,
      sentToday: ["training"],
    }),
  ).toEqual([{ kind: "weigh_in", variant: "plain", ttlSeconds: 7200 }]);
});

it("moves the weigh-in and Monday windows to the morning start, same lengths", () => {
  const late = { morningStart: "10:00" };
  // A night owl is not pinged at 07:00 (audit 2026-11-11, finding 5).
  expect(due({ ...late, now: at("2026-11-03T07:00:00") })).toEqual([]);
  expect(due({ ...late, now: at("2026-11-03T09:55:00") })).toEqual([]);
  expect(due({ ...late, now: at("2026-11-03T10:00:00") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 10800 },
  ]);
  expect(due({ ...late, now: at("2026-11-03T13:00:00") })).toEqual([]);
  expect(due({ ...late, now: at("2026-11-02T07:05:00"), weeklyReady: true })).toEqual([]);
  expect(due({ ...late, now: at("2026-11-02T10:05:00"), weeklyReady: true })).toEqual([
    { kind: "weekly", variant: "weigh_first", ttlSeconds: 14100 },
  ]);
  expect(weeklyWindow("10:00")).toEqual({ from: "10:00", to: "14:00" });
  expect(weeklyWindow()).toEqual({ from: "07:00", to: "11:00" });
  // An early riser's own hour opens the morning before 06:00: the quiet hours end at his choice.
  expect(due({ morningStart: "05:00", now: at("2026-11-03T05:00:00") })).toEqual([
    { kind: "weigh_in", variant: "plain", ttlSeconds: 10800 },
  ]);
  expect(due({ morningStart: "05:00", now: at("2026-11-03T04:55:00") })).toEqual([]);
});

it("says that weigh-ins are what a held week is short of, when they are", () => {
  const monday = { now: at("2026-11-02T07:30:00"), weeklyReady: true, weeklyHeld: true };
  expect(due({ ...monday, weeklyNeedsWeighIns: true })).toEqual([
    { kind: "weekly", variant: "hold_weigh", ttlSeconds: 12600 },
  ]);
  expect(due(monday)).toEqual([{ kind: "weekly", variant: "hold", ttlSeconds: 12600 }]);
});

it("never resends a kind already sent today", () => {
  expect(due({ now: at("2026-11-03T07:00:00"), sentToday: ["weigh_in"] })).toEqual([]);
});
