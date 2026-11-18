import { describe, expect, it } from "vitest";
import { addDays, suggestProgramme } from "../src/index.ts";

// 2026-11-18 is a Wednesday: this week starts Monday 2026-11-16, the two complete weeks before it
// start on 2026-11-02 and 2026-11-09.
const TODAY = "2026-11-18";
const W1 = "2026-11-02";
const W2 = "2026-11-09";
/** `n` session days from a week's Monday on, every other day. */
const days = (monday: string, n: number) =>
  Array.from({ length: n }, (_, i) => addDays(monday, i * 2));
const ask = (over: Partial<Parameters<typeof suggestProgramme>[0]> = {}) =>
  suggestProgramme({
    today: TODAY,
    daysPerWeek: 4,
    programStart: W1,
    sessionDays: [],
    flaggedDays: [],
    ...over,
  });

describe("suggestProgramme", () => {
  it("the owner's two weeks, 3 and 0 sessions of 4: offers 2 days", () => {
    expect(ask({ sessionDays: days(W1, 3) })).toEqual({
      days: 2,
      planned: 4,
      weeks: [
        { weekStart: W1, done: 3 },
        { weekStart: W2, done: 0 },
      ],
    });
  });

  it("offers at half the planned sessions, and nothing over it", () => {
    expect(ask({ sessionDays: [...days(W1, 2), ...days(W2, 2)] })?.days).toBe(2);
    expect(ask({ sessionDays: [...days(W1, 3), ...days(W2, 2)] })).toBeNull();
  });

  it("offers 3 days only to an average over 2 a week", () => {
    const five = { daysPerWeek: 5 };
    expect(ask({ ...five, sessionDays: [...days(W1, 3), ...days(W2, 2)] })?.days).toBe(3);
    expect(ask({ ...five, sessionDays: [...days(W1, 2), ...days(W2, 2)] })?.days).toBe(2);
    expect(ask({ ...five, sessionDays: [...days(W1, 3), ...days(W2, 3)] })).toBeNull();
  });

  it("never offers the plan he has, or a bigger one", () => {
    expect(ask({ daysPerWeek: 3, sessionDays: days(W1, 3) })?.days).toBe(2);
    expect(ask({ daysPerWeek: 2 })).toBeNull();
    expect(ask({ daysPerWeek: 2, sessionDays: days(W1, 1) })).toBeNull();
  });

  it("says nothing when a week had 3 or more flagged days", () => {
    const sick = [0, 1, 2].map((i) => addDays(W2, i));
    expect(ask({ sessionDays: days(W1, 3), flaggedDays: sick })).toBeNull();
    // Two flagged days leave the week in; a day flagged twice is one day.
    expect(ask({ sessionDays: days(W1, 3), flaggedDays: [W2, W2, addDays(W2, 1)] })?.days).toBe(2);
    // Flags of this week or of older weeks are not the two weeks'.
    expect(
      ask({ flaggedDays: [0, 1, 2].flatMap((i) => [addDays(TODAY, -i), addDays(W1, -1 - i)]) })
        ?.days,
    ).toBe(2);
  });

  it("only reads weeks the programme ran: days before it started count as flagged ones", () => {
    // Started on the Wednesday of the first week: two days before it, still read.
    expect(ask({ programStart: addDays(W1, 2) })?.days).toBe(2);
    // Started on the Thursday, or changed last week: nothing to say yet.
    expect(ask({ programStart: addDays(W1, 3) })).toBeNull();
    expect(ask({ programStart: addDays(W2, 1) })).toBeNull();
  });

  it("reads only the two complete weeks: this week's sessions and older ones change nothing", () => {
    const outside = [TODAY, addDays(TODAY, -1), ...days(addDays(W1, -7), 4)];
    expect(ask({ sessionDays: [...days(W1, 3), ...outside] })?.weeks.map((w) => w.done)).toEqual([
      3, 0,
    ]);
    // On the Sunday the same two weeks are still the ones read.
    expect(ask({ today: "2026-11-22", sessionDays: days(W1, 3) })?.weeks[0].weekStart).toBe(W1);
    // The Monday after, the window moves on a week.
    expect(ask({ today: "2026-11-23", sessionDays: days(W1, 3) })?.weeks[0].weekStart).toBe(W2);
  });
});
