import { describe, expect, it } from "vitest";
import {
  addDays,
  evaluateInBody,
  type FoodDay,
  INBODY,
  type InBodyAdvice,
  type InBodyAdviceLine,
  type InBodyContext,
  type InBodyScan,
  inbodyConflicts,
  inbodyDraftSchema,
  inbodyLatestMs,
  inbodyStandard,
  JARGON_PATTERN,
  type ScanProteinLog,
  scanProteinLog,
} from "../src/index.ts";

/** The owner's sheet: InBody270, 3 Nov 2026 20:19 (printed 11.03.2026), 172 cm, 23, male. */
const NOV: InBodyScan = {
  id: "nov",
  measuredAt: "2026-11-03T20:19:00+07:00",
  device: "InBody270",
  weightKg: 56.1,
  smmKg: 28.5,
  pbf: 9.9,
  bodyFatKg: 5.6,
  totalBodyWaterL: 37.1,
  proteinKg: 10.1,
  mineralKg: 3.3,
  fatFreeKg: 50.5,
  bmrKcal: 1462,
  visceralLevel: 1,
  waistHip: 0.8,
  score: 71,
  smi: 7.4,
  lean: {
    rightArm: { kg: 2.63, pct: 98.4 },
    leftArm: { kg: 2.71, pct: 101.5 },
    trunk: { kg: 22.6, pct: 106.3 },
    rightLeg: { kg: 8.32, pct: 112.1 },
    leftLeg: { kg: 8.21, pct: 110.7 },
  },
  fat: {
    rightArm: { kg: 0.2, pct: 41.9 },
    leftArm: { kg: 0.2, pct: 35.7 },
    trunk: { kg: 1.9, pct: 46.5 },
    rightLeg: { kg: 1.1, pct: 67 },
    leftLeg: { kg: 1.1, pct: 66 },
  },
};

/** A scan read from a sheet's history strip: weight, muscle and fat % only. */
const stripScan = (id: string, measuredAt: string, weightKg: number, smmKg: number, pbf: number) =>
  ({
    id,
    measuredAt,
    device: null,
    weightKg,
    smmKg,
    pbf,
    bodyFatKg: null,
    totalBodyWaterL: null,
    proteinKg: null,
    mineralKg: null,
    fatFreeKg: null,
    bmrKcal: null,
    visceralLevel: null,
    waistHip: null,
    score: null,
    smi: null,
    lean: null,
    fat: null,
  }) satisfies InBodyScan;

/** The older column of the same sheet's history strip (22 Apr 2026 16:14). */
const APR = stripScan("apr", "2026-04-22T16:14:00+07:00", 57, 29.9, 7.2);
const OWNER: InBodyContext = { sex: "male", age: 23, heightCm: 172, goal: "gain" };
const UPPER = ["chest", "lats", "upper_back", "side_delts", "triceps", "biceps", "front_delts"];

const lean = (arms: [number, number], legs: [number, number], trunk = 100) => ({
  leftArm: { kg: 3, pct: arms[0] },
  rightArm: { kg: 3, pct: arms[1] },
  trunk: { kg: 24, pct: trunk },
  leftLeg: { kg: 9, pct: legs[0] },
  rightLeg: { kg: 9, pct: legs[1] },
});

function read(scans: InBodyScan[], ctx: InBodyContext = OWNER): InBodyAdvice {
  const advice = evaluateInBody(scans, ctx);
  if (!advice) throw new Error("no advice");
  return advice;
}
const only = (a: InBodyAdvice, area: InBodyAdviceLine["area"]) => {
  const lines = a.lines.filter((l) => l.area === area);
  expect(lines, area).toHaveLength(1);
  return lines[0] as InBodyAdviceLine;
};
const areas = (a: InBodyAdvice) => a.lines.map((l) => `${l.area}:${l.tone}`);

