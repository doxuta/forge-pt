import { describe, expect, it } from "vitest";
import {
  addDays,
  boneCm,
  buttMaxGirths,
  chooseFocus,
  FOCUS,
  type FocusState,
  type FocusWeek,
  focusCandidates,
  focusDose,
  focusWeekAt,
  type GirthLog,
  type InBodyScan,
  LAG,
  lagSignals,
  type Muscle,
  type PlannedSession,
  readGirths,
  replayFocus,
  type SetLog,
  siteWindow,
} from "../src/index.ts";
import { APR, at, BASE, DAY, NOV, OWNER_GIRTHS, stripScan } from "./fixtures.ts";

const owner = (over: Partial<Parameters<typeof lagSignals>[0]> = {}) =>
  lagSignals({
    today: "2026-11-04",
    sex: "male",
    heightCm: 172,
    scans: [APR, NOV],
    girths: OWNER_GIRTHS,
    basePlanned: BASE,
    ...over,
  });
const pts = (r: ReturnType<typeof lagSignals>, m: Muscle) => r.points.get(m) ?? 0;
const tape = (r: ReturnType<typeof lagSignals>) => r.signals.filter((s) => s.source === "tape");
/** A full scan of the owner's at another time or with other limb readings. */
const scanAt = (measuredAt: string, over: Partial<InBodyScan> = {}): InBodyScan => ({
  ...NOV,
  id: measuredAt,
  measuredAt,
  ...over,
});

describe("siteWindow (§5.3)", () => {
  it("averages each site's own last 14 days and the window four weeks before", () => {
    const logs = [
      { day: "2026-10-04", cm: 30 },
      { day: "2026-10-25", cm: 30.6 },
      { day: "2026-11-03", cm: 31 },
    ];
    expect(siteWindow(logs, "2026-11-04")).toEqual({ last: "2026-11-03", now: 30.8, before: 30 });
    expect(siteWindow(logs, "2026-12-08")).toEqual({ last: "2026-11-03", now: 30.8, before: 30 });
    expect(siteWindow(logs, "2026-12-09")).toBeNull(); // 36 days old
    expect(siteWindow([], "2026-11-04")).toBeNull();
  });
});

