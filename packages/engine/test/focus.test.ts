import { describe, expect, it } from "vitest";
import {
  boneCm,
  buttMaxGirths,
  FOCUS,
  focusCandidates,
  type GirthLog,
  type InBodyScan,
  LAG,
  lagSignals,
  type Muscle,
  readGirths,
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
    const read = readGirths(girths);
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

  it("reads nothing without data", () => {
    const r = owner({ scans: [], girths: {} });
    expect(r).toEqual({ signals: [], points: new Map(), pending: [], lastMeasured: null });
    expect(
      owner({ scans: [stripScan("s", "2026-11-01T07:00:00+07:00", 56, 28, 10)] }).signals,
    ).toEqual([]);
  });
});