describe("evaluateInBody, the owner's two scans", () => {
  const advice = read([APR, NOV]);

  it("puts the upper body first: arms at 100 % of the device's normal, legs at 111 %", () => {
    expect(advice.focus).toEqual(UPPER);
    const balance = only(advice, "balance");
    expect(balance).toMatchObject({ tone: "act", titleVi: "Tay đang kém chân" });
    expect(balance.bodyVi).toContain("So với mức chuẩn của máy, cơ tay đạt 100% còn chân 111%");
    expect(balance.bodyEn).toContain(
      "Against the device's normal, arm muscle is at 100% and leg muscle at 111%",
    );
  });

  // The standard weight asks the owner for 4.8 kg more lean for 172 cm, so arms at 100 % cannot be
  // "of the standard for the height": the segment % is the device's own, base unnamed.
  it("words the segment % against the device's normal, never the height", () => {
    const lines = [
      ...advice.lines,
      ...read([{ ...NOV, lean: lean([108, 108], [96, 95]) }]).lines,
      ...read([{ ...NOV, lean: lean([100, 100], [102, 102]) }]).lines,
    ].filter((l) => l.area === "balance");
    expect(lines.map((l) => l.titleVi)).toEqual([
      "Tay đang kém chân",
      "Chân đang kém tay",
      "Tay chân cân đối",
    ]);
    for (const l of lines) {
      expect(l.bodyVi).toContain("mức chuẩn của máy");
      expect(l.bodyVi).not.toMatch(/chiều cao/i);
      expect(l.bodyEn).toContain("the device's normal");
      expect(l.bodyEn).not.toMatch(/height/i);
    }
  });

  it("reads muscle down since April as the finding; fat that rose within range is only context", () => {
    const trend = only(advice, "trend");
    // 9,9 % is inside the healthy range: the title and the headline name the muscle only.
    expect(trend).toMatchObject({ tone: "watch", titleVi: "Cơ giảm" });
    expect(advice.headlineVi).not.toContain("mỡ tăng");
    // The April column has no fat kg: 57.0 × 7.2 % = 4.1 kg.
    expect(trend.bodyVi).toContain(
      "Từ 22/04 đến 03/11: cơ từ 29,9 xuống 28,5 kg, mỡ từ 4,1 lên 5,6 kg (vẫn trong khoảng khỏe mạnh)",
    );
    expect(trend.bodyVi).toContain("ăn chưa đủ đạm hoặc tập chưa đủ số hiệp");
    expect(trend.bodyVi).toContain("lượng nước trong người");
    expect(trend.bodyVi).toContain("1,6 g đạm mỗi kg");
    expect(trend.bodyEn).toContain("From 22 Apr to 3 Nov: muscle went from 29.9 to 28.5 kg");
  });

  it("finds fat, visceral fat and the standard weight fine, limb muscle near the low mark", () => {
    expect(only(advice, "fat")).toMatchObject({ tone: "good" });
    expect(only(advice, "fat").bodyVi).toContain("Mỡ 9,9%, trong khoảng khỏe mạnh của nam dưới 40");
    expect(only(advice, "fat").bodyVi).toContain("(8 đến dưới 20%; máy InBody dùng 10–20%)");
    expect(only(advice, "fat").bodyVi).toContain("lệch 3–5 điểm");
    expect(only(advice, "visceral")).toMatchObject({ tone: "good", titleVi: "Mỡ nội tạng thấp" });
    const muscle = only(advice, "muscle");
    expect(muscle.tone).toBe("watch");
    expect(muscle.bodyVi).toContain("(SMI) 7,4 kg/m², chỉ trên mức thấp 7,0 của nam");
    const target = only(advice, "target");
    expect(target.tone).toBe("good");
    expect(target.bodyVi).toContain("chuẩn của người cao 172 cm), mốc của bạn là khoảng 65,1 kg");
    expect(target.bodyVi).toContain("thêm khoảng 4,8 kg nạc");
    expect(target.bodyVi).toContain("thêm khoảng 4,2 kg mỡ");
    expect(target.bodyVi).toContain("không phải đích phải đạt");
    expect(target.bodyEn).toContain("your mark is about 65.1 kg: about 4.8 kg more lean mass");
  });

  it("asks for the same clock and device next time (16:14 against 20:19)", () => {
    const water = only(advice, "water");
    expect(water.tone).toBe("watch");
    expect(water.bodyVi).toContain("Hai lần đo lúc 16:14 và 20:19.");
    expect(water.bodyVi).toContain("Lần sau nên đo buổi sáng");
  });

  it("orders lines by what to do first and heads them with the two most pressing", () => {
    expect(areas(advice)).toEqual([
      "balance:act",
      "trend:watch",
      "muscle:watch",
      "water:watch",
      "fat:good",
      "visceral:good",
      "target:good",
    ]);
    expect(advice.headlineVi).toBe("Tay đang kém chân; cơ giảm so với lần đo trước.");
    expect(advice.headlineEn).toBe("Arms lag the legs; muscle went down since the last scan.");
  });

  it("reproduces the sheet's Weight Control box: 65.1 kg, +4.8 kg lean, +4.2 kg fat", () => {
    expect(inbodyStandard(NOV, 172, "male")).toEqual({
      weightKg: 65.1,
      addLeanKg: 4.8,
      addFatKg: 4.2,
    });
  });

  it("never asks a body above the standard lean to lose lean: the mark rises with it", () => {
    // 56 kg lean at 170 cm is above the standard 54.0: kept, with 15 % fat on top.
    const big = { ...NOV, weightKg: 80, pbf: 30, bodyFatKg: 24, fatFreeKg: 56 };
    expect(inbodyStandard(big, 170, "male")).toEqual({
      weightKg: 65.9,
      addLeanKg: 0,
      addFatKg: -14.1,
    });
  });

  it("holds scans that pass the shared schema", () => {
    expect(inbodyDraftSchema.safeParse(NOV).success).toBe(true);
    expect(inbodyDraftSchema.safeParse(APR).success).toBe(true);
    // The owner's real sheet adds up; its strip column too.
    expect(inbodyConflicts(NOV)).toEqual([]);
    expect(inbodyConflicts(APR)).toEqual([]);
  });

  it("names the figures that cannot be one body", () => {
    expect(inbodyConflicts({ ...NOV, smmKg: 56.1 })).toEqual(["smmKg"]);
    // 70 % fat of 70 kg leaves 21 kg fat-free: 31 kg of muscle cannot fit.
    expect(inbodyConflicts({ ...APR, weightKg: 70, smmKg: 31, pbf: 70 })).toEqual(["smmKg"]);
    expect(inbodyConflicts({ ...NOV, bodyFatKg: 9 })).toEqual(
      expect.arrayContaining(["bodyFatKg", "pbf", "fatFreeKg", "totalBodyWaterL"]),
    );
    expect(inbodyConflicts({ ...NOV, totalBodyWaterL: 150 })).toEqual([
      "totalBodyWaterL",
      "proteinKg",
      "mineralKg",
      "bodyFatKg",
    ]);
    // Rounding on a real sheet stays inside: fat 0,3 kg off weight × fat % is still one body.
    expect(inbodyConflicts({ ...NOV, bodyFatKg: 5.85, fatFreeKg: 50.25 })).toEqual([]);
    expect(inbodyDraftSchema.safeParse({ ...NOV, smmKg: 0 }).success).toBe(false);
    expect(inbodyDraftSchema.safeParse({ ...NOV, smi: 0 }).success).toBe(false);
  });

  it("dates a scan from 2000 to the end of today, with a few hours for the device's clock", () => {
    for (const measuredAt of ["1900-01-01T08:00:00+07:00", "0026-11-03T08:00:00+07:00"])
      expect(inbodyDraftSchema.safeParse({ ...NOV, measuredAt }).success).toBe(false);
    expect(
      inbodyDraftSchema.safeParse({ ...NOV, measuredAt: "2000-01-01T00:00:00+07:00" }).success,
    ).toBe(true);
    const now = new Date("2026-11-04T05:21:00+07:00");
    expect(inbodyLatestMs(now)).toBe(Date.parse("2026-11-05T03:00:00+07:00"));
  });
});

