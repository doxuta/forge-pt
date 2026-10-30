import { describe, expect, it } from "vitest";
import type { SetLog } from "../src/index.ts";
import { e1rmPoints, projectionBand } from "../src/index.ts";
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
  it("takes one e1RM point per session from the best working set of that exercise", () => {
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
    expect(e1rmPoints(bench, sessions)).toEqual([{ day: "2026-11-02", e1rm: 80 }]);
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
