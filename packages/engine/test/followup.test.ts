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
  type FollowHistory,
  type FoodDay,
  focusInputs,
  focusLadder,
  followFinding,
  followFocus,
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
/** Eight weeks of inputs met, this week's `last`. */
const weeks8 = (last: Record<FocusInput, Check> = MET) => [...Array(7).fill(MET), last];
const judge = (
  over: Partial<Parameters<typeof judgeFocus>[0]> & { inputs?: Record<FocusInput, Check> } = {},
) =>
  judgeFocus({
    today: day(70),
    since: SINCE,
    steps: [day(7)],
    level: "intermediate",
    muscle: "triceps",
    weekly: weeks8(over.inputs),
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
      proteinG: i < met ? 90 : 89, // the floor: 1.6 g/kg at a target of 2.0 × 56 kg is 89.6 g
      approx: false,
      targetKcal: 2500,
      targetProteinG: 112,
    }));
  const inputs = (focusRir: Array<number | null>, week: FoodDay[], proteinGPerKg = 2) =>
    focusInputs({ checklist: CHECKS, focusRir, week, proteinGPerKg });

  it("reads effort from the focus sets and protein from the days with enough", () => {
    expect(inputs([3, 2, 1, 3, 4, null], food(5, 0))).toEqual(MET); // 4 of 5 at ≤ 3 left
    expect(inputs([3, 2, 1, 4, 4], food(5, 0)).effort).toBe("no");
    expect(inputs([], food(5, 0)).effort).toBe("unknown");
    expect(inputs([3], food(4, 2)).proteinDays).toBe("unknown"); // 5 still reachable
    expect(inputs([3], food(4, 3)).proteinDays).toBe("no");
    expect(
      focusInputs({
        checklist: { ...CHECKS, sleep: "no" },
        focusRir: [],
        week: [],
        proteinGPerKg: 2,
      }),
    ).toMatchObject({ sleep: "no", effort: "unknown", proteinDays: "unknown" });
  });

  it("asks a day for §8's 1.6 g/kg, not for the target's extra", () => {
    // 1.7 g/kg logged at a 2.0 target: over the floor, under PROTEIN_OK × the target.
    const logged = (g: number, n: number) => food(n, 0).map((d) => ({ ...d, proteinG: g }));
    expect(inputs([3], logged(95, 5)).proteinDays).toBe("ok");
    expect(inputs([3], logged(89, 7)).proteinDays).toBe("no");
  });

  it("never holds a kidney target's days to a level: it is a ceiling", () => {
    const eaten = (n: number) =>
      food(n, 0).map((d) => ({ ...d, proteinG: 30, targetProteinG: 45 }));
    expect(inputs([3], eaten(7), 0.8).proteinDays).toBe("ok"); // 30 g under the 45 g ceiling
    expect(inputs([3], eaten(4), 0.8).proteinDays).toBe("unknown"); // too few days logged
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
    // Rose 5 % a week early, flat over the last 4 weeks: stalled now (the old rise is not read).
    const early = {
      points: lift(0.05, 10).points.map((p, w) => ({
        ...p,
        e1rm: 100 * (1 + 0.05 * Math.min(w, 5)),
      })),
    };
    expect(judge({ lifts: [early] }).verdict).toBe("not_working");
    expect(judge({ lifts: [] }).verdict).toBe("too_early");
    // A site going down is not "same" (§8): no sets are added to chase it.
    const down = { arm: [log(35, 32), log(42, 32), log(63, 30.2), log(70, 30.2)] };
    expect(judge({ girths: down }).verdict).toBe("too_early");
    // Inputs met this week but not in each of the 8: not yet.
    expect(
      judge({ weekly: [...weeks8().slice(1, 4), { ...MET, sessions: "no" }, ...weeks8().slice(4)] })
        .verdict,
    ).toBe("too_early");
    // A muscle the tape cannot see is judged by its lifts alone.
    expect(judge({ muscle: "side_delts", girths: {} }).verdict).toBe("not_working");
  });

  it("never reads an old tape session as the muscle now", () => {
    // The newest arm session 36 days back: a flat tape then is no reason to add sets now.
    const lifts = [lift(0, 16)];
    expect(judge({ today: day(106), lifts })).toEqual({
      verdict: "inputs_missing",
      missing: ["tape"],
    });
    expect(judge({ today: day(105), lifts }).verdict).toBe("not_working");
  });

  it("skips the tape's first 3 weeks of a dose step, and keeps the readings before it", () => {
    // A step on day 28: days 28–48 are swollen; nothing from before the step is left to compare.
    expect(judge({ steps: [day(7), day(28)] })).toEqual({
      verdict: "inputs_missing",
      missing: ["tape"],
    });
    // Measured before the step too: the reading before it is the one to compare with.
    const weekly = {
      arm: [log(21, 30.2), ...[0, 1, 2, 3, 4, 5, 6, 7].map((w) => log(7 * w + 21, 30.2))],
    };
    expect(
      judge({ steps: [day(7), day(42)], today: day(84), girths: weekly, lifts: [lift(0, 13)] })
        .verdict,
    ).toBe("not_working");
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
  ) => {
    const {
      steps: _steps,
      swapped: _swapped,
      ...r
    } = focusLadder({
      since: SINCE,
      monday,
      level: "intermediate",
      target,
      at,
    });
    return r;
  };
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

  it("steps at weeks 8, 12 and 16 on a flat tape measured weekly, with the real judgment", () => {
    const arm = Array.from({ length: 24 }, (_, w) => log(7 * w, 30.2));
    const flat = lift(0, 24);
    const r = focusLadder({
      since: SINCE,
      monday: day(140),
      level: "intermediate",
      target: 14,
      at: (b, steps) => ({
        verdict: judgeFocus({
          today: b,
          since: SINCE,
          steps,
          level: "intermediate",
          muscle: "triceps",
          weekly: weeks8(),
          girths: { arm },
          lifts: [{ points: flat.points.filter((p) => p.day < b) }],
        }).verdict,
        status: "gaining",
      }),
    });
    // 14 → 16 → 18 → 20 (the cap), then the exercise is swapped.
    expect(r).toMatchObject({ steps: [day(56), day(84), day(112), day(140)], extra: 6, swaps: 1 });
  });

  it("never adds a set while the weight is below pace or losing, nor while it works", () => {
    for (const status of ["not_gaining", "losing"] as const)
      expect(ladder(day(84), () => ({ verdict: "not_working", status })).extra).toBe(0);
    expect(ladder(day(84), () => ({ verdict: "working", status: "gaining" })).extra).toBe(0);
    expect(ladder(day(84), () => ({ verdict: "inputs_missing", status: "gaining" })).extra).toBe(0);
  });
});

