import { describe, expect, it } from "vitest";
import type { SetLog } from "../src/index.ts";
import { e1rmPoints, projectionBand, weekCheck } from "../src/index.ts";
import { bench, lateralRaise } from "./fixtures.ts";

const set = (
  exerciseId: string,
  loadKg: number | null,
  reps: number,
  rir: number | null,
  isWarmup = false,
): SetLog => ({
  id: "x",
  sessionId: "s",
  exerciseId,
  setIndex: 0,
  loadKg,
  reps,
  rir,
  pain: null,
  isWarmup,
  completedAt: "2026-11-02T00:00:00Z",
});

describe("e1rmPoints", () => {
  it("takes one e1RM point per session of that exercise, the number the stall window reads", () => {
    const sessions = [
      {
        day: "2026-11-02",
        sets: [
          set("barbell-bench-press", 60, 8, 2),
          set("barbell-bench-press", 60, 8, null),
          set("barbell-bench-press", 60, 0, 0),
          set("barbell-bench-press", 40, 10, 3, true),
          set("barbell-back-squat", 100, 5, 2),
        ],
      },
      { day: "2026-11-04", sets: [set("barbell-bench-press", 40, 10, 3, true)] },
    ];
    expect(e1rmPoints(bench, sessions)).toEqual([{ day: "2026-11-02", e1rm: 78 }]);
    // A session that lightened the bench on purpose marks its point; another lift's ease does not.
    expect(
      e1rmPoints(bench, [{ ...sessions[0], eased: new Set(["barbell-bench-press"]) }]),
    ).toEqual([{ day: "2026-11-02", e1rm: 78, eased: true }]);
    expect(e1rmPoints(bench, [{ ...sessions[0], eased: new Set(["barbell-back-squat"]) }])).toEqual(
      [{ day: "2026-11-02", e1rm: 78 }],
    );
    expect(
      e1rmPoints(lateralRaise, [
        { day: "2026-11-02", sets: [set("dumbbell-lateral-raise", 8, 15, 2)] },
      ]),
    ).toEqual([]);
  });
});

describe("projectionBand", () => {
  it.each([
    [
      "P1",
      { trendKg: 79.78, targetKcal: 2240, maintenanceKcal: 2681, heightCm: 175, goal: "lose" },
      [
        [76.5, 78.2, 79.8],
        [74.3, 76.6, 78.9],
        [72.2, 75.1, 78.0],
      ],
    ],
    [
      "P2",
      { trendKg: 48, targetKcal: 1200, maintenanceKcal: 1494, heightCm: 148, goal: "lose" },
      [
        [45.3, 46.9, 48.6],
        [43.8, 45.9, 48.2], // low edge floored at BMI 20: 20 × 1.48² = 43.8
        [43.8, 44.9, 47.8],
      ],
    ],
    [
      "P3",
      { trendKg: 80, targetKcal: 2800, maintenanceKcal: 2800, heightCm: 175, goal: "recomp" },
      [
        [78.4, 80, 81.6],
        [77.7, 80, 82.3],
        [77.1, 80, 82.9],
      ],
    ],
    [
      "P4",
      { trendKg: 60, targetKcal: 2810, maintenanceKcal: 2553, heightCm: 172, goal: "gain" },
      [
        [59.3, 60.9, 62.6],
        [59.6, 61.9, 64.2],
        [59.9, 62.9, 65.8],
      ],
    ], // T5 under the 10 % cap
  ] as const)("projection band %s at 4, 8 and 12 weeks", (_, x, want) => {
    const band = projectionBand({ ...x });
    expect(band.map((b) => b.weeks)).toEqual([4, 8, 12]);
    expect(band.map((b) => [b.low, b.mid, b.high])).toEqual(want);
  });

  it("projects a held cut under BMI 20 as flat, never as a gain up to BMI 20", () => {
    // Owner case: 56 kg at 172 cm (BMI 18.9) choosing to lose eats at maintenance.
    const band = projectionBand({
      trendKg: 56,
      targetKcal: 2300,
      maintenanceKcal: 2300,
      heightCm: 172,
      goal: "lose",
    });
    for (const b of band) {
      expect(b.mid).toBe(56);
      expect(b.low).toBeLessThanOrEqual(56);
    }
  });

  it("never projects a lose path under BMI 20, where the deficit stops", () => {
    const [four] = projectionBand({
      trendKg: 52,
      targetKcal: 1200,
      maintenanceKcal: 1494,
      heightCm: 160,
      goal: "lose",
    });
    expect(four!.mid).toBe(51.2); // 20 × 1.6² = 51.2
    expect(four!.low).toBe(51.2); // the lower edge is floored too
  });
});

