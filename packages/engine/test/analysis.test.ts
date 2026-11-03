import { describe, expect, it } from "vitest";
import {
  ANALYSIS,
  analyzeBody,
  type BodyAnalysis,
  type BodyAnalysisInput,
  buttMaxLeanKg,
  chestClearAnkle,
  compareScans,
  foodGate,
  type GirthLog,
  type InBodyScan,
  JARGON_PATTERN,
  rescanFrom,
  scanLongWindow,
  sheetChecks,
  sleepGate,
  weighGate,
} from "../src/index.ts";
import { APR, BASE, NOV, OWNER_GIRTHS } from "./fixtures.ts";

const TODAY = "2026-11-04";
const input = (over: Partial<BodyAnalysisInput> = {}): BodyAnalysisInput => ({
  today: TODAY,
  profile: {
    sex: "male",
    age: 23,
    heightCm: 172,
    goal: "gain",
    level: "intermediate",
    ratePctPerWeek: 0.25,
    daysPerWeek: 5,
    minutesPerSession: 60,
  },
  scans: [APR, NOV],
  girths: OWNER_GIRTHS,
  weighIns: [],
  foodDays: [],
  sleep: [],
  steps: { avg: null, prevAvg: null },
  targets: {
    targetKcal: 2500,
    status: "calibrating",
    weekChange: null,
    macros: {
      proteinG: 90,
      proteinGPerKg: 1.6,
      proteinPerMealG: 22,
      fatG: 75,
      carbG: 380,
      fiberG: 35,
      fiberMinG: 21,
    },
  },
  training: { programStart: "2026-10-28", weeks: [], rir: [], basePlanned: BASE, lifts: [] },
  ...over,
});
const OWNER = analyzeBody(input());
const find = (a: BodyAnalysis, id: string) => a.findings.find((f) => f.id === id);
const scanAt = (measuredAt: string, over: Partial<InBodyScan> = {}): InBodyScan => ({
  ...NOV,
  id: measuredAt,
  measuredAt,
  ...over,
});
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean);

describe("muscle and fat (§5.4, §14.2)", () => {
  it("places the owner's FFMI, FMI and SMI against their tables", () => {
    expect(OWNER.mass).toEqual({
      ffmi: 17.07,
      ffmiNorm: 17.57,
      fmi: 1.89,
      bmi: 18.96,
      ffmiPctile: 20.5,
      fmiPctile: "<5",
      toP50Kg: 4.5,
      toP75Kg: 8.7,
      smi: 7.4,
      smiPctileVn: 54.2,
      pbf: 9.9,
      pbfExpected: 13.5,
    });
    expect((OWNER.mass?.toP50Kg ?? 0) + 50.5).toBeCloseTo(55, 1);
    expect((OWNER.mass?.toP75Kg ?? 0) + 50.5).toBeCloseTo(59.2, 1);
    const ffmi = find(OWNER, "mass.ffmi");
    expect(ffmi).toMatchObject({ tone: "watch", title: { vi: "Lượng cơ dưới trung bình" } });
    expect(ffmi?.brief?.vi).toBe("lượng cơ dưới trung bình");
    expect(ffmi?.reason).toEqual({
      ruleId: "body.muscle_mass",
      params: { ffmi: 17.1, pct: 21, smi: 7.4 },
    });
  });

  it("never alarms on an SMI above the floor, and calls 9.9 % fat low but fine", () => {
    expect(find(OWNER, "mass.smi")).toMatchObject({
      tone: "good",
      title: { vi: "Cơ tay chân ở mức trung bình" },
    });
    expect(find(OWNER, "mass.fat")).toMatchObject({ tone: "good", title: { vi: "Mỡ thấp" } });
    expect(find(OWNER, "mass.fat")?.body.vi).toContain("thấp hơn mức thường gặp (khoảng 13,5%)");
    expect(find(OWNER, "mass.visceral")).toBeUndefined();
    const under = analyzeBody(
      input({ scans: [scanAt("2026-11-03T07:00:00+07:00", { smi: 6.8 })] }),
    );
    expect(find(under, "mass.smi")).toMatchObject({ tone: "act" });
  });

  it("checks the sheet's own sums (a)–(e) and finds nothing to ask", () => {
    expect(sheetChecks(NOV, 172)).toEqual({ a: 0, b: 0, c: 0.08, d: 0.02, e: 1.2 });
    const limbs =
      Object.values(NOV.lean ?? {}).reduce((s, x) => s + x.kg, 0) - (NOV.lean?.trunk.kg ?? 0);
    expect(limbs).toBeCloseTo(21.87, 2);
    expect(find(OWNER, "mass.sheet")).toBeUndefined();
    const typo = analyzeBody(
      input({ scans: [scanAt("2026-11-03T07:00:00+07:00", { fatFreeKg: 51.5 })] }),
    );
    expect(find(typo, "mass.sheet")).toMatchObject({ tone: "watch" });
    expect(find(typo, "mass.sheet")?.body.vi).toContain("nước, đạm, khoáng và khối nạc");
  });
});

