import { expect, it } from "vitest";
import {
  dueReminders,
  type HabitStatus,
  inWindow,
  localMinutes,
  trainingWindow,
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
  expect(trainingWindow("06:30")).toEqual({ from: "06:00", to: "06:30" });
  expect(trainingWindow("05:00")).toEqual({ from: "06:00", to: "06:30" });
  expect(trainingWindow("23:00")).toEqual({ from: "20:00", to: "21:00" });
  expect(trainingWindow(null)).toEqual({ from: "17:00", to: "18:00" });
  expect(due({ now: at("2026-11-03T20:30:00"), preferredTime: "23:00", habit: EXPECTED })).toEqual([
    { kind: "training", variant: "none", ttlSeconds: 1800 },
  ]); // R8
  expect(
    due({ now: at("2026-11-03T17:30:00"), habit: { ...EXPECTED, missState: "once" } }),
  ).toEqual([{ kind: "training", variant: "once", ttlSeconds: 1800 }]); // R9
  expect(due({ now: at("2026-11-03T17:30:00"), habit: NOT_EXPECTED })).toEqual([]);
});

it("never resends a kind already sent today", () => {
  expect(due({ now: at("2026-11-03T07:00:00"), sentToday: ["weigh_in"] })).toEqual([]);
});
