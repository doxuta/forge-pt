import { describe, expect, it } from "vitest";
import {
  addDays,
  bodyChangeRecord,
  bodyEditRecord,
  currentWeight,
  daysBetween,
  type EnergyContext,
  evaluateWeek,
  goalChangeRecord,
  huberSlope,
  type IntakeAnswer,
  learnedMaintenance,
  maintenancePrior,
  needsGoalChange,
  ratePctInForce,
  startRecord,
  type TargetRecord,
  targetAt,
  targetsView,
  targetWarnings,
  type WeighIn,
} from "../src/index.ts";

const NONE = { noCalorieDeficit: false, deficitCapMild: false, noHighProtein: false };
const A: EnergyContext = {
  sex: "male",
  age: 30,
  heightCm: 175,
  weightKg: 80,
  waistCm: 88,
  jobActivity: "sedentary",
  daysPerWeek: 4,
  minutesPerSession: 60,
  goal: "lose",
  ratePctPerWeek: 0.5,
  level: "intermediate",
  limits: NONE,
};
const DAY0 = "2026-11-02";
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
/** The user eats o.eat(target) kcal a day (default: exactly the target); true maintenance is eTrue. Weight accumulates
    unrounded; the weigh-in of day i (after DAY0) stores 3 decimals after adding o.noise[i] kg. o.base (default A) is the
    profile the user starts from, at its weightKg. */
function simulate(
  eTrue: number,
  mondays: string[],
  o: {
    skip?: string[];
    before?: (m: string, records: TargetRecord[]) => void;
    ctx?: (m: string) => EnergyContext;
    eat?: (target: number) => number;
    intake?: Readonly<Record<string, IntakeAnswer>>;
    noise?: readonly number[];
    base?: EnergyContext;
  } = {},
): TargetRecord[] {
  const base = o.base ?? A;
  const records: TargetRecord[] = [startRecord(base, DAY0)]; // A: T 2360, E 2801
  const truth = [base.weightKg];
  for (const m of mondays) {
    o.before?.(m, records);
    while (truth.length < daysBetween(DAY0, m)) {
      const i = truth.length - 1;
      const target = targetAt(records, addDays(DAY0, i))!;
      truth.push(truth[i]! + ((o.eat?.(target) ?? target) - eTrue) / 7700);
    }
    const weighIns = truth
      .map(
        (kg, i): WeighIn => ({
          day: addDays(DAY0, i),
          kg: r3(kg + (o.noise?.[i] ?? 0)),
          status: "ok",
        }),
      )
      .filter((x) => !o.skip?.includes(x.day));
    const ctx = { ...(o.ctx?.(m) ?? base), weightKg: r2(currentWeight(weighIns, base.weightKg)) };
    records.push(evaluateWeek({ monday: m, records, weighIns, ctx, intake: o.intake }));
  }
  return records;
}
const M = [
  "2026-11-09",
  "2026-11-16",
  "2026-11-23",
  "2026-11-30",
  "2026-12-07",
  "2026-12-14",
  "2026-12-21",
  "2026-12-28",
  "2027-01-04",
  "2027-01-11",
];
const rows = (rs: TargetRecord[]) =>
  rs.slice(1).map((r) => [r.weekStart, r.status, r.targetKcal, r.maintenanceKcal]);

it.each([
  ["V1", Array.from({ length: 21 }, (_, t) => ({ t, y: 80 - 0.05 * t })), -0.05],
  [
    "V2 late outlier",
    Array.from({ length: 21 }, (_, t) => ({ t, y: 80 - 0.05 * t + (t === 20 ? 2 : 0) })),
    -0.043629,
  ],
  [
    "V3 centre outlier",
    Array.from({ length: 21 }, (_, t) => ({ t, y: 80 - 0.05 * t + (t === 10 ? 2 : 0) })),
    -0.05,
  ],
  [
    "V4",
    [80.3, 79.7, 80.0, 80.3, 79.4, 79.7, 79.9, 79.3, 80.1, 79.4, 79.5, 78.9, 79.5, 79.3].map(
      (y, t) => ({ t, y }),
    ),
    -0.06617,
  ],
  [
    "V5 sparse",
    [
      [0, 80.3],
      [1, 79.7],
      [3, 80.3],
      [4, 79.4],
      [6, 79.9],
      [7, 79.3],
      [8, 80.1],
      [10, 79.5],
      [12, 81.3],
      [13, 79.3],
    ].map(([t, y]) => ({ t: t!, y: y! })),
    -0.025999,
  ],
] as const)("Huber slope %s", (_, pts, slope) =>
  expect(Math.abs(huberSlope([...pts]) - slope)).toBeLessThan(1e-6),
);