it("sets no calorie target in the week's check while pregnant or breastfeeding (NASEM 2023)", () => {
  const days = Array.from({ length: 4 }, (_, i) => ({
    day: `2026-11-0${i + 1}`,
    kcal: 2600,
    proteinG: 90,
    targetKcal: 2000,
    targetProteinG: 80,
    approx: false,
  }));
  const check = (checkinStatus?: "paused_screening") =>
    weekCheck({
      days,
      nights: [],
      sessionsDone: 3,
      daysPerWeek: 4,
      ...(checkinStatus && { checkinStatus }),
    });
  expect(check().kcal).toEqual({ mark: "high", avg: 2600, target: 2000 });
  // Need rises above maintenance: no "ate too much", no target to measure against; protein stays.
  expect(check("paused_screening").kcal).toEqual({ mark: "unknown", avg: 2600, target: null });
  expect(check("paused_screening").protein).toEqual({ mark: "ok", avg: 90, target: 80 });
});

describe("weekCheck protein", () => {
  const days = (proteinG: number) =>
    Array.from({ length: 4 }, (_, i) => ({
      day: `2026-11-0${i + 1}`,
      kcal: 2000,
      proteinG,
      targetKcal: 2000,
      targetProteinG: 50,
      approx: false,
    }));
  const protein = (g: number, proteinCeiling?: boolean) =>
    weekCheck({ days: days(g), nights: [], sessionsDone: 3, daysPerWeek: 4, proteinCeiling })
      .protein;

  it("reads a target to reach as low under 90 %", () => {
    expect(protein(30)).toEqual({ mark: "low", avg: 30, target: 50 });
    expect(protein(60).mark).toBe("ok");
  });

  it("never reads under a ceiling as low: a kidney limit is no goal to reach", () => {
    expect(protein(30, true)).toEqual({ mark: "ok", avg: 30, target: 50, ceiling: true });
    expect(protein(50, true).mark).toBe("ok");
    expect(protein(60, true).mark).toBe("high");
    expect(
      weekCheck({ days: [], nights: [], sessionsDone: 0, daysPerWeek: 4, proteinCeiling: true })
        .protein,
    ).toEqual({
      mark: "unknown",
      avg: null,
      target: null,
      ceiling: true,
    });
  });
});

describe("weekCheck sessions", () => {
  const sessions = (sessionsDone: number, daysInPlan?: number, flaggedDays = 0) =>
    weekCheck({ days: [], nights: [], sessionsDone, daysPerWeek: 4, daysInPlan, flaggedDays })
      .sessions;

  it("judges a full week against max(1, d − 1), as before", () => {
    expect(sessions(3)).toEqual({ mark: "ok", done: 3, planned: 4 });
    expect(sessions(2)).toEqual({ mark: "low", done: 2, planned: 4 });
    expect(sessions(2, 7)).toEqual({ mark: "low", done: 2, planned: 4 });
    expect(sessions(2, undefined, 1).mark).toBe("ok"); // a marked day takes its share off: 3 - 1
  });

  it("never counts days before the plan as missed sessions", () => {
    // Signed up today, or yesterday: too early to tell, whatever was done.
    expect(sessions(0, 0)).toEqual({ mark: "unknown", done: 0, planned: 0, daysInPlan: 0 });
    expect(sessions(1, 1)).toEqual({ mark: "unknown", done: 1, planned: 0, daysInPlan: 1 });
    // Started Wednesday, trained Thursday and Saturday: Monday reads 5 plan days, 2 needed.
    expect(sessions(2, 5)).toEqual({ mark: "ok", done: 2, planned: 2, daysInPlan: 5 });
    expect(sessions(1, 4)).toEqual({ mark: "low", done: 1, planned: 2, daysInPlan: 4 });
    // Started Monday, trained Mon, Tue, Thu and Fri: on track every day of the first week.
    const done = [0, 1, 2, 2, 3, 4, 4]; // by the plan's day 0..6
    expect(done.map((d, n) => sessions(d, n).mark)).not.toContain("low");
    // Mon and Tue, then nothing: by Sunday 3 of 6 plan days were due.
    expect(sessions(2, 6).mark).toBe("low");
    // The paced share never asks more than the full week does.
    expect(sessions(3, 6)).toEqual({ mark: "ok", done: 3, planned: 3, daysInPlan: 6 });
    expect(sessions(0, 3, 1).mark).toBe("unknown");
    // Nothing done yet: a plan this young is not short until the week's share asks for a session.
    expect(sessions(0, 2).mark).toBe("unknown");
    expect(sessions(0, 3).mark).toBe("unknown");
    expect(sessions(0, 4).mark).toBe("low");
  });
});
