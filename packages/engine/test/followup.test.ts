import { describe, expect, it } from "vitest";
import {
  addDays,
  type Check,
  E1RM_GAIN_PCT_4W,
  type Exercise,
  FOCUS,
  FOLLOW,
  type FocusInput,
  type FocusVerdict,
  type FoodDay,
  focusInputs,
  focusLadder,
  followFinding,
  type GainReading,
  type GirthLog,
  JARGON_PATTERN,
  judgeFocus,
  nextFocusExercise,
} from "../src/index.ts";
import { bench, lateralRaise } from "./fixtures.ts";

const SINCE = "2026-09-07"; // a Monday
const MET: Record<FocusInput, Check> = {
  weight: "ok",
  protein: "ok",
  sleep: "ok",
  sessions: "ok",
  effort: "ok",
  proteinDays: "ok",
};
const CHECKS: GainReading["checklist"] = {
  weight: "ok",
  protein: "ok",
  sleep: "ok",
  sessions: "ok",
};
const day = (i: number) => addDays(SINCE, i);
const log = (i: number, cm: number): GirthLog => ({ day: day(i), cm });
/** Weekly points from `from` days after SINCE, e1RM 100 growing `perWeek` (a share) a week. */
const lift = (perWeek: number, weeks = 10, from = 0) => ({
  points: Array.from({ length: weeks }, (_, w) => ({
    day: day(from + 7 * w),
    e1rm: 100 * (1 + perWeek * w),
  })),
});
const judge = (over: Partial<Parameters<typeof judgeFocus>[0]> = {}) =>
  judgeFocus({
    today: day(70),
    since: SINCE,
    steps: [day(7)],
    level: "intermediate",
    muscle: "triceps",
    inputs: MET,
    // Before = the window 28–41 days before the latest session, after the swelling weeks.
    girths: { arm: [log(35, 30), log(42, 30), log(63, 30.2), log(70, 30.2)] },
    lifts: [lift(0)],
    ...over,
  });

describe("the weekly input check (§8)", () => {
  const food = (met: number, short: number): FoodDay[] =>
    Array.from({ length: met + short }, (_, i) => ({
      day: day(i),
      kcal: 2500,
      proteinG: i < met ? 90 : 60,
      approx: false,
      targetKcal: 2500,
      targetProteinG: 90,
    }));
  const inputs = (focusRir: Array<number | null>, week: FoodDay[]) =>
    focusInputs({ checklist: CHECKS, focusRir, week });

  it("reads effort from the focus sets and protein from the days at the floor", () => {
    expect(inputs([3, 2, 1, 3, 4, null], food(5, 0))).toEqual(MET); // 4 of 5 at ≤ 3 left
    expect(inputs([3, 2, 1, 4, 4], food(5, 0)).effort).toBe("no");
    expect(inputs([], food(5, 0)).effort).toBe("unknown");
    expect(inputs([3], food(4, 2)).proteinDays).toBe("unknown"); // 5 still reachable
    expect(inputs([3], food(4, 3)).proteinDays).toBe("no");
    expect(
      focusInputs({ checklist: { ...CHECKS, sleep: "no" }, focusRir: [], week: [] }),
    ).toMatchObject({ sleep: "no", effort: "unknown", proteinDays: "unknown" });
  });
});

describe("the judgment after 8 weeks (§8)", () => {
  it("waits 8 weeks, then names the inputs not met and changes nothing", () => {
    expect(judge({ today: day(FOLLOW.judgeDays - 1) }).verdict).toBe("too_early");
    expect(judge({ inputs: { ...MET, sleep: "no", proteinDays: "unknown" } })).toEqual({
      verdict: "inputs_missing",
      missing: ["sleep", "proteinDays"],
    });
  });

  it("calls a growing site or a rising focus lift working", () => {
    const up = { arm: [log(35, 30), log(42, 30), log(63, 31), log(70, 31.2)] };
    expect(judge({ girths: up }).verdict).toBe("working");
    // Growth on pace is working though sleep went unlogged; off pace it is not.
    expect(judge({ girths: up, inputs: { ...MET, sleep: "unknown" } }).verdict).toBe("working");
    expect(judge({ girths: up, inputs: { ...MET, weight: "no" } })).toEqual({
      verdict: "inputs_missing",
      missing: ["weight"],
    });
    const low = E1RM_GAIN_PCT_4W.intermediate[0] / 100;
    expect(judge({ lifts: [lift(low / 2.5)] }).verdict).toBe("working");
  });

  it("calls a flat site with stalled lifts not working, and mixed evidence too early", () => {
    expect(judge()).toEqual({ verdict: "not_working", missing: [] });
    // Up 0.19 % a week: not a stall over the span, not the low end over 4 weeks.
    expect(judge({ lifts: [lift(0.0019)] }).verdict).toBe("too_early");
    expect(judge({ lifts: [] }).verdict).toBe("too_early");
    // A muscle the tape cannot see is judged by its lifts alone.
    expect(judge({ muscle: "side_delts", girths: {} }).verdict).toBe("not_working");
  });

  it("never reads an old tape session as the muscle now", () => {
    // The newest arm session 36 days back: a flat tape then is no reason to add sets now.
    expect(judge({ today: day(106) })).toEqual({ verdict: "inputs_missing", missing: ["tape"] });
    expect(judge({ today: day(105) }).verdict).toBe("not_working");
  });

  it("skips the tape's first 3 weeks of a dose step", () => {
    // A step on day 28 moves the start to day 49: the earlier window empties, the tape can't tell.
    expect(judge({ steps: [day(7), day(28)] })).toEqual({
      verdict: "inputs_missing",
      missing: ["tape"],
    });
    // Swollen early readings would otherwise make a flat arm look like it shrank.
    const swollen = { arm: [log(28, 32), log(35, 32), log(63, 30.2), log(70, 30.2)] };
    expect(judge({ girths: swollen, steps: [day(21)] }).missing).toEqual(["tape"]);
  });
});