it("starts at 2360 kcal and knows when it can first adjust", () => {
  expect(startRecord(A, DAY0)).toMatchObject({
    kind: "start",
    weekStart: DAY0,
    effectiveFrom: DAY0,
    targetKcal: 2360,
    maintenanceKcal: 2801,
    status: "calibrating",
    largeChangeDay: DAY0,
    prevTargetKcal: null,
    inputs: { readyFrom: "2026-11-23", weightKg: 80 },
  });
  expect(startRecord(A, "2026-11-04")).toMatchObject({
    weekStart: DAY0,
    inputs: { readyFrom: "2026-11-30" },
  });
});
it("W1–W4b: holds two weeks, then walks toward true maintenance 2500", () => {
  expect(rows(simulate(2500, M))).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801],
    ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "adjusted", 2240, 2681],
    ["2026-11-30", "adjusted", 2170, 2605],
    // 12-07: Tc ≈ 2123 is only 47 under 2170, but it was under prev.T at 11-30 too, so the dead band is skipped
    ["2026-12-07", "adjusted", 2120, 2560],
    ["2026-12-14", "adjusted", 2100, 2538],
    ["2026-12-21", "adjusted", 2090, 2524],
    ["2026-12-28", "adjusted", 2080, 2516],
    ["2027-01-04", "on_track", 2080, 2510],
    ["2027-01-11", "on_track", 2080, 2506],
  ]);
});
it("skips the 50 kcal dead band only on the second same-side evaluation", () => {
  const rs = simulate(2500, M);
  expect(rs[4]!.inputs).toMatchObject({ side: "down" }); // 11-30 adjusted 2240 → 2170
  // 12-07: Tc ≈ 2123, 47 under 2170 and inside [lo, hi], so the plain dead band would have kept 2170
  expect(rs[5]).toMatchObject({
    status: "adjusted",
    prevTargetKcal: 2170,
    targetKcal: 2120,
    inputs: { side: "down" },
  });
  expect(rs[9]).toMatchObject({ status: "on_track", targetKcal: 2080, inputs: { side: "up" } }); // round10(Tc) = prev.T still holds
  expect(rs[10]).toMatchObject({ status: "on_track", targetKcal: 2080, inputs: { side: "down" } }); // the side flipped: no streak
  expect(startRecord(A, DAY0).inputs).not.toHaveProperty("side"); // a hold or a start row breaks the streak
});
it("W2/W3: records the numbers the rule used", () => {
  const [, , , w2, w3] = simulate(2500, M.slice(0, 4));
  expect(w2).toMatchObject({
    prevTargetKcal: 2360,
    inputs: {
      windowStart: "2026-11-09",
      points: 14,
      spanDays: 14,
      meanTargetKcal: 2360,
      estimateKcal: 2500,
      slopeKgPerWeek: -0.127,
      weightKg: 79.78,
    },
  });
  expect(w3).toMatchObject({ inputs: { points: 21, meanTargetKcal: 2324, estimateKcal: 2491 } });
});
it("W5: a maintenance 600 kcal under the formula walks to the anchored deficit cap, then stops at the band edge", () => {
  const rs = simulate(2200, M);
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801],
    ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "adjusted", 2210, 2561],
    ["2026-11-30", "adjusted", 2100, 2412],
    ["2026-12-07", "recheck", 2110, 2386],
    ["2026-12-14", "recheck", 2110, 2385],
    ["2026-12-21", "recheck", 2110, 2384],
    ["2026-12-28", "recheck", 2110, 2383],
    ["2027-01-04", "recheck", 2110, 2383],
    ["2027-01-11", "recheck", 2110, 2382],
  ]);
  expect(rs[4]!.inputs).toMatchObject({ bound: "step,deficit" }); // the deficit cap measured on the formula, not on 2412
  // E stops at the lower edge; the target never goes down there (2110 is the anchored cap at prior 2807, rounded)
  expect(rs[5]!.inputs).toMatchObject({
    priorKcal: 2807,
    bandLow: 2386,
    bandHigh: 3228,
    estimateKcal: 2189,
  });
});
it("keeps the number Forge wanted when the deficit cap held the target (82,4 kg, E 2.578, prev 2.130)", () => {
  const cut: EnergyContext = { ...A, weightKg: 82.4, waistCm: 94, ratePctPerWeek: 0.7 };
  const m = "2026-11-09";
  const held: TargetRecord = {
    ...startRecord(cut, addDays(m, -35)),
    targetKcal: 2130,
    maintenanceKcal: 2578,
  };
  // Losing 448 kcal a day below the 2130 target: the trend alone puts maintenance at 2578 again.
  const weighIns = Array.from(
    { length: 28 },
    (_, i): WeighIn => ({
      day: addDays(m, i - 28),
      kg: r3(82.4 + ((2130 - 2578) / 7700) * (i - 27)),
      status: "ok",
    }),
  );
  const row = evaluateWeek({ monday: m, records: [held], weighIns, ctx: cut });
  // 2578 − 634 for 0.7 %/week steps to 1980; the deficit cap (25 % of the formula's 2839) lifts it
  // back to 2129, so the target stays at 2130 although Forge wanted 150 kcal less.
  expect(row).toMatchObject({
    status: "on_track",
    targetKcal: 2130,
    inputs: { bound: "step,deficit", wantedKcal: 1980 },
  });
  expect(Math.abs(row.maintenanceKcal - 2578)).toBeLessThanOrEqual(2);
  const adjust = (records: TargetRecord[], ctx: EnergyContext, today: string) =>
    targetsView({ records, ctx, today }).reasons.find((r) => r.ruleId === "checkin.weekly_adjust")
      ?.params;
  // The sheet names the wanted number instead of "under 50 kcal, so Forge keeps it".
  expect(adjust([held, row], cut, m)).toMatchObject({ wanted: 1980 });
  expect(adjust([held, row], cut, m)).not.toHaveProperty("kept");
  // An ordinary on_track week (W1–W4b's 01-04: Tc rounds back to 2080) wanted nothing else.
  const rs = simulate(2500, M.slice(0, 9));
  expect(rs[9]).toMatchObject({ status: "on_track", targetKcal: 2080 });
  expect(rs[9]!.inputs).not.toHaveProperty("wantedKcal");
  expect(adjust(rs, A, "2027-01-04")).toMatchObject({ kept: 2080 });
  expect(adjust(rs, A, "2027-01-04")).not.toHaveProperty("wanted");
});
it("names the number Forge wanted on a week the deficit cap itself moved the target", () => {
  const cut: EnergyContext = { ...A, weightKg: 82.4, waistCm: 94, ratePctPerWeek: 0.7 };
  const m = "2026-11-09";
  const start = startRecord(cut, addDays(m, -35));
  // Last week already on the "down" side, at 2150: the persistent rule skips the dead band.
  const held: TargetRecord = {
    ...start,
    kind: "weekly",
    weekStart: addDays(m, -7),
    effectiveFrom: addDays(m, -7),
    targetKcal: 2150,
    prevTargetKcal: 2150,
    maintenanceKcal: 2578,
    status: "on_track",
    inputs: { ...start.inputs, side: "down" },
  };
  const weighIns = Array.from(
    { length: 28 },
    (_, i): WeighIn => ({
      day: addDays(m, i - 28),
      kg: r3(82.4 + ((2150 - 2578) / 7700) * (i - 27)),
      status: "ok",
    }),
  );
  const row = evaluateWeek({ monday: m, records: [held], weighIns, ctx: cut });
  // The data steps down to 2000, the deficit cap stops it at 2129: 20 kcal of the cap's own.
  expect(row).toMatchObject({
    status: "adjusted",
    targetKcal: 2130,
    inputs: { bound: "step,deficit", wantedKcal: 2000 },
  });
  const view = targetsView({ records: [held, row], ctx: cut, today: m });
  const adjust = (rows: TargetRecord[]) =>
    targetsView({ records: rows, ctx: cut, today: m }).reasons.find(
      (r) => r.ruleId === "checkin.weekly_adjust",
    )?.params;
  expect(adjust([held, row])).toMatchObject({ from: 2150, to: 2130, wanted: 2000 });
  expect(adjust([held, row])).not.toHaveProperty("kept");
  expect(view.undoable).toBe(true);
  // A cap that lifted a raise wanted nothing lower, and a recheck has its own line.
  const raised = { ...row, targetKcal: 2300, inputs: { ...row.inputs, wantedKcal: 2200 } };
  expect(adjust([held, raised])).not.toHaveProperty("wanted");
  const recheck: TargetRecord = { ...row, status: "recheck", targetKcal: 2160 };
  expect(adjust([held, recheck])).toMatchObject({ from: 2150, to: 2160 });
  expect(adjust([held, recheck])).not.toHaveProperty("wanted");
});
it("keeps the number Forge wanted when the floor alone held the target, but not a step under 50 kcal", () => {
  // A 65-year-old woman, 150 cm and 46 kg, cutting 0,5 %/week (−253 kcal a day) at the 1200 floor.
  const small: EnergyContext = {
    ...A,
    sex: "female",
    age: 65,
    heightCm: 150,
    weightKg: 46,
    waistCm: 70,
    daysPerWeek: 3,
    minutesPerSession: 45,
  };
  const m = "2026-11-09";
  const week = (maintenanceKcal: number) => {
    const held: TargetRecord = {
      ...startRecord(small, addDays(m, -35)),
      targetKcal: 1200,
      maintenanceKcal,
    };
    // Eating 1200 at that maintenance: the trend alone gives it back.
    const weighIns = Array.from(
      { length: 28 },
      (_, i): WeighIn => ({
        day: addDays(m, i - 28),
        kg: r3(46 + ((1200 - maintenanceKcal) / 7700) * (i - 27)),
        status: "ok",
      }),
    );
    const row = evaluateWeek({ monday: m, records: [held], weighIns, ctx: small });
    const view = targetsView({ records: [held, row], ctx: small, today: m });
    return { row, adjust: view.reasons.find((r) => r.ruleId === "checkin.weekly_adjust")?.params };
  };
  // 1371 − 253 = 1118 sits above the deficit cap (1070): the floor alone lifts it to 1200.
  const floor = week(1371);
  expect(floor.row).toMatchObject({
    status: "on_track",
    targetKcal: 1200,
    inputs: { bound: "floor", wantedKcal: 1120 },
  });
  expect(floor.adjust).toMatchObject({ wanted: 1120 });
  // 1430 − 253 = 1177: the floor holds this one too, but under 50 kcal away it barely changed.
  const near = week(1430);
  expect(near.row).toMatchObject({
    status: "on_track",
    targetKcal: 1200,
    inputs: { bound: "floor" },
  });
  expect(near.row.inputs).not.toHaveProperty("wantedKcal");
  expect(near.adjust).toMatchObject({ kept: 1200 });
});
it("D1: eating 2700 kcal at a 2500 maintenance without answering stops at the band edge, not at the floor", () => {
  const rs = simulate(2500, M, { eat: () => 2700 });
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801],
    ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "adjusted", 2210, 2545],
    ["2026-11-30", "recheck", 2210, 2387],
    ["2026-12-07", "recheck", 2210, 2389],
    ["2026-12-14", "recheck", 2210, 2392],
    ["2026-12-21", "recheck", 2210, 2394],
    ["2026-12-28", "recheck", 2210, 2397],
    ["2027-01-04", "recheck", 2210, 2400],
    ["2027-01-11", "recheck", 2210, 2401],
  ]);
  expect(rs[4]!.inputs).toMatchObject({
    priorKcal: 2808,
    bandLow: 2387,
    bandHigh: 3229,
    estimateKcal: 2115,
  });
  // eating the lowest target at the real 2500 is a 290 kcal deficit, inside min(25 %, 750) = 625 (no band: 1500 by 12-28)
  expect(2500 - Math.min(...rs.map((r) => r.targetKcal))).toBeLessThanOrEqual(625);
  // ruling P4: answering "Gần đúng" every week opens only the upper edge; the lower edge still holds, rows unchanged
  const about = Object.fromEntries([DAY0, ...M.slice(0, -1)].map((w) => [w, "about" as const]));
  const ra = simulate(2500, M, { eat: () => 2700, intake: about });
  expect(rows(ra)).toEqual(rows(rs));
  expect(ra[4]!.inputs).toMatchObject({
    intake: "about",
    priorKcal: 2808,
    bandLow: 2387,
    bandHigh: 3229,
  });
  expect(
    targetsView({ records: ra.slice(0, 5), ctx: { ...A, weightKg: 80.48 }, today: "2026-12-01" })
      .reasons,
  ).toContainEqual({
    ruleId: "checkin.recheck",
    params: { prior: 2808, low: 2387, high: 3229, edge: "dưới" },
  });
});
it("D2: answering 'Nhiều hơn' every week holds the target and the learned maintenance", () => {
  const more = Object.fromEntries(
    ["2026-11-02", ...M.slice(0, -1)].map((w) => [w, "more" as const]),
  );
  const rs = simulate(2500, M, { eat: () => 2700, intake: more });
  expect(rs.slice(1).map((r) => [r.status, r.targetKcal, r.maintenanceKcal])).toEqual(
    Array(10).fill(["intake_off", 2360, 2801]),
  );
  expect(rs[3]!.inputs).toMatchObject({ intake: "more" });
});
it("D3: one off-target week holds its Monday and restarts the window 3 settling days after it", () => {
  const rs = simulate(2500, M, { intake: { "2026-11-16": "more" } });
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801],
    ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "intake_off", 2360, 2801],
    ["2026-11-30", "calibrating", 2360, 2801],
    ["2026-12-07", "calibrating", 2360, 2801],
    ["2026-12-14", "adjusted", 2240, 2681],
    ["2026-12-21", "adjusted", 2170, 2605],
    ["2026-12-28", "adjusted", 2130, 2560],
    ["2027-01-04", "adjusted", 2100, 2538],
    ["2027-01-11", "adjusted", 2090, 2524],
  ]);
  expect(rs[4]!.inputs).toMatchObject({ readyFrom: "2026-12-14" });
  expect(rs[6]!.inputs).toMatchObject({ windowStart: "2026-11-26" });
});
// cutter-steady: a trip week answered "Nhiều hơn" left ~1.2 kg of water that drained over the next
// days; a window starting the Monday after it read the drain as fat loss and raised the target.
it("D3c: the water an off-target week leaves is not read as loss on the first check-in after it", () => {
  const off = "2026-11-16";
  // True maintenance equals the target in force, so the true weight is flat; +1.2 kg of bloat on
  // the first day after the week drains 0.25 kg a day.
  const bloat = (i: number) => {
    const d = daysBetween(addDays(off, 7), addDays(DAY0, i));
    return d >= 0 ? Math.max(0, 1.2 - 0.25 * d) : 0;
  };
  const noise = Array.from({ length: 80 }, (_, i) => bloat(i));
  // E starts at the truth (A's formula, 2801): an unbiased slope holds, only water could raise it.
  const rs = simulate(2801, M, { intake: { [off]: "more" }, noise });
  const first = rs.slice(1).find((r) => !["calibrating", "intake_off"].includes(r.status))!;
  expect(first.weekStart).toBe("2026-12-14");
  expect(first.targetKcal).toBeLessThanOrEqual(first.prevTargetKcal!);
  expect(first.inputs.windowStart).toBe("2026-11-26");
});
// gainer-undereats: an honest "Ít hơn" every week held each Monday (before the tap) as "getting to
// know your body", with a new date every week. The hold names the off-target week instead.
it("D3b: a calibrating hold set by an off-target answer names that week; one set by a gap does not", () => {
  const rs = simulate(2500, M, { intake: { "2026-11-16": "more" } });
  expect(rs[4]!.inputs).toEqual({
    readyFrom: "2026-12-14",
    offWeek: "2026-11-16",
    weightKg: rs[4]!.inputs.weightKg,
  });
  const v = targetsView({ records: rs.slice(0, 5), ctx: A, today: "2026-12-01" });
  expect(v.reasons.find((r) => r.ruleId === "checkin.calibrating")!.params).toEqual({
    readyFrom: "2026-12-14",
    offWeek: "2026-11-16",
  });
  // A 10-day gap after the off-target week moves the start later: the gap, not the answer, holds it.
  const gap = simulate(2500, M.slice(0, 5), {
    intake: { "2026-11-09": "less" },
    skip: Array.from({ length: 9 }, (_, i) => addDays("2026-11-24", i)),
  });
  expect(gap[5]).toMatchObject({ status: "calibrating", inputs: { readyFrom: "2026-12-21" } });
  expect(gap[5]!.inputs.offWeek).toBeUndefined();
  // Calibration from the start row alone keeps the plain line.
  expect(simulate(2500, M.slice(0, 1))[1]!.inputs.offWeek).toBeUndefined();
});
it("D4: with seeded daily weigh-in noise (one pinned series) an adherent user ends near 2500 − 440 without a recheck", () => {
  // Gaussian σ 0.5 kg (research 02 §1.3), seed 1 of a mulberry32 generator, rounded to 0.1 kg: generated once, pinned here
  const NOISE = [
    0.5, 0.6, 0, -0.1, 0.7, -0.6, -0.8, 0.5, 0.5, 0.1, 0.3, -1.1, 0.2, 0.2, -0.4, 0.1, -0.4, 0.4, 0,
    -0.4, 0, -0.1, 0.4, 0.8, 0.3, 0.8, -0.3, -0.3, 0.1, 0.4, 0.3, 1, -0.1, -0.3, -0.1, -0.4, 0.1,
    0.1, 0.5, -0.3, -0.5, 0.5, 0.2, 0.4, 0.6, 0.5, -0.4, 0.5, 0.9, -0.3, 0.3, -0.6, 0.2, 0.8, 0.1,
    0.7, 1.3, -0.1, 0.2, 0.6, 0.1, 0.7, -0.8, -0.1, -0.1, 0.1, -0.2, -0.6, 0.2, 0.7,
  ];
  expect(rows(simulate(2500, M, { noise: NOISE }))).toEqual([
    ["2026-11-09", "calibrating", 2360, 2801],
    ["2026-11-16", "calibrating", 2360, 2801],
    ["2026-11-23", "on_track", 2360, 2808], // with this series noise hides the first two weeks' loss; other seeds can move up once before settling
    ["2026-11-30", "adjusted", 2260, 2695],
    ["2026-12-07", "adjusted", 2180, 2617],
    ["2026-12-14", "adjusted", 2130, 2562],
    ["2026-12-21", "adjusted", 2090, 2526],
    ["2026-12-28", "on_track", 2090, 2488],
    ["2027-01-04", "adjusted", 2080, 2457],
    ["2027-01-11", "on_track", 2080, 2516],
  ]);
});
it("D5: a maintenance far above the formula stops at the upper edge while the target still rises", () => {
  const rs = simulate(3400, M.slice(0, 5)); // adherent, real maintenance 3400 against the formula's 2801
  expect(rows(rs).slice(2)).toEqual([
    ["2026-11-23", "adjusted", 2510, 3040],
    ["2026-11-30", "recheck", 2660, 3175],
    ["2026-12-07", "recheck", 2740, 3160],
  ]);
  expect(rs[4]!.inputs).toMatchObject({
    priorKcal: 2761,
    bandLow: 2347,
    bandHigh: 3175,
    estimateKcal: 3411,
  });
  // the raise is shown as this week's change, without Hoàn tác (undoing it would bring back the bigger deficit)
  expect(targetsView({ records: rs.slice(0, 5), ctx: A, today: "2026-12-01" })).toMatchObject({
    status: "recheck",
    targetKcal: 2660,
    weekChange: { fromKcal: 2510, toKcal: 2660, undone: false },
    undoable: false,
  });
});
// Ruling P4: hard gainer H, formula 2900 (bandHigh 3335), true maintenance 3400, +0.25 %/week (b ≈ +176), start 3080
const H: EnergyContext = {
  ...A,
  age: 25,
  heightCm: 178,
  weightKg: 64,
  waistCm: 74,
  jobActivity: "light",
  daysPerWeek: 5,
  goal: "gain",
  ratePctPerWeek: 0.25,
  level: "novice",
};
it("D6: a hard gainer who eats to target and answers 'Gần đúng' climbs past the upper edge", () => {
  const about = Object.fromEntries([DAY0, ...M.slice(0, -1)].map((w) => [w, "about" as const]));
  const rs = simulate(3400, M, { base: H, intake: about });
  expect(maintenancePrior(H).kcal).toBe(2900);
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 3080, 2900],
    ["2026-11-16", "calibrating", 3080, 2900],
    ["2026-11-23", "adjusted", 3230, 3100],
    ["2026-11-30", "adjusted", 3380, 3224],
    ["2026-12-07", "adjusted", 3470, 3300],
    ["2026-12-14", "adjusted", 3510, 3339],
    ["2026-12-21", "adjusted", 3530, 3360],
    ["2026-12-28", "adjusted", 3550, 3374],
    ["2027-01-04", "adjusted", 3560, 3384],
    ["2027-01-11", "on_track", 3560, 3390],
  ]);
  expect(rs[3]!.inputs).toMatchObject({ intake: "about", bound: "step", ratePct: -0.46 });
  // Tc stays above prev.T week after week, so the 50 kcal dead band never holds it (it held 3530, 33 kcal under
  // E + b ≈ 3563, before the same-side rule); by 01-11 3560 sits 4 kcal under E + b ≈ 3564 and the trend gains +0.20 %/week.
  // The same user blank (D7) loses 0.34 %/week
  expect(rs[10]!.inputs).toMatchObject({
    intake: "about",
    ratePct: 0.2,
    estimateKcal: 3399,
    side: "up",
  });
  // run on to 20 weeks: it settles at 3580 / E 3400 and reaches the +0.25 %/week goal from 03-01
  const M20 = Array.from({ length: 20 }, (_, i) => addDays("2026-11-09", 7 * i));
  const long = simulate(3400, M20, {
    base: H,
    intake: Object.fromEntries([DAY0, ...M20.slice(0, -1)].map((w) => [w, "about" as const])),
  });
  expect(
    long.slice(-4).map((r) => [r.status, r.targetKcal, r.maintenanceKcal, r.inputs.ratePct]),
  ).toEqual(Array(4).fill(["on_track", 3580, 3400, 0.25]));
  expect(long[16]!.inputs.ratePct).toBe(0.24); // 02-22, the week before
  // read back on 12-01: the re-clamp keeps 3380
  expect(
    targetsView({ records: rs.slice(0, 5), ctx: { ...H, weightKg: 63.26 }, today: "2026-12-01" }),
  ).toMatchObject({
    status: "adjusted",
    targetKcal: 3380,
    weekChange: { fromKcal: 3230, toKcal: 3380, undone: false },
    undoable: true,
  });
  // answers stop after the week of 12-21: E holds at the vouched 3374, not back at 1.15·prior, and asks to recheck
  const part = Object.fromEntries([DAY0, ...M.slice(0, 7)].map((w) => [w, "about" as const]));
  const rp = simulate(3400, M, { base: H, intake: part });
  expect(rows(rp).slice(-2)).toEqual([
    ["2027-01-04", "recheck", 3550, 3374],
    ["2027-01-11", "recheck", 3550, 3374],
  ]);
  expect(rp[9]!.inputs).toMatchObject({ priorKcal: 2886, bandLow: 2453, bandHigh: 3374 });
});
it("D7: the same hard gainer leaving the answers blank climbs to the upper edge, is asked to recheck and still gains", () => {
  const rs = simulate(3400, M, { base: H });
  // Owner 2026-10-30 "bỏ mức trần": no surplus cap on the formula, so a blank gainer follows his learned E up to
  // the upper edge (1.15 × the start-weight formula, 3335) and keeps E + b there. Before, the cap held him at
  // 3190, under his true maintenance 3400, and he lost 0.3 %/week on a gain goal.
  expect(rows(rs)).toEqual([
    ["2026-11-09", "calibrating", 3080, 2900],
    ["2026-11-16", "calibrating", 3080, 2900],
    ["2026-11-23", "adjusted", 3230, 3100],
    ["2026-11-30", "adjusted", 3380, 3224],
    ["2026-12-07", "adjusted", 3470, 3300],
    ["2026-12-14", "recheck", 3510, 3335],
    ["2026-12-21", "recheck", 3510, 3335],
    ["2026-12-28", "recheck", 3510, 3335],
    ["2027-01-04", "recheck", 3510, 3335],
    ["2027-01-11", "recheck", 3510, 3335],
  ]);
  expect(rs.slice(1).every((r) => r.inputs.capped === undefined)).toBe(true);
  expect(rs[7]!.inputs).toMatchObject({
    priorKcal: 2883,
    bandLow: 2451,
    bandHigh: 3335,
    estimateKcal: 3392,
  });
  expect(rs[10]!.inputs).toMatchObject({ ratePct: 0.16 });
  expect(
    targetsView({ records: rs.slice(0, 5), ctx: { ...H, weightKg: 63.2 }, today: "2026-12-01" }),
  ).toMatchObject({ status: "adjusted", targetKcal: 3380 });
  expect(
    targetsView({ records: rs.slice(0, 8), ctx: { ...H, weightKg: 63.06 }, today: "2026-12-22" })
      .reasons,
  ).toContainEqual({
    ruleId: "checkin.recheck",
    params: { prior: 2883, low: 2451, high: 3335, edge: "trên" },
  });
});
// Final-review NUM-1: 70 kg, 175 cm, 25 y, gain +0.5 %/week, prior 2680, first target 3070 (E + b, no surplus cap).
const G: EnergyContext = {
  ...A,
  age: 25,
  weightKg: 70,
  waistCm: null,
  goal: "gain",
  ratePctPerWeek: 0.5,
  level: "novice",
};
const M16 = Array.from({ length: 16 }, (_, i) => addDays("2026-11-09", 7 * i));
it("NUM-1: a gainer whose weight stays flat with the answers blank climbs to the upper edge and is asked to recheck, never silently on track", () => {
  const rs = simulate(3000, M16, { base: G, eat: () => 3000 });
  expect(rs.slice(6).every((r) => r.status === "recheck" && r.targetKcal === 3470)).toBe(true);
  expect(rs.slice(1).some((r) => r.status === "on_track")).toBe(false);
  const v = targetsView({ records: rs, ctx: G, today: "2027-02-23" });
  expect(v).toMatchObject({ targetKcal: 3470, status: "recheck" });
  expect(v.reasons).toContainEqual(expect.objectContaining({ ruleId: "checkin.recheck" }));
  // the same data answered "Gần đúng" climbs past the edge
  const about = Object.fromEntries([DAY0, ...M16.slice(0, -1)].map((w) => [w, "about" as const]));
  const answered = simulate(3000, M16, { base: G, eat: () => 3000, intake: about });
  expect(answered.at(-1)!.targetKcal).toBeGreaterThan(3470);
});
it("NUM-1/NUM-2: a gainer eating the target is never moved down, and gains whatever his true maintenance", () => {
  for (const [eTrue, e, t] of [
    [3000, 2999, 3410],
    [3300, 3097, 3490],
  ]) {
    const rs = simulate(eTrue!, M16, { base: G });
    for (const r of rs.slice(1)) expect(r.targetKcal).toBeGreaterThanOrEqual(r.prevTargetKcal!);
    const last = rs.at(-1)!;
    expect(Number(last.inputs.weightKg)).toBeGreaterThan(G.weightKg);
    expect([last.maintenanceKcal, last.targetKcal]).toEqual([e, t]);
    expect(
      targetsView({
        records: rs,
        ctx: { ...G, weightKg: Number(last.inputs.weightKg) },
        today: "2027-02-23",
      }).targetKcal,
    ).toBe(t);
  }
});
// Owner 2026-11-04: while a gain stalls, the check-in may hold or raise, never cut. Level "advanced" halves the
// surplus (b 385 → 192) without a goal change, so a flat gainer's E + b falls under the target he is on.
it("a flat or falling gainer whose recalculation goes down keeps his target, and says why", () => {
  const advanced = { ...G, level: "advanced" as const };
  for (const eat of [3000, 2900]) {
    const rs = simulate(3000, M.slice(0, 6), {
      base: G,
      eat: () => eat,
      ctx: (m) => (m >= "2026-11-30" ? advanced : G),
    });
    for (const r of rs.slice(1)) expect(r.targetKcal).toBeGreaterThanOrEqual(r.prevTargetKcal!);
  }
  const rs = simulate(3000, M.slice(0, 4), {
    base: G,
    eat: () => 3000,
    ctx: (m) => (m >= "2026-11-30" ? advanced : G),
  });
  const held = rs[4]!;
  expect(held).toMatchObject({
    weekStart: "2026-11-30",
    status: "on_track",
    prevTargetKcal: 3220,
    targetKcal: 3220,
    inputs: { gainHeldKcal: 3140, side: "down" },
  });
  const v = targetsView({ records: rs, ctx: advanced, today: "2026-12-01" });
  expect(v).toMatchObject({ status: "on_track", targetKcal: 3220, weekChange: null });
  expect(v.reasons.find((x) => x.ruleId === "checkin.weekly_adjust")?.params).toEqual({
    gainHeld: 3220,
    points: 21,
    maintenance: held.maintenanceKcal,
  });
});
it.each([
  ["falling fast, at the band edge", -0.3, 3600, "recheck", 3600, null],
  ["falling", -0.05, 3600, "on_track", 3600, 3460],
  ["flat", 0, 3600, "on_track", 3600, 3450],
  ["rising, just under half the planned 0.35 kg/week", 0.17, 3400, "on_track", 3400, 3280],
  ["rising, just over half", 0.18, 3400, "adjusted", 3270, null],
] as const)(
  "the gain guard: a trend %s, on a target over E + b",
  (_, kgPerWeek, prevT, status, t, held) => {
    const weighIns = Array.from(
      { length: 28 },
      (_, i): WeighIn => ({ day: addDays(DAY0, i), kg: 70 + (kgPerWeek * i) / 7, status: "ok" }),
    );
    const start = { ...startRecord(G, DAY0), targetKcal: prevT };
    const r = evaluateWeek({ monday: "2026-11-30", records: [start], weighIns, ctx: G });
    expect(r).toMatchObject({ status, targetKcal: t, inputs: { side: "down" } });
    expect(r.inputs.gainHeldKcal ?? null).toBe(held);
  },
);
it.each([
  ["lose", 0.5, 3250],
  ["recomp", 0, 3250],
] as const)(
  "the gain guard is the gain goal's: flat on %s still comes down",
  (goal, ratePctPerWeek, t) => {
    const weighIns = Array.from(
      { length: 28 },
      (_, i): WeighIn => ({ day: addDays(DAY0, i), kg: 70, status: "ok" }),
    );
    const ctx: EnergyContext = { ...G, goal, ratePctPerWeek };
    const start = { ...startRecord(ctx, DAY0), targetKcal: 3400 };
    const r = evaluateWeek({ monday: "2026-11-30", records: [start], weighIns, ctx });
    expect(r).toMatchObject({ status: "adjusted", targetKcal: t });
    expect(r.inputs).not.toHaveProperty("gainHeldKcal");
  },
);
it("a gainer gaining well over his rate is still brought down", () => {
  const rs = simulate(2400, M.slice(0, 5), { base: G });
  expect(rs.slice(3).map((r) => r.status)).toContain("adjusted");
  expect(rs.some((r) => r.prevTargetKcal !== null && r.targetKcal < r.prevTargetKcal)).toBe(true);
  expect(rs.every((r) => r.inputs.gainHeldKcal === undefined)).toBe(true);
});
it("D8: a gainer who eats less than the target and answers 'Ít hơn' is held, never pushed up", () => {
  const less = Object.fromEntries([DAY0, ...M.slice(0, -1)].map((w) => [w, "less" as const]));
  const rs = simulate(2900, M, { base: H, eat: () => 2700, intake: less });
  expect(rs.slice(1).map((r) => [r.status, r.targetKcal, r.maintenanceKcal])).toEqual(
    Array(10).fill(["intake_off", 3080, 2900]),
  );
  expect(rs[10]!.inputs).toMatchObject({ intake: "less", weightKg: 62.44 });
});
it("re-clamps with the row's own weight, so a moving trend never hides this week's change", () => {
  const rs = simulate(2200, M.slice(0, 4)); // W5 up to 11-30: 2210 → 2100, the anchored cap at prior 2806 (80.35 kg)
  // read on 12-02 with a trend of 80.4 kg: today's prior 2807 would round the anchored cap up to 2110
  expect(
    targetsView({ records: rs, ctx: { ...A, weightKg: 80.4 }, today: "2026-12-02" }),
  ).toMatchObject({
    targetKcal: 2100,
    weekChange: { fromKcal: 2210, toKcal: 2100, undone: false },
    undoable: true,
  });
});
it("W6: holds a week with only 3 weigh-ins, then adjusts", () => {
  const rs = simulate(2500, M.slice(0, 5), {
    skip: ["2026-11-24", "2026-11-26", "2026-11-27", "2026-11-29"],
  });
  expect(rs[4]).toMatchObject({ status: "few_weighins", targetKcal: 2240, inputs: { last7: 3 } });
  expect(rs[5]).toMatchObject({ status: "adjusted", targetKcal: 2170, maintenanceKcal: 2609 });
});
// cutter-steady: the window's first morning missed, 11-16 promised 11-23 and 11-23 then said too
// little data. The hold counts from the first weigh-in that counts, and keeps its date.
it("W7: 13 days of data is not enough, and the hold names the Monday the check-in runs", () => {
  const rs = simulate(2500, M.slice(0, 4), { skip: ["2026-11-09"] });
  expect(rs[2]).toMatchObject({ status: "calibrating", inputs: { readyFrom: "2026-11-30" } });
  expect(rs[3]).toMatchObject({
    status: "calibrating",
    targetKcal: 2360,
    inputs: { readyFrom: "2026-11-30" },
  });
  expect(rs[4]).toMatchObject({
    status: "adjusted",
    inputs: { windowStart: "2026-11-10", spanDays: 20 },
  });
  // Weigh-ins that stop early still fall short on the span itself.
  const stop = simulate(2500, M.slice(0, 3), {
    skip: Array.from({ length: 3 }, (_, i) => addDays("2026-11-20", i)),
  });
  expect(stop[3]).toMatchObject({ status: "too_little_data", inputs: { spanDays: 11 } });
});
// cutter-woman, older-pain: back from Tết days after the window's start, 15/02 promised 22/02.
it("W7b: after an off-target week, a first weigh-in five days late moves the promised Monday", () => {
  const off = "2026-11-16";
  const late = Array.from({ length: 5 }, (_, i) => addDays(off, 10 + i)); // 11-26 … 11-30
  const rs = simulate(2500, M, { intake: { [off]: "more" }, skip: late });
  // Holds made once the first weigh-in was in (12-01): before it, today was still possible.
  const holds = rs
    .slice(1)
    .filter(
      (r) => r.status === "calibrating" && r.inputs.offWeek === off && r.weekStart > late.at(-1)!,
    );
  const ran = rs.slice(1).find((r) => r.weekStart > "2026-11-23" && r.status !== "calibrating")!;
  expect(holds.length).toBeGreaterThan(0);
  for (const h of holds) expect(h.inputs.readyFrom).toBe(ran.weekStart);
  expect(ran).toMatchObject({ weekStart: "2026-12-21", status: "adjusted" });
});
it("W8: a 10-day gap restarts the window", () => {
  const rs = simulate(2500, M.slice(0, 7), {
    skip: Array.from({ length: 9 }, (_, i) => addDays("2026-11-24", i)),
  });
  expect(rs.slice(4).map((r) => r.status)).toEqual([
    "few_weighins",
    "calibrating",
    "calibrating",
    "adjusted",
  ]);
  expect(rs[5]).toMatchObject({ status: "calibrating", inputs: { readyFrom: "2026-12-21" } }); // start 12-03 after the gap, not lcd + 21
  expect(rs[6]).toMatchObject({ status: "calibrating", inputs: { readyFrom: "2026-12-21" } });
  expect(rs[7]).toMatchObject({
    targetKcal: 2170,
    maintenanceKcal: 2609,
    inputs: { windowStart: "2026-12-03" },
  });
});
it("W8b: a confirmed jump restarts the window: two weeks with a learned maintenance, three after a rebase", () => {
  const jump = "2026-11-25";
  const daily = (from: string, n: number, kg: (i: number) => number): WeighIn[] =>
    Array.from({ length: n }, (_, i) => ({ day: addDays(from, i), kg: kg(i), status: "ok" }));
  const weighIns: WeighIn[] = [
    ...daily(DAY0, daysBetween(DAY0, jump), (i) => 80 - 0.02 * i),
    { day: jump, kg: 66, status: "confirmed" },
    ...daily(addDays(jump, 1), 18, (i) => r3(66 - 0.005 * i)),
  ];
  const ctx = { ...A, weightKg: 66 };

  // Learned (a full evaluation ran on 11-23): no rebase, the jump only restarts the window.
  const rs = simulate(2500, M.slice(0, 3));
  expect(learnedMaintenance(rs)).toBe(true);
  const held = evaluateWeek({ monday: "2026-11-30", records: rs, weighIns, ctx });
  expect(held).toMatchObject({
    status: "calibrating",
    targetKcal: 2240,
    inputs: { readyFrom: "2026-12-14" }, // the Monday on or after 11-25 + 14
  });
  // Two weeks on, the window opens at the jump itself: the slope never reads 14 kg as a loss.
  const later = evaluateWeek({
    monday: "2026-12-14",
    records: [...rs, held],
    weighIns: weighIns.filter((x) => x.day < "2026-12-14"),
    ctx,
  });
  expect(later.inputs.windowStart).toBe(jump);
  expect(Math.abs(Number(later.inputs.slopeKgPerWeek))).toBeLessThan(0.1);
  expect(targetWarnings([...rs, held, later], ctx)).not.toContain("fast_loss");

  // Not learned: the confirmed weigh-in rebased the target that day (largeChangeDay = the jump),
  // so the window opens a week after it.
  const start = [startRecord(A, DAY0)];
  const rebased = [...start, bodyChangeRecord(start, ctx, jump)];
  expect(evaluateWeek({ monday: "2026-11-30", records: rebased, weighIns, ctx })).toMatchObject({
    status: "calibrating",
    inputs: { readyFrom: "2026-12-21" }, // the Monday on or after 11-25 + 7 + 14
  });
});
it("W9: a goal change keeps E, jumps past ±150 and recalibrates three weeks", () => {
  const recomp: EnergyContext = { ...A, goal: "recomp", ratePctPerWeek: 0 };
  const rs = simulate(2500, M.slice(0, 9), {
    before: (m, records) => {
      if (m === "2026-12-07") records.push(goalChangeRecord(records, recomp, "2026-12-02"));
    },
    ctx: (m) => (m >= "2026-12-07" ? recomp : A),
  });
  expect(rs[5]).toMatchObject({
    kind: "goal_change",
    effectiveFrom: "2026-12-02",
    targetKcal: 2610,
    maintenanceKcal: 2605,
    prevTargetKcal: 2170,
    largeChangeDay: "2026-12-02",
    status: "calibrating",
    inputs: { readyFrom: "2026-12-28" },
  });
  expect(rs.slice(6).map((r) => [r.status, r.targetKcal, r.maintenanceKcal])).toEqual([
    ["calibrating", 2610, 2605],
    ["calibrating", 2610, 2605],
    ["calibrating", 2610, 2605],
    ["on_track", 2610, 2563],
    ["adjusted", 2540, 2538],
  ]);
});
it("W10: undo restores 2360 and the same change comes back next week", () => {
  const rs = simulate(2500, M.slice(0, 4), {
    before: (m, records) => {
      if (m === "2026-11-30") records[3] = { ...records[3]!, undone: true };
    },
  });
  expect(targetAt(rs, "2026-11-24")).toBe(2360);
  expect(rs[4]).toMatchObject({ status: "adjusted", targetKcal: 2240, maintenanceKcal: 2681 });
});
it("W11: one evaluation after a long absence, no catch-up", () => {
  const rs = simulate(2500, [...M.slice(0, 7), "2027-01-18"]);
  expect(rs.at(-1)).toMatchObject({
    weekStart: "2027-01-18",
    inputs: { windowStart: "2026-12-21" },
  });
  expect(Math.abs(rs.at(-1)!.targetKcal - rs.at(-2)!.targetKcal)).toBeLessThanOrEqual(150);
});
it("W12: pregnancy or breastfeeding freezes the target at maintenance", () => {
  const ctx = { ...A, limits: { ...NONE, noCalorieDeficit: true } };
  const start = startRecord(ctx, DAY0);
  expect(start).toMatchObject({
    status: "paused_screening",
    targetKcal: 2800,
    maintenanceKcal: 2801,
  });
  expect(evaluateWeek({ monday: "2026-11-30", records: [start], weighIns: [], ctx })).toMatchObject(
    { status: "paused_screening", targetKcal: 2800 },
  );
  // a learned maintenance above the prior is kept, so the freeze never cuts below it; leaving it recalibrates
  expect(
    evaluateWeek({
      monday: "2026-11-30",
      records: [{ ...startRecord(A, DAY0), maintenanceKcal: 3000 }],
      weighIns: [],
      ctx,
    }),
  ).toMatchObject({
    status: "paused_screening",
    targetKcal: 3000,
    maintenanceKcal: 3000,
    largeChangeDay: "2026-11-30",
  });
});
it("detects a goal or rate change against the latest snapshot", () => {
  const rs = [startRecord(A, DAY0)];
  expect(needsGoalChange(rs, A)).toBe(false);
  expect(needsGoalChange(rs, { ...A, ratePctPerWeek: 0.7 })).toBe(true);
});
it("restarts from an edited body as a start today, and a goal change that day keeps the new E", () => {
  const day = "2026-11-04";
  const taller = { ...A, heightCm: 185 };
  const rs = [startRecord(A, DAY0)];
  const body = bodyChangeRecord(rs, taller, day);
  expect(body).toEqual({
    ...startRecord(taller, day),
    kind: "goal_change",
    prevTargetKcal: 2360,
  });
  const recomp = { ...taller, goal: "recomp" as const, ratePctPerWeek: 0 };
  // Merged into the body row: E is the body edit's E0, prev T the one before both changes.
  expect(goalChangeRecord([...rs, body], recomp, day)).toEqual({
    ...goalChangeRecord(rs, recomp, day),
    targetKcal: startRecord(recomp, day).targetKcal,
    maintenanceKcal: body.maintenanceKcal,
  });
});
it("names the newest change of rate, which a goal_change row carries, not weekChange", () => {
  const gain = { ...A, goal: "gain" as const, ratePctPerWeek: 0.25 };
  const start = startRecord(gain, DAY0);
  const view = (records: TargetRecord[], ctx: EnergyContext, today: string) =>
    targetsView({ records, ctx, today });
  expect(view([start], gain, DAY0).rateSwitch).toBeNull();
  const faster = { ...gain, ratePctPerWeek: 0.5 };
  const on = addDays(DAY0, 8);
  const row = goalChangeRecord([start], faster, on);
  const v = view([start, row], faster, on);
  expect(v.weekChange).toBeNull();
  expect(v.rateSwitch).toEqual({
    day: on,
    fromRatePct: 0.25,
    fromKcal: start.targetKcal,
    toKcal: row.targetKcal,
  });
  expect(row.targetKcal).toBeGreaterThan(start.targetKcal);
  // A body edit is filed as a goal change too, and a new goal is no change of rate.
  const taller = { ...gain, heightCm: 185 };
  expect(view([start, bodyChangeRecord([start], taller, on)], taller, on).rateSwitch).toBeNull();
  const lose = { ...A, goal: "lose" as const, ratePctPerWeek: 0.5 };
  expect(view([start, goalChangeRecord([start], lose, on)], lose, on).rateSwitch).toBeNull();
  // An undone row is not one.
  expect(view([start, { ...row, undone: true }], gain, on).rateSwitch).toBeNull();
});
it("names the day the current goal began, which a change of rate or body never moves", () => {
  const gain = { ...A, goal: "gain" as const, ratePctPerWeek: 0.25 };
  const start = startRecord({ ...A, goal: "lose" as const, ratePctPerWeek: 0.5 }, DAY0);
  const view = (records: TargetRecord[], ctx: EnergyContext, today: string) =>
    targetsView({ records, ctx, today });
  expect(view([start], A, DAY0).goalSwitch).toBeNull();
  const on = addDays(DAY0, 8);
  const row = goalChangeRecord([start], gain, on);
  expect(view([start, row], gain, on).goalSwitch).toBe(on);
  // Later: a new rate on the same goal and a body edit keep the day.
  const later = addDays(DAY0, 20);
  const faster = { ...gain, ratePctPerWeek: 0.5 };
  const rate = goalChangeRecord([start, row], faster, later);
  expect(view([start, row, rate], faster, later).goalSwitch).toBe(on);
  const taller = { ...gain, heightCm: 185 };
  const body = bodyChangeRecord([start, row], taller, later);
  expect(view([start, row, body], taller, later).goalSwitch).toBe(on);
  // An undone row is not one.
  expect(view([start, { ...row, undone: true }], A, on).goalSwitch).toBeNull();
});
it("counts E as learned only after a live full weekly evaluation", () => {
  const rs = simulate(2500, M.slice(0, 3)); // calibrating, calibrating, adjusted on 11-23
  expect(rs.map((r) => r.status)).toEqual([
    "calibrating",
    "calibrating",
    "calibrating",
    "adjusted",
  ]);
  expect(learnedMaintenance(rs.slice(0, 3))).toBe(false);
  expect(learnedMaintenance(rs)).toBe(true);
  expect(learnedMaintenance(rs.map((r, i) => (i === 3 ? { ...r, undone: true } : r)))).toBe(false);
  // A goal change starts a new epoch, but E is still the learned one.
  expect(
    learnedMaintenance([...rs, goalChangeRecord(rs, { ...A, goal: "recomp" }, "2026-11-25")]),
  ).toBe(true);
});
it("describes no deficit once the weight falls under BMI 20 after the row was written", () => {
  const tall: EnergyContext = { ...A, heightCm: 172, weightKg: 60 }; // BMI 20.28: a real cut
  const start = startRecord(tall, DAY0);
  expect(start.targetKcal).toBeLessThan(start.maintenanceKcal);
  const rate = (v: ReturnType<typeof targetsView>) =>
    v.reasons.find((r) => r.ruleId === "energy.rate")?.params;
  const before = targetsView({ records: [start], ctx: tall, today: DAY0 });
  expect(rate(before)).toMatchObject({ direction: "giảm", eat: "ít hơn" });
  expect(before.macros.proteinGPerKg).toBeGreaterThan(1.6);

  // Mid-week the average crosses BMI 20 (59 kg = 19.94): the target is held at maintenance, and
  // the rate and protein lines say the same, not "giảm 0,5%" and the deficit protein.
  const v = targetsView({ records: [start], ctx: { ...tall, weightKg: 59 }, today: DAY0 });
  expect(v.targetKcal).toBe(Math.round(v.maintenanceKcal / 10) * 10); // maintenance, to 10 kcal
  expect(v.warnings).toEqual(["lean_cut"]);
  expect(rate(v)).toBeUndefined();
  expect(v.macros.proteinGPerKg).toBe(1.6);
  expect(v.reasons.find((r) => r.ruleId === "protein.target")?.params).toMatchObject({
    gPerKg: 1.6,
  });
});
it("builds today's view with reasons in order", () => {
  const v = targetsView({ records: [startRecord(A, DAY0)], ctx: A, today: DAY0 });
  expect(v).toMatchObject({
    targetKcal: 2360,
    maintenanceKcal: 2801,
    status: "calibrating",
    weekChange: null,
    undoable: false,
    hasEstimate: false,
    warnings: [],
    macros: { proteinG: 160, proteinPerMealG: 32, fatG: 71, carbG: 270 },
  });
  expect(v.reasons.map((r) => r.ruleId)).toEqual([
    "energy.maintenance",
    "energy.rate",
    "protein.target",
    "macros.split",
    "checkin.calibrating",
  ]);
  expect(v.reasons[0]!.params).toEqual({
    kcal: 2801,
    prior: 2801,
    rmr: 1750,
    pal: 1.6,
    low: 2710,
    high: 2810,
  });
  expect(v.reasons[1]!.params).toEqual({
    direction: "giảm",
    ratePct: 0.5,
    kgPerWeek: 0.4,
    eat: "ít hơn",
    balance: 440,
  });
  expect(v.reasons[4]!.params).toEqual({ readyFrom: "2026-11-23" });
  expect(v.reasons.find((r) => r.ruleId === "protein.target")!.params).toEqual({
    gPerKg: 2,
    grams: 160,
    perMeal: 32,
  });
  // kidney: 0.4 g/kg × 3–4 meals would be 1.2–1.6 g/kg, above the 0.8 g/kg cap, so the per-meal
  // sentence goes; the grams go as a ceiling, never as an amount the user "needs" (owner ruling).
  const kidney: EnergyContext = { ...A, limits: { ...NONE, noHighProtein: true } };
  expect(
    targetsView({ records: [startRecord(kidney, DAY0)], ctx: kidney, today: DAY0 }).reasons.find(
      (r) => r.ruleId === "protein.target",
    )!.params,
  ).toEqual({ gPerKg: 0.8, ceiling: 64 });
});
it("shows this week's change, its undo and the safety re-clamp on read", () => {
  const rs = simulate(2500, M.slice(0, 3)); // ends with the 11-23 adjustment
  const v = targetsView({ records: rs, ctx: A, today: "2026-11-24" });
  expect(v).toMatchObject({
    targetKcal: 2240,
    weekChange: { fromKcal: 2360, toKcal: 2240, undone: false },
    undoable: true,
    hasEstimate: true,
  });
  expect(v.reasons).toContainEqual({
    ruleId: "checkin.weekly_adjust",
    params: {
      from: 2360,
      to: 2240,
      direction: "giảm",
      observedKg: 0.13,
      points: 14,
      maintenance: 2681,
    },
  });
  const undone = rs.map((r, i) => (i === 3 ? { ...r, undone: true } : r));
  const uv = targetsView({ records: undone, ctx: A, today: "2026-11-24" });
  expect(uv).toMatchObject({
    targetKcal: 2360,
    undoable: false,
    weekChange: { undone: true },
    // RC-1: the view keeps the undone row's status, not last week's "calibrating" with a past readyFrom
    status: "adjusted",
    // the plan's epoch rule: only live rows count, so the forecast waits for the next live estimate
    hasEstimate: false,
  });
  expect(uv.reasons.filter((r) => r.ruleId.startsWith("checkin."))).toEqual([]);
  const moved = [...rs, goalChangeRecord(rs, { ...A, ratePctPerWeek: 0.25 }, "2026-11-25")];
  const mv = targetsView({
    records: moved,
    ctx: { ...A, ratePctPerWeek: 0.25 },
    today: "2026-11-25",
  });
  expect(mv).toMatchObject({ targetKcal: 2460, undoable: false, weekChange: null });
  expect(mv.reasons.map((r) => r.ruleId)).not.toContain("checkin.weekly_adjust");
  const pregnant = targetsView({
    records: [startRecord(A, DAY0)],
    ctx: { ...A, limits: { ...NONE, noCalorieDeficit: true } },
    today: DAY0,
  });
  expect(pregnant.targetKcal).toBe(2800);
  expect(pregnant.status).toBe("paused_screening");
  expect(pregnant.reasons.map((r) => r.ruleId)).toContain("safety.limits");
  expect(pregnant.reasons.map((r) => r.ruleId)).not.toContain("checkin.calibrating");
  // No kcal figure as a target or a limit (NASEM 2023): no caps card, and fat and carbs (shares of
  // the internal kcal) leave the macros card; protein and fiber stay.
  expect(pregnant.reasons.find((r) => r.ruleId === "macros.split")?.params).toEqual({
    fiber: pregnant.macros.fiberG,
    fiberMin: pregnant.macros.fiberMinG,
  });
  // A lean cut warns (BMI under 20), which would bring the caps card and its kcal floor.
  const lean: EnergyContext = {
    ...A,
    sex: "female",
    age: 28,
    heightCm: 155,
    weightKg: 47,
    waistCm: null,
    level: "novice",
    limits: { ...NONE, noCalorieDeficit: true },
  };
  const leanView = targetsView({ records: [startRecord(lean, DAY0)], ctx: lean, today: DAY0 });
  expect(leanView.warnings).toEqual(["lean_cut"]);
  expect(leanView.reasons.map((r) => r.ruleId)).not.toContain("energy.caps");
  // pregnancy screened the day after the 11-23 adjustment: the re-clamp wins and the stored change is no longer offered;
  // no deficit is measured on max(2681, formula 2801), the same level the weekly freeze uses
  expect(
    targetsView({
      records: rs,
      ctx: { ...A, limits: { ...NONE, noCalorieDeficit: true } },
      today: "2026-11-24",
    }),
  ).toMatchObject({
    targetKcal: 2800,
    status: "paused_screening",
    weekChange: null,
    undoable: false,
  });
});
it("explains an intake hold and a band hold", () => {
  const off = simulate(2500, M.slice(0, 3), { intake: { "2026-11-16": "less" } });
  const v = targetsView({ records: off, ctx: A, today: "2026-11-24" });
  expect(v).toMatchObject({
    status: "intake_off",
    targetKcal: 2360,
    weekChange: null,
    undoable: false,
  });
  expect(v.reasons).toContainEqual({ ruleId: "checkin.intake", params: { intake: "ít hơn" } });
  const edge = simulate(2200, M.slice(0, 5)); // W5 up to the 12-07 recheck
  expect(targetsView({ records: edge, ctx: A, today: "2026-12-08" }).reasons).toContainEqual({
    ruleId: "checkin.recheck",
    params: { prior: 2807, low: 2386, high: 3228, edge: "dưới" },
  });
});
it("names only the data rule that is not met yet", () => {
  const weekly: TargetRecord = {
    ...startRecord(A, DAY0),
    kind: "weekly",
    weekStart: "2026-11-23",
    effectiveFrom: "2026-11-23",
    prevTargetKcal: 2360,
    status: "too_little_data",
    inputs: { points: 6, spanDays: 15, weightKg: 80 },
  };
  const v = targetsView({ records: [startRecord(A, DAY0), weekly], ctx: A, today: "2026-11-24" });
  expect(v.reasons.find((r) => r.ruleId === "checkin.calibrating")!.params).toEqual({ points: 6 });
});
it("warns at the floor, on fast loss and on a lean cut", () => {
  const start = startRecord(A, DAY0);
  const weekly = (weekStart: string, targetKcal: number, ratePct: number): TargetRecord => ({
    ...start,
    kind: "weekly",
    weekStart,
    effectiveFrom: weekStart,
    prevTargetKcal: targetKcal,
    status: "adjusted",
    targetKcal,
    inputs: { weightKg: 80, ratePct },
  });
  const weeks = ["2026-11-23", "2026-11-30", "2026-12-07"];
  const floor = [start, ...weeks.map((w) => weekly(w, 1500, -0.5))];
  expect(targetWarnings(floor, A)).toContain("at_floor");
  expect(targetWarnings(floor.slice(0, 3), A)).not.toContain("at_floor");
  const fast = (pct: number) => [start, ...weeks.slice(0, 2).map((w) => weekly(w, 2000, pct))];
  expect(targetWarnings(fast(-1.6), A)).toContain("fast_loss");
  expect(targetWarnings(fast(-1.2), A)).not.toContain("fast_loss");
  const thin: EnergyContext = { ...A, weightKg: 60 }; // BMI 19.6
  expect(targetWarnings(fast(-1.2), thin)).toContain("fast_loss");
  expect(targetWarnings([start], thin)).toEqual(["lean_cut"]);
  expect(targetWarnings([start], { ...thin, goal: "recomp", ratePctPerWeek: 0 })).not.toContain(
    "lean_cut",
  );
  expect(targetWarnings([start], A)).toEqual([]);
});

