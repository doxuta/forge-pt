import { describe, expect, it } from "vitest";
import {
  ANALYSIS,
  addDays,
  analyzeBody,
  type BodyAnalysis,
  type BodyAnalysisInput,
  buttMaxLeanKg,
  chestClearAnkle,
  compareScans,
  E1RM_GAIN_PCT_4W,
  ENERGY,
  evaluateInBody,
  FOCUS,
  type FoodDay,
  foodGate,
  type GirthLog,
  gainBasis,
  type InBodyScan,
  JARGON_PATTERN,
  logState,
  PROTEIN_OK,
  rescanFrom,
  type Sex,
  scanLongWindow,
  sheetChecks,
  sleepGate,
  slopeSe,
  trendState,
  type WeighIn,
  weighGate,
  weightSlope,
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
    maintenanceKcal: 2400,
    status: "calibrating",
    weekChange: null,
    macros: {
      proteinG: 112, // 2.0 g/kg on a gain goal (§17.4 item 2)
      proteinGPerKg: 2.0,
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
type Tone = BodyAnalysis["findings"][number]["tone"];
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

  it("never alarms on an SMI above the floor, and reads 9.9 % fat by the healthy range", () => {
    expect(find(OWNER, "mass.smi")).toMatchObject({
      tone: "good",
      title: { vi: "Cơ tay chân ở mức trung bình" },
    });
    expect(find(OWNER, "mass.fat")).toMatchObject({
      tone: "good",
      title: { vi: "Mỡ trong khoảng khỏe mạnh" },
    });
    expect(find(OWNER, "mass.fat")?.brief).toBeUndefined();
    expect(find(OWNER, "mass.fat")?.body.vi).toContain("thấp hơn mức thường gặp (khoảng 13,5%)");
    expect(find(OWNER, "mass.fat")?.body.vi).toContain(
      "khoảng khỏe mạnh của nam dưới 40 tuổi là 8–20%, máy InBody dùng 10–20%",
    );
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
    const fat = analyzeBody(
      input({
        scans: [scanAt("2026-11-03T07:00:00+07:00", { pbf: 26 })],
        girths: { ...OWNER_GIRTHS, ankle: [{ day: DAY3, cm: 21 }], neck: cm(34), calf: cm(34) },
      }),
    );
    expect(fat.potential.every((p) => p.fatInflated === "high")).toBe(true);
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
    // Two readings: the newest is left out, not averaged in.
    const two = analyzeBody(
      input({
        girths: {
          ...OWNER_GIRTHS,
          wrist: [
            { day: "2026-10-01", cm: 15 },
            { day: DAY3, cm: 16 },
          ],
        },
      }),
    );
    expect(two.frame).toEqual(OWNER.frame);
    expect(two.potential).toEqual(OWNER.potential);
    expect(find(two, "frame.remeasure")?.body.vi).toContain(
      "Lần mới 16 cm, các lần trước khoảng 15 cm",
    );
  });

  it("reads a 165 cm man's frame from one method, with low confidence", () => {
    const short = analyzeBody(input({ profile: { ...input().profile, heightCm: 165 } }));
    expect(find(short, "frame.size")).toMatchObject({
      confidence: "low",
      title: { vi: "Có thể khung xương nhỏ" },
    });
  });

  it("shows both long-term goals and asks about a wrist that makes the ceiling implausible", () => {
    expect(find(OWNER, "potential.arm")?.body.vi).toContain(
      "Đích dài hạn 90% là khoảng 35,4 cm, 95% là khoảng 37,3 cm.",
    );
    const tapeOnly = analyzeBody(input({ scans: [], girths: { wrist: cm(19.5), arm: cm(31) } }));
    expect(find(tapeOnly, "potential.check")).toMatchObject({
      tone: "watch",
      action: { kind: "measure", sites: ["wrist", "ankle"] },
      evidence: [{ kind: "girth", site: "wrist", day: DAY3, cm: 19.5 }],
    });
    expect(
      find(analyzeBody(input({ scans: [], girths: { wrist: cm(15) } })), "potential.check"),
    ).toBeUndefined();
  });
});
const DAY3 = "2026-11-03";
const cm = (v: number): GirthLog[] => [{ day: DAY3, cm: v }];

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

  it("gives no pair threshold once the neck is measured too", () => {
    const neck = analyzeBody(input({ girths: { ...OWNER_GIRTHS, neck: cm(34) } }));
    const pending = find(neck, "balance.tape.chest_pending");
    expect(pending?.body.vi ?? "").not.toContain("19,4");
    expect(pending?.body.vi ?? "").not.toMatch(/\d/);
    // The pair's ankle would not make the chest clear under the gap rule.
    const at = analyzeBody(
      input({ girths: { ...OWNER_GIRTHS, neck: cm(34), ankle: [{ day: DAY3, cm: 19.4 }] } }),
    );
    expect(find(at, "balance.tape.chest")?.confidence).toBe("low");
    // A chest well under the others still reads low at the estimated ankle.
    const low = analyzeBody(input({ girths: { ...OWNER_GIRTHS, chest: cm(76), neck: cm(34) } }));
    expect(find(low, "balance.tape.chest_pending")).toMatchObject({
      confidence: "low",
      title: { vi: "Có thể ngực đang kém hơn các vòng khác" },
      action: { kind: "measure", sites: ["ankle"] },
    });
  });

  it("puts the time-of-day caveat on the side it can explain", () => {
    const limbs = (arms: number, legs: number) => ({
      ...(NOV.lean as NonNullable<InBodyScan["lean"]>),
      leftArm: { kg: 3, pct: arms },
      rightArm: { kg: 3, pct: arms },
      leftLeg: { kg: 8, pct: legs },
      rightLeg: { kg: 8, pct: legs },
    });
    const late = analyzeBody(
      input({ scans: [scanAt("2026-11-03T10:30:00+07:00", { lean: limbs(100, 112) })] }),
    );
    const body = find(late, "balance.limbs")?.body.vi ?? "";
    expect(body).toContain("Lần đo muộn hơn giờ đo chuẩn buổi sáng nên một phần có thể do nước");
    expect(body).not.toContain("buổi tối");
    expect(find(OWNER, "balance.limbs")?.body.vi).toContain("Lần đo vào buổi tối nên");
    const legs = analyzeBody(
      input({ scans: [scanAt("2026-11-03T20:19:00+07:00", { lean: limbs(112, 100) })] }),
    );
    expect(find(legs, "balance.limbs")?.title.vi).toBe("Có thể chân đang kém tay");
    expect(find(legs, "balance.limbs")?.body.vi).toContain("chân có thể còn kém hơn số này");
    expect(find(legs, "balance.limbs")?.body.vi).not.toContain("một phần có thể do nước");
    const ask = (a: BodyAnalysis) => a.missing.find((m) => m.id === "missing.scan_morning");
    expect(ask(legs)?.text.vi).toMatch(/để biết chân kém tay đến đâu\.$/);
    expect(ask(OWNER)?.text.vi).toMatch(/để biết tay có kém chân thật không\.$/);
  });

  it("reads the shoulder against the chest in its own words, never as the arm and chest pair", () => {
    const shoulder = (cm: number, more = {}) =>
      analyzeBody(input({ girths: { ...OWNER_GIRTHS, shoulder: [{ day: DAY3, cm }], ...more } }));
    const clear = find(shoulder(92), "balance.tape.shoulder");
    expect(clear).toMatchObject({
      tone: "watch",
      confidence: "medium",
      title: { vi: "Vai đang kém hơn ngực", en: "Your shoulders lag your chest" },
      brief: { vi: "vai đang kém hơn ngực", en: "your shoulders lag your chest" },
      evidence: [
        { kind: "girth", site: "shoulder", cm: 92 },
        { kind: "girth", site: "chest", cm: 82 },
      ],
      reason: { ruleId: "body.balance" },
    });
    expect(clear?.body.vi).toContain("khoảng 1,12 lần ngực");
    expect(clear?.body.vi).toContain("khoảng 1,19 lần");
    expect(clear?.body.vi).toContain("chưa tới 5 người");
    expect(clear?.body.en).toContain("about 1.12 times your chest");
    expect(clear?.body.vi).toContain("không phải một chuẩn đẹp");
    const possible = find(shoulder(93), "balance.tape.shoulder");
    expect(possible).toMatchObject({
      confidence: "low",
      title: { vi: "Có thể vai đang kém hơn ngực" },
    });
    expect(possible?.brief).toBeUndefined();
    expect(possible?.body.vi).toContain("chưa tới 10 người");
    expect(find(shoulder(94), "balance.tape.shoulder")).toBeUndefined();
    // With the arm and chest pair live, the delts must not read as "the arms lag the chest".
    const pair = shoulder(92, { ankle: [{ day: DAY3, cm: 21 }] });
    expect(find(pair, "balance.tape.arm")).toBeUndefined();
    expect(find(pair, "balance.tape.shoulder")?.title.vi).toBe("Vai đang kém hơn ngực");
    for (const f of [clear, possible]) {
      expect(f?.title.vi).not.toMatch(/\d/);
      expect(JARGON_PATTERN.test(`${f?.title.vi} ${f?.body.vi} ${f?.body.en}`)).toBe(false);
    }
  });

  it("asks for nothing and says the same with the shoulder left empty", () => {
    const empty = analyzeBody(input({ girths: { ...OWNER_GIRTHS, shoulder: [] } }));
    expect(empty).toEqual(OWNER);
    expect(empty.missing.map((m) => m.id).join()).not.toMatch(/shoulder/);
    expect(empty.findings.map((f) => f.id).join()).not.toMatch(/shoulder/);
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
    expect(f?.body.vi).toContain("Mỡ vẫn trong khoảng khỏe mạnh nên phần mỡ tăng không đáng lo.");
  });

  it("calls a change exactly at its MDC95 possible, past it beyond", () => {
    const pair = (over: Partial<InBodyScan>) =>
      compareScans({
        scans: [scanAt("2026-08-01T07:00:00+07:00", over), scanAt("2026-11-01T07:00:00+07:00")],
        girths: {},
        lifts: [],
      })?.metrics;
    expect(pair({ fatFreeKg: 48.5, smmKg: 27.1 })?.slice(0, 2)).toEqual([
      { key: "smm", delta: 1.4, level: "possible" },
      { key: "ffm", delta: 2, level: "possible" },
    ]);
    expect(pair({ fatFreeKg: 48.4, smmKg: 27 })?.slice(0, 2)).toEqual([
      { key: "smm", delta: 1.5, level: "beyond" },
      { key: "ffm", delta: 2.1, level: "beyond" },
    ]);
  });

  it("calls two scans seven days apart too soon", () => {
    const near = [scanAt("2026-10-27T07:00:00+07:00"), scanAt("2026-11-03T07:00:00+07:00")];
    expect(compareScans({ scans: near, girths: {}, lifts: [] })?.verdict).toBe("too_soon");
    expect(compareScans({ scans: [NOV], girths: {}, lifts: [] })).toBeNull();
  });

  it("does not count a figure past its error against the direction lean is read in", () => {
    // Lean −1.5 decides "down"; the only figure past MDC95 is muscle going up, and a tape backs it.
    const from = scanAt("2026-08-01T07:00:00+07:00", { fatFreeKg: 50, smmKg: 27 });
    const to = scanAt("2026-11-01T07:30:00+07:00", { fatFreeKg: 48.5, smmKg: 28.5 });
    const fall = [
      { day: "2026-08-01", cm: 90 },
      { day: "2026-11-01", cm: 80 },
    ];
    const girths = { arm: fall, chest: fall };
    const scans = [from, to];
    expect(compareScans({ scans, girths, lifts: [] })?.verdict).toBe("suspected");
    const said = find(analyzeBody(input({ scans, girths })), "change.scans");
    expect(said?.title.vi).toBe("Có thể đã giảm một ít cơ, chưa chắc");
    expect(said?.body.vi).toContain("mỗi thay đổi đều sát sai số của máy");
    expect(said?.body.vi).not.toContain("chưa có số đo thước dây");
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
    expect(rescanFrom([APR, NOV], TODAY)).toBe("2027-01-26");
    expect(rescanFrom([scanAt("2026-10-01T07:00:00+07:00"), NOV], TODAY)).toBe("2026-12-24");
    expect(rescanFrom([], TODAY)).toBeNull();
    // A morning scan whose date has gone by counts from the latest; an old latest gives today.
    const feb = scanAt("2026-02-01T07:00:00+07:00");
    expect(rescanFrom([feb, NOV], TODAY)).toBe("2027-01-26");
    expect(rescanFrom([feb], TODAY)).toBe(TODAY);
  });

  it("says how to scan while no scan was taken the standard way", () => {
    const rescan = (a: BodyAnalysis) => a.missing.find((m) => m.id === "missing.rescan");
    expect(rescan(OWNER)?.text.vi).toBe(
      "Lần so cơ, mỡ tiếp theo trên InBody: khoảng 26/01/2027. Đo buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, cùng máy InBody270.",
    );
    expect(rescan(OWNER)?.text.en).toContain("on the same InBody270.");
    const morning = analyzeBody(input({ scans: [scanAt("2026-11-03T07:00:00+07:00")] }));
    expect(rescan(morning)?.text.vi).toBe(
      "Lần so cơ, mỡ tiếp theo trên InBody: khoảng 26/01/2027.",
    );
    const noDevice = analyzeBody(input({ scans: [{ ...NOV, device: null }] }));
    expect(rescan(noDevice)?.text.vi).toContain("trên cùng một máy.");
  });
});