describe("frame and ceiling (§5.2, §5.3)", () => {
  it("reads the owner's small frame from both tables", () => {
    expect(OWNER.frame).toEqual({ wristCm: 15, ratio: 11.47, size: "small", ankleCm: null });
    expect(find(OWNER, "frame.size")).toMatchObject({
      confidence: "medium",
      title: { vi: "Khung xương nhỏ", en: "Small frame" },
      reason: { ruleId: "body.frame", params: { ratio: 11.47 } },
    });
  });

  it("reads each site against its ceiling, as a range while the ankle is estimated", () => {
    const by = Object.fromEntries(OWNER.potential.map((p) => [p.site, p]));
    expect(by.arm).toEqual({
      site: "arm",
      nowCm: 31,
      maxCm: 39.3,
      pct: 78.9,
      estimated: false,
      fatInflated: false,
    });
    expect(by.chest).toEqual({
      site: "chest",
      nowCm: 82,
      maxCm: [106.9, 112.8],
      pct: [72.7, 76.7],
      estimated: true,
      fatInflated: false,
    });
    expect(by.neck).toMatchObject({ nowCm: null, maxCm: 38.4, pct: null });
    expect(by.calf).toMatchObject({ nowCm: null, estimated: true });
    expect(find(OWNER, "potential.arm")?.body.vi).toContain("Đích dài hạn 90% là khoảng 35,4 cm");
    expect(find(OWNER, "potential.chest")?.body.vi).toContain("khoảng 73–77%");
  });

  it("puts the owner's lean mass at 68–73 % of the estimated ceiling", () => {
    const at = (ankleCm: number) =>
      buttMaxLeanKg({ heightCm: 172, wristCm: 15, ankleCm, pbf: 9.9 });
    expect([at(17.9614), at(22.2414)].map((x) => Math.round(x * 10) / 10)).toEqual([69.6, 74.2]);
    const lbm = find(OWNER, "potential.lbm");
    expect(lbm?.title.vi).toBe("Khối nạc còn xa mức tối đa");
    expect(lbm?.body.vi).toContain("khoảng 68–73%");
    expect(find(OWNER, "potential.check")).toBeUndefined();
  });

  it("marks the percentages fat-inflated above 15 % and asks for a wrist far off its median", () => {
    const fat = analyzeBody(input({ scans: [scanAt("2026-11-03T07:00:00+07:00", { pbf: 26 })] }));
    expect(fat.potential.every((p) => p.fatInflated)).toBe(true);
    expect(fat.signals.filter((s) => s.source === "tape")).toEqual([]);
    const wrist: GirthLog[] = [
      { day: "2026-10-01", cm: 15 },
      { day: "2026-10-15", cm: 15 },
      { day: DAY3, cm: 16 },
    ];
    const off = analyzeBody(input({ girths: { ...OWNER_GIRTHS, wrist } }));
    expect(find(off, "frame.remeasure")).toMatchObject({
      tone: "watch",
      action: { kind: "measure", sites: ["wrist"] },
    });
    expect(off.frame?.wristCm).toBe(15);
  });
});
const DAY3 = "2026-11-03";

