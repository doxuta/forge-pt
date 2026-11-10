import { describe, expect, it } from "vitest";
import type { PlannedSession } from "../src/index.ts";
import {
  applyDeload,
  breakAdjustment,
  CHRONIC_PAIN_CEILING,
  deloadDue,
  detectStall,
  isNewPain,
  painFlagsMuscles,
  painLight,
  readinessToday,
  SHORT_SLEEP_MINUTES,
  STALL,
  stallAction,
  trainedWeekSessions,
  trainedWeeks,
} from "../src/index.ts";

const session = (
  items: { sets: number; rir: number | null; kg?: number | null }[],
): PlannedSession => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  estimatedMinutes: 60,
  deload: false,
  reasons: [],
  exercises: items.map(({ sets, rir, kg = 60 }, i) => ({
    itemKey: `upper_a:${i}`,
    exerciseId: `ex-${i}`,
    role: "main",
    restSec: 120,
    substitutes: [],
    reasons: [],
    sets: Array.from({ length: sets }, () => ({ targetReps: [6, 10], targetRir: rir, loadKg: kg })),
  })),
});

describe("fatigue rules", () => {
  it("detects a stall only with enough exposures, days and adherence", () => {
    const flat = [
      { date: "2026-10-01", e1rm: 100 },
      { date: "2026-10-05", e1rm: 100 },
      { date: "2026-10-09", e1rm: 100.5 },
      { date: "2026-10-16", e1rm: 100.4 },
    ];
    expect(detectStall(flat, 0.9, STALL.novice)).toBe(true);
    expect(detectStall(flat, 0.7, STALL.novice)).toBe(false);
    expect(
      detectStall(
        [
          { date: "2026-10-01", e1rm: 100 },
          { date: "2026-10-05", e1rm: 101.5 },
          { date: "2026-10-09", e1rm: 102 },
          { date: "2026-10-16", e1rm: 103 },
        ],
        0.9,
        STALL.novice,
      ),
    ).toBe(false);
    expect(detectStall(flat.slice(0, 2), 0.9, STALL.novice)).toBe(false);
  });

  it("sorts points by date and needs 14 days between the first and last point", () => {
    const shuffled = [
      { date: "2026-10-09", e1rm: 100.5 },
      { date: "2026-10-01", e1rm: 100 },
      { date: "2026-10-16", e1rm: 100.4 },
      { date: "2026-10-05", e1rm: 100 },
    ];
    expect(detectStall(shuffled, 0.9, STALL.novice)).toBe(true);
    const short = [
      { date: "2026-10-01", e1rm: 100 },
      { date: "2026-10-05", e1rm: 100 },
      { date: "2026-10-09", e1rm: 100 },
      { date: "2026-10-14", e1rm: 100 },
    ];
    expect(detectStall(short, 0.9, STALL.novice)).toBe(false);
  });

  it("CODE-3: never calls a lifter who is still gaining a stall, whatever the rep quantisation", () => {
    const at = (d: number) => new Date(Date.UTC(2026, 10, 2 + d)).toISOString();
    const days = [0, 3, 7, 10, 14, 17, 21, 24];
    // noise-free +0.75 %/week at 2 exposures a week, judged on day 14
    const steady = days.slice(0, 5).map((d) => ({ date: at(d), e1rm: 100 * 1.0075 ** (d / 7) }));
    expect(detectStall(steady, 1, STALL.novice)).toBe(false);
    // double progression, +1 rep every 2 exposures (Epley with RIR 2), across the load step 60x10 -> 62.5x8
    const e1 = (kg: number, reps: number) => kg * (1 + (reps + 2) / 30);
    const dp = [
      e1(60, 8),
      e1(60, 8),
      e1(60, 9),
      e1(60, 9),
      e1(60, 10),
      e1(60, 10),
      e1(62.5, 8),
      e1(62.5, 8),
    ];
    for (let n = 5; n <= dp.length; n++)
      expect(
        detectStall(
          days.slice(0, n).map((d, i) => ({ date: at(d), e1rm: dp[i]! })),
          1,
          STALL.novice,
        ),
      ).toBe(false);
    // 50x9, 50x10 (top), then 52.5x8 three times: flat for only 11 days after the best point
    const step = [68.33, 70, 70, 70, 70].map((e1rm, i) => ({ date: at(days[i]!), e1rm }));
    expect(detectStall(step, 1, STALL.novice)).toBe(false);
    // a truly flat or falling lift over 14+ days and 3+ exposures is still a stall
    expect(
      detectStall(
        days.slice(0, 5).map((d) => ({ date: at(d), e1rm: 100 })),
        1,
        STALL.novice,
      ),
    ).toBe(true);
    expect(
      detectStall(
        days.slice(0, 5).map((d, i) => ({ date: at(d), e1rm: 100 - i })),
        1,
        STALL.novice,
      ),
    ).toBe(true);
  });

  it("W1: judges a stall by the level's own expected rate, window and exposures", () => {
    const at = (d: number) => new Date(Date.UTC(2026, 10, 2 + d)).toISOString();
    const series = (days: number[], pctPer4w: number) =>
      days.map((d) => ({ date: at(d), e1rm: 100 * (1 + pctPer4w / 100) ** (d / 28) }));
    const twice = [0, 3, 7, 10, 14, 17, 21, 24, 28];
    // Intermediate on track at +1.5 %/4 wk (E1RM_GAIN_PCT_4W 1-4): 0.75 % over 14 days was a
    // stall under the one 1 % bar; 14 days is now too short to judge an intermediate at all.
    const onTrack14 = series(twice.slice(0, 5), 1.5);
    expect(detectStall(onTrack14, 1, STALL.novice)).toBe(true);
    expect(detectStall(onTrack14, 1, STALL.intermediate)).toBe(false);
    // Over 28 days and 4+ sessions: +1.5 % is progress, +0.3 % is a stall.
    expect(detectStall(series(twice, 1.5), 1, STALL.intermediate)).toBe(false);
    expect(detectStall(series(twice, 0.3), 1, STALL.intermediate)).toBe(true);
    // 3 sessions over 28 days are too few for an intermediate.
    expect(detectStall(series([0, 14, 28], 0), 1, STALL.intermediate)).toBe(false);
    // Advanced (0-1.5 %/4 wk expected): flat or slow is on track; only a falling e1RM is a stall.
    const weekly = [0, 7, 14, 21, 28];
    expect(detectStall(series(weekly, 0), 1, STALL.advanced)).toBe(false);
    expect(detectStall(series(weekly, -0.5), 1, STALL.advanced)).toBe(false);
    expect(detectStall(series(weekly, -2), 1, STALL.advanced)).toBe(true);
    // 4 sessions, or under 28 days, are not enough to call it.
    expect(detectStall(series(weekly.slice(1), -2), 1, STALL.advanced)).toBe(false);
    expect(detectStall(series([0, 3, 7, 10, 14, 17, 21, 24], -2), 1, STALL.advanced)).toBe(false);
    // stallAction reads the level: the same flat month reduces an intermediate, not an advanced lifter.
    const flat = series(twice, 0);
    expect(
      stallAction({
        level: "intermediate",
        goal: "gain",
        points: flat,
        adherence: 1,
        lastStep: null,
      }),
    ).toBe("reduce");
    expect(
      stallAction({ level: "advanced", goal: "gain", points: flat, adherence: 1, lastStep: null }),
    ).toBeNull();
    // On a cut the drop is still judged on the last 3 sessions at every level.
    const falling = twice.map((d, i) => ({ date: at(d), e1rm: i < 6 ? 100 : 94 }));
    expect(
      stallAction({
        level: "advanced",
        goal: "lose",
        points: falling,
        adherence: 1,
        lastStep: null,
      }),
    ).toBe("reduce");
  });

  it("schedules deloads by level and reacts to stalls with fatigue", () => {
    expect(
      deloadDue({
        weeksSinceDeload: 6,
        level: "intermediate",
        stalledMainLifts: 0,
        jointPain: false,
        fatigue: false,
      }),
    ).toEqual({ due: true, reason: "deload.scheduled" });
    expect(
      deloadDue({
        weeksSinceDeload: 2,
        level: "intermediate",
        stalledMainLifts: 2,
        jointPain: true,
        fatigue: false,
      }),
    ).toEqual({ due: true, reason: "deload.reactive" });
    expect(
      deloadDue({
        weeksSinceDeload: 2,
        level: "intermediate",
        stalledMainLifts: 2,
        jointPain: false,
        fatigue: false,
      }).due,
    ).toBe(false);
    expect(
      deloadDue({
        weeksSinceDeload: 7,
        level: "novice",
        stalledMainLifts: 1,
        jointPain: false,
        fatigue: true,
      }),
    ).toEqual({ due: false, reason: null });
  });

  it("counts toward the deload only the weeks trained: half the plan's sessions, 2 at least", () => {
    expect([2, 3, 4, 5, 6].map(trainedWeekSessions)).toEqual([2, 2, 2, 3, 3]);
    // 2026-10-05 is a Monday. Week 1: three sessions; week 2: two; week 3: one; week 4: three,
    // one of them on its Sunday; this week (from 11-02): three already.
    const sessionDays = [
      ...["2026-10-05", "2026-10-07", "2026-10-09"],
      ...["2026-10-13", "2026-10-16"],
      "2026-10-21",
      ...["2026-10-26", "2026-10-28", "2026-11-01"],
      ...["2026-11-02", "2026-11-03", "2026-11-04"],
    ];
    const count = (from: string, minSessions: number) =>
      trainedWeeks({ sessionDays, from, thisWeek: "2026-11-02", minSessions });
    // On a 5-day plan (3 sessions): weeks 1 and 4. This week never counts before it is over.
    expect(count("2026-10-05", 3)).toBe(2);
    // On a 4-day plan (2 sessions): weeks 1, 2 and 4; one session a week is no trained week.
    expect(count("2026-10-05", 2)).toBe(3);
    // Sessions before `from` (the last deload, or the last week off) are not counted.
    expect(count("2026-10-08", 2)).toBe(2);
    expect(count("2026-11-02", 2)).toBe(0);
    expect(
      trainedWeeks({ sessionDays: [], from: "2026-09-01", thisWeek: "2026-11-02", minSessions: 2 }),
    ).toBe(0);
  });

  it("cuts sets by 40% and raises RIR by 2 during a deload", () => {
    const d = applyDeload(
      session([
        { sets: 4, rir: 2 },
        { sets: 3, rir: 1 },
      ]),
    );
    expect(d.exercises.map((e) => [e.sets.length, e.sets[0].targetRir])).toEqual([
      [2, 4],
      [2, 3],
    ]);
  });

  it("keeps load, plyo null RIR, at least one set and a floor of RIR 3 during a deload", () => {
    const d = applyDeload(
      session([
        { sets: 1, rir: 0, kg: 42.5 },
        { sets: 2, rir: null, kg: null },
      ]),
    );
    expect(d.deload).toBe(true);
    expect(d.exercises[0].sets).toEqual([{ targetReps: [6, 10], targetRir: 3, loadKg: 42.5 }]);
    expect(d.exercises[1].sets.map((s) => s.targetRir)).toEqual([null]);
  });

  it("eases back in after a break", () => {
    expect(breakAdjustment(13)).toMatchObject({ loadFactor: 1, volumeFactor: 1 });
    expect(breakAdjustment(14)).toMatchObject({
      loadFactor: 0.9,
      volumeFactor: 1,
      rirDelta: 1,
      weeks: 1,
    });
    expect(breakAdjustment(28)).toMatchObject({ loadFactor: 0.8, volumeFactor: 0.7, weeks: 2 });
    expect(breakAdjustment(90).restartNovice).toBe(true);
    expect(breakAdjustment(89).restartNovice).toBe(false);
  });

  it("PAIN: acute pain at any level flags the muscles, long-standing pain never does", () => {
    const flags = (pain: number | null, painKind?: "acute" | "chronic" | null) =>
      painFlagsMuscles({ pain, painKind });
    expect([flags(1, "acute"), flags(0, "acute"), flags(null, "acute")]).toEqual([
      true,
      false,
      false,
    ]);
    // Long-standing pain flags nothing below 8 of 10; from 8 it is treated as new pain.
    expect([flags(6, "chronic"), flags(7, "chronic")]).toEqual([false, false]);
    expect([flags(8, "chronic"), flags(10, "chronic")]).toEqual([true, true]);
    expect(CHRONIC_PAIN_CEILING).toBe(8);
    // Unanswered (or logged before the question): the old rule, red pain above 5.
    expect([flags(5, null), flags(6, null), flags(6)]).toEqual([false, true, true]);
    // A joint named, kind unanswered: from the level the question is asked. "Không rõ" names none.
    const at = (pain: number, painSite: "knee" | "unknown") =>
      painFlagsMuscles({ pain, painKind: null, painSite });
    expect([at(2, "knee"), at(3, "knee"), at(5, "knee")]).toEqual([false, true, true]);
    expect([at(5, "unknown"), at(6, "unknown")]).toEqual([false, true]);
    // An answered kind decides, joint or not.
    expect(painFlagsMuscles({ pain: 5, painKind: "chronic", painSite: "knee" })).toBe(false);
  });

  it("PAIN: isNewPain is new pain at any level, or long-standing from the ceiling", () => {
    expect([
      isNewPain(1, "acute"),
      isNewPain(0, "acute"),
      isNewPain(null, "acute"),
      isNewPain(7, "chronic"),
      isNewPain(8, "chronic"),
      isNewPain(9, null),
      isNewPain(9, undefined),
    ]).toEqual([true, false, false, false, true, false, false]);
  });

  it("applies the pain traffic light", () => {
    expect([
      painLight(1, null, false),
      painLight(4, 2, false),
      painLight(4, 5, false),
      painLight(6, null, false),
      painLight(3, 3, true),
      painLight(2, 4, false),
    ]).toEqual(["green", "amber", "red", "red", "red", "red"]);
    expect([
      painLight(2, null, false),
      painLight(3, null, false),
      painLight(5, null, false),
    ]).toEqual(["green", "amber", "amber"]);
  });
});