// Audit CODE-1/CODE-2 (owner "bỏ mức trần"): with true maintenance 300 kcal over the formula (inside the
// +15 % band), no goal may be held below the learned maintenance by a surplus cap on the formula.
const OWNER: EnergyContext = {
  ...A,
  age: 23,
  heightCm: 172,
  weightKg: 55.5,
  waistCm: 80,
  goal: "gain",
  ratePctPerWeek: 0.25,
};
const near = (t: number, e: number) => Math.abs(t - e) <= 5; // round10 of E
it("CODE-1: recomp and a BMI-paused cut sit at the learned maintenance, not 10 % over the formula", () => {
  for (const ctx of [
    { ...OWNER, goal: "recomp" as const, ratePctPerWeek: 0 },
    { ...OWNER, goal: "lose" as const, ratePctPerWeek: 0.5 },
  ]) {
    const last = simulate(maintenancePrior(ctx).kcal + 300, M16, { base: ctx }).at(-1)!;
    expect(near(last.targetKcal, last.maintenanceKcal)).toBe(true);
  }
});
it("CODE-1: a pregnancy freeze is shown at the stored target, never re-clamped below the learned E", () => {
  const woman: EnergyContext = {
    ...OWNER,
    sex: "female",
    age: 30,
    heightCm: 160,
    weightKg: 55,
    waistCm: 74,
    goal: "recomp",
    ratePctPerWeek: 0,
  };
  const frozen = { ...woman, limits: { ...NONE, noCalorieDeficit: true } };
  const m = M16[10]!;
  const rs = simulate(maintenancePrior(woman).kcal + 300, M16.slice(0, 11), {
    base: woman,
    ctx: (d) => (d === m ? frozen : woman),
  });
  const view = targetsView({ records: rs, ctx: frozen, today: m });
  expect(view.targetKcal).toBe(rs.at(-1)!.targetKcal);
  expect(view.targetKcal).toBeGreaterThanOrEqual(view.maintenanceKcal - 5);
});
it("CODE-2: a gainer whose maintenance is 12 % over the formula still gains without answering", () => {
  const rs = simulate(maintenancePrior(OWNER).kcal + 300, M16.slice(0, 14), { base: OWNER });
  const last = rs.at(-1)!;
  expect(last.targetKcal).toBeGreaterThan(last.maintenanceKcal);
  expect(Number(last.inputs.weightKg)).toBeGreaterThan(OWNER.weightKg);
});
// cutter-woman: holds went on storing 1580 while Hôm nay showed 1610 under the lean rule's smaller
// deficit cap, so the next check-in said "kept 1580" and the target fell with no change notice.
describe("a target the safety caps moved on read", () => {
  const leanWoman: EnergyContext = {
    ...A,
    sex: "female",
    age: 29,
    heightCm: 158,
    weightKg: 56.3,
    waistCm: 75,
    goal: "lose",
    ratePctPerWeek: 1,
    level: "novice",
  };
  const week = (weekStart: string, p: Partial<TargetRecord>): TargetRecord => ({
    kind: "weekly",
    weekStart,
    effectiveFrom: weekStart,
    targetKcal: 1580,
    maintenanceKcal: 2111,
    prevTargetKcal: 1580,
    status: "few_weighins",
    largeChangeDay: DAY0,
    goal: "lose",
    ratePctPerWeek: 1,
    inputs: { weightKg: 57 },
    ...p,
    undone: false,
  });
  const records = [
    week("2027-02-01", { status: "adjusted", inputs: { weightKg: 57.6, side: "up" } }),
    week("2027-02-08", { inputs: { weightKg: 57.3, last7: 3 } }),
    week("2027-02-15", { status: "calibrating", inputs: { weightKg: 56.9 } }),
    week("2027-02-22", { status: "too_little_data", inputs: { weightKg: 56.5 } }),
  ];
  const monday = "2027-03-01";
  const weighIns: WeighIn[] = Array.from({ length: 28 }, (_, i) => ({
    day: addDays("2027-02-01", i),
    kg: 57.6 - 0.05 * i,
    status: "ok",
  }));
  const check = (rs: readonly TargetRecord[], ws = weighIns) => {
    const row = evaluateWeek({ monday, records: rs, weighIns: ws, ctx: leanWoman });
    return { row, view: targetsView({ records: [...rs, row], ctx: leanWoman, today: monday }) };
  };

  it("shows 1610 from the stored 1580 before the check-in", () => {
    expect(targetsView({ records, ctx: leanWoman, today: "2027-02-28" }).targetKcal).toBe(1610);
  });
  it("a hold stores the number on screen", () => {
    const { row, view } = check(
      records,
      weighIns.filter((w) => w.day < "2027-02-22" || w.day > "2027-02-25"),
    );
    expect(row).toMatchObject({ status: "few_weighins", targetKcal: 1610, prevTargetKcal: 1610 });
    expect(view).toMatchObject({ targetKcal: 1610, weekChange: null });
  });
  it("a check-in inside the dead band keeps the number on screen, not the stored one", () => {
    const { row, view } = check(records);
    expect(row).toMatchObject({ status: "on_track", targetKcal: 1610, prevTargetKcal: 1610 });
    expect(view).toMatchObject({ targetKcal: 1610, weekChange: null });
    expect(view.reasons.find((r) => r.ruleId === "checkin.weekly_adjust")?.params).toMatchObject({
      kept: 1610,
    });
  });
  it("a real change is announced from the number on screen", () => {
    const rs = [
      ...records.slice(0, -1),
      { ...records[3]!, inputs: { weightKg: 56.5, side: "up" } },
    ];
    const { row, view } = check(rs);
    expect(row).toMatchObject({ status: "adjusted", targetKcal: 1620, prevTargetKcal: 1610 });
    expect(view.weekChange).toEqual({ fromKcal: 1610, toKcal: 1620, undone: false });
  });
});