describe("lagSignals (§6.1, §14.2)", () => {
  it("reads the owner now: InBody flags the arms, the chest waits for an ankle", () => {
    const r = owner();
    expect(tape(r)).toEqual([]);
    expect(r.signals).toEqual(
      (["biceps", "triceps"] as const).map((muscle) => ({
        muscle,
        source: "inbody",
        level: "possible",
        confidence: "low",
        value: 11.45,
        asOf: DAY,
      })),
    );
    expect(r.pending).toEqual([{ muscle: "chest", needs: ["ankle"] }]);
    expect([pts(r, "biceps"), pts(r, "triceps"), pts(r, "chest")]).toEqual([1, 1, 0]);
    expect(r.lastMeasured).toBe(DAY);
    expect(focusCandidates(r, BASE).map((c) => c.muscle)).toEqual(["triceps", "biceps"]);
  });

  it("finds the chest clearly behind with ankle, neck and calf measured", () => {
    const r = owner({ girths: { ...OWNER_GIRTHS, ankle: at(21), neck: at(34), calf: at(34) } });
    const chest = tape(r).find((s) => s.site === "chest");
    expect(chest).toMatchObject({ muscle: "chest", level: "clear", confidence: "medium" });
    expect(chest?.value).toBeCloseTo(-6.28, 2);
    expect(pts(r, "chest")).toBe(FOCUS.enterPoints);
    expect(r.pending).toEqual([]);
    expect(focusCandidates(r, BASE)[0]).toMatchObject({ muscle: "chest", points: 2 });
  });

  it("compares the arm and chest pair once only the ankle is added", () => {
    const r = owner({ girths: { ...OWNER_GIRTHS, ankle: at(21) } });
    expect(tape(r)).toHaveLength(1);
    expect(tape(r)[0]).toMatchObject({ muscle: "chest", level: "clear", confidence: "medium" });
    expect(tape(r)[0]?.value).toBeCloseTo(5.07, 2);
    expect(pts(r, "chest")).toBe(2);
  });

  it("keeps each site on its own window: an ankle 15 days later does not drop arm and chest", () => {
    const girths = { ...OWNER_GIRTHS, ankle: at(21, "2026-11-18") };
    const r = owner({ today: "2026-11-19", girths });
    expect(tape(r)[0]?.value).toBeCloseTo(5.07, 2);
    expect(pts(r, "chest")).toBe(2);
    // The same data through readGirths skips arm and chest: using its `now` would be the bug.
    const read = readGirths(girths, "2026-11-19");
    expect(read.find((g) => g.site === "arm")?.state).toBe("skipped");
    expect(read.find((g) => g.site === "chest")?.state).toBe("skipped");
  });

  it("gives a possible chest one point, and InBody never adds to the trunk", () => {
    const girths = { ...OWNER_GIRTHS, ankle: at(21), calf: at(34) };
    const r = owner({ girths, scans: [] });
    const chest = tape(r).find((s) => s.site === "chest");
    expect(chest).toMatchObject({ level: "possible", confidence: "low" });
    expect(chest?.value).toBeCloseTo(-3.89, 2);
    expect(pts(r, "chest")).toBe(1);
    expect(pts(owner({ girths }), "chest")).toBe(1);
  });

  it("reads a gap of -3 or less as possible, and nothing above it", () => {
    const four = (chest: number) =>
      tape(
        owner({
          girths: { ...OWNER_GIRTHS, chest: at(chest), ankle: at(21), neck: at(34), calf: at(34) },
        }),
      );
    expect(four(86.5).map((s) => [s.site, s.level])).toEqual([["chest", "possible"]]);
    expect(four(86.5)[0]?.value).toBeCloseTo(-3.24, 2);
    expect(four(87)).toEqual([]); // -2.91
  });

  it("gives a morning scan a clear level but still one point", () => {
    const r = owner({ scans: [scanAt("2026-11-03T07:30:00+07:00")] });
    expect(r.signals.map((s) => [s.muscle, s.level, s.confidence])).toEqual([
      ["biceps", "clear", "medium"],
      ["triceps", "clear", "medium"],
    ]);
    expect(pts(r, "biceps")).toBe(1);
    expect(pts(r, "biceps")).toBeLessThan(FOCUS.enterPoints);
  });

  it("sends legs that lag the arms to the least planned leg muscle", () => {
    const lean = {
      ...(NOV.lean as NonNullable<InBodyScan["lean"]>),
      leftLeg: { kg: 8, pct: 95 },
      rightLeg: { kg: 8, pct: 95 },
      leftArm: { kg: 3, pct: 110 },
      rightArm: { kg: 3, pct: 110 },
    };
    const scans = [scanAt("2026-11-03T20:19:00+07:00", { lean })];
    expect(owner({ scans }).signals.map((s) => s.muscle)).toEqual(["quads"]);
    expect(
      owner({ scans, basePlanned: { ...BASE, hamstrings: 10 } }).signals.map((s) => s.muscle),
    ).toEqual(["hamstrings"]);
  });

  it("drops InBody from a history-strip scan or a full scan over 120 days old", () => {
    expect(owner({ scans: [APR] }).signals).toEqual([]);
    const old = scanAt("2026-06-27T20:19:00+07:00"); // 130 days before 4 Nov
    expect(owner({ scans: [old] }).signals.filter((s) => s.source === "inbody")).toEqual([]);
    const edge = scanAt("2026-07-07T20:19:00+07:00"); // 120 days
    expect(owner({ scans: [edge] }).signals).toHaveLength(2);
  });

  it("reads the tape for lean men only", () => {
    const girths = { ...OWNER_GIRTHS, ankle: at(21) };
    expect(tape(owner({ girths, sex: "female" }))).toEqual([]);
    const fat = scanAt("2026-11-03T20:19:00+07:00", { pbf: 26 });
    expect(tape(owner({ girths, scans: [fat] }))).toEqual([]);
    // No recent scan: the waist decides (73 / 172 = 0.42 passes, 80 / 172 = 0.47 fails).
    expect(tape(owner({ girths, scans: [] }))).toHaveLength(1);
    expect(tape(owner({ girths: { ...girths, waist: at(80) }, scans: [] }))).toEqual([]);
    expect(tape(owner({ girths: { ...girths, waist: [] }, scans: [] }))).toEqual([]);
  });

  it("never ranks with an estimated ankle", () => {
    // Without an ankle the pair would read chest clear at the ANSUR estimate (d = 4.24 > 3.5).
    const r = owner();
    expect(tape(r)).toEqual([]);
    expect(pts(r, "chest")).toBe(0);
  });

  it("calls a tape lag sure only when both windows and the InBody agree", () => {
    const sites = (cm: { arm: number; chest: number; neck: number; calf: number }, day: string) =>
      Object.fromEntries(Object.entries(cm).map(([s, v]) => [s, [{ day, cm: v }]]));
    const now = sites({ arm: 26, chest: 90, neck: 36, calf: 36 }, DAY);
    const before = sites({ arm: 26, chest: 90, neck: 36, calf: 36 }, "2026-10-04");
    const merged = Object.fromEntries(
      Object.keys(now).map((s) => [s, [...(before[s] ?? []), ...(now[s] ?? [])]]),
    );
    const girths = { ...OWNER_GIRTHS, ankle: at(21), ...merged };
    const arm = (r: ReturnType<typeof lagSignals>) =>
      tape(r)
        .filter((s) => s.site === "arm")
        .map((s) => [s.muscle, s.confidence]);
    expect(arm(owner({ girths }))).toEqual([
      ["biceps", "high"],
      ["triceps", "high"],
    ]);
    expect(arm(owner({ girths: { ...girths, ...now } }))).toEqual([
      ["biceps", "medium"],
      ["triceps", "medium"],
    ]);
    expect(arm(owner({ girths, scans: [] }))).toEqual([
      ["biceps", "medium"],
      ["triceps", "medium"],
    ]);
    // Tape clear (2) plus InBody (1).
    expect(pts(owner({ girths }), "biceps")).toBe(3);
  });

  it("calls the chest behind only above d = 3.5, not at it", () => {
    // This wrist puts the owner's arm 31 and chest 82 (ankle 21) at d = 3.5 exactly.
    const pair = (wrist: number) =>
      tape(owner({ girths: { ...OWNER_GIRTHS, ankle: at(21), wrist: at(wrist) } }));
    expect(pair(16.278078708985877)).toEqual([]);
    expect(pair(16.27)).toMatchObject([{ muscle: "chest", level: "clear" }]);
  });

  it("maps the chest tape to the least planned of chest, lats and upper back", () => {
    const girths = { ...OWNER_GIRTHS, ankle: at(21) };
    const r = owner({ girths, basePlanned: { ...BASE, upper_back: 8 } });
    expect(tape(r)[0]?.muscle).toBe("upper_back");
    expect(LAG.pairP95).toBe(3.5);
    expect(buttMaxGirths({ heightCm: 172, wristCm: 15, ankleCm: null }).chest).toBeNull();
  });

  it("draws the InBody limb line at 10 points, not 8 or 9", () => {
    const limbs = (gap: number) => ({
      ...(NOV.lean as NonNullable<InBodyScan["lean"]>),
      leftArm: { kg: 3, pct: 100 },
      rightArm: { kg: 3, pct: 100 },
      leftLeg: { kg: 8, pct: 100 + gap },
      rightLeg: { kg: 8, pct: 100 + gap },
    });
    const inbody = (gap: number) =>
      owner({ scans: [scanAt("2026-11-03T07:30:00+07:00", { lean: limbs(gap) })] })
        .signals.filter((s) => s.source === "inbody")
        .map((s) => s.muscle);
    expect(inbody(9)).toEqual([]);
    expect(inbody(10)).toEqual(["biceps", "triceps"]);
  });

  it("opens the tape at 15 % body fat and closes it at 16 %", () => {
    const girths = { ...OWNER_GIRTHS, ankle: at(21), neck: at(34), calf: at(34) };
    const fat = (pbf: number) =>
      tape(owner({ girths, scans: [scanAt("2026-11-03T20:19:00+07:00", { pbf })] }));
    expect(fat(15).map((s) => s.site)).toEqual(["chest"]);
    expect(fat(16)).toEqual([]);
  });

  it("leaves out a newest wrist or ankle far off the earlier ones, as the analysis does", () => {
    const base = { ...OWNER_GIRTHS, ankle: at(21) };
    const wrist = [
      { day: "2026-10-01", cm: 15 },
      { day: DAY, cm: 16 },
    ];
    expect(boneCm(wrist)).toEqual({ cm: 15, off: { newest: { day: DAY, cm: 16 }, earlier: 15 } });
    expect(owner({ girths: { ...base, wrist } }).signals).toEqual(owner({ girths: base }).signals);
    const ankle = [
      { day: "2026-10-01", cm: 21 },
      { day: DAY, cm: 22 },
    ];
    expect(owner({ girths: { ...base, ankle } }).signals).toEqual(owner({ girths: base }).signals);
    // Within 0.5 cm the newest counts: the median of all.
    expect(boneCm([wrist[0] as GirthLog, { day: DAY, cm: 15.5 }])).toEqual({
      cm: 15.25,
      off: null,
    });
    expect(boneCm(undefined)).toEqual({ cm: null, off: null });
  });

  it("says which muscles a source could judge, lagging or not", () => {
    // The owner now: the InBody limbs read the arms and the least planned leg; the tape waits.
    expect([...owner().read].sort()).toEqual(["biceps", "quads", "triceps"]);
    // With the ankle, the arm and chest pair is read; the delts and abs never are.
    const pair = owner({ girths: { ...OWNER_GIRTHS, ankle: at(21) }, scans: [] });
    expect([...pair.read].sort()).toEqual(["biceps", "chest", "triceps"]);
    // A woman's tape reads nothing.
    expect(owner({ sex: "female", scans: [] }).read).toEqual(new Set());
  });

  it("reads nothing without data", () => {
    const r = owner({ scans: [], girths: {} });
    expect(r).toEqual({
      signals: [],
      points: new Map(),
      pending: [],
      lastMeasured: null,
      read: new Set(),
    });
    expect(
      owner({ scans: [stripScan("s", "2026-11-01T07:00:00+07:00", 56, 28, 10)] }).signals,
    ).toEqual([]);
  });
});

