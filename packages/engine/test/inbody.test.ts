import { describe, expect, it } from "vitest";
import {
  addDays,
  changeLevel,
  compareScans,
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
  limbGap,
  type ProgressLift,
  partOf,
  type ScanProteinLog,
  scanProteinLog,
} from "../src/index.ts";
import { APR, NOV, stripScan } from "./fixtures.ts";

const OWNER: InBodyContext = {
  sex: "male",
  age: 23,
  heightCm: 172,
  goal: "gain",
  proteinGPerKg: 2,
};
const UPPER = ["chest", "lats", "upper_back", "side_delts", "triceps", "biceps", "front_delts"];

const lean = (arms: [number, number], legs: [number, number], trunk = 100) => ({
  leftArm: { kg: 3, pct: arms[0] },
  rightArm: { kg: 3, pct: arms[1] },
  trunk: { kg: 24, pct: trunk },
  leftLeg: { kg: 9, pct: legs[0] },
  rightLeg: { kg: 9, pct: legs[1] },
});

type Backing = Pick<Parameters<typeof compareScans>[0], "girths" | "lifts">;
const NO_BACKING: Backing = { girths: {}, lifts: [] };
function read(
  scans: InBodyScan[],
  ctx: InBodyContext = OWNER,
  backing: Backing = NO_BACKING,
): InBodyAdvice {
  const advice = evaluateInBody(scans, ctx, compareScans({ scans, ...backing }));
  if (!advice) throw new Error("no advice");
  return advice;
}
const only = (a: InBodyAdvice, area: InBodyAdviceLine["area"]) => {
  const lines = a.lines.filter((l) => l.area === area);
  expect(lines, area).toHaveLength(1);
  return lines[0] as InBodyAdviceLine;
};
const areas = (a: InBodyAdvice) => a.lines.map((l) => `${l.area}:${l.tone}`);
/** A scan's limb muscle in kg, the first figure the left-right gap reads. */
const limbKg = (left: number, right: number) => ({
  left: { kg: left, pct: 100 },
  right: { kg: right, pct: 100 },
});
const armKg = (left: number, right: number) => {
  const { left: leftArm, right: rightArm } = limbKg(left, right);
  return { ...lean([100, 100], [100, 100]), leftArm, rightArm };
};
const legKg = (left: number, right: number) => {
  const { left: leftLeg, right: rightLeg } = limbKg(left, right);
  return { ...lean([100, 100], [100, 100]), leftLeg, rightLeg };
};
const sideTitle = (a: InBodyAdvice) =>
  a.lines.filter((l) => /Hai bên/.test(l.titleVi)).map((l) => l.titleVi)[0] ?? null;
/** Two standard scans 94 days apart (07:00 and 07:30, one model): a change can be certain. */
const AM0 = {
  ...stripScan("am0", "2026-08-01T07:00:00+07:00", 55, 28.5, 9.9),
  device: "InBody270",
};
const AM1 = { ...NOV, measuredAt: "2026-11-03T07:30:00+07:00" };
/** A main lift moved by this share between the two standard scans: what confirms a change. */
const liftMoved = (share: number): Backing => ({
  girths: {},
  lifts: [
    {
      exerciseId: "bench",
      nameVi: "Đẩy ngực",
      points: [
        { day: "2026-08-01", e1rm: 100 },
        { day: "2026-11-03", e1rm: 100 * (1 + share) },
      ],
      next: null,
      reason: {} as ProgressLift["reason"],
    },
  ],
});
const BACKED_UP = liftMoved(0.1);
const BACKED_DOWN = liftMoved(-0.1);
const TO_WATCH_VI = "Vài chỉ số nên theo dõi thêm.";