describe("evaluateInBody, other bodies", () => {
  it("returns null without a scan", () => {
    expect(evaluateInBody([], OWNER)).toBeNull();
  });

  it("reads one scan alone: no change, no conditions", () => {
    const advice = read([NOV]);
    expect(areas(advice)).toEqual([
      "balance:act",
      "muscle:watch",
      "fat:good",
      "visceral:good",
      "target:good",
    ]);
    expect(advice.focus).toEqual(UPPER);
    expect(advice.headlineVi).toBe("Tay đang kém chân; cơ tay chân sát mức thấp.");
  });

  it("reads a scan from the history strip: fat and the standard only, no focus", () => {
    const advice = read([stripScan("x", "2026-11-03T20:19:00+07:00", 56.1, 28.5, 9.9)]);
    expect(areas(advice)).toEqual(["fat:good", "target:good"]);
    expect(advice.focus).toEqual([]);
    // Fat-free mass from weight and %: 56.1 - 5.55 = 50.55, so 4.8 kg of lean to the standard.
    expect(only(advice, "target").bodyVi).toContain("thêm khoảng 4,8 kg nạc");
    expect(advice.headlineVi).toBe("Các chỉ số đều ổn: cứ tập và ăn như hiện tại.");
  });

  it("computes the limb muscle index from the segments when the sheet has none", () => {
    const advice = read([{ ...NOV, smi: null }]);
    // (2.71 + 2.63 + 8.21 + 8.32) / 1.72² = 7.39.
    expect(only(advice, "muscle").bodyVi).toContain("(SMI) 7,4 kg/m²");
  });

  it("reads a woman's scan against women's ranges", () => {
    const woman: InBodyContext = { sex: "female", age: 30, heightCm: 158, goal: "recomp" };
    const scan: InBodyScan = {
      ...NOV,
      weightKg: 52,
      smmKg: 20.5,
      pbf: 30,
      bodyFatKg: 15.6,
      fatFreeKg: 36.4,
      smi: 5.9,
      visceralLevel: 4,
      waistHip: 0.84,
      lean: lean([96, 98], [100, 101]),
    };
    const advice = read([scan], woman);
    expect(only(advice, "fat").tone).toBe("good");
    expect(only(advice, "fat").bodyVi).toContain(
      "của nữ dưới 40 tuổi (21 đến dưới 33%; máy InBody dùng 18–28%)",
    );
    expect(only(advice, "muscle")).toMatchObject({ tone: "watch" });
    expect(only(advice, "muscle").bodyVi).toContain("mức thấp 5,7 của nữ");
    expect(only(advice, "visceral").tone).toBe("good");
    expect(only(advice, "balance")).toMatchObject({ tone: "good", titleVi: "Tay chân cân đối" });
    expect(advice.focus).toEqual([]);
    // 23 % fat is the women's standard: 22 × 1.58² = 54.9 kg.
    expect(only(advice, "target").bodyVi).toContain(
      "(mỡ 23%, nạc không dưới mức chuẩn của người cao 158 cm), mốc của bạn là khoảng 54,9 kg",
    );

    const over = read([{ ...scan, pbf: 35, bodyFatKg: 18.2 }], woman);
    expect(only(over, "fat")).toMatchObject({ tone: "watch", titleVi: "Mỡ hơi cao" });
  });

  it("flags a left-right gap with one-sided work and leaves the focus alone", () => {
    const advice = read([{ ...NOV, lean: lean([93, 101], [99, 100]) }]);
    expect(advice.focus).toEqual([]);
    const lines = advice.lines.filter((l) => l.area === "balance");
    expect(lines.map((l) => `${l.tone}:${l.titleVi}`)).toEqual([
      "watch:Hai bên trái phải lệch nhau",
      "good:Tay chân cân đối",
    ]);
    expect(lines[0]?.bodyVi).toContain("Tay trái 93%, tay phải 101%.");
    expect(lines[0]?.bodyVi).toContain("làm bên yếu trước");
  });

  it("moves the focus to the legs when they lag the arms", () => {
    const advice = read([{ ...NOV, lean: lean([108, 108], [96, 95]) }]);
    expect(advice.focus).toEqual(["quads", "hamstrings", "glutes", "calves"]);
    expect(only(advice, "balance")).toMatchObject({ tone: "act", titleVi: "Chân đang kém tay" });
  });

  it("keeps a gap under 8 points of the standard as balanced", () => {
    const advice = read([{ ...NOV, lean: lean([100, 100], [107.9, 107.9]) }]);
    expect(advice.focus).toEqual([]);
    expect(INBODY.limbGapPct).toBe(8);
  });

  it("compares with the latest scan at least 14 days older, never a closer one", () => {
    const oct = stripScan("oct", "2026-10-25T20:00:00+07:00", 56.4, 28.6, 9.7);
    expect(only(read([oct, APR, NOV]), "trend").bodyVi).toContain("Từ 22/04 đến 03/11");
    expect(read([oct, NOV]).lines.some((l) => l.area === "trend")).toBe(false);
    const sep = stripScan("sep", "2026-10-20T20:00:00+07:00", 56.4, 28.6, 9.7);
    expect(only(read([sep, NOV]), "trend").bodyVi).toContain("Từ 20/10 đến 03/11");
  });

  it("reads changes under 1 kg as the same, and names the year across a new year", () => {
    const dec = stripScan("dec", "2025-12-15T07:00:00+07:00", 56.5, 28.9, 9.5);
    const jan = { ...NOV, measuredAt: "2026-01-20T07:30:00+07:00" };
    const advice = read([dec, jan]);
    expect(only(advice, "trend")).toMatchObject({ tone: "good", titleVi: "Gần như không đổi" });
    expect(only(advice, "trend").bodyVi).toContain("Từ 15/12/2025 đến 20/01/2026");
    expect(only(advice, "trend").bodyEn).toContain("From 15 Dec 2025 to 20 Jan 2026");
    // Same morning hour: no conditions line.
    expect(advice.lines.some((l) => l.area === "water")).toBe(false);
  });

  it("praises muscle gained, and slows a gain that is mostly fat only once fat is above the range", () => {
    const before = stripScan("b", "2026-08-01T07:00:00+07:00", 54, 27, 9.5);
    const lean1 = read([before, NOV]);
    expect(only(lean1, "trend")).toMatchObject({ tone: "good", titleVi: "Cơ tăng" });
    // Mostly fat, but 15 % sits in the 8–20 % healthy range for a man under 40: nothing to fix.
    const fatty = { ...NOV, smmKg: 28.2, weightKg: 59.5, pbf: 15, bodyFatKg: 8.9 };
    expect(only(read([before, fatty]), "trend")).toMatchObject({
      tone: "good",
      titleVi: "Cơ tăng",
    });
    // The same gain ending at 21 %, over the range: slow down.
    const over = { ...fatty, weightKg: 64, pbf: 21, bodyFatKg: 13.4 };
    expect(only(read([before, over]), "trend")).toMatchObject({
      tone: "watch",
      titleVi: "Mỡ tăng nhanh hơn cơ",
    });
  });

  it("leaves fat that rose within the healthy range alone, unless the goal is to lose", () => {
    const before = stripScan("b", "2026-08-01T07:00:00+07:00", 55, 27.9, 9.5);
    const fatter = { ...NOV, smmKg: 28.2, weightKg: 58, pbf: 14, bodyFatKg: 8.1 };
    expect(only(read([before, fatter]), "trend")).toMatchObject({
      tone: "good",
      titleVi: "Mỡ tăng, vẫn trong khoảng khỏe mạnh",
    });
    expect(only(read([before, fatter], { ...OWNER, goal: "lose" }), "trend")).toMatchObject({
      tone: "watch",
      titleVi: "Mỡ tăng",
    });
    const over = { ...fatter, weightKg: 62, pbf: 22, bodyFatKg: 13.6 };
    expect(only(read([before, over]), "trend")).toMatchObject({
      tone: "watch",
      titleVi: "Mỡ tăng",
    });
  });

  it("does not let a muscle gain excuse fat that rose against a loss goal", () => {
    const before = stripScan("b", "2026-08-01T07:00:00+07:00", 55, 27.9, 9.5);
    const both = { ...NOV, smmKg: 28.9, weightKg: 59, pbf: 14, bodyFatKg: 8.3 };
    expect(only(read([before, both]), "trend")).toMatchObject({ tone: "good", titleVi: "Cơ tăng" });
    const lose = read([before, both], { ...OWNER, goal: "lose" });
    expect(only(lose, "trend")).toMatchObject({ tone: "watch", titleVi: "Cơ tăng, mỡ cũng tăng" });
    expect(only(lose, "trend").bodyVi).toContain("đi ngược mục tiêu giảm cân");
    expect(lose?.headlineVi).not.toBe("Các chỉ số đều ổn: cứ tập và ăn như hiện tại.");
  });

  it("shows % body fat cut, never rounded up, and says the range up to under its edge", () => {
    const at = (pbf: number, sex: "male" | "female" = "male") =>
      only(read([{ ...NOV, pbf }], { ...OWNER, sex }), "fat");
    // 19,96 is inside 8 to under 20: shown 19,9 %, never "20 %, in the range".
    expect(at(19.96)).toMatchObject({ tone: "good" });
    expect(at(19.96).bodyVi).toContain("Mỡ 19,9%, trong khoảng khỏe mạnh");
    // 20 itself is the first value over, and the range says so.
    expect(at(20)).toMatchObject({ tone: "watch", titleVi: "Mỡ hơi cao" });
    expect(at(20).bodyVi).toContain(
      "Mỡ 20%, trên khoảng khỏe mạnh của nam dưới 40 tuổi (8 đến dưới 20%;",
    );
    expect(at(20).bodyEn).toContain("(8 to under 20%;");
    // The obese edge and a woman's edges read the same way.
    expect(at(24.96)).toMatchObject({ tone: "watch" });
    expect(at(24.96).bodyVi).toContain("Mỡ 24,9%");
    expect(at(25)).toMatchObject({ tone: "act", titleVi: "Mỡ cao" });
    expect(at(33, "female")).toMatchObject({ tone: "watch" });
    expect(at(32.96, "female")).toMatchObject({ tone: "good" });
  });

  it("says muscle often goes with the weight on a loss, with more protein", () => {
    const before = stripScan("b", "2026-08-01T07:00:00+07:00", 60, 30, 12);
    const advice = read([before, NOV], { ...OWNER, goal: "lose" });
    expect(only(advice, "trend")).toMatchObject({ tone: "watch", titleVi: "Cơ giảm theo cân" });
    expect(only(advice, "trend").bodyVi).toContain("2 g đạm mỗi kg");
  });

  describe("holds the muscle line against the meal log", () => {
    const logged = (proteinLog: ScanProteinLog, goal: InBodyContext["goal"] = "gain") =>
      only(read([APR, NOV], { ...OWNER, goal, proteinLog }), "trend");
    const dropped = stripScan("b", "2026-08-01T07:00:00+07:00", 57, 30, 9.9);

    it("does not blame protein the log shows was eaten", () => {
      const line = logged({ mark: "ok", loggedFrom: null });
      expect(line).toMatchObject({ tone: "watch", titleVi: "Cơ giảm" });
      expect(line.bodyVi).toContain("Nhật ký ăn cho thấy bạn ăn đủ đạm trong khoảng này.");
      expect(line.bodyVi).toContain("Có thể do tập chưa đủ số hiệp");
      expect(line.bodyVi).not.toContain("chưa đủ đạm");
      expect(line.bodyVi).not.toContain("g đạm mỗi kg");
      expect(line.bodyEn).toContain("Your meal logs show enough protein");
      expect(line.bodyEn).not.toContain("too little protein");
      expect(line.bodyEn).not.toContain("g of protein per kg");
    });

    it("says what the log cannot speak for when it starts after the older scan", () => {
      const line = logged({ mark: "ok", loggedFrom: "2026-08-12" });
      expect(line.bodyVi).toContain(
        "Nhật ký ăn của Forge bắt đầu từ 12/08, sau lần đo 22/04, nên đoạn trước đó chưa rõ; từ 12/08 bạn ăn đủ đạm.",
      );
      expect(line.bodyEn).toContain("Forge's meal logs start on 12 Aug, after the 22 Apr scan");
      expect(line.bodyVi).not.toContain("g đạm mỗi kg");
    });

    it("does not guess with no log, and keeps the protein line", () => {
      const line = logged({ mark: "unlogged", loggedFrom: null });
      expect(line.bodyVi).toContain("Forge chưa có đủ nhật ký ăn của khoảng này");
      expect(line.bodyVi).toContain("có thể do ăn chưa đủ đạm");
      expect(line.bodyVi).not.toContain("Nhiều khả năng");
      expect(line.bodyVi).toContain("1,6 g đạm mỗi kg");
      expect(line.bodyEn).toContain("Forge has too few meal logs");
    });

    it("keeps naming protein when the log shows it low", () => {
      const line = logged({ mark: "low", loggedFrom: null });
      expect(line.bodyVi).toContain("Nhiều khả năng do ăn chưa đủ đạm");
      expect(line.bodyVi).toContain("1,6 g đạm mỗi kg");
    });

    it("reads the fat-steady line the same way, leaving food as a cause", () => {
      const proteinLog: ScanProteinLog = { mark: "ok", loggedFrom: null };
      const line = only(read([dropped, NOV], { ...OWNER, proteinLog }), "trend");
      expect(line.bodyVi).toContain("Có thể do ăn chưa đủ calo hoặc tập ít đi");
      expect(line.bodyVi).not.toContain("nhất là đạm");
      expect(line.bodyEn).toContain("It may be too little food or less training");
    });

    it("prescribes no protein on a loss either when the log shows enough", () => {
      const before = stripScan("b", "2026-08-01T07:00:00+07:00", 60, 30, 12);
      const lose = (proteinLog: ScanProteinLog) =>
        only(read([before, NOV], { ...OWNER, goal: "lose", proteinLog }), "trend");
      const line = lose({ mark: "ok", loggedFrom: null });
      expect(line.titleVi).toBe("Cơ giảm theo cân");
      expect(line.bodyVi).toContain("Nhật ký ăn cho thấy bạn ăn đủ đạm trong khoảng này.");
      expect(line.bodyVi).toContain("Cứ giữ mức đạm này");
      expect(line.bodyVi).not.toContain("g đạm mỗi kg");
      expect(line.bodyEn).not.toContain("g of protein per kg");
      // A log that shows too little, or none, keeps the advice.
      expect(lose({ mark: "low", loggedFrom: null }).bodyVi).toContain("2 g đạm mỗi kg");
      expect(lose({ mark: "unlogged", loggedFrom: null }).bodyVi).toContain("2 g đạm mỗi kg");
    });
  });

  describe("under a kidney limit", () => {
    const logs: (ScanProteinLog | undefined)[] = [
      undefined,
      { mark: "low", loggedFrom: null },
      { mark: "unlogged", loggedFrom: null },
      { mark: "ok", loggedFrom: null },
    ];
    const loss = stripScan("b", "2026-08-01T07:00:00+07:00", 60, 30, 12);
    const fatUp = stripScan("b", "2026-08-01T07:00:00+07:00", 57, 30, 9.9);

    it("never prescribes or blames protein on any muscle line, whatever the log", () => {
      for (const proteinLog of logs)
        for (const [scan, goal] of [
          [loss, "lose"],
          [fatUp, "gain"],
          [fatUp, "lose"],
          [APR, "gain"],
          [APR, "recomp"],
        ] as const) {
          const line = only(
            read([scan, NOV], { ...OWNER, goal, proteinLog, noHighProtein: true }),
            "trend",
          );
          const said = `${scan.id} ${goal} ${proteinLog?.mark}: ${line.bodyVi}`;
          expect(line.bodyVi, said).toContain("Forge không khuyên ăn thêm đạm");
          expect(line.bodyVi, said).not.toMatch(/g đạm mỗi kg|chưa đủ đạm|nhất là đạm/);
          expect(line.bodyEn, said).toContain("does not advise eating more of it");
          expect(line.bodyEn, said).not.toMatch(
            /g of protein per kg|too little protein|protein above all/,
          );
        }
    });

    it("leaves protein out of the low limb muscle line too", () => {
      const low = { ...NOV, smi: 5.9 };
      expect(only(read([low]), "muscle").bodyVi).toContain("ăn đủ đạm");
      const line = only(read([low], { ...OWNER, noHighProtein: true }), "muscle");
      expect(line.bodyVi).not.toContain("đạm");
      expect(line.bodyEn).not.toContain("protein");
    });
  });

  it("leaves out the clock of a history row read with no time (dated 00:00)", () => {
    const noTime = stripScan("old", "2026-10-01T00:00:00+07:00", 57, 29.9, 7.2);
    expect(read([noTime, NOV]).lines.map((l) => l.area)).not.toContain("water");
    // A strip row with its time printed is still compared.
    const timed = stripScan("old", "2026-10-01T16:14:00+07:00", 57, 29.9, 7.2);
    expect(only(read([timed, NOV]), "water").bodyVi).toContain("Hai lần đo lúc 16:14 và 20:19.");
  });

  it("names a different device as a reason the two scans are hard to compare", () => {
    const before = {
      ...NOV,
      id: "b",
      measuredAt: "2026-09-01T20:00:00+07:00",
      device: "InBody 570",
    };
    const water = only(read([before, NOV]), "water");
    expect(water.bodyVi).toContain("hai máy khác nhau (InBody 570 và InBody270)");
    expect(water.bodyVi).not.toContain("Hai lần đo lúc");
  });

  it("reads one model however the sheet prints it: [InBody270] is InBody 270", () => {
    // A month apart and 19 minutes apart on the clock: only a device mismatch could add the line.
    const before = {
      ...NOV,
      id: "b",
      measuredAt: "2026-10-01T20:00:00+07:00",
      device: "[InBody270]",
    };
    const advice = read([before, { ...NOV, device: "InBody 270" }]);
    expect(advice.lines.some((l) => l.area === "trend")).toBe(true);
    expect(advice.lines.some((l) => l.area === "water")).toBe(false);
  });

  it("words low muscle, high fat and belly fat as findings, never as a disease", () => {
    const ctx: InBodyContext = { sex: "male", age: 45, heightCm: 170, goal: "recomp" };
    const scan: InBodyScan = {
      ...NOV,
      weightKg: 80,
      smmKg: 27,
      pbf: 30,
      bodyFatKg: 24,
      fatFreeKg: 56,
      smi: 6.6,
      visceralLevel: 16,
      waistHip: 0.97,
      lean: lean([95, 96], [98, 99]),
    };
    const advice = read([scan], ctx);
    expect(only(advice, "muscle")).toMatchObject({ tone: "act", titleVi: "Cơ tay chân còn ít" });
    expect(only(advice, "fat")).toMatchObject({ tone: "act", titleVi: "Mỡ cao" });
    expect(only(advice, "fat").bodyVi).toContain("nam 40–59 tuổi (11 đến dưới 22%");
    const visceral = only(advice, "visceral");
    expect(visceral).toMatchObject({ tone: "act", titleVi: "Mỡ nội tạng cao" });
    expect(visceral.bodyVi).toContain("Tỉ lệ eo/hông 0,97, từ 0,90 trở lên là mỡ bụng nhiều.");
    // Low muscle: the mark keeps the lean and only takes fat off.
    expect(only(advice, "target").bodyVi).toContain(
      "mốc của bạn là khoảng 65,9 kg: giữ nguyên nạc (phần không phải mỡ) và bớt khoảng 14,1 kg mỡ",
    );
    for (const text of advice.lines.map((l) => l.bodyVi)) expect(text).not.toMatch(/bệnh/i);

    const belly = read([{ ...scan, visceralLevel: null, pbf: 18, bodyFatKg: 14.4 }], ctx);
    expect(only(belly, "visceral")).toMatchObject({ tone: "watch", titleVi: "Mỡ bụng nhiều" });
  });

  it("questions a weight-loss goal for a lean body under the standard", () => {
    const advice = read([NOV], { ...OWNER, goal: "lose" });
    const target = only(advice, "target");
    expect(target.tone).toBe("watch");
    expect(target.bodyVi).toContain("nên cân nhắc đổi mục tiêu sang tăng cơ");
  });

  it("keeps figures out of titles and headlines, and banned words out of every line", () => {
    const ctx: InBodyContext = { sex: "male", age: 45, heightCm: 170, goal: "lose" };
    const many = [
      read([APR, NOV]),
      read([NOV], { ...OWNER, goal: "lose" }),
      read([{ ...NOV, lean: lean([93, 101], [96, 95]), visceralLevel: 12, pbf: 23 }], ctx),
      read([stripScan("y", "2026-11-01T07:00:00+07:00", 80, 30, 26)], ctx),
    ];
    for (const a of many) {
      for (const short of [
        a.headlineVi,
        a.headlineEn,
        ...a.lines.flatMap((l) => [l.titleVi, l.titleEn]),
      ])
        expect(short).not.toMatch(/\d/);
      for (const text of [a.headlineVi, ...a.lines.flatMap((l) => [l.titleVi, l.bodyVi])])
        expect(text).not.toMatch(JARGON_PATTERN);
    }
  });
});