describe("the escalation ladder (§8)", () => {
  const ladder = (
    monday: string,
    at: (b: string) => { verdict: FocusVerdict; status: GainReading["status"] },
    target = 14,
  ) => focusLadder({ since: SINCE, monday, level: "intermediate", target, at });
  const stuck = () => ({ verdict: "not_working" as const, status: "gaining" as const });

  it("adds 2 sets every 4 weeks from week 8, up to the cap, then swaps the exercise", () => {
    expect(ladder(day(55), stuck)).toEqual({ extra: 0, swaps: 0, stepAt: null, swapNow: false });
    expect(ladder(day(56), stuck)).toEqual({ extra: 2, swaps: 0, stepAt: day(56), swapNow: false });
    expect(ladder(day(83), stuck).extra).toBe(2);
    expect(ladder(day(84), stuck).extra).toBe(4);
    expect(ladder(day(112), stuck).extra).toBe(FOCUS.cap.intermediate - 14);
    expect(ladder(day(140), stuck)).toEqual({
      extra: 6,
      swaps: 1,
      stepAt: day(140),
      swapNow: true,
    });
    expect(ladder(day(147), stuck).swapNow).toBe(false);
    // The last step stops at the cap.
    expect(ladder(day(56), stuck, 19).extra).toBe(1);
  });

  it("never adds a set while the weight is below pace or losing, nor while it works", () => {
    for (const status of ["not_gaining", "losing"] as const)
      expect(ladder(day(84), () => ({ verdict: "not_working", status })).extra).toBe(0);
    expect(ladder(day(84), () => ({ verdict: "working", status: "gaining" })).extra).toBe(0);
    expect(ladder(day(84), () => ({ verdict: "inputs_missing", status: "gaining" })).extra).toBe(0);
  });
});

describe("the next focus exercise (§8 step 6)", () => {
  const ext = (id: string, rank: number, longLengthBias = false): Exercise => ({
    ...lateralRaise,
    id,
    primary: ["triceps"],
    defaultRank: rank,
    longLengthBias,
  });
  const catalog = [ext("pushdown", 1), ext("overhead", 5, true), ext("kickback", 3), bench];
  const gym = new Set(["dumbbells"]);

  it("takes the next one in focusRank order and wraps round", () => {
    expect(nextFocusExercise(catalog, gym, "triceps", "overhead")).toBe("pushdown");
    expect(nextFocusExercise(catalog, gym, "triceps", "pushdown")).toBe("kickback");
    expect(nextFocusExercise(catalog, gym, "triceps", "kickback")).toBe("overhead");
    expect(nextFocusExercise(catalog, new Set(), "triceps", null)).toBeNull();
  });
});

describe("the follow-up finding (§8, §10)", () => {
  const none = { extra: 0, swaps: 0, stepAt: null, swapNow: false };
  it("says what is missing, what was added, and nothing while too early", () => {
    const all = [
      followFinding({ muscle: "triceps", judged: judge(), ladder: { ...none, extra: 2 } }),
      followFinding({ muscle: "triceps", judged: judge(), ladder: none }),
      followFinding({ muscle: "triceps", judged: judge(), ladder: { ...none, swapNow: true } }),
      followFinding({
        muscle: "chest",
        judged: { verdict: "inputs_missing", missing: ["proteinDays", "effort", "tape"] },
        ladder: none,
      }),
      followFinding({
        muscle: "biceps",
        judged: { verdict: "working", missing: [] },
        ladder: none,
      }),
    ];
    expect(all.map((f) => f?.tone)).toEqual(["watch", "watch", "watch", "watch", "good"]);
    expect(all[0]?.body.vi).toContain("Forge thêm cho tay sau 2 hiệp mỗi tuần");
    expect(all[3]?.body.vi).toBe(
      "Forge chưa đổi giáo án cho ngực vì còn thiếu điều kiện. Còn thiếu: đạm đủ ít nhất 5 ngày mỗi tuần, hiệp ưu tiên dừng khi còn dư 1 đến 3 lần, đo lại vòng của nhóm này.",
    );
    for (const f of all) {
      expect(f?.title.vi + (f?.title.en ?? "")).not.toMatch(/\d/);
      for (const t of [f?.body.vi ?? "", f?.body.en ?? ""]) {
        expect(t.split(/(?<=[.!?])\s+/)[0]).not.toMatch(/\d/);
        expect(t).not.toMatch(JARGON_PATTERN);
      }
    }
    expect(
      followFinding({
        muscle: "chest",
        judged: { verdict: "too_early", missing: [] },
        ladder: none,
      }),
    ).toBeNull();
  });
});