const MONDAYS = ["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16"];
const replayOwner = (girths = OWNER_GIRTHS, scans: InBodyScan[] = [APR, NOV]) =>
  replayFocus(
    MONDAYS,
    focusWeekAt({
      sex: "male",
      heightCm: 172,
      scans,
      girths,
      basePlanned: BASE,
      excluded: new Set(),
    }),
  );

describe("the shoulder against the chest (§6.1)", () => {
  const withShoulder = (shoulder: number, chest = 82, over = {}) =>
    owner({ girths: { ...OWNER_GIRTHS, chest: at(chest), shoulder: at(shoulder) }, ...over });
  const delts = (r: ReturnType<typeof lagSignals>) =>
    r.signals.filter((s) => s.muscle === "side_delts");

  it("reads both sides of each threshold at the owner's chest of 82", () => {
    expect(delts(withShoulder(92))).toEqual([
      {
        muscle: "side_delts",
        source: "tape",
        level: "clear",
        confidence: "medium",
        site: "shoulder",
        value: 1.122,
        asOf: DAY,
      },
    ]);
    expect(pts(withShoulder(92), "side_delts")).toBe(2);
    expect(delts(withShoulder(93))).toMatchObject([
      { level: "possible", confidence: "low", value: 1.134 },
    ]);
    expect(pts(withShoulder(93), "side_delts")).toBe(1);
    expect(delts(withShoulder(94))).toEqual([]);
    expect(pts(withShoulder(94), "side_delts")).toBe(0);
  });

  it("holds the thresholds exactly", () => {
    expect([LAG.shoulderP5, LAG.shoulderP10]).toEqual([1.124, 1.138]);
    const level = (shoulder: number) => delts(withShoulder(shoulder, 100))[0]?.level;
    expect(level(112.4)).toBe("clear");
    expect(level(112.5)).toBe("possible");
    expect(level(113.8)).toBe("possible");
    expect(level(113.9)).toBeUndefined();
  });

  it("changes nothing for a user with no shoulder reading", () => {
    const fixtures = [
      OWNER_GIRTHS,
      { ...OWNER_GIRTHS, ankle: at(21) },
      { ...OWNER_GIRTHS, ankle: at(21), neck: at(34), calf: at(34) },
      { arm: at(31), waist: at(73), wrist: at(15) },
      {},
    ];
    for (const girths of fixtures)
      for (const over of [{}, { scans: [] }, { sex: "female" as const }]) {
        const r = owner({ girths: { ...girths, shoulder: [] }, ...over });
        expect(r).toEqual(owner({ girths, ...over }));
        expect(r.read.has("side_delts")).toBe(false);
        expect(r.pending.some((p) => p.muscle === "side_delts")).toBe(false);
      }
  });

  it("reads the delts past the gate even when they do not lag, and never asks for the tape", () => {
    expect(withShoulder(94).read.has("side_delts")).toBe(true);
    expect(withShoulder(92).pending).toEqual(owner().pending);
    expect(owner({ girths: { shoulder: at(92), waist: at(73) } }).pending).toEqual([]);
  });

  it("stays silent for women, above the lean gate, and without a comparable pair", () => {
    const fat = scanAt("2026-11-01T08:00:00+07:00", { pbf: 26 });
    for (const r of [
      withShoulder(92, 82, { sex: "female" }),
      withShoulder(92, 82, { scans: [fat] }),
      owner({ girths: { shoulder: at(92), waist: at(73), wrist: at(15) } }), // no chest
      owner({ girths: { ...OWNER_GIRTHS, chest: at(82, "2026-09-01"), shoulder: at(92) } }),
      owner({ girths: { ...OWNER_GIRTHS, shoulder: at(92, "2026-09-01") } }),
    ]) {
      expect(delts(r)).toEqual([]);
      expect(r.read.has("side_delts")).toBe(false);
    }
  });

  it("needs no wrist or ankle: the ratio uses no frame, and each site keeps its own window", () => {
    const girths = { chest: at(82, "2026-10-20"), waist: at(73), shoulder: at(92) };
    expect(delts(owner({ girths }))).toMatchObject([{ level: "clear", asOf: DAY }]);
  });

  it("averages each site's own window before dividing", () => {
    const shoulder = [
      { day: "2026-10-30", cm: 91 },
      { day: DAY, cm: 93 },
    ];
    expect(delts(owner({ girths: { ...OWNER_GIRTHS, shoulder } }))).toMatchObject([
      { level: "clear", value: 1.122 },
    ]);
  });

  it("leaves the other sites' signals as they were", () => {
    const girths = { ...OWNER_GIRTHS, ankle: at(21), neck: at(34), calf: at(34) };
    const with92 = owner({ girths: { ...girths, shoulder: at(92) } });
    const without = owner({ girths });
    expect(with92.signals.filter((s) => s.muscle !== "side_delts")).toEqual(without.signals);
    expect(pts(with92, "chest")).toBe(pts(without, "chest"));
  });

  it("counts a shoulder session as a measurement", () => {
    expect(owner({ girths: { shoulder: at(92, "2026-11-04") }, scans: [] }).lastMeasured).toBe(
      "2026-11-04",
    );
  });
});