it("a small Hồ sơ edit (confirmed, not a jump) restarts no check-in window once maintenance is learned", () => {
  const rs = simulate(2500, M.slice(0, 3)); // learned on 11-23
  expect(learnedMaintenance(rs)).toBe(true);
  // Daily weigh-ins, and each Wednesday the user retypes the weight in Hồ sơ ±0.3 kg (restart).
  const edits: Record<string, number> = {
    "2026-11-25": -0.3,
    "2026-12-02": 0.3,
    "2026-12-09": -0.1,
  };
  const weighIns: WeighIn[] = Array.from({ length: daysBetween(DAY0, "2026-12-21") }, (_, i) => {
    const day = addDays(DAY0, i);
    const kg = r3(80 - 0.02 * i);
    const edit = edits[day];
    return edit === undefined
      ? { day, kg, status: "ok" }
      : { day, kg: kg + edit, status: "confirmed" };
  });
  for (const m of ["2026-11-30", "2026-12-07", "2026-12-14"]) {
    const before = weighIns.filter((w) => w.day < m);
    const ctx = { ...A, weightKg: r2(currentWeight(before, A.weightKg)) };
    const row = evaluateWeek({ monday: m, records: rs, weighIns: before, ctx });
    expect(["adjusted", "on_track"]).toContain(row.status);
    rs.push(row);
  }
});
it("Monday's change starts from the target Hôm nay showed, re-clamped when a cut crossed BMI 20", () => {
  const lean: EnergyContext = { ...A, heightCm: 170, weightKg: 59, waistCm: 75 };
  const weighIns: WeighIn[] = Array.from({ length: 56 }, (_, i) => ({
    day: addDays(DAY0, i),
    kg: r3(59 - 0.08 * i),
    status: "ok",
  }));
  const rs: TargetRecord[] = [startRecord(lean, DAY0)];
  let reclamped = 0;
  for (const m of M.slice(0, 7)) {
    const before = weighIns.filter((w) => w.day < m);
    const ctx = { ...lean, weightKg: r2(currentWeight(before, lean.weightKg)) };
    const sunday = targetsView({ records: rs, ctx, today: addDays(m, -1) }).targetKcal;
    const row = evaluateWeek({ monday: m, records: rs, weighIns: before, ctx });
    expect(row.prevTargetKcal).toBe(sunday);
    if (sunday !== rs.at(-1)!.targetKcal) reclamped++;
    rs.push(row);
    const monday = targetsView({ records: rs, ctx, today: m });
    if (monday.weekChange) expect(monday.weekChange.fromKcal).toBe(sunday);
  }
  expect(reclamped).toBeGreaterThan(0); // the case is really covered
});
it("a rate the safety cap turns into the same rate is no goal change", () => {
  const advanced: EnergyContext = { ...A, goal: "gain", ratePctPerWeek: 0.25, level: "advanced" };
  const rs = [startRecord(advanced, DAY0)];
  expect(needsGoalChange(rs, { ...advanced, ratePctPerWeek: 0.5 })).toBe(false); // both 0.25
  const mid: EnergyContext = { ...advanced, level: "intermediate" };
  expect(needsGoalChange([startRecord(mid, DAY0)], { ...mid, ratePctPerWeek: 0.5 })).toBe(true);
});