const FLAT = [
  { date: "2026-10-01", e1rm: 100 },
  { date: "2026-10-05", e1rm: 100 },
  { date: "2026-10-09", e1rm: 100.5 },
  { date: "2026-10-16", e1rm: 100.4 },
];
const DROP = [
  { date: "2026-10-01", e1rm: 100 },
  { date: "2026-10-05", e1rm: 94.9 },
  { date: "2026-10-09", e1rm: 94 },
  { date: "2026-10-16", e1rm: 94.5 },
];

describe("stallAction", () => {
  it("treats a flat lift on a cut as success and reduces only a real drop, never swapping", () => {
    expect(
      stallAction({ level: "novice", goal: "lose", points: FLAT, adherence: 0.9, lastStep: null }),
    ).toBe("keep");
    expect(
      stallAction({
        level: "novice",
        goal: "lose",
        points: FLAT,
        adherence: 0.9,
        lastStep: "reduce",
      }),
    ).toBe("keep");
    expect(
      stallAction({ level: "novice", goal: "lose", points: DROP, adherence: 0.9, lastStep: null }),
    ).toBe("reduce");
    expect(
      stallAction({
        level: "novice",
        goal: "lose",
        points: DROP,
        adherence: 0.9,
        lastStep: "reduce",
      }),
    ).toBe("reduce");
    const oneHeldDay = DROP.map((p, i) => (i === 1 ? { ...p, e1rm: 95.1 } : p)); // only 2 of the last 3 are 5 % down
    expect(
      stallAction({
        level: "novice",
        goal: "lose",
        points: oneHeldDay,
        adherence: 0.9,
        lastStep: null,
      }),
    ).toBe("keep");
    // one lucky earlier session (106) does not set the bar: the median of 100, 106, 99 is 100, and 96 is only 4 % under it
    const NOISY = [
      { date: "2026-10-01", e1rm: 100 },
      { date: "2026-10-03", e1rm: 106 },
      { date: "2026-10-05", e1rm: 99 },
      { date: "2026-10-09", e1rm: 96 },
      { date: "2026-10-12", e1rm: 96 },
      { date: "2026-10-16", e1rm: 96 },
    ];
    expect(
      stallAction({ level: "novice", goal: "lose", points: NOISY, adherence: 0.9, lastStep: null }),
    ).toBe("keep");
    expect(
      stallAction({ level: "novice", goal: "lose", points: DROP, adherence: 0.7, lastStep: null }),
    ).toBeNull();
    // three points over 14+ days is a stall, but a cut has no earlier median to judge a drop against
    const three = [DROP[0]!, DROP[2]!, DROP[3]!];
    expect(
      stallAction({ level: "novice", goal: "lose", points: three, adherence: 0.9, lastStep: null }),
    ).toBeNull();
  });

  it("never reads a load step as a stall, however short the restarted window", () => {
    const at = (loadKg: number, reps: number, day: string) => ({
      date: `2026-10-${day}`,
      e1rm: loadKg * (1 + (reps + 2) / 30), // Epley at RIR 2
      loadKg,
    });
    const judge = (points: Array<ReturnType<typeof at>>) =>
      stallAction({ level: "novice", goal: "gain", points, adherence: 1, lastStep: null });
    // The seed's squat: top of the range, then one rep over the bottom of it at the next load.
    expect(judge([at(65, 9, "01"), at(65, 10, "08"), at(67.5, 7, "15")])).toBeNull();
    expect(judge([at(65, 10, "02"), at(67.5, 7, "09"), at(67.5, 8, "16")])).toBeNull();
    // Flat for 3 sessions and 14 days at the new load is a stall all the same.
    expect(judge([at(65, 10, "01"), at(67.5, 7, "08"), at(67.5, 7, "15"), at(67.5, 7, "22")])).toBe(
      "reduce",
    );
    // A step the lifter came back down from is no progress: the whole window is judged.
    expect(judge([at(65, 10, "01"), at(67.5, 5, "08"), at(65, 8, "15"), at(65, 8, "22")])).toBe(
      "reduce",
    );
    // It only takes an action away: a lower start is not cut off to make a rising lift flat.
    expect(
      judge([at(60, 8, "01"), at(62.5, 8, "08"), at(65, 8, "15"), at(65, 8, "22")]),
    ).toBeNull();
    // Without loads nothing changes.
    expect(
      judge(
        [at(65, 10, "02"), at(67.5, 7, "09"), at(67.5, 8, "16")].map((p) => ({
          ...p,
          loadKg: null as never,
        })),
      ),
    ).toBe("reduce");
  });

  it("keeps the Part 1 ladder for gain and recomp", () => {
    for (const goal of ["gain", "recomp"] as const) {
      expect(
        stallAction({ level: "novice", goal, points: FLAT, adherence: 0.9, lastStep: null }),
      ).toBe("reduce");
      expect(
        stallAction({ level: "novice", goal, points: FLAT, adherence: 0.9, lastStep: "reduce" }),
      ).toBe("swap");
      expect(
        stallAction({ level: "novice", goal, points: DROP, adherence: 0.9, lastStep: null }),
      ).toBe("reduce");
    }
    expect(
      stallAction({
        level: "novice",
        goal: "gain",
        points: FLAT.slice(0, 3),
        adherence: 0.9,
        lastStep: null,
      }),
    ).toBeNull();
  });
});

describe("readinessToday", () => {
  it("offers an easier session after a night under 6 hours or on a day marked ill", () => {
    expect(readinessToday({ sleepMinutes: 310, sickToday: false })).toEqual({
      reason: "short_sleep",
      minutes: 310,
    });
    expect(readinessToday({ sleepMinutes: 359, sickToday: false })?.reason).toBe("short_sleep");
    expect(readinessToday({ sleepMinutes: SHORT_SLEEP_MINUTES, sickToday: false })).toBeNull();
    expect(readinessToday({ sleepMinutes: null, sickToday: false })).toBeNull();
    expect(readinessToday({ sleepMinutes: null, sickToday: true })).toEqual({ reason: "sick" });
    // Both: being ill is the reason that matters more.
    expect(readinessToday({ sleepMinutes: 200, sickToday: true })).toEqual({ reason: "sick" });
  });
});