describe("replayFocus over the owner's data (§6.2, §14.2)", () => {
  it("picks nothing now: InBody alone gives the arms one point each", () => {
    expect(replayOwner()).toEqual({ muscles: [] });
  });

  it("brings the chest in on the Monday after the tape shows it behind", () => {
    const girths = { ...OWNER_GIRTHS, ankle: at(21), neck: at(34), calf: at(34) };
    // Measured on Tuesday 3 Nov: Monday 2 Nov must not see it.
    expect(replayOwner(girths)).toEqual({ muscles: [{ muscle: "chest", since: "2026-11-09" }] });
    expect(replayOwner({ ...OWNER_GIRTHS, ankle: at(21) })).toEqual({
      muscles: [{ muscle: "chest", since: "2026-11-09" }],
    });
  });

  it("leaves a possible chest out, InBody or not", () => {
    const girths = { ...OWNER_GIRTHS, ankle: at(21), calf: at(34) };
    expect(replayOwner(girths)).toEqual({ muscles: [] });
    expect(replayOwner(girths, [])).toEqual({ muscles: [] });
  });

  it("takes the delts in only at 2 points: a clear ratio enters, a possible one does not", () => {
    expect(replayOwner({ ...OWNER_GIRTHS, shoulder: at(92) })).toEqual({
      muscles: [{ muscle: "side_delts", since: "2026-11-09" }],
    });
    expect(replayOwner({ ...OWNER_GIRTHS, shoulder: at(93) })).toEqual({ muscles: [] });
    expect(replayOwner({ ...OWNER_GIRTHS, shoulder: at(94) })).toEqual({ muscles: [] });
    expect(replayOwner()).toEqual({ muscles: [] });
  });

  it("lets a shoulder session serve the delts' block, or a focus could never leave", () => {
    const week = focusWeekAt({
      sex: "male",
      heightCm: 172,
      scans: [],
      girths: { shoulder: at(92, "2026-12-01") },
      basePlanned: BASE,
      excluded: new Set(),
    });
    expect(week("2026-12-07").measuredSince("2026-11-09")).toBe(true);
    expect(week("2026-11-30").measuredSince("2026-11-09")).toBe(false);
  });

  it("knows a measurement since a day only from data before the Monday", () => {
    const week = focusWeekAt({
      sex: "male",
      heightCm: 172,
      scans: [APR, NOV],
      girths: OWNER_GIRTHS,
      basePlanned: BASE,
      excluded: new Set(),
    });
    expect(week("2026-11-03").measuredSince("2026-10-26")).toBe(false);
    expect(week("2026-11-04").measuredSince("2026-10-26")).toBe(true);
    expect(week("2026-11-04").measuredSince("2026-11-04")).toBe(false);
  });
});