describe("balance (§5.5, §14.2)", () => {
  it("flags the owner's arms on an evening scan as possible, with balanced sides", () => {
    expect(OWNER.balance).toEqual({
      arms: 99.95,
      legs: 111.4,
      gap: 11.45,
      armSides: 2.95,
      legSides: 1.32,
    });
    expect(find(OWNER, "balance.limbs")).toMatchObject({
      tone: "watch",
      confidence: "low",
      title: { vi: "Có thể tay đang kém chân" },
    });
    expect(find(OWNER, "balance.limbs")?.brief).toBeUndefined();
    expect(find(OWNER, "balance.sides")).toMatchObject({ tone: "good" });
    expect(OWNER.signals.map((s) => [s.muscle, s.source])).toEqual([
      ["biceps", "inbody"],
      ["triceps", "inbody"],
    ]);
  });

  it("says the chest may lag most, and from which ankle it would", () => {
    expect(chestClearAnkle({ heightCm: 172, wristCm: 15, armCm: 31, chestCm: 82 })).toBe(19.4);
    const pending = find(OWNER, "balance.tape.chest_pending");
    expect(pending).toMatchObject({
      confidence: "low",
      action: { kind: "measure", sites: ["ankle"] },
    });
    expect(pending?.body.vi).toContain("từ khoảng 19,4 cm trở lên");
  });

  it("names a clear chest once the ankle is measured", () => {
    const a = analyzeBody(input({ girths: { ...OWNER_GIRTHS, ankle: [{ day: DAY3, cm: 21 }] } }));
    expect(find(a, "balance.tape.chest")).toMatchObject({
      confidence: "medium",
      title: { vi: "Ngực đang kém hơn bắp tay" },
    });
    expect(find(a, "balance.tape.chest_pending")).toBeUndefined();
  });
});

describe("the change between scans (§5.6, §14.2)", () => {
  it("reads April to November as a suspected change near energy balance", () => {
    const c = OWNER.change;
    expect(c).toMatchObject({ days: 195, standardised: false, verdict: "suspected" });
    expect(c?.metrics).toEqual([
      { key: "smm", delta: -1.4, level: "possible" },
      { key: "ffm", delta: -2.4, level: "beyond" },
      { key: "fm", delta: 1.5, level: "possible" },
      { key: "pbf", delta: 2.7, level: "possible" },
      { key: "weight", delta: -0.9, level: "none" },
    ]);
    expect(c?.energyKcalPerDay).toBe(50.1);
    const f = find(OWNER, "change.scans");
    expect(f?.title.vi).toBe("Có thể đã giảm một ít cơ, chưa chắc");
    expect(f?.brief).toBeUndefined();
    expect(f?.body.vi).toContain("Khoảng giữa hai lần đo dài");
    expect(f?.body.vi).toContain("gần cân bằng (khoảng 50 kcal/ngày)");
    expect(f?.body.vi).toContain("Hai lần đo lúc 16:14 và 20:19.");
    expect(f?.body.vi).toContain("Mỡ vẫn thấp nên phần mỡ tăng không đáng lo.");
  });

  it("calls two scans seven days apart too soon", () => {
    const near = [scanAt("2026-10-27T07:00:00+07:00"), scanAt("2026-11-03T07:00:00+07:00")];
    expect(compareScans({ scans: near, girths: {}, lifts: [] })?.verdict).toBe("too_soon");
    expect(compareScans({ scans: [NOV], girths: {}, lifts: [] })).toBeNull();
  });

  it("confirms only a standardised change backed by the tape", () => {
    const from = scanAt("2026-08-01T07:00:00+07:00", { fatFreeKg: 47.5, smmKg: 26.5 });
    const to = scanAt("2026-11-01T07:30:00+07:00");
    const arm = [
      { day: "2026-08-01", cm: 29.5 },
      { day: "2026-11-01", cm: 31 },
    ];
    const chest = [
      { day: "2026-08-01", cm: 78 },
      { day: "2026-11-01", cm: 82 },
    ];
    const read = (girths: BodyAnalysisInput["girths"]) =>
      compareScans({ scans: [from, to], girths, lifts: [] });
    expect(read({ arm, chest })).toMatchObject({ standardised: true, verdict: "confirmed" });
    expect(read({ arm })?.verdict).toBe("suspected");
    const evening = scanAt("2026-11-01T19:30:00+07:00");
    expect(
      compareScans({ scans: [from, evening], girths: { arm, chest }, lifts: [] }),
    ).toMatchObject({
      standardised: false,
      verdict: "suspected",
    });
    const lifts = [
      {
        exerciseId: "barbell-bench-press",
        nameVi: "",
        points: [
          { day: "2026-08-02", e1rm: 50 },
          { day: "2026-10-30", e1rm: 55 },
        ],
        next: null,
        reason: { ruleId: "progress.e1rm_trend" as const },
      },
    ];
    expect(compareScans({ scans: [from, to], girths: {}, lifts })?.verdict).toBe("confirmed");
  });

  it("schedules the next comparison 84 days after the latest morning scan, else the latest", () => {
    expect(rescanFrom([APR, NOV])).toBe("2027-01-26");
    expect(rescanFrom([scanAt("2026-10-01T07:00:00+07:00"), NOV])).toBe("2026-12-24");
    expect(rescanFrom([])).toBeNull();
  });
});