describe("targets and what to measure next (§5.8, §5.9)", () => {
  it("shows the owner's targets and the 0.5 %/week button", () => {
    expect(OWNER.targets).toEqual({
      kcal: 2500,
      proteinMinG: 90, // §15 item 7: the 1.6 g/kg floor, then the target
      proteinAimG: 112,
      ratePctPerWeek: 0.25,
      kgPerWeek: 0.14,
      kgPerMonth: 0.61,
      sleepMinutes: 420,
      bedHours: 8,
      sets: [10, 16],
      smmPerKgGain: 0.37,
      rateAction: { kind: "setRate", ratePctPerWeek: 0.5, kgPerWeek: 0.28 },
    });
    expect(scanLongWindow([APR, NOV], 0.25, { today: TODAY })).toEqual({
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
  it("leads with the missing surplus, then muscle mass, and keeps titles free of digits (§15)", () => {
    expect(OWNER.headline).toEqual({
      vi: "Chưa có phần ăn dư để xây cơ; lượng cơ dưới trung bình.",
      en: "No surplus to build muscle yet; muscle is below average.",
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
    for (const a of all) {
      expect(a.headline.vi + a.headline.en).not.toMatch(/\d/);
      expect(a.headline.vi + a.headline.en).not.toMatch(JARGON_PATTERN);
    }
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
    expect(tapeOnly.potential[0]?.fatInflated).toBe("unknown");
    expect(arm?.title.vi).toBe("Có thể bắp tay còn nhiều chỗ để lớn");
    expect(arm?.confidence).toBe("low");
    expect(arm?.body.vi).toContain("Forge chưa có lần InBody gần đây");
    expect(arm?.body.vi).not.toContain("Mỡ đang cao hơn");
    const fat = analyzeBody(input({ scans: [scanAt("2026-11-03T07:00:00+07:00", { pbf: 26 })] }));
    expect(find(fat, "potential.arm")?.body.vi).toContain("Mỡ đang cao hơn khoảng 15%");
    expect(fat.potential[0]?.fatInflated).toBe("high");
  });

  it("shows only what to measure when there is no body data", () => {
    const empty = analyzeBody(input({ scans: [], girths: {} }));
    expect(empty.findings).toEqual([]);
    expect(empty.frame).toBeNull();
    expect(empty.mass).toBeNull();
    expect(empty.signals).toEqual([]);
    expect(empty.headline).toEqual({
      vi: "Chưa đủ số đo để phân tích: đo cổ tay hoặc thêm một lần InBody.",
      en: "Not enough measurements to analyse yet: measure your wrist or add an InBody scan.",
    });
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

  it("never says all is fine while something is to watch, and shows FFMI past 39", () => {
    // Recomp: no gain causes, so the headline falls back to the watch line.
    const profile = { ...input().profile, age: 45, goal: "recomp" as const };
    const inBand = {
      ...NOV,
      pbf: 12,
      bodyFatKg: 6.7,
      fatFreeKg: 49.4,
      totalBodyWaterL: 36,
      bmrKcal: 1437,
    };
    const older = analyzeBody(input({ profile, scans: [APR, inBand] }));
    const ffmi = find(older, "mass.ffmi");
    expect(ffmi).toMatchObject({ tone: "good", title: { vi: "Chỉ số khối nạc" } });
    expect(ffmi?.body.vi).toContain("Chỉ số khối nạc (FFMI) 16,7.");
    expect(ffmi?.body.vi).toContain("Quy về chiều cao 1,8 m là 17,2.");
    expect(ffmi?.body.vi).not.toMatch(/%|mức giữa|mức khá/);
    expect(older.mass).toMatchObject({ ffmiPctile: null, toP50Kg: null });
    expect(older.findings.some((f) => f.tone === "watch")).toBe(true);
    expect(older.headline).toEqual({
      vi: "Vài chỉ số nên theo dõi thêm.",
      en: "A few readings are worth keeping an eye on.",
    });
  });

  it("offers the faster rate only from the default 0.25 %/week", () => {
    const rate = (ratePctPerWeek: number) =>
      analyzeBody(input({ profile: { ...input().profile, ratePctPerWeek } })).targets.rateAction;
    expect(rate(0.25)).toEqual({ kind: "setRate", ratePctPerWeek: 0.5, kgPerWeek: 0.28 });
    expect(rate(0.4)).toBeNull();
  });

  it("places the SMI against the Vietnamese table only roughly", () => {
    const smi = find(OWNER, "mass.smi");
    expect(smi?.confidence).toBe("medium");
    expect(smi?.body.vi).toContain("chỉ gần đúng, khoảng ± 0,7");
    expect(smi?.body.en).toContain("about ± 0.7");
  });

  it("opens every low-confidence title with 'Có thể', and the owner's ranges stay medium", () => {
    expect(find(OWNER, "potential.chest")?.confidence).toBe("medium");
    expect(find(OWNER, "potential.lbm")?.confidence).toBe("medium");
    const near = analyzeBody(
      input({ scans: [scanAt("2026-10-27T07:00:00+07:00"), scanAt("2026-11-03T07:00:00+07:00")] }),
    );
    expect(find(near, "change.scans")?.confidence).toBe("medium");
    const cases = [
      OWNER,
      near,
      analyzeBody(input({ scans: [], girths: { wrist: cm(15), arm: cm(31), chest: cm(82) } })),
      analyzeBody(input({ profile: { ...input().profile, heightCm: 165 } })),
      analyzeBody(input({ girths: { ...OWNER_GIRTHS, neck: cm(34), chest: cm(76) } })),
      analyzeBody(input({ girths: { ...OWNER_GIRTHS, chest: cm(98) } })),
    ];
    // 98 cm against 106.9–112.8: 87–92 %, the range across the 90 % mark.
    expect(find(cases[5] as BodyAnalysis, "potential.chest")).toMatchObject({
      confidence: "low",
      title: { vi: "Có thể ngực còn nhiều chỗ để lớn" },
    });
    const low = cases.flatMap((a) => a.findings).filter((f) => f.confidence === "low");
    expect(low.length).toBeGreaterThan(4);
    for (const f of low) {
      expect(f.title.vi, f.id).toMatch(/^Có thể /);
      expect(f.title.en, f.id).toMatch(/\bmay\b|^Possibly /);
    }
  });

  it("speaks of a woman as a woman", () => {
    const woman = analyzeBody(
      input({
        profile: { ...input().profile, sex: "female", heightCm: 160 },
        girths: { arm: cm(28) },
      }),
    );
    expect(woman.missing.find((m) => m.id === "missing.wrist")?.text.vi).toBe(
      "Đo cổ tay: Forge cần nó để biết khung xương.",
    );
    const small = analyzeBody(
      input({
        profile: { ...input().profile, sex: "female", heightCm: 160 },
        girths: { ...OWNER_GIRTHS, wrist: cm(14) },
      }),
    );
    const texts = [woman, small].flatMap((a) => [
      ...a.findings.flatMap((f) => [f.title, f.body, f.brief]),
      ...a.missing.flatMap((m) => [m.text, m.unlocks]),
    ]);
    for (const t of texts) {
      expect(t?.vi ?? "").not.toMatch(/\bnam\b|đàn ông/);
      expect(t?.en ?? "").not.toMatch(/\b(men|man)\b/);
    }
    expect(find(small, "frame.size")?.body.en).toContain("someone bigger-boned");
  });

  it("keeps its constants where §2 puts them", () => {
    expect(ANALYSIS.mdc).toEqual({ smm: [1.4, 0.9], ffm: [2, 1.3], fm: [2, 1.3], pbf: [2.8, 1.8] });
    expect(ANALYSIS.kcalPerKg).toEqual({ fat: 9440, lean: 1816 });
  });
});

// §5.7: residuals +a −a −a +a around the line, so the OLS and Huber fits are exact and
// 1.4826 · MAD = 0.4 kg, the fixture σ of §14.2.
const SIGMA = 0.4;
const A = SIGMA / 1.4826;
const PATTERN = [1, -1, -1, 1];
const line = (days: number, kgPerWeek: number, end = TODAY): WeighIn[] =>
  Array.from({ length: days }, (_, i) => ({
    day: addDays(end, i - days + 1),
    kg: 56 + (kgPerWeek / 7) * i + A * (PATTERN[i % 4] as number),
    status: "ok" as const,
  }));
const food = (kcal: number, proteinG = 120, n = 14, approx = false): FoodDay[] =>
  Array.from({ length: n }, (_, i) => ({
    day: addDays(TODAY, -i - 1), // the windows end yesterday
    kcal,
    proteinG,
    approx,
    targetKcal: 2500,
    targetProteinG: 112,
  }));
const nights = (minutes: number) =>
  Array.from({ length: 14 }, (_, i) => ({
    day: addDays(TODAY, -i),
    bedTime: "23:00",
    wakeTime: "07:00",
    minutes,
  }));
const weeks = (done: number) =>
  ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"].map((weekStart) => ({
    weekStart,
    done,
    target: 5,
    flaggedDays: 0,
  }));
const training = (over: Partial<BodyAnalysisInput["training"]> = {}) => ({
  ...input().training,
  programStart: "2026-09-01",
  weeks: weeks(5),
  ...over,
});
// Every input met: weight on pace, food, protein, sleep and sessions.
const met = (over: Partial<BodyAnalysisInput> = {}) =>
  analyzeBody(
    input({
      weighIns: line(28, 0.14),
      foodDays: food(2450),
      sleep: nights(450),
      training: training(),
      ...over,
    }),
  );
const ids = (a: BodyAnalysis) => a.gain.causes.map((c) => c.id);

describe("the weight line (§5.7, §2.4, §14.2)", () => {
  it("gives the SE of Hall & Chow for 21, 28 and 42 days of daily weighing at σ 0.4", () => {
    const { se, sigmaKg, days } = ANALYSIS.slope;
    for (const [d, want] of [
      [21, 0.197],
      [28, 0.128],
      [42, 0.07],
    ] as const) {
      expect(slopeSe(SIGMA, d, 7)).toBeCloseTo(se * (SIGMA / sigmaKg) * (days / d) ** 1.5, 12);
      expect(slopeSe(SIGMA, d, 7)).toBeCloseTo(want, 3);
    }
    expect(slopeSe(SIGMA, 28, 3.5)).toBeCloseTo(0.128 * Math.SQRT2, 3); // half the weigh-ins
  });

  it("fits 28 days of weigh-ins with σ from the residuals, and reads 21 days as unknown", () => {
    const s = weightSlope(line(28, 0.14), TODAY);
    expect(s?.kgPerWeek).toBeCloseTo(0.14, 9);
    expect(s?.se).toBeCloseTo(slopeSe(SIGMA, 28, 7), 9);
    expect(s).toMatchObject({ days: 28, n: 28 });
    // Older weigh-ins fall out of the window; the σ floor holds a perfect line.
    expect(weightSlope(line(40, 0.14), TODAY)).toMatchObject({ days: 28, n: 28 });
    const flat = line(28, 0).map((w) => ({ ...w, kg: 56 }));
    expect(weightSlope(flat, TODAY)?.se).toBeCloseTo(
      slopeSe(ANALYSIS.slope.sigmaFloorKg, 28, 7),
      9,
    );
    expect(weightSlope([], TODAY)).toBeNull();
    const short = trendState({
      weighIns: line(21, -0.5),
      today: TODAY,
      ratePctPerWeek: 0.25,
      weekChange: null,
    });
    expect(short.state).toBe("unknown");
    expect(short.slope).toMatchObject({ days: 21, n: 21 });
  });

  it("reads losing, below, on target and too fast against the pace and its SE", () => {
    const state = (ws: WeighIn[], weekChange: BodyAnalysisInput["targets"]["weekChange"] = null) =>
      trendState({ weighIns: ws, today: TODAY, ratePctPerWeek: 0.25, weekChange }).state;
    const se = slopeSe(SIGMA, 28, 7);
    const z = ANALYSIS.slope.z;
    expect(state(line(28, -z * se - 0.001))).toBe("losing");
    expect(state(line(28, -z * se + 0.001))).toBe("below");
    expect(state(line(28, 0.14))).toBe("on_target");
    expect(state(line(35, 0.8))).toBe("too_fast");
    // A big target change this week: the glycogen water is not read as gain.
    expect(state(line(35, 0.8), { fromKcal: 2200, toKcal: 2600, undone: false })).toBe("on_target");
    // Fast today but not a week ago: one evaluation is not enough.
    const late = Array.from({ length: 35 }, (_, i) => ({
      day: addDays(TODAY, i - 34),
      kg: 56 + Math.max(0, i - 21) * 0.15,
      status: "ok" as const,
    }));
    const kg = late.at(-1)?.kg ?? 0;
    const fast = (s: ReturnType<typeof weightSlope>) =>
      (s?.kgPerWeek ?? 0) >= (ENERGY.gainRateMaxPct / 100) * kg + z * (s?.se ?? 0);
    expect(fast(weightSlope(late, TODAY))).toBe(true);
    expect(fast(weightSlope(late, addDays(TODAY, -7)))).toBe(false);
    expect(state(late)).not.toBe("too_fast");
  });

  it("names no weight cause until 16 weigh-ins in 28 days, 4 in each week", () => {
    const losing = line(28, -1);
    expect(ids(met({ weighIns: losing }))).toContain("gain.energy");
    const three = losing.filter((_, i) => i % 7 < 3 || i >= 21); // 3 in the first 3 weeks
    expect(three).toHaveLength(16);
    const a = met({ weighIns: three, scans: [] });
    expect(a.gain.trend).toBe("unknown");
    expect(ids(a)).toEqual([]);
    expect(a.gain.checklist.weight).toBe("unknown");
    expect(find(a, "gain.weigh")?.body.vi).toContain(
      "16 lần cân trong 28 ngày; cần ít nhất 16 lần trong 28 ngày.",
    );
    // With the owner's two scans the long stretch still answers the weight question.
    const scanned = met({ weighIns: three });
    expect(scanned.gain.checklist.weight).toBe("no");
    expect(find(scanned, "gain.weigh")).toBeUndefined();
  });
});

describe("why muscle is not coming yet (§5.7, §10.3, §14.2)", () => {
  it("blames the missing surplus over the owner's long stretch, near energy balance", () => {
    const g = OWNER.gain;
    expect(g).toMatchObject({ status: "unclear", trend: "unknown", slope: null });
    expect(g.longWindow).toEqual({ days: 195, weightKg: -0.9, expectedKg: 3.9 });
    expect(g.checklist).toEqual({
      weight: "no",
      protein: "unknown",
      sleep: "unknown",
      sessions: "unknown",
    });
    expect(ids(OWNER)).toEqual(["gain.energy"]);
    const e = g.causes[0];
    expect(e).toMatchObject({ tone: "act", confidence: "medium", area: "gain" });
    expect(e?.reason).toEqual({ ruleId: "body.gain_cause" });
    expect(sentences(e?.body.vi ?? "")).toEqual([
      "Cân gần như đứng yên nên không có phần ăn dư để xây cơ: đây là lý do chắc nhất cơ chưa tăng.",
      "Từ 22/04 đến 03/11 cân giảm 0,9 kg, trong khi tăng 0,25% mỗi tuần thì phải lên khoảng 3,9 kg.",
      "Năng lượng tính ra gần cân bằng (khoảng 50 kcal/ngày), nên phần nạc giảm, mỡ tăng nhẹ không phải do ăn thiếu; có thể do tập chưa đủ nặng hoặc chưa đều, ít đạm, hoặc do hai lần đo khác giờ.",
      "Forge chưa có nhật ký ăn, ngủ, tập của giai đoạn này nên chưa nói chắc hơn được.",
      "Forge giữ nguyên mục tiêu.",
    ]);
    expect(e?.body.en).toContain(
      "From 22 Apr to 3 Nov your weight went down 0.9 kg, while gaining 0.25% a week would have added about 3.9 kg.",
    );
    // Half the expected gain is the line: +1.9 of 3.9 kg is poor, +2.0 is not.
    const at = (kg: number) =>
      scanLongWindow([APR, { ...NOV, weightKg: APR.weightKg + kg }], 0.25, { today: TODAY });
    expect(at(1.9)?.poor).toBe(true);
    expect(at(2.2)?.poor).toBe(false);
  });

  it("writes the energy line for each weight state and food log", () => {
    const se = slopeSe(SIGMA, 28, 7);
    const below = line(28, -0.1); // between −z·SE and 0: below, at or under zero so act
    const vi = (a: BodyAnalysis) => a.gain.causes.find((c) => c.id === "gain.energy")?.body.vi;
    expect(-ANALYSIS.slope.z * se).toBeLessThan(-0.1);
    const low = met({ weighIns: below, foodDays: food(2000) });
    expect(logState(food(2000), TODAY).state).toBe("low");
    expect(low.gain.status).toBe("not_gaining");
    expect(low.gain.causes[0]).toMatchObject({ id: "gain.energy", tone: "act" });
    expect(vi(low)).toBe(
      "Ăn chưa đủ để tăng cân. 14 ngày có ghi, trung bình 2000 kcal/ngày, thấp hơn mục tiêu 2500 kcal khoảng 500 kcal; cân trung bình giảm 0,1 kg/tuần trong 4 tuần qua (mục tiêu +0,14 kg/tuần). Forge giữ nguyên mục tiêu.",
    );
    expect(vi(met({ weighIns: below, foodDays: food(2300) }))).toMatch(/^Chưa rõ vì ăn thiếu/);
    expect(vi(met({ weighIns: below, foodDays: food(2400) }))).toMatch(
      /^Cơ thể tiêu hao nhiều hơn Forge ước tính; nhiều người/,
    );
    const none = met({ weighIns: below, foodDays: food(2400, 120, 5) });
    expect(vi(none)).toContain("(mới 5/14 ngày, cần ít nhất 4 ngày mỗi tuần)");
    expect(none.gain.causes[0]?.action).toEqual({ kind: "logFood" });
    // Estimated lines on more than half the days widen the margin to 20 %.
    expect(logState(food(2050), TODAY).state).toBe("low");
    expect(logState(food(2050, 120, 14, true), TODAY).state).toBe("middle");
    expect(logState(food(2375), TODAY).state).toBe("ok");
    expect(logState(food(2374), TODAY).state).toBe("middle");

    // The logs against the targets they were eaten under; the instruction at this week's target.
    const losing = met({
      weighIns: line(28, -0.5),
      foodDays: food(2000),
      targets: {
        ...input().targets,
        targetKcal: 2650,
        weekChange: { fromKcal: 2500, toKcal: 2650, undone: false },
      },
    });
    expect(losing.gain.status).toBe("losing");
    expect(vi(losing)).toBe(
      "Đang ăn thiếu nên khó tăng cơ. Cân đang giảm khoảng 0,5 kg/tuần dù mục tiêu là tăng cơ, và nhật ký chỉ ghi trung bình 2000/2500 kcal. Việc quan trọng nhất lúc này là ăn đủ 2650 kcal mỗi ngày. Forge tăng mục tiêu 150 kcal/ngày từ tuần này.",
    );
    expect(vi(met({ weighIns: line(28, -0.5), foodDays: food(2400, 120, 5) }))).toMatch(
      /Ghi đủ các bữa để Forge biết do ăn thiếu hay do cơ thể cần nhiều hơn\. Forge giữ nguyên mục tiêu\.$/,
    );
    const fast = met({ weighIns: line(35, 0.8) });
    expect(fast.gain.status).toBe("gaining");
    expect(fast.gain.causes[0]).toMatchObject({ id: "gain.energy", tone: "watch" });
    expect(vi(fast)).toMatch(/^Cân tăng nhanh hơn mức cơ kịp xây.*khoảng 0,3 kg\/tuần\./);
    // On target with low logs: no cause, the logs may just miss food.
    expect(ids(met({ foodDays: food(2000) }))).toEqual([]);
  });

  it("reads a weight below pace that still rises as a watch, at or under zero as an act", () => {
    // A perfect line holds σ at its floor: SE = slopeSe(0.3, 28, 7) ≈ 0.096, so "below" reaches
    // up to 0.14 − 1.28 × 0.096 ≈ +0.017 kg a week.
    const perfect = (kgPerWeek: number) =>
      Array.from({ length: 28 }, (_, i) => ({
        day: addDays(TODAY, i - 27),
        kg: 56 + (kgPerWeek / 7) * i,
        status: "ok" as const,
      }));
    expect(weightSlope(perfect(0.01), TODAY)?.se).toBeCloseTo(0.096, 3);
    const rising = met({ weighIns: perfect(0.01) });
    expect(rising.gain).toMatchObject({ trend: "below", status: "not_gaining" });
    expect(find(rising, "gain.energy")?.tone).toBe("watch");
    const falling = met({ weighIns: perfect(-0.01) });
    expect(falling.gain.trend).toBe("below");
    expect(find(falling, "gain.energy")?.tone).toBe("act");
  });

  it("leaves today's half-logged day out of the food reading", () => {
    const base = food(2450);
    const partial = [{ ...(base[0] as FoodDay), day: TODAY, kcal: 1300, proteinG: 40 }, ...base];
    expect(logState(partial, TODAY)).toEqual(logState(base, TODAY));
    expect(logState(partial, TODAY).state).toBe("ok");
    expect(met({ foodDays: partial }).gain).toEqual(met({ foodDays: base }).gain);
  });

  it("names the training and sleep causes without any weight to read", () => {
    const none = analyzeBody(
      input({
        scans: [],
        weighIns: [],
        sleep: nights(300),
        training: training({ weeks: weeks(2) }),
      }),
    );
    expect(ids(none)).toEqual(["gain.sessions", "gain.sleep"]);
    expect(none.gain.checklist).toMatchObject({ weight: "unknown", sleep: "no", sessions: "no" });
  });

  it("keeps two causes, act before watch, in the order of §5.7", () => {
    const all = met({
      foodDays: food(2450, 60),
      sleep: nights(300),
      training: training({ weeks: weeks(2) }),
    });
    expect(ids(all)).toEqual(["gain.sessions", "gain.protein"]);
    expect(all.gain.causes.every((c) => c.tone === "act")).toBe(true);
    expect(all.gain.checklist).toEqual({
      weight: "ok",
      protein: "no",
      sleep: "no",
      sessions: "no",
    });
    expect(find(all, "gain.sleep")).toBeUndefined(); // the third is not shown
    // Protein just under "enough" is a watch, so the act sleep comes first.
    const ok = PROTEIN_OK * 112; // the gain target of 2.0 g/kg at 56 kg
    const watch = met({ foodDays: food(2450, Math.floor(ok)), sleep: nights(300) });
    expect(ids(watch)).toEqual(["gain.sleep", "gain.protein"]);
    expect(watch.gain.causes[1]).toMatchObject({ tone: "watch", title: { vi: "Đạm đã gần đủ" } });
    expect(watch.gain.causes[1]?.body.vi).toContain("nên nhắm khoảng 112 g/ngày (2,0 g/kg)");
    expect(ids(met({ foodDays: food(2450, Math.ceil(ok)) }))).toEqual([]);
    // 1.3 g/kg is the act line.
    const tone = (gkg: number) =>
      met({ foodDays: food(2450, gkg * 56) }).gain.causes.find((c) => c.id === "gain.protein")
        ?.tone;
    expect(tone(1.29)).toBe("act");
    expect(tone(1.31)).toBe("watch");
    // §10.3: the floor is 1.6 g/kg, 90 g; one number to aim for, the target.
    const low = find(met({ foodDays: food(2450, 67) }), "gain.protein")?.body;
    expect(low?.vi).toContain(
      "dưới mức 1,6 g/kg (90 g). Thêm khoảng 45 g mỗi ngày, nhắm khoảng 112 g.",
    );
    expect(low?.en).toContain(
      "under 1.6 g/kg (90 g). Add about 45 g a day, aiming for about 112 g.",
    );
    // A sick week does not count against attendance.
    const sick = weeks(2).map((w) => ({ ...w, flaggedDays: 2 }));
    expect(met({ training: training({ weeks: sick }) }).gain.checklist.sessions).toBe("unknown");
    expect(ids(met({ sleep: nights(400) }))).toEqual(["gain.sleep"]);
    expect(met({ sleep: nights(400) }).gain.causes[0]?.tone).toBe("watch");
  });

  it("reads effort, lifts, steps and a short plan only from enough data", () => {
    const rir = [5, 4, 4, 4, 2, 2, 1, 2, 3, null, null];
    expect(ids(met({ training: training({ rir }) }))).toEqual(["gain.effort"]);
    expect(find(met({ training: training({ rir }) }), "gain.effort")?.body.vi).toContain(
      "44% số hiệp còn dư từ 4 lần trở lên.",
    );
    const third = [4, 4, 4, 2, 2, 1, 2, 3, 3, 3];
    expect(ids(met({ training: training({ rir: third }) }))).toEqual([]); // 30 %: not above
    const flat = (exerciseId: string) => ({
      exerciseId,
      nameVi: exerciseId,
      points: [-35, -28, -21, -7, 0].map((d) => ({ day: addDays(TODAY, d), e1rm: 100 })),
      next: null,
      reason: { ruleId: "progress.e1rm_trend" as const },
    });
    const lifts = [flat("a"), flat("b")];
    expect(ids(met({ training: training({ lifts }) }))).toEqual(["gain.lifts"]);
    expect(ids(met({ training: training({ lifts: lifts.slice(1) }) }))).toEqual([]);
    expect(ids(met({ training: training({ lifts, programStart: addDays(TODAY, -41) }) }))).toEqual(
      [],
    ); // under 6 weeks of training
    const up = lifts.map((l) => ({
      ...l,
      points: l.points.map((p, i) => ({
        ...p,
        e1rm: i < 3 ? 100 : 100 + E1RM_GAIN_PCT_4W.intermediate[0],
      })),
    }));
    expect(ids(met({ training: training({ lifts: up }) }))).toEqual([]);
    const below = line(28, -0.1);
    const steps = met({ weighIns: below, steps: { avg: 9000, prevAvg: 4000 } });
    expect(ids(steps)).toEqual(["gain.energy", "gain.steps"]);
    expect(find(steps, "gain.steps")?.body.vi).toContain("Thêm khoảng 5000 bước/ngày");
    expect(ids(met({ steps: { avg: 9000, prevAvg: 4000 } }))).toEqual([]); // on target
    const plan = met({ training: training({ basePlanned: { ...BASE, chest: 8, lats: 9 } }) });
    expect(ids(plan)).toEqual(["gain.plan_low"]);
    expect(find(plan, "gain.plan_low")?.body.vi).toContain(
      "Buổi 60 phút, dưới 10 hiệp mỗi tuần ở: ngực, xô.",
    );
    // A major muscle the template gives no set at all is short too; no program is no reading.
    const { lats: _lats, ...noLats } = BASE;
    expect(
      find(met({ training: training({ basePlanned: noLats }) }), "gain.plan_low")?.body.vi,
    ).toContain("dưới 10 hiệp mỗi tuần ở: xô.");
    expect(ids(met({ training: training({ basePlanned: {} }) }))).toEqual([]);
    // A 2- or 3-day programme sits under the floor at every major muscle by design: its days are
    // the lifter's choice, and longer sessions would not change it, so nothing is reported.
    const fullBody = Object.fromEntries(Object.keys(BASE).map((m) => [m, 5]));
    for (const daysPerWeek of [2, 3])
      expect(
        ids(
          met({
            profile: { ...input().profile, daysPerWeek },
            training: training({ basePlanned: fullBody }),
          }),
        ),
      ).toEqual([]);
    expect(ids(met({ training: training({ basePlanned: fullBody }) }))).toEqual(["gain.plan_low"]);
  });

  it("checks the logs against the weight, says when all is in place, and leaves other goals be", () => {
    const month = food(2450, 120, 28);
    expect(find(met({ foodDays: month }), "gain.logs")).toBeUndefined();
    const off = met({ foodDays: month, targets: { ...input().targets, maintenanceKcal: 3000 } });
    expect(find(off, "gain.logs")).toMatchObject({ tone: "watch", area: "gain" });
    expect(find(off, "gain.logs")?.body.vi).toContain("có thể còn món chưa ghi");
    // Logs above what the weight implies: never "missing food".
    const over = met({ foodDays: month, targets: { ...input().targets, maintenanceKcal: 1800 } });
    expect(find(over, "gain.logs")?.body.vi).toContain("ghi lớn hơn thực tế");
    expect(find(over, "gain.logs")?.body.vi).not.toContain("chưa ghi");
    expect(find(met({ targets: { ...input().targets, maintenanceKcal: 3000 } }), "gain.logs")).toBe(
      undefined,
    ); // 14 days of logs: not enough for the check
    const ready = met();
    expect(ready.gain).toMatchObject({ status: "gaining", causes: [], longWindow: null });
    // On pace by the weigh-ins: the owner's poor long stretch no longer offers the faster rate.
    expect(ready.targets.rateAction).toBeNull();
    expect(find(ready, "gain.ready")).toMatchObject({ tone: "good" });
    expect(find(ready, "gain.ready")?.body.vi).toBe(
      "Đủ điều kiện để tăng cơ. Thay đổi trên InBody thường thấy rõ sau 8 đến 12 tuần.",
    );
    const lose = met({
      profile: { ...input().profile, goal: "lose" },
      weighIns: line(28, -1),
      foodDays: food(1500, 50),
    });
    expect(lose.gain.causes).toEqual([]);
    expect(lose.findings.filter((f) => f.area === "gain")).toEqual([]);
    expect(lose.gain.checklist.weight).toBe("unknown");
    // The 0.5 %/week button also follows a weight below pace.
    expect(met({ weighIns: line(28, -0.1) }).targets.rateAction).toEqual({
      kind: "setRate",
      ratePctPerWeek: 0.5,
      kgPerWeek: 0.28,
    });
  });

  it("reads a kidney target as a ceiling: 35 g at 56 kg is no shortfall", () => {
    const macros = { ...input().targets.macros, proteinG: 45, proteinGPerKg: 0.8 };
    const days = food(2450, 35).map((d) => ({ ...d, targetProteinG: 45 }));
    const a = met({ targets: { ...input().targets, macros }, foodDays: days });
    expect(find(a, "gain.protein")).toBeUndefined();
    expect(a.gain.checklist.protein).toBe("ok");
    expect(find(a, "gain.ready")).toBeDefined();
    expect(a.targets).toMatchObject({ proteinMinG: null, proteinAimG: null });
    expect(JSON.stringify(a.findings)).not.toContain("113");
  });

  it("judges protein in grams against the target: from BMI 30 it reads the weight at BMI 25", () => {
    const macros = { ...input().targets.macros, proteinG: 148, proteinGPerKg: 2 };
    const big = (g: number, goal: "gain" | "lose" = "gain") =>
      met({
        profile: { ...input().profile, goal },
        targets: { ...input().targets, macros },
        weighIns: line(28, 0.14).map((w) => ({ ...w, kg: w.kg + 44 })),
        foodDays: food(2450, g).map((d) => ({ ...d, targetProteinG: 148 })),
      });
    expect(big(148).gain.checklist.protein).toBe("ok");
    expect(find(big(148), "gain.protein")).toBeUndefined();
    expect(big(148, "lose").gain.checklist.protein).toBe("ok");
    // Just under the ✓: nearly there, and the aim is the target, never 2.0 × the real weight.
    const near = find(big(133), "gain.protein");
    expect(near?.tone).toBe("watch");
    expect(near?.body.vi).toContain("khoảng 148 g/ngày");
    expect(big(133).gain.checklist.protein).toBe("no");
    // 1.3 g/kg is on the same reference weight, 74 kg.
    expect(find(big(90), "gain.protein")?.tone).toBe("act");
    expect(find(big(100), "gain.protein")?.tone).toBe("watch");
  });

  it("holds §8 to the 1.6 g/kg floor while the ✓ stays with the target", () => {
    const basis = gainBasis({
      today: TODAY,
      profile: input().profile,
      scans: [],
      weighIns: line(28, 0.14),
      foodDays: food(2450, 95), // 1.7 g/kg
      sleep: nights(450),
      targets: { weekChange: null, macros: { proteinGPerKg: 2 } },
      training: training(),
    });
    expect(basis.checklist.protein).toBe("no");
    expect(basis.proteinFloor).toBe("ok");
  });

  it("judges an advanced lifter by the rate the targets give, 0.25 %, whatever is stored", () => {
    const advanced = (kgPerWeek: number) =>
      met({
        profile: { ...input().profile, level: "advanced", ratePctPerWeek: 0.5 },
        weighIns: line(28, kgPerWeek),
      });
    const onPlan = advanced(0.1);
    expect(onPlan.gain).toMatchObject({ trend: "on_target", status: "gaining" });
    expect(onPlan.gain.checklist.weight).toBe("ok");
    expect(onPlan.targets).toMatchObject({
      ratePctPerWeek: 0.25,
      kgPerWeek: 0.14,
      rateAction: null,
    });
    // A novice who chose 0.5 % is still judged at it.
    const novice = met({
      profile: { ...input().profile, level: "novice", ratePctPerWeek: 0.5 },
      weighIns: line(28, 0.1),
    });
    expect(novice.gain.trend).toBe("below");
    expect(novice.targets.kgPerWeek).toBe(0.28);
  });

  it("never judges weeks before a raised rate by the new one, and says the target rose", () => {
    const raised = (day: string, kgPerWeek: number) =>
      met({
        profile: { ...input().profile, ratePctPerWeek: 0.5 },
        weighIns: line(28, kgPerWeek),
        targets: {
          ...input().targets,
          rateSwitch: { day, fromRatePct: 0.25, fromKcal: 2800, toKcal: 2950 },
        },
      });
    // Three days after the switch: on pace for the rate those weeks were eaten at.
    const fresh = raised(addDays(TODAY, -3), 0.1);
    expect(fresh.gain.trend).toBe("on_target");
    expect(fresh.gain.checklist.weight).toBe("ok");
    // A month on, the new rate is the one to meet.
    expect(raised(addDays(TODAY, -28), 0.1).gain.trend).toBe("below");
    // The energy line ends with the move the goal_change made, not "kept".
    const body = find(raised(addDays(TODAY, -1), -0.1), "gain.energy")?.body.vi;
    expect(body).toContain("Forge tăng mục tiêu 150 kcal/ngày từ tuần này.");
    expect(find(raised(addDays(TODAY, -21), -0.1), "gain.energy")?.body.vi).toContain(
      "Forge giữ nguyên mục tiêu.",
    );
    // The long stretch between two scans likewise.
    const sw = { day: "2026-11-03", fromRatePct: 0.25, fromKcal: 2800, toKcal: 2950 };
    expect(scanLongWindow([APR, NOV], 0.5, { today: TODAY, rateSwitch: sw })?.expectedKg).toBe(3.9);
    expect(scanLongWindow([APR, NOV], 0.5, { today: TODAY })?.expectedKg).toBe(7.8);
  });

  it("offers the faster rate on a man's fresh scan, else on the BMI (§5.8)", () => {
    const fresh = { ...NOV, pbf: 22 };
    const old = { ...NOV, measuredAt: "2026-01-05T07:00:00+07:00", pbf: 10 };
    const action = (scans: InBodyScan[], over: Partial<BodyAnalysisInput["profile"]>) =>
      met({ scans, profile: { ...input().profile, ...over }, weighIns: line(28, -0.1) }).targets
        .rateAction;
    // 56 kg at 172 cm is BMI 18.9.
    expect(action([fresh], {})).toBeNull(); // 22 % is over his 15 %
    expect(action([fresh], { sex: "female" })).not.toBeNull(); // his line says nothing of hers
    expect(action([old], {})).not.toBeNull(); // a scan months old gives way to the BMI
    expect(action([old], { heightCm: 150 })).toBeNull(); // BMI 24.9
  });

  it("keeps every gain title and first sentence free of digits and jargon", () => {
    const below = line(28, -0.1);
    const all = [
      OWNER,
      met({ weighIns: below, foodDays: food(2000), steps: { avg: 9000, prevAvg: 4000 } }),
      met({ weighIns: below, foodDays: food(2300) }),
      met({ weighIns: below, foodDays: food(2400) }),
      met({ weighIns: below, foodDays: food(2400, 120, 5) }),
      met({ weighIns: line(28, -0.5), foodDays: food(2000) }),
      met({ weighIns: line(28, -0.5), foodDays: food(2300) }),
      met({ weighIns: line(28, -0.5), foodDays: food(2400) }),
      met({ weighIns: line(28, -0.5), foodDays: food(2400, 120, 5) }),
      met({ weighIns: line(35, 0.8) }),
      met({ weighIns: line(10, 0), scans: [] }),
      met({
        foodDays: food(2450, 60),
        sleep: nights(300),
        training: training({ weeks: weeks(2) }),
      }),
      met({ foodDays: food(2450, 85), sleep: nights(400) }),
      met({ training: training({ rir: [5, 5, 5], basePlanned: { chest: 8 } }) }),
      met({
        foodDays: food(2450, 120, 28),
        targets: { ...input().targets, maintenanceKcal: 3000 },
      }),
      met(),
    ];
    const gainIds = new Set(
      all.flatMap((a) => a.findings.filter((f) => f.area === "gain").map((f) => f.id)),
    );
    expect([...gainIds].sort()).toEqual(
      [
        "gain.effort",
        "gain.energy",
        "gain.logs",
        "gain.plan_low",
        "gain.protein",
        "gain.ready",
        "gain.sessions",
        "gain.sleep",
        "gain.steps",
        "gain.weigh",
      ].sort(),
    );
    for (const a of all) {
      expect(a.headline.vi + a.headline.en).not.toMatch(/\d/);
      for (const f of a.findings.filter((f) => f.area === "gain")) {
        expect(f.title.vi + f.title.en, f.id).not.toMatch(/\d/);
        expect(sentences(f.body.vi)[0], f.id).not.toMatch(/\d/);
        expect(sentences(f.body.en)[0], f.id).not.toMatch(/\d/);
        for (const t of [f.title, f.body, f.brief].filter(Boolean))
          for (const s of [t?.vi, t?.en]) {
            expect(s, f.id).not.toMatch(JARGON_PATTERN);
            expect(s, f.id).not.toMatch(/\{\w+\}/);
          }
      }
    }
  });
});

describe("what the final review caught", () => {
  // A cut, then a gain: 66 kg on 1 Aug, 60 kg on 1 Nov.
  const CUT = [
    scanAt("2026-08-01T07:00:00+07:00", { weightKg: 66, fatFreeKg: 56, smmKg: 31, pbf: 15 }),
    scanAt("2026-11-01T07:00:00+07:00", { weightKg: 60, fatFreeKg: 54, smmKg: 30, pbf: 10 }),
  ];
  const onGain = (goalSwitch: string | null, over: Partial<BodyAnalysisInput> = {}) =>
    analyzeBody(input({ scans: CUT, targets: { ...input().targets, goalSwitch }, ...over }));

  it("never judges a cut as a failed gain, by scans or by weigh-ins", () => {
    const after = onGain("2026-10-20");
    expect(find(after, "gain.energy")).toBeUndefined();
    expect(after.gain).toMatchObject({ trend: "unknown", longWindow: null });
    expect(after.gain.checklist.weight).toBe("unknown");
    expect(after.targets.rateAction).toBeNull();
    expect(after.headline.vi).not.toContain("phần ăn dư");
    // The same two scans on a gain goal throughout do speak.
    const throughout = onGain(null);
    expect(find(throughout, "gain.energy")?.tone).toBe("act");
    expect(throughout.gain.checklist.weight).toBe("no");
    expect(throughout.targets.rateAction).not.toBeNull();
    expect(onGain("2026-08-01").gain.longWindow).not.toBeNull();

    // 28 days falling, the goal switched 10 days ago: not "losing" for the weigh-ins of the cut.
    const falling = { weighIns: line(28, -0.5), scans: [] };
    expect(onGain(null, falling).gain.trend).toBe("losing");
    const fresh = onGain(addDays(TODAY, -9), falling);
    expect(fresh.gain).toMatchObject({ trend: "unknown", status: "unclear" });
    expect(find(fresh, "gain.energy")).toBeUndefined();
    // It counts only the weigh-ins on this goal, and still asks for them.
    expect(find(fresh, "gain.weigh")?.body.vi).toContain("10 lần cân trong 10 ngày");
    expect(fresh.missing.map((m) => m.id)).toContain("missing.weigh");
    // A full window on the new goal is read as usual.
    expect(onGain(addDays(TODAY, -27), falling).gain.trend).toBe("losing");
  });

  it("says the weight fell when it did, and held still only when it did (§10.3)", () => {
    const opening = (a: BodyAnalysis, lang: "vi" | "en") =>
      sentences(find(a, "gain.energy")?.body[lang] ?? "")[0];
    expect(opening(onGain(null), "vi")).toBe(
      "Cân đã giảm nên không có phần ăn dư để xây cơ: đây là lý do chắc nhất cơ chưa tăng.",
    );
    expect(opening(onGain(null), "en")).toBe(
      "Your weight has dropped, so there's no surplus to build muscle with: this is the most likely reason muscle hasn't come.",
    );
    expect(find(onGain(null), "gain.energy")?.body.vi).toContain("cân giảm 6 kg");
    // Half the expected gain is the line either way: 60 kg over 13 weeks expects about 2 kg.
    const moved = (kg: number) =>
      opening(
        onGain(null, {
          scans: [CUT[0] as InBodyScan, { ...(CUT[1] as InBodyScan), weightKg: 66 + kg }],
        }),
        "vi",
      );
    expect(moved(-0.9)).toMatch(/^Cân gần như đứng yên/);
    expect(moved(-1.1)).toMatch(/^Cân đã giảm/);
    expect(moved(0.9)).toMatch(/^Cân gần như đứng yên/);
  });

  it("reads no long stretch and no headline from a scan past FOCUS.scanMaxAgeDays", () => {
    const pair = (newer: string) => [
      scanAt(addDays(newer, -90).concat("T07:00:00+07:00"), { weightKg: 57 }),
      scanAt(newer.concat("T07:00:00+07:00"), { weightKg: 56 }),
    ];
    const oldScans = analyzeBody(input({ scans: pair("2025-04-10") }));
    expect(scanLongWindow(pair("2025-04-10"), 0.25, { today: TODAY })).toBeNull();
    expect(oldScans.gain.longWindow).toBeNull();
    expect(oldScans.gain.checklist.weight).toBe("unknown");
    expect(find(oldScans, "gain.energy")).toBeUndefined();
    expect(oldScans.targets.rateAction).toBeNull();
    // 120 days still counts, 121 no longer.
    const window = (age: number) =>
      scanLongWindow(pair(addDays(TODAY, -age)), 0.25, { today: TODAY });
    expect(window(FOCUS.scanMaxAgeDays)).not.toBeNull();
    expect(window(FOCUS.scanMaxAgeDays + 1)).toBeNull();

    // The findings keep their reading, say its date, and leave the headline.
    const ffmi = find(oldScans, "mass.ffmi");
    expect(ffmi?.title.vi).toBe("Lượng cơ dưới trung bình");
    expect(ffmi?.brief).toBeUndefined();
    expect(sentences(ffmi?.body.vi ?? "").slice(0, 2)).toEqual([
      "Đây là số của một phiếu InBody đã cũ.",
      "Theo lần đo ngày 10/04/2025.",
    ]);
    expect(ffmi?.body.en).toContain("As of the scan on 10 Apr 2025.");
    expect(find(oldScans, "potential.lbm")?.body.vi).toContain("Theo lần đo ngày 10/04/2025.");
    expect(find(oldScans, "mass.fat")?.body.vi).toContain("Theo lần đo ngày 10/04/2025.");
    expect(oldScans.headline.vi).not.toContain("Lượng cơ");
    expect(oldScans.headline.vi + oldScans.headline.en).not.toMatch(/\d/);
    // A confirmed loss between two old scans is history, not today's headline.
    const lost = (d0: string, d1: string) => {
      const scans = [
        scanAt(`${d0}T07:00:00+07:00`, { fatFreeKg: 53, smmKg: 31 }),
        scanAt(`${d1}T07:00:00+07:00`),
      ];
      const arm = [
        { day: d0, cm: 32 },
        { day: d1, cm: 30 },
      ];
      const chest = [
        { day: d0, cm: 84 },
        { day: d1, cm: 80 },
      ];
      return find(analyzeBody(input({ scans, girths: { arm, chest } })), "change.scans");
    };
    expect(lost("2026-08-01", "2026-11-01")?.brief?.vi).toBe("cơ đã giảm");
    expect(lost("2025-01-10", "2025-04-10")).toMatchObject({
      tone: "watch",
      title: { vi: "Cơ đã giảm" },
    });
    expect(lost("2025-01-10", "2025-04-10")?.brief).toBeUndefined();
    // A fresh scan reads as today.
    expect(find(OWNER, "mass.ffmi")?.body.vi).not.toContain("Theo lần đo");
    expect(find(OWNER, "mass.ffmi")?.brief?.vi).toBe("lượng cơ dưới trung bình");
    // A large waist on today's tape stays today's, beside an old scan.
    const waisted = analyzeBody(
      input({
        scans: pair("2025-04-10"),
        girths: { ...OWNER_GIRTHS, waist: [{ day: TODAY, cm: 90 }] },
      }),
    );
    expect(find(waisted, "mass.visceral")?.brief?.vi).toBe("mỡ bụng cần theo dõi");
  });

  it("reads fat from one table: same title and tone as the InBody card", () => {
    const cases: Array<[Sex, number, number, Tone, string]> = [
      ["female", 30, 30, "good", "Mỡ trong khoảng khỏe mạnh"],
      ["female", 30, 19, "watch", "Mỡ thấp"],
      ["female", 30, 34, "watch", "Mỡ hơi cao"],
      ["female", 30, 40, "act", "Mỡ cao"],
      ["male", 23, 9.9, "good", "Mỡ trong khoảng khỏe mạnh"],
      ["male", 23, 7, "watch", "Mỡ thấp"],
      ["male", 23, 19.9, "good", "Mỡ trong khoảng khỏe mạnh"],
      ["male", 23, 20, "watch", "Mỡ hơi cao"],
      ["male", 23, 25, "act", "Mỡ cao"],
      ["male", 45, 10, "watch", "Mỡ thấp"], // the 40–59 band starts at 11
    ];
    for (const [sex, age, pbf, tone, title] of cases) {
      const scan = scanAt("2026-11-03T07:00:00+07:00", { pbf });
      const a = analyzeBody(input({ scans: [scan], profile: { ...input().profile, sex, age } }));
      const fat = find(a, "mass.fat");
      expect(fat, `${sex} ${age} ${pbf}`).toMatchObject({ tone, title: { vi: title } });
      expect(Boolean(fat?.brief)).toBe(tone !== "good");
      const card = evaluateInBody(
        [scan],
        { sex, age, heightCm: 172, goal: "gain", proteinGPerKg: 2 },
        null,
      )?.lines.find((l) => l.area === "fat");
      expect(card, `${sex} ${age} ${pbf}`).toMatchObject({ tone, titleVi: title });
    }
    const woman = find(
      analyzeBody(
        input({
          scans: [scanAt("2026-11-03T07:00:00+07:00", { pbf: 30 })],
          profile: { ...input().profile, sex: "female", age: 30 },
        }),
      ),
      "mass.fat",
    );
    expect(woman?.body.vi).toContain(
      "khoảng khỏe mạnh của nữ dưới 40 tuổi là 21–33%, máy InBody dùng 18–28%",
    );
    expect(woman?.body.en).toContain(
      "the healthy range for women under 40 is 21–33%, InBody uses 18–28%",
    );
  });

  it("calms a fat gain only inside the same table", () => {
    const line = (sex: Sex, pbf: number) => {
      const scans = [
        scanAt("2026-06-01T07:00:00+07:00", { pbf: pbf - 3, bodyFatKg: 5 }),
        scanAt("2026-11-01T07:00:00+07:00", { pbf, bodyFatKg: 8 }),
      ];
      const profile = { ...input().profile, sex, age: 30 };
      return find(analyzeBody(input({ scans, profile, girths: {} })), "change.scans")?.body.vi;
    };
    expect(line("female", 30)).toContain("Mỡ vẫn trong khoảng khỏe mạnh nên phần mỡ tăng");
    expect(line("female", 19)).toContain("Mỡ vẫn thấp nên phần mỡ tăng");
    expect(line("female", 34)).not.toContain("không đáng lo");
    expect(line("male", 19)).toContain("Mỡ vẫn trong khoảng khỏe mạnh nên phần mỡ tăng");
    expect(line("male", 20)).not.toContain("không đáng lo");
  });

  it("never calls protein under the 1.6 g/kg floor nearly enough", () => {
    const protein = (gkg: number) => find(met({ foodDays: food(2450, gkg * 56) }), "gain.protein");
    expect(protein(1.29)).toMatchObject({ tone: "act", title: { vi: "Đạm còn thấp" } });
    expect(protein(1.35)).toMatchObject({
      tone: "watch",
      title: { vi: "Đạm còn thấp" },
      brief: { vi: "đạm còn thấp" },
    });
    expect(protein(1.35)?.body.vi).toContain("dưới mức 1,6 g/kg (90 g)");
    expect(protein(1.59)?.title.vi).toBe("Đạm còn thấp");
    expect(protein(1.61)).toMatchObject({ tone: "watch", title: { vi: "Đạm đã gần đủ" } });
    expect(protein(1.79)?.title.vi).toBe("Đạm đã gần đủ");
    expect(protein(1.81)).toBeUndefined();
  });
});