describe("followFocus: the ladder replayed from stored history (§8)", () => {
  // Everything met from 4 weeks before the block: weight +0.14 kg a week (0.25 % of 56 kg), food
  // and protein every day, 7.5 h of sleep, 5 sessions a week, the arm flat at 30.2 every Monday,
  // two focus sets each Monday and Thursday at the same load, 2 reps left.
  const span = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
  const history = (over: Partial<FollowHistory> = {}): FollowHistory => ({
    profile: { goal: "gain", level: "intermediate", ratePctPerWeek: 0.25, daysPerWeek: 5 },
    programStart: day(-35),
    proteinGPerKg: 2,
    scans: [],
    weighIns: span(-35, 200).map((i) => ({ day: day(i), kg: 56 + (0.14 / 7) * i, status: "ok" })),
    foodDays: span(-35, 200).map((i) => ({
      day: day(i),
      kcal: 2500,
      proteinG: 120,
      approx: false,
      targetKcal: 2500,
      targetProteinG: 112,
    })),
    sleep: span(-35, 200).map((i) => ({
      day: day(i),
      bedTime: "23:00",
      wakeTime: "07:00",
      minutes: 450,
    })),
    girths: { arm: span(-1, 29).map((w) => log(7 * w, 30.2)) },
    trainedDays: span(-35, 200)
      .filter((i) => ((i % 7) + 7) % 7 < 5)
      .map(day),
    flaggedDays: [],
    focusSets: {
      triceps: span(0, 200)
        .filter((i) => i % 7 === 0 || i % 7 === 3)
        .flatMap((i) =>
          [1, 2].map(() => ({
            day: day(i),
            exerciseId: "overhead",
            loadKg: 20,
            reps: 10,
            rir: 2,
            // Week 6 is a light week: half the load, 4 reps left, by plan.
            ...(i >= 35 && i < 42
              ? { loadKg: 10, reps: 6, rir: 4, deload: true }
              : { deload: false }),
          })),
        ),
    },
    ...over,
  });
  const follow = (monday: number, h = history()) =>
    followFocus(h, {
      monday: day(monday),
      muscles: [{ muscle: "triceps", since: SINCE, target: 14 }],
    }).get("triceps");

  it("adds 2 sets at week 8 and again at week 12, holding the verdict between", () => {
    // The light week in week 6 neither breaks the lift line nor counts as easy sets.
    expect(follow(49)).toMatchObject({ judged: { verdict: "too_early" }, ladder: { extra: 0 } });
    expect(follow(56)).toMatchObject({
      judged: { verdict: "not_working" },
      ladder: { extra: 2, steps: [day(56)] },
    });
    expect(follow(77)?.ladder.extra).toBe(2);
    expect(follow(77)?.judged.verdict).toBe("not_working");
    expect(follow(84)?.ladder).toMatchObject({ extra: 4, steps: [day(56), day(84)] });
  });

  it("adds no sets on weeks from before the goal began", () => {
    // On pace all along, but the gain goal began 2 weeks ago: 28 days on it are still to come.
    expect(follow(56, history({ goalSwitch: day(42) }))).toMatchObject({
      judged: { verdict: "inputs_missing", missing: expect.arrayContaining(["weight"]) },
      ladder: { extra: 0 },
    });
    expect(follow(56, history({ goalSwitch: day(-35) }))?.ladder.extra).toBe(2);
  });

  it("asks the ladder for 1.6 g/kg, the floor, not the target's extra (§8 step 2)", () => {
    const eating = (proteinG: number) =>
      history({ foodDays: history().foodDays.map((d) => ({ ...d, proteinG })) });
    // 1.7 g/kg logged at a target of 2.0, under the ✓ of Tuần qua: the ladder still runs.
    expect(follow(56, eating(95))).toMatchObject({
      judged: { verdict: "not_working" },
      ladder: { extra: 2 },
    });
    // Under the floor: the plan waits and says so.
    expect(follow(56, eating(85))).toMatchObject({
      judged: { verdict: "inputs_missing", missing: ["protein", "proteinDays"] },
      ladder: { extra: 0 },
    });
  });

  it("never holds a kidney target against the ladder: it is a ceiling", () => {
    const kidney = history({
      proteinGPerKg: 0.8,
      foodDays: history().foodDays.map((d) => ({ ...d, proteinG: 30, targetProteinG: 45 })),
    });
    expect(follow(56, kidney)).toMatchObject({
      judged: { verdict: "not_working" },
      ladder: { extra: 2 },
    });
  });

  it("changes nothing while an input is missing or the weight is below pace", () => {
    // Two weeks of missed sessions inside the block: met again by week 8, but not for 8 weeks.
    const missed = history({
      trainedDays: history().trainedDays.filter((d) => d < day(21) || d >= day(35)),
    });
    expect(follow(56, missed)).toMatchObject({
      judged: { verdict: "too_early" },
      ladder: { extra: 0 },
    });
    // No sleep logged in the last fortnight: the input is unknown, so it is named.
    const noSleep = history({ sleep: history().sleep.filter((n) => n.day < day(42)) });
    expect(follow(56, noSleep)).toMatchObject({
      judged: { verdict: "inputs_missing", missing: ["sleep"] },
      ladder: { extra: 0 },
    });
    // Weight flat: below pace, never a set.
    const flat = history({
      weighIns: history().weighIns.map((w) => ({ ...w, kg: 56 })),
    });
    expect(follow(84, flat)?.ladder.extra).toBe(0);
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
    // Never one the week's plan already has: a focus item would not take it.
    expect(nextFocusExercise(catalog, gym, "triceps", "overhead", new Set(["pushdown"]))).toBe(
      "kickback",
    );
  });
});

describe("the follow-up finding (§8, §10)", () => {
  const none = { extra: 0, swaps: 0, steps: [], stepAt: null, swapped: false, swapNow: false };
  it("says what is missing, what was added, and nothing while too early", () => {
    const all = [
      followFinding({ muscle: "triceps", judged: judge(), ladder: { ...none, extra: 2 } }),
      followFinding({ muscle: "triceps", judged: judge(), ladder: none }),
      followFinding({ muscle: "triceps", judged: judge(), ladder: { ...none, swapped: true } }),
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
    for (const f of all) expect(f?.reason).toEqual({ ruleId: "focus.ladder" });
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