describe("targets and what to measure next (§5.8, §5.9)", () => {
  it("shows the owner's targets and the 0.5 %/week button", () => {
    expect(OWNER.targets).toEqual({
      kcal: 2500,
      proteinMinG: 90,
      proteinAimG: 112,
      ratePctPerWeek: 0.25,
      kgPerWeek: 0.14,
      kgPerMonth: 0.61,
      sleepMinutes: 420,
      bedHours: 8,
      sets: [10, 16],
      smmPerKgGain: 0.37,
      rateAction: { kind: "setRate", ratePctPerWeek: 0.5 },
    });
    expect(scanLongWindow([APR, NOV], 0.25)).toEqual({
      days: 195,
      weightKg: -0.9,
      expectedKg: 3.9,
      poor: true,
    });
    const advanced = analyzeBody(input({ profile: { ...input().profile, level: "advanced" } }));
    expect(advanced.targets.rateAction).toBeNull();
  });

  it("lists what to measure in the order of what it unlocks", () => {
    expect(OWNER.missing.map((m) => m.id)).toEqual([
      "missing.ankle",
      "missing.sites",
      "missing.thigh",
      "missing.scan_morning",
      "missing.weigh",
      "missing.food",
      "missing.sleep",
      "missing.rescan",
    ]);
    expect(OWNER.missing[1]?.action).toEqual({ kind: "measure", sites: ["neck", "calf"] });
    expect(OWNER.missing[1]?.text.vi).toMatch(/^Đo cổ và bắp chân:/);
    expect(OWNER.missing.at(-1)?.action).toEqual({ kind: "rescan", from: "2027-01-26" });
    expect(OWNER.missing.at(-1)?.text.vi).toContain("26/01/2027");
  });

  it("counts the weighing, food and sleep gates", () => {
    const days = (n: number, from = TODAY) =>
      Array.from({ length: n }, (_, i) =>
        new Date(Date.parse(from) - i * 86_400_000).toISOString().slice(0, 10),
      );
    const weigh = (ds: string[]) => ds.map((day) => ({ day, kg: 56, status: "ok" as const }));
    expect(weighGate(weigh(days(28)), TODAY)).toBe(true);
    expect(weighGate(weigh(days(21)), TODAY)).toBe(false);
    const sparse = days(28).filter((_, i) => i % 7 < 4); // 4 in each block of 7, 16 in all
    expect(weighGate(weigh(sparse), TODAY)).toBe(true);
    expect(weighGate(weigh(sparse.slice(1)), TODAY)).toBe(false);
    const food = (ds: string[], kcal = 2400) =>
      ds.map((day) => ({
        day,
        kcal,
        proteinG: 100,
        approx: false,
        targetKcal: 2500,
        targetProteinG: 90,
      }));
    expect(foodGate(food(days(14)), TODAY)).toBe(true);
    expect(foodGate(food(days(14).filter((_, i) => i < 7 || i > 10)), TODAY)).toBe(false);
    expect(foodGate([...food(days(10)), ...food(days(4, "2026-10-25"), 500)], TODAY)).toBe(false);
    const sleep = (ds: string[]) =>
      ds.map((day) => ({ day, bedTime: "23:00", wakeTime: "07:00", minutes: 480 }));
    expect(sleepGate(sleep(days(8).concat(days(4, "2026-10-28"))), TODAY)).toBe(true);
    expect(sleepGate(sleep(days(8)), TODAY)).toBe(false);
  });
});