it("holds a pregnant user with a gain goal at maintenance: the reason, a goal change and the rate agree", () => {
  const frozen = { ...NONE, noCalorieDeficit: true };
  const ctx: EnergyContext = {
    ...A,
    sex: "female",
    heightCm: 160,
    weightKg: 62,
    goal: "gain",
    limits: frozen,
  };
  const start = startRecord(ctx, DAY0);
  const view = targetsView({ records: [start], ctx, today: DAY0 });
  expect(view.status).toBe("paused_screening");
  expect(view.targetKcal).toBe(Math.round(start.maintenanceKcal / 10) * 10);
  // No numbers in the reason: nothing above maintenance is promised.
  expect(view.reasons.find((r) => r.ruleId === "energy.rate")).toEqual({ ruleId: "energy.rate" });
  expect(ratePctInForce(view.reasons)).toBe(0);
  // A goal change mid-week never hands out the surplus the frozen weekly row would take back.
  const recomp = goalChangeRecord(
    [start],
    { ...ctx, goal: "recomp", ratePctPerWeek: 0 },
    "2026-11-04",
  );
  const back = goalChangeRecord([start, recomp], { ...ctx, ratePctPerWeek: 0.5 }, "2026-11-05");
  expect(back.targetKcal).toBe(start.targetKcal);
});