/** Mondays from 9 Nov, one a week. */
const M = (i: number) => addDays("2026-11-09", 7 * i);
const week = (
  i: number,
  points: Partial<Record<Muscle, number>>,
  over: Partial<FocusWeek> = {},
): FocusWeek => ({
  monday: M(i),
  points: new Map(Object.entries(points) as Array<[Muscle, number]>),
  basePlanned: BASE,
  measuredSince: () => true,
  excluded: new Set(),
  ...over,
});
/** The focus list after each week of a run, from no focus. */
const run = (weeks: FocusWeek[]): Muscle[][] => {
  let state: FocusState = { muscles: [] };
  return weeks.map((w) => {
    state = chooseFocus(state, w);
    return state.muscles.map((f) => f.muscle);
  });
};

describe("chooseFocus (§6.2, §14.2)", () => {
  it("lets a muscle go at 0 points once 4 weeks have passed since it came in, not sooner", () => {
    const pts = [2, 1, 1, 0, 0];
    expect(run(pts.map((chest, i) => week(i, { chest })))).toEqual([
      ["chest"],
      ["chest"],
      ["chest"],
      ["chest"], // 0 points, 21 days in
      [], // 28 days in, measured since
    ]);
    expect(daysIn(M(0), M(4))).toBe(FOCUS.minBlockWeeks * 7);
  });

  it("keeps it without a new measurement since it came in", () => {
    const pts = [2, 1, 1, 0, 0, 0];
    expect(
      run(pts.map((chest, i) => week(i, { chest }, { measuredSince: () => false }))).at(-1),
    ).toEqual(["chest"]);
  });

  it("keeps it at 0 points in its second week, and at 1 point for good", () => {
    expect(run([week(0, { chest: 2 }), week(1, {})]).at(-1)).toEqual(["chest"]);
    expect(run([0, 1, 2, 3, 4, 5].map((i) => week(i, { chest: i === 0 ? 2 : 1 }))).at(-1)).toEqual([
      "chest",
    ]);
  });

  it("enters at most three, in placement order, and only at 2 points", () => {
    const r = run([week(0, { calves: 2, chest: 3, triceps: 2, biceps: 2, abs: 1 })]);
    // chest has more points; calves (6) and triceps (9.5) are planned less than biceps (11).
    expect(r[0]).toEqual(["chest", "calves", "triceps"]);
  });

  it("swaps the weakest for a stronger one only after its 4-week block", () => {
    const full = { chest: 2, triceps: 2, biceps: 2 };
    const later = { chest: 2, triceps: 2, biceps: 1, calves: 2, abs: 2 };
    const r = run([
      week(0, full),
      week(1, later),
      week(2, later),
      week(3, later),
      week(4, later),
      week(5, later),
    ]);
    expect(r[3]).toEqual(["triceps", "chest", "biceps"]); // 21 days: biceps stays
    expect(r[4]).toEqual(["triceps", "chest", "calves"]); // one swap a week
    expect(r[5]).toEqual(["triceps", "chest", "calves"]); // the rest are at 2: not weaker
    // No swap at equal points, nor without a measurement since the weakest came in.
    expect(run([week(0, full), week(4, { ...full, calves: 2 })]).at(-1)).toEqual([
      "triceps",
      "chest",
      "biceps",
    ]);
    expect(run([week(0, full), week(4, later, { measuredSince: () => false })]).at(-1)).toEqual([
      "triceps",
      "chest",
      "biceps",
    ]);
  });

  it("drops a muscle with no exercise for the equipment at once, and never adds it", () => {
    const r = run([
      week(0, { chest: 2, calves: 2 }),
      week(1, { chest: 2, calves: 2 }, { excluded: new Set<Muscle>(["calves"]) }),
    ]);
    expect(r).toEqual([["calves", "chest"], ["chest"]]);
  });
});