describe("scanProteinLog", () => {
  const FROM = "2026-10-01";
  const TO = "2026-10-29"; // 28 days apart
  const day = (i: number, proteinG: number | null, base = FROM): FoodDay => ({
    day: addDays(base, i),
    kcal: proteinG === null ? null : 2500,
    proteinG,
    approx: false,
    targetKcal: 2500,
    targetProteinG: 100,
  });
  const run = (n: number, proteinG: number | null, base = FROM) =>
    Array.from({ length: n }, (_, i) => day(i, proteinG, base));

  it("says nothing without a log, or with one too thin from its own first day on", () => {
    expect(scanProteinLog([], FROM, TO)).toEqual({ mark: "unlogged", loggedFrom: null });
    expect(scanProteinLog(run(28, null), FROM, TO).mark).toBe("unlogged");
    // Every third day: under 4 days in 7.
    const sparse = run(28, 120).filter((_, i) => i % 3 === 0);
    expect(scanProteinLog(sparse, FROM, TO).mark).toBe("unlogged");
  });

  it("clears or blames nothing on under 4 logged days, however short their own span", () => {
    for (const proteinG of [150, 10]) {
      for (const days of [
        [day(0, proteinG, "2026-10-29")],
        [day(0, proteinG, "2026-10-28")],
        run(3, proteinG, "2026-10-27"),
      ])
        expect(scanProteinLog(days, FROM, TO)).toEqual({ mark: "unlogged", loggedFrom: null });
      expect(scanProteinLog(run(4, proteinG, "2026-10-26"), FROM, TO).mark).not.toBe("unlogged");
    }
  });

  it("holds protein to the week check's bar of the target", () => {
    expect(scanProteinLog(run(28, 90), FROM, TO)).toEqual({ mark: "ok", loggedFrom: null });
    expect(scanProteinLog(run(28, 89), FROM, TO)).toEqual({ mark: "low", loggedFrom: null });
    // Logged on 4 days in 7 covers the span.
    expect(scanProteinLog(run(16, 100), FROM, TO)).toEqual({ mark: "ok", loggedFrom: null });
  });

  it("names the day the log starts when it does not cover the span", () => {
    expect(scanProteinLog(run(10, 100, "2026-10-19"), FROM, TO)).toEqual({
      mark: "ok",
      loggedFrom: "2026-10-19",
    });
    expect(scanProteinLog(run(10, 50, "2026-10-19"), FROM, TO)).toEqual({
      mark: "low",
      loggedFrom: "2026-10-19",
    });
  });
});