it("names the capped rate in force, never the one picked", () => {
  const view = targetsView({
    records: [startRecord({ ...A, ratePctPerWeek: 1 }, DAY0)],
    ctx: { ...A, ratePctPerWeek: 1, limits: { ...NONE, deficitCapMild: true } },
    today: DAY0,
  });
  expect(ratePctInForce(view.reasons)).toBe(0.25);
});

it("keeps the weigh-ins so far through a small Hồ sơ correction, and restarts on a real one", () => {
  const day = "2026-11-19";
  const start = startRecord(A, DAY0);
  const fix = bodyEditRecord([start], { ...A, heightCm: 176 }, day);
  expect(fix).toMatchObject({
    kind: "goal_change",
    effectiveFrom: day,
    prevTargetKcal: start.targetKcal,
    status: "calibrating",
    largeChangeDay: DAY0,
    inputs: { readyFrom: start.inputs.readyFrom, weightKg: A.weightKg },
  });
  expect(fix.targetKcal).toBe(startRecord({ ...A, heightCm: 176 }, day).targetKcal);

  // A hold row has no readyFrom of its own to promise: its status and numbers carry over as they are.
  const hold: TargetRecord = {
    ...start,
    kind: "weekly",
    status: "few_weighins",
    inputs: { last7: 2, weightKg: A.weightKg },
  };
  expect(bodyEditRecord([start, hold], { ...A, heightCm: 176 }, day)).toMatchObject({
    status: "few_weighins",
    inputs: { last7: 2 },
  });

  // Moves the target past the large-change line: a new calibration.
  const heavy = { ...A, jobActivity: "heavy" as const };
  expect(bodyEditRecord([start], heavy, day)).toEqual(bodyChangeRecord([start], heavy, day));
  // A new goal the same day recalibrates however small the edit.
  const recomp = { ...A, goal: "recomp" as const, ratePctPerWeek: 0 };
  const goal = goalChangeRecord([start], recomp, day);
  expect(bodyEditRecord([start, goal], { ...recomp, heightCm: 176 }, day).largeChangeDay).toBe(day);
});