describe("findings and words (§10, §14.2)", () => {
  it("leads with the owner's muscle mass and keeps every title and first sentence free of digits", () => {
    expect(OWNER.headline).toEqual({
      vi: "Lượng cơ dưới trung bình.",
      en: "Muscle is below average.",
    });
    const tones = OWNER.findings.map((f) => f.tone);
    expect(tones).toEqual(
      [...tones].sort((a, b) => "awg".indexOf(a[0] as string) - "awg".indexOf(b[0] as string)),
    );
    const g = (over: BodyAnalysisInput["girths"]) => ({ ...OWNER_GIRTHS, ...over });
    const cm = (v: number) => [{ day: DAY3, cm: v }];
    const morning = (over: Partial<InBodyScan> = {}) => [scanAt("2026-11-03T07:00:00+07:00", over)];
    const limbs = (arms: number, legs: number, left = 3, right = 3) => ({
      ...(NOV.lean as NonNullable<InBodyScan["lean"]>),
      leftArm: { kg: left, pct: arms },
      rightArm: { kg: right, pct: arms },
      leftLeg: { kg: 8, pct: legs },
      rightLeg: { kg: 8, pct: legs },
    });
    const all = [
      OWNER,
      analyzeBody(input({ girths: g({ ankle: cm(21) }) })),
      analyzeBody(input({ girths: g({ ankle: cm(21), neck: cm(34), calf: cm(34) }) })),
      analyzeBody(
        input({ girths: g({ ankle: cm(21), neck: cm(34), calf: cm(34), chest: cm(86.5) }) }),
      ),
      analyzeBody(input({ girths: g({ ankle: cm(21), arm: cm(25), chest: cm(100) }) })),
      analyzeBody(input({ profile: { ...input().profile, sex: "female", heightCm: 160 } })),
      analyzeBody(input({ scans: morning({ pbf: 26, visceralLevel: 12 }) })),
      analyzeBody(input({ scans: morning({ fatFreeKg: 51.5 }) })),
      analyzeBody(input({ scans: morning({ smi: 6.8 }) })),
      analyzeBody(input({ scans: morning({ fatFreeKg: 68 }) })),
      analyzeBody(input({ scans: morning({ fatFreeKg: 75 }) })),
      analyzeBody(input({ scans: morning({ fatFreeKg: 84 }) })),
      analyzeBody(input({ scans: morning({ lean: limbs(110, 95) }) })),
      analyzeBody(input({ scans: morning({ lean: limbs(100, 100, 3, 3.25) }) })),
      analyzeBody(input({ scans: morning({ lean: limbs(100, 100, 3, 3.5) }) })),
      analyzeBody(input({ scans: [scanAt("2026-10-27T07:00:00+07:00"), ...morning()] })),
      analyzeBody(input({ scans: [scanAt("2026-08-01T07:00:00+07:00"), ...morning()] })),
      analyzeBody(input({ girths: g({ wrist: cm(17) }) })),
      analyzeBody(input({ girths: g({ wrist: cm(19.5) }) })),
      analyzeBody(input({ girths: g({ wrist: cm(15.5) }) })),
      analyzeBody(input({ profile: { ...input().profile, heightCm: 165 } })),
      analyzeBody(input({ scans: [], girths: { wrist: cm(15), arm: cm(31) } })),
      analyzeBody(input({ scans: [], girths: {} })),
    ];
    const ids = new Set(all.flatMap((a) => a.findings.map((f) => f.id)));
    for (const id of [
      "frame.unclear",
      "mass.ffmi_check",
      "mass.visceral",
      "mass.sheet",
      "balance.tape.arm",
    ])
      expect(ids.has(id), id).toBe(true);
    for (const a of all)
      for (const f of a.findings) {
        expect(f.title.vi + f.title.en, f.id).not.toMatch(/\d/);
        expect(sentences(f.body.vi)[0], f.id).not.toMatch(/\d/);
        expect(sentences(f.body.en)[0], f.id).not.toMatch(/\d/);
        for (const t of [f.title, f.body, f.brief].filter(Boolean))
          for (const s of [t?.vi, t?.en]) {
            expect(s, f.id).not.toMatch(JARGON_PATTERN);
            expect(s, f.id).not.toMatch(/\{\w+\}/);
          }
      }
    for (const m of all.flatMap((a) => a.missing))
      for (const s of [m.text.vi, m.text.en, m.unlocks.vi, m.unlocks.en]) {
        expect(s).not.toMatch(JARGON_PATTERN);
        expect(s).not.toMatch(/\{\w+\}/);
      }
  });

  it("never says fat is high when there is simply no fat data", () => {
    const tapeOnly = analyzeBody(
      input({
        scans: [],
        girths: { wrist: [{ day: DAY3, cm: 15 }], arm: [{ day: DAY3, cm: 31 }] },
      }),
    );
    const arm = find(tapeOnly, "potential.arm");
    expect(tapeOnly.potential[0]?.fatInflated).toBe(true);
    expect(arm?.body.vi).toContain("Forge chưa có lần InBody gần đây");
    expect(arm?.body.vi).not.toContain("Mỡ đang cao hơn");
    const fat = analyzeBody(input({ scans: [scanAt("2026-11-03T07:00:00+07:00", { pbf: 26 })] }));
    expect(find(fat, "potential.arm")?.body.vi).toContain("Mỡ đang cao hơn khoảng 15%");
  });

  it("shows only what to measure when there is no body data", () => {
    const empty = analyzeBody(input({ scans: [], girths: {} }));
    expect(empty.findings).toEqual([]);
    expect(empty.frame).toBeNull();
    expect(empty.mass).toBeNull();
    expect(empty.signals).toEqual([]);
    expect(empty.headline.vi).toBe("Các chỉ số đều ổn: cứ tập và ăn như hiện tại.");
    expect(empty.missing.map((m) => m.id)).toEqual([
      "missing.wrist",
      "missing.ankle",
      "missing.sites",
      "missing.thigh",
      "missing.weigh",
      "missing.food",
      "missing.sleep",
    ]);
  });

  it("reads no tape and no ceiling for a woman", () => {
    const woman = analyzeBody(
      input({
        profile: { ...input().profile, sex: "female", heightCm: 160 },
        girths: { ...OWNER_GIRTHS, ankle: [{ day: DAY3, cm: 21 }] },
      }),
    );
    expect(woman.potential).toEqual([]);
    expect(woman.signals.filter((s) => s.source === "tape")).toEqual([]);
    expect(woman.mass?.ffmiNorm).toBeNull();
    expect(woman.missing.map((m) => m.id)).not.toContain("missing.ankle");
  });

  it("keeps its constants where §2 puts them", () => {
    expect(ANALYSIS.mdc).toEqual({ smm: [1.4, 0.9], ffm: [2, 1.3], fm: [2, 1.3], pbf: [2.8, 1.8] });
    expect(ANALYSIS.kcalPerKg).toEqual({ fat: 9440, lean: 1816 });
  });
});