describe("evaluateInBody, the owner's two scans", () => {
  const advice = read([APR, NOV]);

  it("reads arms at 100 % and legs at 111 % as a maybe: the scan was at 20:19 (§15 item 4)", () => {
    const balance = only(advice, "balance");
    expect(balance).toMatchObject({
      tone: "watch",
      titleVi: "Có thể tay đang kém chân",
      titleEn: "Your arms may lag your legs",
    });
    expect(balance.bodyVi).toContain("So với mức chuẩn của máy, cơ tay đạt 100% còn chân 111%");
    expect(balance.bodyEn).toContain(
      "Against the device's normal, arm muscle is at 100% and leg muscle at 111%",
    );
    expect(balance.bodyVi).toContain("Lần đo vào buổi tối nên một phần có thể do nước dồn");
    expect(balance.bodyEn).toContain("The scan was in the evening");
    // InBody alone adds no sets (§1.2): the card leads to the analysis's priorities.
    expect(balance.bodyVi).toContain("xem phần ưu tiên ở Phân tích cơ thể");
    expect(balance.bodyVi).not.toContain("Nên thêm hiệp");
    expect(advice.headlineVi).not.toMatch(/kém chân/);
  });

  it("is sure of a limb gap only on a morning scan, and never adds sets", () => {
    const morning = read([AM1]);
    expect(only(morning, "balance")).toMatchObject({
      tone: "watch",
      titleVi: "Tay đang kém chân",
      titleEn: "Your arms lag your legs",
    });
    expect(only(morning, "balance").bodyVi).not.toContain("nước dồn");
    expect(only(morning, "balance").bodyVi).not.toContain("Nên thêm hiệp");
    expect(morning.headlineVi).toBe("Tay đang kém chân.");
    const legs = lean([108, 108], [96, 95]);
    const legsAm = read([{ ...AM1, lean: legs }]);
    expect(only(legsAm, "balance").titleVi).toBe("Chân đang kém tay");
    expect(legsAm.headlineVi).toBe("Chân đang kém tay.");
    const legsPm = read([{ ...NOV, lean: legs }]);
    expect(only(legsPm, "balance")).toMatchObject({
      tone: "watch",
      titleVi: "Có thể chân đang kém tay",
    });
    expect(only(legsPm, "balance").bodyVi).toContain("chân có thể còn kém hơn số này");
    expect(only(legsPm, "balance").bodyVi).not.toContain("Nên thêm hiệp");
    expect(legsPm.headlineVi).toBe(TO_WATCH_VI);
    // After the morning, before the evening: said as such.
    const noon = read([{ ...NOV, measuredAt: "2026-11-03T12:00:00+07:00" }]);
    expect(only(noon, "balance").bodyVi).toContain("Lần đo muộn hơn giờ đo chuẩn buổi sáng");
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
      "Có thể tay đang kém chân",
      "Có thể chân đang kém tay",
      "Tay chân cân đối",
    ]);
    for (const l of lines) {
      expect(l.bodyVi).toContain("mức chuẩn của máy");
      expect(l.bodyVi).not.toMatch(/chiều cao/i);
      expect(l.bodyEn).toContain("the device's normal");
      expect(l.bodyEn).not.toMatch(/height/i);
    }
  });

  it("reads muscle down since April as a maybe; fat that rose within range is only context", () => {
    const trend = only(advice, "trend");
    // Lean −2.4 is past its MDC95 and muscle −1.4 at it, but the clocks are 4 hours apart.
    expect(trend).toMatchObject({
      tone: "watch",
      titleVi: "Có thể đã giảm một ít cơ, chưa chắc",
      titleEn: "Possibly a little muscle lost, not certain",
    });
    // 9,9 % is inside the healthy range: the title and the headline name the muscle only.
    expect(advice.headlineVi).not.toContain("mỡ tăng");
    // The April column has no fat kg: 57.0 × 7.2 % = 4.1 kg.
    expect(trend.bodyVi).toContain(
      "Từ 22/04 đến 03/11: cơ từ 29,9 xuống 28,5 kg, khối nạc giảm khoảng 2,4 kg, mỡ từ 4,1 lên 5,6 kg (vẫn trong khoảng khỏe mạnh). Hai lần đo khác giờ, nên chưa chắc là thật.",
    );
    // §15 item 5: about +50 kcal a day, so not from undereating.
    expect(trend.bodyVi).toContain(
      "Năng lượng tính ra gần cân bằng (khoảng 50 kcal/ngày), nên đây không phải do ăn thiếu.",
    );
    expect(trend.bodyEn).toContain("lean mass down about 2.4 kg");
    expect(trend.bodyVi).toContain(
      "Nếu đúng vậy, nhiều khả năng do ăn chưa đủ đạm hoặc tập chưa đủ số hiệp",
    );
    expect(trend.bodyVi).toContain("lượng nước trong người");
    expect(trend.bodyVi).toContain("2 g đạm mỗi kg");
    expect(trend.bodyEn).toContain("From 22 Apr to 3 Nov: muscle went from 29.9 to 28.5 kg");
    expect(trend.bodyEn).toContain(
      "The scans were at different times of day, so it may not be real.",
    );
  });

  it("finds fat, visceral fat, limb muscle against Vietnamese peers and the standard weight fine", () => {
    expect(only(advice, "fat")).toMatchObject({ tone: "good" });
    expect(only(advice, "fat").bodyVi).toContain("Mỡ 9,9%, trong khoảng khỏe mạnh của nam dưới 40");
    expect(only(advice, "fat").bodyVi).toContain("(8 đến dưới 20%; máy InBody dùng 10–20%)");
    expect(only(advice, "fat").bodyVi).toContain("lệch 3–5 điểm");
    expect(only(advice, "visceral")).toMatchObject({ tone: "good", titleVi: "Mỡ nội tạng thấp" });
    // 7.4 is about P54 of Vietnamese men 18–29 (P50 7.3): no alarm, and no headline.
    const muscle = only(advice, "muscle");
    expect(muscle).toMatchObject({ tone: "good", titleVi: "Cơ tay chân ở mức trung bình" });
    expect(muscle.bodyVi).toContain(
      "(SMI) 7,4 kg/m², gần mức giữa (7,3) của nam 18–29 tuổi trong một nghiên cứu ở Việt Nam, và trên mức sàn 7,0",
    );
    expect(muscle.bodyVi).toContain("chỉ gần đúng, khoảng ± 0,7");
    expect(muscle.bodyEn).toContain("near the middle (7.3) for men aged 18–29");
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
    expect(water.bodyVi).toContain("máy có thể lệch khoảng 1,4 kg cơ và 2 kg mỡ");
    expect(water.bodyEn).toContain("off by about 1.4 kg of muscle and 2 kg of fat");
    expect(water.bodyVi).toContain("Lần sau nên đo buổi sáng");
  });

  it("orders lines by what to do first and heads them with the two most pressing", () => {
    expect(areas(advice)).toEqual([
      "trend:watch",
      "balance:watch",
      "water:watch",
      "muscle:good",
      "fat:good",
      "visceral:good",
      "target:good",
    ]);
    // A maybe stays out of the headline, as on the analysis page.
    expect(advice.headlineVi).toBe(TO_WATCH_VI);
    expect(advice.headlineEn).toBe("A few readings are worth keeping an eye on.");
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
    expect(evaluateInBody([], OWNER, null)).toBeNull();
  });

  it("reads one scan alone: no change, no conditions", () => {
    const advice = read([NOV]);
    expect(areas(advice)).toEqual([
      "balance:watch",
      "muscle:good",
      "fat:good",
      "visceral:good",
      "target:good",
    ]);
    expect(advice.focus).toEqual(UPPER);
    expect(advice.headlineVi).toBe(TO_WATCH_VI);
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
    const woman: InBodyContext = {
      sex: "female",
      age: 30,
      heightCm: 158,
      goal: "recomp",
      proteinGPerKg: 1.6,
    };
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
    // 5.9 is over P75 (5.8) of Vietnamese women 30–39.
    expect(only(advice, "muscle")).toMatchObject({
      tone: "good",
      titleVi: "Cơ tay chân trên trung bình",
    });
    expect(only(advice, "muscle").bodyVi).toContain("trên mức giữa (5,4) của nữ 30–39 tuổi");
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

  it("reads a slight left-right gap with one-sided work, no extra sets, no headline, no focus", () => {
    const advice = read([{ ...NOV, lean: armKg(3.2, 2.9) }]);
    expect(advice.focus).toEqual([]);
    const lines = advice.lines.filter((l) => l.area === "balance");
    expect(lines.map((l) => `${l.tone}:${l.titleVi}`)).toEqual([
      "watch:Hai bên trái phải hơi lệch",
      "good:Tay chân cân đối",
    ]);
    expect(lines[0]?.bodyVi).toContain("Tay trái 3,2 kg, tay phải 2,9 kg, lệch khoảng 9%.");
    expect(lines[0]?.bodyVi).toContain("không cần thêm hiệp");
    expect(lines[0]?.bodyVi).toContain("làm bên yếu trước");
    expect(lines[0]?.bodyVi).toContain("Tay thuận");
    expect(advice.headlineVi).toBe(TO_WATCH_VI);
  });

  it("asks about an injury before anything else on a marked gap", () => {
    const advice = read([{ ...NOV, lean: legKg(9, 8.5) }]);
    const line = advice.lines.find((l) => l.titleVi === "Hai bên trái phải lệch nhiều");
    expect(line?.tone).toBe("watch");
    expect(line?.bodyVi).toContain("Chân trái 9 kg, chân phải 8,5 kg, lệch khoảng 6%.");
    expect(line?.bodyVi).toContain("chấn thương hay chỗ sưng");
    expect(line?.bodyVi).not.toContain("một chân");
    expect(line?.bodyVi).not.toContain("Tay thuận");
    expect(advice.headlineVi).toMatch(/hai bên trái phải lệch nhiều/i);
  });

  // d = 100 × |P − T| / max(P, T): 100 against 94 is exactly 6.
  it.each([
    ["arm", armKg(100, 94.1), null], // 5.9
    ["arm", armKg(100, 94), "Hai bên trái phải hơi lệch"], // 6
    ["arm", armKg(100, 90), "Hai bên trái phải hơi lệch"], // 10
    ["arm", armKg(100, 89.9), "Hai bên trái phải lệch nhiều"], // 10.1
    ["leg", legKg(100, 97.1), null], // 2.9
    ["leg", legKg(100, 97), "Hai bên trái phải hơi lệch"], // 3
    ["leg", legKg(100, 95), "Hai bên trái phải hơi lệch"], // 5
    ["leg", legKg(100, 94.9), "Hai bên trái phải lệch nhiều"], // 5.1
  ])("cuts the %s left-right gap by its own marks (arm 6, 10; leg 3, 5)", (_, segments, title) => {
    expect(sideTitle(read([{ ...NOV, lean: segments }]))).toBe(title);
  });

  it("reads the gap as a share of the larger side, not in percentage points", () => {
    // 5 points on small limbs was never the rule: the owner's 2.71 and 2.63 are 2.95 % apart.
    expect(sideTitle(read([NOV]))).toBeNull();
    // Same kg ratio either way round.
    expect(sideTitle(read([{ ...NOV, lean: armKg(94, 100) }]))).toBe("Hai bên trái phải hơi lệch");
  });

  it("falls back on the sheet's % only without kg", () => {
    const noKg = {
      ...lean([93, 101], [100, 100]),
      leftArm: { kg: 0, pct: 93 },
      rightArm: { kg: 0, pct: 101 },
    };
    const line = read([{ ...NOV, lean: noKg }]).lines.find((l) => /Hai bên/.test(l.titleVi));
    // 8 of 101 is 7.9 %.
    expect(line?.titleVi).toBe("Hai bên trái phải hơi lệch");
    expect(line?.bodyVi).toContain("Tay trái 93%, tay phải 101%, lệch khoảng 8%.");
    // Kg win over a % that reads differently.
    expect(sideTitle(read([{ ...NOV, lean: lean([93, 101], [100, 100]) }]))).toBeNull();
  });

  it("moves the focus to the legs when they lag the arms", () => {
    const advice = read([{ ...NOV, lean: lean([108, 108], [96, 95]) }]);
    expect(advice.focus).toEqual(["quads", "hamstrings", "glutes", "calves"]);
    expect(only(advice, "balance")).toMatchObject({
      tone: "watch",
      titleVi: "Có thể chân đang kém tay",
    });
  });

  it("moves the focus from a gap of 10 points, the analysis's own cut", () => {
    expect(INBODY.limbGapPct).toBe(10);
    const under = read([{ ...NOV, lean: lean([100, 100], [109.9, 109.9]) }]);
    expect(under.focus).toEqual([]);
    expect(only(under, "balance")).toMatchObject({ tone: "good", titleVi: "Tay chân cân đối" });
    // 8–10 used to move it; the analysis and the priorities never did.
    expect(read([{ ...NOV, lean: lean([100, 100], [108, 108]) }]).focus).toEqual([]);
    expect(read([{ ...NOV, lean: lean([100, 100], [110, 110]) }]).focus).toEqual(UPPER);
    // Not rounded up into the cut: focus.ts reads 9.96 as under it too.
    expect(read([{ ...NOV, lean: lean([100, 100], [109.96, 109.96]) }]).focus).toEqual([]);
  });

  it("reads a gap of exactly 10 as 10, whatever the floats say", () => {
    // 128.2 − 118.2 is 9.999999999999986 in binary; focus.ts and analysis.ts read limbGap too.
    const tall = lean([118.2, 118.2], [128.2, 128.2]);
    expect(limbGap(tall).gap).toBe(10);
    expect(only(read([{ ...NOV, lean: tall }]), "balance").titleVi).toBe(
      "Có thể tay đang kém chân",
    );
  });

  it.each([
    [23, 7, "Cơ tay chân ở mức trung bình"], // at the floor, over P25 6.7
    [23, 7.9, "Cơ tay chân ở mức trung bình"], // P75
    [23, 8, "Cơ tay chân trên trung bình"],
    [23, 9.5, "Cơ tay chân trên trung bình"], // over P95
    [35, 7.3, "Cơ tay chân ở mức trung bình"],
    [35, 8.2, "Cơ tay chân trên trung bình"], // P75 of 30–39 is 8.1
  ])("places a man of %i with SMI %d against Vietnamese peers: %s", (age, smi, title) => {
    const line = only(read([{ ...NOV, smi }], { ...OWNER, age }), "muscle");
    expect(line).toMatchObject({ tone: "good", titleVi: title });
    expect(line.bodyVi).toContain("± 0,7");
    expect(line.bodyVi).not.toMatch(/sát mức thấp/);
  });

  // §5.4: above the floor never alarms, at any age; the tables stop at 18–39.
  it.each([17, 40, 45, 70])("reads SMI just above the floor at %i as fine, no table", (age) => {
    const advice = read([{ ...NOV, smi: 7.1 }], { ...OWNER, age });
    expect(only(advice, "muscle")).toMatchObject({
      tone: "good",
      titleVi: "Cơ tay chân trên mức sàn",
    });
    expect(only(advice, "muscle").bodyVi).toContain("trên mức sàn 7,0 dùng cho người lớn tuổi");
    expect(only(advice, "muscle").bodyVi).not.toContain("Việt Nam");
    expect(advice.headlineVi).not.toMatch(/cơ tay chân/);
  });

  it("still acts under the floor at any age", () => {
    for (const age of [23, 35, 45])
      expect(only(read([{ ...NOV, smi: 6.9 }], { ...OWNER, age }), "muscle")).toMatchObject({
        tone: "act",
        titleVi: "Cơ tay chân còn ít",
      });
    expect(only(read([{ ...NOV, smi: 5.6 }], { ...OWNER, sex: "female" }), "muscle").tone).toBe(
      "act",
    );
  });

  it("has no row whose P25 sits above the floor: above it is never under P25", () => {
    for (const sex of ["male", "female"] as const)
      for (const row of INBODY.smiVn[sex]) expect(row[3]).toBeLessThan(INBODY.smiLow[sex]);
  });

  it("compares the analysis's pair: the newest scan at least 42 days older, else too close", () => {
    const oct = stripScan("oct", "2026-10-25T20:00:00+07:00", 56.4, 28.6, 9.7);
    expect(only(read([oct, APR, NOV]), "trend").bodyVi).toContain("Từ 22/04 đến 03/11");
    expect(only(read([oct, NOV]), "trend").titleVi).toBe("Hai lần đo InBody còn quá gần nhau");
  });

  it("compares the same two scans as the analysis when one is old enough for it", () => {
    const d0 = stripScan("d0", "2026-08-01T20:00:00+07:00", 55, 28, 9);
    const d60 = stripScan("d60", "2026-09-30T20:00:00+07:00", 55, 28, 9);
    const scans = [d0, stripScan("d30", "2026-08-31T20:00:00+07:00", 55, 28, 9), d60];
    expect(compareScans({ scans, girths: {}, lifts: [] })?.from.id).toBe("d0");
    expect(only(read(scans), "trend").bodyVi).toContain("Từ 01/08 đến 30/09");
  });

  it("reads nothing into a pair under 42 days: one neutral line, as the analysis (§5.6)", () => {
    const at = "2026-08-22T07:30:00+07:00"; // 21 days after AM0, both standard
    for (const dSmm of [-1.6, -1, 1, 0]) {
      const later = { ...AM1, measuredAt: at, smmKg: AM0.smmKg + dSmm };
      const advice = read([AM0, later], { ...OWNER, goal: "lose" }, liftMoved(-0.2));
      const trend = only(advice, "trend");
      expect(compareScans({ scans: [AM0, later], girths: {}, lifts: [] })?.verdict).toBe(
        "too_soon",
      );
      expect(trend).toMatchObject({
        tone: "good",
        titleVi: "Hai lần đo InBody còn quá gần nhau",
        titleEn: "Your two scans are too close together",
      });
      expect(trend.bodyVi).toBe(
        "Hai lần đo còn quá gần nhau, nên Forge chưa so cơ và mỡ. Hai lần đo cách nhau 21 ngày; Forge chỉ so khi cách nhau từ 42 ngày trở lên. Lần đo từ 12/09 trở đi sẽ so được.",
      );
      expect(trend.bodyEn).toContain("A scan from 12 Sep on can be compared.");
      expect(advice.lines.some((l) => l.area === "water")).toBe(false);
      expect(advice.headlineVi).not.toMatch(/cơ giảm|cơ tăng/i);
    }
  });

  it("names the first day a scan can be compared, from the oldest scan", () => {
    const at = (id: string, day: string) => ({
      ...stripScan(id, `${day}T07:00:00+07:00`, 55, 28.5, 9.9),
      device: "InBody270",
    });
    const scans = [at("d0", "2026-08-01"), at("d30", "2026-08-31"), at("d40", "2026-09-10")];
    expect(only(read(scans), "trend").bodyVi).toContain("Lần đo từ 12/09 trở đi sẽ so được.");
    // A new year only when the date falls in one.
    const dec = [at("a", "2026-12-20"), at("b", "2026-12-25")];
    expect(only(read(dec), "trend").bodyVi).toContain("Lần đo từ 31/01/2027 trở đi sẽ so được.");
  });

  it("asks for no better conditions on a pair it does not compare", () => {
    const evening = { ...NOV, measuredAt: "2026-08-22T20:19:00+07:00" };
    const advice = read([AM0, evening]);
    expect(only(advice, "trend").titleVi).toBe("Hai lần đo InBody còn quá gần nhau");
    expect(advice.lines.some((l) => l.area === "water")).toBe(false);
  });

  it("reads changes within the device's error as none seen, and names the year across a new year", () => {
    const dec = stripScan("dec", "2025-11-15T07:00:00+07:00", 56.5, 28.9, 9.5);
    const jan = { ...NOV, measuredAt: "2026-01-20T07:30:00+07:00" };
    const advice = read([dec, jan]);
    expect(only(advice, "trend")).toMatchObject({ tone: "good", titleVi: "Chưa thấy thay đổi" });
    expect(only(advice, "trend").bodyVi).toContain("Từ 15/11/2025 đến 20/01/2026");
    expect(only(advice, "trend").bodyVi).toContain("chưa đổi quá sai số của máy");
    expect(only(advice, "trend").bodyEn).toContain("From 15 Nov 2025 to 20 Jan 2026");
    // Same morning hour: no conditions line.
    expect(advice.lines.some((l) => l.area === "water")).toBe(false);
  });

  it("holds every MDC95 / MDC80 of §2.2, strictly past each", () => {
    const cases = [
      ["smm", 0.9, 1, 1.4, 1.5],
      ["ffm", 1.3, 1.4, 2, 2.1],
      ["fm", 1.3, 1.4, 2, 2.1],
      ["pbf", 1.8, 1.9, 2.8, 2.9],
    ] as const;
    for (const [key, none, possible, atTop, beyond] of cases) {
      for (const sign of [1, -1]) {
        expect(changeLevel(key, sign * none)).toBe("none");
        expect(changeLevel(key, sign * possible)).toBe("possible");
        expect(changeLevel(key, sign * atTop)).toBe("possible");
        expect(changeLevel(key, sign * beyond)).toBe("beyond");
      }
    }
    // Rounded to the 0.1 the sheet prints, as compareScans reads it.
    expect(changeLevel("smm", 1.44)).toBe("possible");
    expect(changeLevel("smm", 1.45)).toBe("beyond");
  });

  it("reads a loss like a gain of the same size, at the rounding edge too", () => {
    expect(changeLevel("smm", -1.44)).toBe("possible");
    expect(changeLevel("smm", -1.45)).toBe("beyond");
    expect(changeLevel("ffm", 2.05)).toBe("beyond");
    expect(changeLevel("ffm", -2.05)).toBe("beyond");
    const down = { ...AM1, smmKg: AM0.smmKg - 1.45 };
    const smm = compareScans({ scans: [AM0, down], girths: {}, lifts: [] })?.metrics[0];
    expect(smm).toEqual({ key: "smm", delta: -1.5, level: "beyond" });
  });

  it("takes a side's direction from its first figure, its error from a figure going that way", () => {
    const at = (ffm: number, smm: number) => [
      { key: "ffm" as const, delta: ffm, level: changeLevel("ffm", ffm) },
      { key: "smm" as const, delta: smm, level: changeLevel("smm", smm) },
    ];
    expect(partOf(at(-1.4, 1.5), "ffm", "smm")).toEqual({ dir: -1, beyond: false });
    expect(partOf(at(-1.4, -1.5), "ffm", "smm")).toEqual({ dir: -1, beyond: true });
    expect(partOf(at(-2.2, 0.3), "ffm", "smm")).toEqual({ dir: -1, beyond: true });
    expect(partOf(at(0.1, 1.5), "ffm", "smm")).toEqual({ dir: 1, beyond: true });
    expect(partOf(at(0, 0), "ffm", "smm")).toEqual({ dir: 0, beyond: false });
  });

  // Muscle only moves: fat kg, fat % and weight held, fat-free mass from what the sheet would print.
  const muscleOnly = (d: number, at = AM1.measuredAt) => ({
    ...AM1,
    measuredAt: at,
    smmKg: AM0.smmKg + d,
    weightKg: AM0.weightKg,
    pbf: AM0.pbf,
    bodyFatKg: null,
    fatFreeKg: null,
  });

  it.each([
    [-0.9, "Chưa thấy thay đổi"],
    [-1, "Có thể đã giảm một ít cơ, chưa chắc"],
    [-1.4, "Có thể đã giảm một ít cơ, chưa chắc"],
    [-1.5, "Cơ giảm"],
    [0.9, "Chưa thấy thay đổi"],
    [1, "Có thể đã tăng một ít cơ, chưa chắc"],
    [1.4, "Có thể đã tăng một ít cơ, chưa chắc"],
    [1.5, "Cơ tăng"],
  ])("reads muscle %d on two standard scans with a lift behind it: %s", (d, title) => {
    const advice = read([AM0, muscleOnly(d)], OWNER, d < 0 ? BACKED_DOWN : BACKED_UP);
    expect(only(advice, "trend").titleVi).toBe(title);
    if (title === "Cơ giảm") expect(advice.headlineVi).toMatch(/cơ giảm so với lần đo trước/i);
    else expect(advice.headlineVi).not.toMatch(/cơ giảm/i);
  });

  it.each([
    [-1.5, "Có thể đã giảm một ít cơ, chưa chắc"],
    [1.5, "Có thể đã tăng một ít cơ, chưa chắc"],
  ])("never calls muscle %d certain from the scans alone: %s", (d, title) => {
    const advice = read([AM0, muscleOnly(d)]);
    expect(only(advice, "trend").titleVi).toBe(title);
    expect(only(advice, "trend").bodyVi).toContain(
      "Chưa có số đo thước dây hay sức nâng xác nhận cùng chiều, nên chưa chắc là thật.",
    );
    expect(advice.headlineVi).not.toMatch(/cơ giảm|cơ tăng/i);
  });

  it("takes two tapes past their error as the backing too", () => {
    const tape = (d: number) => [
      { day: "2026-08-01", cm: 30 },
      { day: "2026-11-03", cm: 30 + d },
    ];
    const girths = { arm: tape(-2), chest: tape(-3.5) };
    expect(only(read([AM0, muscleOnly(-1.5)], OWNER, { girths, lifts: [] }), "trend").titleVi).toBe(
      "Cơ giảm",
    );
    // A lift going the other way backs nothing.
    expect(only(read([AM0, muscleOnly(-1.5)], OWNER, BACKED_UP), "trend").titleVi).toBe(
      "Có thể đã giảm một ít cơ, chưa chắc",
    );
  });

  it("says why a change is not certain yet", () => {
    const body = (later: InBodyScan, before: InBodyScan = AM0, backing = BACKED_DOWN) =>
      only(read([before, later], OWNER, backing), "trend").bodyVi;
    expect(body(muscleOnly(-1.2))).toContain(
      "Thay đổi còn sát sai số của máy, nên chưa chắc là thật.",
    );
    // Past MDC95, but the evening scan cannot be compared with the morning one.
    expect(body(muscleOnly(-1.5, "2026-11-03T20:19:00+07:00"))).toContain(
      "Hai lần đo khác giờ, nên chưa chắc là thật.",
    );
    // Morning and close on the clock, but no model on the older one.
    expect(body(muscleOnly(-1.5), { ...AM0, device: null })).toContain(
      "Hai lần đo chưa đúng cách đo chuẩn, nên chưa chắc là thật.",
    );
    const firm = body(muscleOnly(-1.5));
    expect(firm).not.toContain("chưa chắc");
    expect(firm).toContain("Nhiều khả năng do ăn chưa đủ");
    expect(firm).not.toContain("Nếu đúng vậy");
  });

  it("says the same as the analysis on how sure a change is", () => {
    const seen = new Set<string>();
    for (const hour of ["07:30", "20:19"])
      for (const backing of [NO_BACKING, BACKED_UP, BACKED_DOWN])
        for (const base of [9.9, 19.5])
          for (const dSmm of [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2])
            for (const dWeight of [-3, 0, 3])
              for (const dPbf of [-3, -2, -1, 0, 1, 2, 3]) {
                const before = { ...AM0, pbf: base };
                const later = {
                  ...muscleOnly(dSmm, `2026-11-03T${hour}:00+07:00`),
                  pbf: base + dPbf,
                  weightKg: AM0.weightKg + dWeight,
                };
                const change = compareScans({ scans: [before, later], ...backing });
                const advice = read([before, later], OWNER, backing);
                const title = only(advice, "trend").titleVi;
                seen.add(change?.verdict ?? "");
                if (change?.verdict === "none") expect(title).toBe("Chưa thấy thay đổi");
                else if (change?.verdict === "confirmed") expect(title).toMatch(/^(?!Có thể)/);
                else expect(title).toMatch(/^Có thể/);
                // Only a confirmed change reaches the headline.
                if (change?.verdict !== "confirmed")
                  expect(advice.headlineVi).not.toMatch(/so với lần đo trước|nhanh hơn cơ/);
              }
    expect([...seen].sort()).toEqual(["confirmed", "none", "suspected"]);
  });

  it("reads lean mass past its error even with the muscle figure inside it", () => {
    // Muscle −0.5 is within its 0.9; fat-free mass −1.5 is past its 1.3: a maybe, as on the analysis.
    const later = { ...muscleOnly(-0.5), weightKg: AM0.weightKg - 1.5, bodyFatKg: 5.4, pbf: 10 };
    const line = only(read([AM0, later]), "trend");
    expect(line.titleVi).toBe("Có thể đã giảm một ít cơ, chưa chắc");
    expect(line.bodyVi).toContain("cơ từ 28,5 xuống 28 kg, khối nạc giảm khoảng 1,5 kg");
  });

  // Lean mass moves by this while weight and fat say so; muscle goes its own way.
  const leanAndMuscle = (dLean: number, dSmm: number) => ({
    ...muscleOnly(dSmm),
    weightKg: AM0.weightKg + dLean,
    bodyFatKg: 5.445,
    pbf: AM0.pbf,
  });

  it("names the lean mass that decided, and never says up of a muscle figure that held", () => {
    const held = only(read([AM0, leanAndMuscle(-1.4, 0)]), "trend");
    expect(held.titleVi).toBe("Có thể đã giảm một ít cơ, chưa chắc");
    expect(held.bodyVi).toContain("cơ giữ ở 28,5 kg, khối nạc giảm khoảng 1,4 kg.");
    expect(held.bodyVi).not.toContain(" lên ");
    expect(held.bodyEn).toContain("muscle held at 28.5 kg, lean mass down about 1.4 kg.");
    const against = only(read([AM0, leanAndMuscle(-2.2, 0.3)], OWNER, BACKED_DOWN), "trend");
    expect(against.titleVi).toBe("Cơ giảm");
    expect(against.bodyVi).toContain("cơ từ 28,5 lên 28,8 kg, khối nạc giảm khoảng 2,2 kg.");
    // Muscle alone moved: lean mass needs no word.
    expect(only(read([AM0, muscleOnly(-1.2)]), "trend").bodyVi).not.toContain("khối nạc");
  });

  it("is not sure of a side on a figure that went the other way", () => {
    // Lean −1.4 decides the direction; the only figure past MDC95 is muscle, going up.
    const later = leanAndMuscle(-1.4, 1.5);
    const change = compareScans({ scans: [AM0, later], ...BACKED_DOWN });
    expect(change?.verdict).toBe("suspected");
    const line = only(read([AM0, later], OWNER, BACKED_DOWN), "trend");
    expect(line.titleVi).toBe("Có thể đã giảm một ít cơ, chưa chắc");
    expect(line.bodyVi).toContain("Thay đổi còn sát sai số của máy");
    // Up to muscle, and a lift going up: the figure past its error decides.
    const up = { ...muscleOnly(1.5), weightKg: AM0.weightKg + 0.1 };
    expect(compareScans({ scans: [AM0, up], ...BACKED_UP })?.verdict).toBe("confirmed");
    // Same for fat: kg decide up, the % past its error goes down.
    const fat = { ...muscleOnly(0), weightKg: AM0.weightKg + 9, bodyFatKg: 6.9, pbf: 6.9 };
    expect(
      partOf(compareScans({ scans: [AM0, fat], ...BACKED_UP })?.metrics ?? [], "fm", "pbf"),
    ).toEqual({ dir: 1, beyond: false });
  });

  it("does not blame undereating near energy balance (§5.6)", () => {
    // Lean −1.4, fat +1.2 and % +1.7 inside its MDC80, 94 days: about +94 kcal a day.
    const before = { ...AM0, weightKg: 55, smmKg: 28.5, pbf: 9.1, bodyFatKg: 5, fatFreeKg: 50 };
    const later = {
      ...AM1,
      weightKg: 54.8,
      smmKg: 28.5,
      pbf: 10.8,
      bodyFatKg: 6.2,
      fatFreeKg: 48.6,
    };
    const change = compareScans({ scans: [before, later], girths: {}, lifts: [] });
    expect(change?.energyKcalPerDay).toBeCloseTo(93.5, 0);
    for (const goal of ["gain", "lose"] as const) {
      const line = only(read([before, later], { ...OWNER, goal }), "trend");
      expect(line.titleVi).toBe("Có thể đã giảm một ít cơ, chưa chắc");
      expect(line.bodyVi).toContain("nên đây không phải do ăn thiếu");
      expect(line.bodyVi).not.toContain("ăn chưa đủ, nhất là đạm");
      expect(line.bodyVi).not.toContain("Giảm cân hay kéo theo");
      expect(line.bodyEn).toContain("this isn't from eating too little");
    }
    // Lean down with fat steady: no such balance, and eating stays a likely cause.
    const steady = { ...later, weightKg: 53.6, pbf: 9.3, bodyFatKg: 5, fatFreeKg: 48.6 };
    expect(only(read([before, steady]), "trend").bodyVi).toContain("ăn chưa đủ, nhất là đạm");
    // Outside ±100 kcal a day fat +3 and lean −1.4 is a real surplus: no such sentence.
    const surplus = { ...later, weightKg: 56.6, pbf: 14.3, bodyFatKg: 8, fatFreeKg: 48.6 };
    expect(only(read([before, surplus]), "trend").bodyVi).not.toContain("không phải do ăn thiếu");
  });

  it("says fat fell only once fat itself passed its error", () => {
    const before = { ...AM0, weightKg: 55, smmKg: 27, pbf: 14 };
    const fatPossible = {
      ...AM1,
      smmKg: 28.5,
      weightKg: 55,
      pbf: 11.3,
      bodyFatKg: null,
      fatFreeKg: null,
    };
    const maybe = only(read([before, fatPossible], OWNER, BACKED_UP), "trend");
    expect(maybe).toMatchObject({ tone: "good", titleVi: "Cơ tăng" });
    expect(maybe.bodyVi).toContain("Riêng phần mỡ còn sát sai số của máy.");
    const fatGone = { ...fatPossible, weightKg: 54.5, pbf: 9.9 };
    const both = only(read([before, fatGone], OWNER, BACKED_UP), "trend");
    expect(both).toMatchObject({ tone: "good", titleVi: "Cơ tăng, mỡ giảm" });
    expect(both.bodyVi).not.toContain("sát sai số");
    // Unbacked, muscle itself is the maybe.
    expect(only(read([before, fatGone]), "trend").titleVi).toBe(
      "Có thể đã tăng một ít cơ, chưa chắc",
    );
  });

  it("never praises fat falling under its range", () => {
    // 10.5 % to 7.4 %, under the 8 that starts the range: fat falls alone, then with muscle up.
    const before = { ...AM0, weightKg: 55, smmKg: 28.5, pbf: 10.5 };
    const alone = {
      ...AM1,
      weightKg: 53.3,
      smmKg: 28.5,
      pbf: 7.4,
      bodyFatKg: null,
      fatFreeKg: null,
    };
    const line = only(read([before, alone], OWNER, BACKED_UP), "trend");
    expect(line.tone).toBe("watch");
    expect(line.bodyVi).toContain("Mỡ đã dưới khoảng khỏe mạnh: nên ăn đủ");
    expect(line.bodyVi).not.toContain("Cứ giữ");
    expect(only(read([before, alone]), "trend").tone).toBe("watch");
    const withMuscle = { ...alone, smmKg: 30 };
    const up = only(read([before, withMuscle], OWNER, BACKED_UP), "trend");
    expect(up.tone).toBe("watch");
    expect(up.bodyVi).toContain("Mỡ đã dưới khoảng khỏe mạnh: nên ăn đủ");
    expect(up.bodyVi).not.toContain("Cứ giữ");
    // Inside its range the same fall is still good news.
    const inRange = { ...AM0, weightKg: 56, smmKg: 28.5, pbf: 14 };
    const fine = { ...alone, weightKg: 53.7, pbf: 10.5 };
    const good = only(read([inRange, fine], OWNER, BACKED_DOWN), "trend");
    expect(good).toMatchObject({ tone: "good", titleVi: "Mỡ giảm, cơ giữ được" });
    expect(good.bodyVi).toContain("Cứ giữ");
  });

  it("heads a card with only maybes as worth watching, never as all fine", () => {
    const balanced = { ...muscleOnly(-1.1), lean: lean([100, 100], [100, 100]) };
    const line = read([AM0, balanced]);
    expect(only(line, "trend").tone).toBe("watch");
    expect(line.headlineVi).toBe(TO_WATCH_VI);
    expect(read([{ ...NOV, lean: armKg(3.2, 2.9) }]).headlineVi).toBe(TO_WATCH_VI);
    expect(read([{ ...NOV, lean: lean([100, 100], [100, 100]) }]).headlineVi).toBe(
      "Các chỉ số đều ổn: cứ tập và ăn như hiện tại.",
    );
  });

  it("keeps a maybe out of the headline on every branch that names a loss", () => {
    const maybe = read([AM0, muscleOnly(-1.2)], { ...OWNER, goal: "lose" });
    expect(only(maybe, "trend").titleVi).toBe("Có thể cơ giảm theo cân, chưa chắc");
    expect(maybe.headlineVi).not.toContain("cơ giảm");
    const firm = read([AM0, muscleOnly(-1.5)], { ...OWNER, goal: "lose" }, BACKED_DOWN);
    expect(firm.headlineVi).toMatch(/cơ giảm so với lần đo trước/i);
  });

  it("quotes the % when only the % moved past its error", () => {
    // Fat +0.74 kg and lean −1.24 kg are within their error; fat % +2 is not.
    const before = { ...AM0, weightKg: 40, pbf: 10 };
    const later = { ...muscleOnly(0), weightKg: 39.5, pbf: 12 };
    const line = only(read([before, later]), "trend");
    expect(line.titleVi).toBe("Có thể mỡ đã tăng, chưa chắc");
    expect(line.bodyVi).toContain("mỡ từ 10% lên 12%");
  });

  it("praises muscle gained, and slows a gain that is mostly fat only once fat is above the range", () => {
    const before = { ...AM0, weightKg: 54, smmKg: 27, pbf: 9.5 };
    const lean1 = read([before, AM1], OWNER, BACKED_UP);
    expect(only(lean1, "trend")).toMatchObject({ tone: "good", titleVi: "Cơ tăng" });
    // The same change across different hours is only a maybe.
    expect(only(read([before, NOV]), "trend")).toMatchObject({
      tone: "good",
      titleVi: "Có thể đã tăng một ít cơ, chưa chắc",
    });
    // Mostly fat, but 15 % sits in the 8–20 % healthy range for a man under 40: nothing to fix.
    const fatty = { ...AM1, smmKg: 28.6, weightKg: 59.5, pbf: 15, bodyFatKg: 8.9 };
    expect(only(read([before, fatty], OWNER, BACKED_UP), "trend")).toMatchObject({
      tone: "good",
      titleVi: "Cơ tăng",
    });
    // The same gain ending at 21 %, over the range: slow down.
    const over = { ...fatty, weightKg: 64, pbf: 21, bodyFatKg: 13.4 };
    const slow = read([before, over], OWNER, BACKED_UP);
    expect(only(slow, "trend")).toMatchObject({ tone: "watch", titleVi: "Mỡ tăng nhanh hơn cơ" });
    expect(slow.headlineVi).toMatch(/mỡ tăng nhanh hơn cơ/i);
  });

  it("never says keep it up of fat above its range, or of a gain on a loss goal", () => {
    const before = { ...AM0, weightKg: 58, smmKg: 27, pbf: 15, bodyFatKg: 8.7, fatFreeKg: 49.3 };
    // Fat +3 kg, muscle +1.6: not "mostly fat", but 21 % is above the 8–20 % range.
    const over = { ...AM1, weightKg: 63, smmKg: 28.6, pbf: 21, bodyFatKg: 11.7, fatFreeKg: 51.3 };
    for (const [goal, close] of [
      ["gain", "Nên tăng cân chậm lại"],
      ["lose", "Nên xem lại lượng ăn"],
    ] as const) {
      const line = only(read([before, over], { ...OWNER, goal }, BACKED_UP), "trend");
      expect(line).toMatchObject({ tone: "watch", titleVi: "Cơ và mỡ cùng tăng" });
      expect(line.bodyVi).toContain("mỡ đã trên khoảng khỏe mạnh");
      expect(line.bodyVi).toContain(close);
      expect(line.bodyVi).not.toContain("cứ giữ");
    }
    // Inside its range on a loss goal: context, and no word to keep gaining.
    const inRange = {
      ...over,
      weightKg: 60,
      pbf: 19.5,
      bodyFatKg: 11.7,
      fatFreeKg: 48.3,
      smmKg: 28.6,
    };
    const lose = only(read([before, inRange], { ...OWNER, goal: "lose" }, BACKED_UP), "trend");
    expect(lose.tone).toBe("good");
    expect(lose.bodyVi).toContain("Nếu vẫn muốn giảm cân");
    expect(lose.bodyVi).not.toContain("cứ giữ");
    const gain = only(read([before, inRange], OWNER, BACKED_UP), "trend");
    expect(gain.bodyVi).toContain("cứ giữ như vậy");
  });

  it("never calls fat that rose inside its range a problem, whatever the goal", () => {
    const before = { ...AM0, weightKg: 55, smmKg: 27.9, pbf: 9.5 };
    const fatter = { ...AM1, smmKg: 28.2, weightKg: 58, pbf: 14, bodyFatKg: 8.1, fatFreeKg: 49.9 };
    expect(only(read([before, fatter]), "trend")).toMatchObject({
      tone: "good",
      titleVi: "Có thể mỡ đã tăng, chưa chắc",
    });
    for (const goal of ["gain", "recomp", "lose"] as const) {
      const advice = read([before, fatter], { ...OWNER, goal }, BACKED_UP);
      expect(only(advice, "trend")).toMatchObject({
        tone: "good",
        titleVi: "Mỡ tăng, vẫn trong khoảng khỏe mạnh",
      });
      expect(only(advice, "trend").bodyVi).toContain("Mỡ vẫn trong khoảng khỏe mạnh.");
      expect(advice.headlineVi).not.toMatch(/mỡ tăng/i);
    }
    // The goal still gets its word, as context.
    expect(only(read([before, fatter], { ...OWNER, goal: "lose" }), "trend").bodyVi).toContain(
      "Nếu vẫn muốn giảm cân",
    );
    // Over the range it is a finding again, with the headline.
    const over = { ...fatter, weightKg: 62, pbf: 22, bodyFatKg: 13.6 };
    const advice = read([before, over], OWNER, BACKED_UP);
    expect(only(advice, "trend")).toMatchObject({ tone: "watch", titleVi: "Mỡ tăng" });
    expect(only(advice, "trend").bodyVi).toContain("Mỡ đã trên khoảng khỏe mạnh");
    expect(advice.headlineVi).toMatch(/mỡ tăng so với lần đo trước/i);
  });

  it("does not say in range of fat still under it", () => {
    const before = { ...AM0, weightKg: 50, smmKg: 27, pbf: 3 };
    const later = { ...AM1, weightKg: 52, smmKg: 27.1, pbf: 7, bodyFatKg: 3.6, fatFreeKg: 48.4 };
    const line = only(read([before, later], OWNER, BACKED_DOWN), "trend");
    expect(line).toMatchObject({ tone: "good", titleVi: "Mỡ tăng" });
    expect(line.bodyVi).toContain("Mỡ vẫn dưới khoảng khỏe mạnh.");
    expect(line.bodyVi).not.toContain("trong khoảng");
    // Under the range the card asks to eat enough: a loss goal must not say eat less beside it.
    const onLoss = read([before, later], { ...OWNER, goal: "lose" });
    expect(only(onLoss, "trend").bodyVi).not.toContain("Nếu vẫn muốn giảm cân");
    expect(only(onLoss, "fat").bodyVi).toContain("Nên ăn đủ để mỡ không xuống thêm");
  });

  it("gives a loss goal its word on fat that rose beside a muscle gain, a finding only over the range", () => {
    const before = stripScan("b", "2026-08-01T07:00:00+07:00", 55, 27.9, 9.5);
    const both = { ...NOV, smmKg: 28.9, weightKg: 59, pbf: 14, bodyFatKg: 8.3 };
    expect(only(read([before, both]), "trend").tone).toBe("good");
    const lose = only(read([before, both], { ...OWNER, goal: "lose" }), "trend");
    // Owner's ruling: inside its range fat is no problem, on a loss goal too; no praise either.
    expect(lose.tone).toBe("good");
    expect(lose.bodyVi).toContain("Nếu vẫn muốn giảm cân");
    expect(lose.bodyVi).not.toContain("cứ giữ");
    const over = { ...both, weightKg: 64, pbf: 21, bodyFatKg: 13.4 };
    expect(only(read([before, over], { ...OWNER, goal: "lose" }), "trend").tone).toBe("watch");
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
    expect(only(advice, "trend")).toMatchObject({
      tone: "watch",
      titleVi: "Có thể cơ giảm theo cân, chưa chắc",
    });
    expect(only(advice, "trend").bodyVi).toContain("2 g đạm mỗi kg");
    expect(
      only(
        read([{ ...before, device: "InBody270" }, AM1], { ...OWNER, goal: "lose" }, BACKED_DOWN),
        "trend",
      ).titleVi,
    ).toBe("Cơ giảm theo cân");
    // The target in force, never a figure by goal: lean on a loss it is 2.4.
    const lean = read([before, NOV], { ...OWNER, goal: "lose", proteinGPerKg: 2.4 });
    expect(only(lean, "trend").bodyVi).toContain("2,4 g đạm mỗi kg");
  });

  it("never asks a kidney limit for more protein: the target is a ceiling", () => {
    const before = { ...NOV, measuredAt: "2026-08-01T07:00:00+07:00", smmKg: 30 };
    for (const goal of ["gain", "lose"] as const) {
      const { bodyVi, bodyEn } = only(
        read([before, NOV], { ...OWNER, goal, proteinGPerKg: 0.8 }),
        "trend",
      );
      expect(bodyVi).not.toMatch(/đạm/);
      expect(bodyEn).not.toMatch(/protein/);
      expect(bodyVi).toMatch(/giữ/i);
    }
  });

  describe("holds the muscle line against the meal log", () => {
    const logged = (proteinLog: ScanProteinLog, goal: InBodyContext["goal"] = "gain") =>
      only(read([APR, NOV], { ...OWNER, goal, proteinLog }), "trend");
    const dropped = stripScan("b", "2026-08-01T07:00:00+07:00", 57, 30, 9.9);

    it("does not blame protein the log shows was eaten", () => {
      const line = logged({ mark: "ok", loggedFrom: null });
      expect(line).toMatchObject({ tone: "watch", titleVi: "Có thể đã giảm một ít cơ, chưa chắc" });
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
      expect(line.bodyVi).toContain("2 g đạm mỗi kg");
      expect(line.bodyEn).toContain("Forge has too few meal logs");
    });

    it("keeps naming protein when the log shows it low", () => {
      const line = logged({ mark: "low", loggedFrom: null });
      expect(line.bodyVi).toContain("nhiều khả năng do ăn chưa đủ đạm");
      expect(line.bodyVi).toContain("2 g đạm mỗi kg");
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
      expect(line.titleVi).toBe("Có thể cơ giảm theo cân, chưa chắc");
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
    const noTime = stripScan("old", "2026-09-01T00:00:00+07:00", 57, 29.9, 7.2);
    expect(read([noTime, NOV]).lines.map((l) => l.area)).not.toContain("water");
    // A strip row with its time printed is still compared.
    const timed = stripScan("old", "2026-09-01T16:14:00+07:00", 57, 29.9, 7.2);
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
    const ctx: InBodyContext = {
      sex: "male",
      age: 45,
      heightCm: 170,
      goal: "recomp",
      proteinGPerKg: 1.6,
    };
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
    const ctx: InBodyContext = {
      sex: "male",
      age: 45,
      heightCm: 170,
      goal: "lose",
      proteinGPerKg: 2,
    };
    const many = [
      read([APR, NOV]),
      read([NOV], { ...OWNER, goal: "lose" }),
      read([{ ...NOV, lean: lean([93, 101], [96, 95]), visceralLevel: 12, pbf: 23 }], ctx),
      read([{ ...NOV, lean: armKg(100, 94) }]),
      read([{ ...NOV, lean: legKg(100, 90) }]),
      read([AM0, { ...AM1, smmKg: 26 }]),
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