// Audit 2026-11-11, finding 2: the owner's body (172 cm, 56.1 kg, BMI 18.96, Forge's "low" band).
describe("under BMI 20 the check-in never lowers the target, whatever the goal", () => {
  const OWNER: EnergyContext = {
    sex: "male",
    age: 23,
    heightCm: 172,
    weightKg: 56.1,
    waistCm: null,
    jobActivity: "sedentary",
    daysPerWeek: 5,
    minutesPerSession: 60,
    goal: "recomp",
    ratePctPerWeek: 0,
    level: "intermediate",
    limits: NONE,
  };
  const bmiOf = (kg: number, cm: number) => kg / (cm / 100) ** 2;
  /** Weighed every morning, the scale rising `kgPerWeek`; the Monday check-in for 8 weeks. */
  const rising = (base: EnergyContext, kgPerWeek: number) => {
    const records: TargetRecord[] = [startRecord(base, DAY0)];
    const lowBmi: boolean[] = [];
    for (const m of M.slice(0, 8)) {
      const weighIns = Array.from(
        { length: daysBetween(DAY0, m) },
        (_, i): WeighIn => ({
          day: addDays(DAY0, i),
          kg: r3(base.weightKg + (kgPerWeek * i) / 7),
          status: "ok",
        }),
      );
      const ctx = { ...base, weightKg: r2(currentWeight(weighIns, base.weightKg)) };
      lowBmi.push(bmiOf(ctx.weightKg, ctx.heightCm) < 20);
      records.push(evaluateWeek({ monday: m, records, weighIns, ctx }));
    }
    return { records, weekly: records.slice(1), lowBmi };
  };

  it.each([
    ["recomp, rising 0.3 kg a week", "recomp", 0, 0.3],
    ["gain 0.25 %/week (the owner's goal), rising 0.5 kg a week", "gain", 0.25, 0.5],
    ["gain 0.5 %/week, rising 0.5 kg a week", "gain", 0.5, 0.5],
    ["lose, rising 0.3 kg a week", "lose", 0.5, 0.3],
  ] as const)("%s", (_, goal, ratePctPerWeek, kgPerWeek) => {
    const { weekly, lowBmi } = rising({ ...OWNER, goal, ratePctPerWeek }, kgPerWeek);
    expect(lowBmi.slice(0, 5)).toEqual([true, true, true, true, true]);
    for (const [i, r] of weekly.entries())
      if (lowBmi[i])
        expect(r.targetKcal, r.weekStart).toBeGreaterThanOrEqual(r.prevTargetKcal as number);
  });

  it("holds on_track with the number it would have gone to, and the card says a limit kept it", () => {
    const { records, weekly } = rising(OWNER, 0.3);
    const start = records[0] as TargetRecord;
    const held = weekly.find((r) => r.inputs.side === "down") as TargetRecord;
    expect(held).toMatchObject({ status: "on_track", targetKcal: start.targetKcal });
    expect(Number(held.inputs.wantedKcal)).toBeLessThan(start.targetKcal);
    const upTo = records.slice(0, records.indexOf(held) + 1);
    const v = targetsView({
      records: upTo,
      ctx: { ...OWNER, weightKg: Number(held.inputs.weightKg) },
      today: addDays(held.weekStart as string, 1),
    });
    expect(v).toMatchObject({ status: "on_track", targetKcal: start.targetKcal, weekChange: null });
    const params = v.reasons.find((x) => x.ruleId === "checkin.weekly_adjust")?.params;
    expect(params).toMatchObject({ wanted: held.inputs.wantedKcal });
    expect(params).not.toHaveProperty("kept");
  });

  it("is the low band's rule: the same recomp at BMI 22 still comes down", () => {
    const { weekly } = rising({ ...OWNER, weightKg: 65 }, 0.3);
    expect(weekly.some((r) => r.targetKcal < (r.prevTargetKcal as number))).toBe(true);
  });
});
