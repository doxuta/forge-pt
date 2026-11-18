import { expect, it } from "vitest";
import { nextThing } from "../src/components/TodayChecklist.tsx";

const base = { training: false, ate: false, now: "16:00", trainAt: "20:00" };
const ALL = ["weigh", "sleep", "train", "protein", "kcal"] as const;

it("offers the weigh-in first after waking, then last night's sleep", () => {
  expect(nextThing({ ...base, todo: ALL })).toBe("weigh");
  expect(nextThing({ ...base, todo: ["sleep", "train", "protein", "kcal"] })).toBe("sleep");
});

it("puts the weigh-in last once something is eaten", () => {
  expect(nextThing({ ...base, ate: true, todo: ALL })).toBe("sleep");
  expect(nextThing({ ...base, ate: true, todo: ["weigh", "kcal"] })).toBe("kcal");
  expect(nextThing({ ...base, ate: true, todo: ["weigh"] })).toBe("weigh");
});

it("offers food before his training hour and the session from an hour before it", () => {
  const todo = ["train", "protein", "kcal"] as const;
  expect(nextThing({ ...base, now: "18:59", todo })).toBe("kcal");
  expect(nextThing({ ...base, now: "19:00", todo })).toBe("train");
  expect(nextThing({ ...base, now: "23:30", todo })).toBe("train");
  // A night owl's 00:30: any hour of the day is at or past it.
  expect(nextThing({ ...base, now: "16:00", trainAt: "00:30", todo })).toBe("train");
  expect(nextThing({ ...base, now: "10:00", todo: ["protein"] })).toBe("protein");
});

it("goes back to a session left open before anything else, and offers nothing when all is done", () => {
  expect(nextThing({ ...base, training: true, todo: ALL })).toBe("train");
  expect(nextThing({ ...base, todo: [] })).toBeNull();
});