const daysIn = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

describe("focusDose (§6.4, §14.2)", () => {
  const monday = "2026-11-16";
  const plan = (itemKey: string): PlannedSession => ({
    templateKey: "ulppl5",
    slotKey: "pull",
    nameVi: "Kéo",
    exercises: [
      {
        itemKey,
        exerciseId: "overhead-cable-triceps-extension",
        role: "accessory",
        sets: [],
        restSec: 90,
        substitutes: [],
        reasons: [],
      },
    ],
    estimatedMinutes: 53,
    deload: false,
    reasons: [],
  });
  const log = (completedAt: string, isWarmup = false): SetLog => ({
    id: completedAt,
    sessionId: "s",
    exerciseId: "overhead-cable-triceps-extension",
    setIndex: 0,
    loadKg: 20,
    reps: 12,
    rir: 1,
    pain: null,
    isWarmup,
    completedAt,
  });
  const dose = (over: Partial<Parameters<typeof focusDose>[0]> = {}) =>
    focusDose({
      muscle: "triceps",
      monday,
      recent: [{ plan: plan("pull:focus:triceps"), logs: [log("2026-11-11T10:00:00+07:00")] }],
      sickWithin7: false,
      hardTwoOfThree: false,
      sleepMean7: 420,
      ...over,
    });

  it("gives 4 once the focus exercise was trained in the last 14 days, 2 before", () => {
    expect(dose()).toBe(FOCUS.bonus);
    expect(dose({ recent: [] })).toBe(FOCUS.rampBonus);
    expect(dose({ muscle: "biceps" })).toBe(2);
    const trained = (itemKey: string, at: string, warmup = false) => ({
      recent: [{ plan: plan(itemKey), logs: [log(at, warmup)] }],
    });
    expect(dose(trained("pull:3", "2026-11-11T10:00:00+07:00"))).toBe(2);
    expect(dose(trained("pull:focus:triceps", "2026-11-11T10:00:00+07:00", true))).toBe(2);
    // 15 days before Monday: back from a break, the ramp starts again.
    expect(dose(trained("pull:focus:triceps", "2026-11-01T10:00:00+07:00"))).toBe(2);
    expect(dose(trained("pull:focus:triceps", "2026-11-02T10:00:00+07:00"))).toBe(4);
  });

  it("counts a focus exercise swapped in the SwapSheet as trained", () => {
    const swapped = {
      ...log("2026-11-11T10:00:00+07:00"),
      exerciseId: "dumbbell-overhead-triceps-extension",
      swappedFrom: "overhead-cable-triceps-extension",
    };
    expect(dose({ recent: [{ plan: plan("pull:focus:triceps"), logs: [swapped] }] })).toBe(4);
    const other = { ...swapped, swappedFrom: "cable-triceps-pushdown" };
    expect(dose({ recent: [{ plan: plan("pull:focus:triceps"), logs: [other] }] })).toBe(2);
  });

  it("gives 2 after a sick day, two hard sessions of three, or short sleep", () => {
    expect(dose({ sickWithin7: true })).toBe(2);
    expect(dose({ hardTwoOfThree: true })).toBe(2);
    expect(dose({ sleepMean7: 340 })).toBe(2);
    expect(dose({ sleepMean7: 360 })).toBe(4);
    expect(dose({ sleepMean7: null })).toBe(4);
  });
});
