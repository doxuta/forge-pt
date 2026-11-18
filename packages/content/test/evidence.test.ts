import { ALL_RULE_IDS, type Reason, type RuleId } from "@forge/engine";
import { expect, it } from "vitest";
import {
  BELL,
  BOSQUET,
  CARDS,
  explain,
  HALPERIN,
  HAUGEN,
  HELMS,
  MUSCLE_VI,
  PELLAND,
  PLOTKIN,
  REYNOLDS,
  RIEBE,
  ROBINSON,
  SILBERNAGEL,
} from "../src/index.ts";

it("has exactly one sourced card per rule id and fills params", () => {
  expect(new Set(CARDS.map((c) => c.ruleId)).size).toBe(ALL_RULE_IDS.length);
  for (const c of CARDS)
    for (const s of c.sources)
      expect(Boolean(s.doi || s.pmid) || s.strength === "heuristic").toBe(true);
  for (const c of CARDS) {
    expect(c.sources.length).toBeGreaterThanOrEqual(1);
    // The body-analysis and focus cards cite each table they use (addendum §9 overrides the 1–2 rule).
    // body.gain_cause cites one source per input it checks (six in §9).
    // focus.ladder cites the four of §2.5's gate, the two of its 8-week verdict and Forge's own steps.
    // protein.target's three levels each have their own source, plus the owner's call on 2.0.
    // safety.limits cites one source per health answer it applies (kidney, pregnancy) plus Forge's.
    // programme.full_body cites the dose-response review, the guidance and Forge's own offer rule.
    const most =
      c.ruleId === "focus.ladder"
        ? 7
        : c.ruleId === "body.gain_cause"
          ? 6
          : /^(body|focus)\./.test(c.ruleId) || c.ruleId === "protein.target"
            ? 4
            : c.ruleId === "safety.limits" || c.ruleId === "programme.full_body"
              ? 3
              : 2;
    expect(c.sources.length).toBeLessThanOrEqual(most);
  }
  expect(
    explain({ ruleId: "progression.double", params: { from: 80, to: 82.5 } }).bodyVi,
  ).toContain("82,5");
  expect(
    explain({ ruleId: "progression.double", params: { from: 80, to: 82.5 } }).bodyVi,
  ).not.toMatch(/\{\w+\}/);
  expect(CARDS).toHaveLength(ALL_RULE_IDS.length);
  expect(CARDS.find((c) => c.ruleId === "progression.double")!.sources.some((s) => s.doi)).toBe(
    true,
  );
});

it("never leaves a raw placeholder when params are missing or differ", () => {
  // Typed as Reason[]: the brief's `as const` array unions to optional-undefined params (TS2345).
  const reasons: Reason[] = [
    { ruleId: "pain.light", params: { pain: 4 } },
    { ruleId: "pain.light", params: { muscle: "chest" } },
    { ruleId: "pain.skip_muscle" },
    { ruleId: "pain.skip_muscle", params: { muscle: "chest" } },
    { ruleId: "calibration.first_set" },
    { ruleId: "calibration.first_set", params: { e1rm: 84 } },
  ];
  for (const r of reasons) expect(explain(r).bodyVi).not.toMatch(/\{\w+\}/);
  expect(explain({ ruleId: "pain.skip_muscle", params: { muscle: "chest" } }).bodyVi).toContain(
    MUSCLE_VI.chest,
  );
});

it("renders every producer's params in Vietnamese and keeps a body without params", () => {
  for (const ruleId of ALL_RULE_IDS) {
    const { bodyVi, titleVi } = explain({ ruleId });
    expect(titleVi).not.toBe("");
    expect(bodyVi).not.toBe("");
    expect(bodyVi).not.toMatch(/[{}]/);
  }
  const shapes: Array<[Reason, string]> = [
    [{ ruleId: "sport.no_heavy_lower", params: { skipped: "lower_a", hours: 5 } }, "Thân dưới A"],
    [{ ruleId: "sport.no_heavy_lower", params: { skipped: "full_b", hours: 5 } }, "Toàn thân B"],
    [{ ruleId: "break.return", params: { days: 30, loadFactor: 0.8 } }, "80%"],
    [{ ruleId: "rir.target", params: { rir: 2 } }, "còn dư 2 lần"],
    [{ ruleId: "progression.reps_first", params: { reps: 13 } }, "13 lần"],
    [{ ruleId: "progression.decrease", params: { from: 80, to: 76 } }, "76 kg"],
    [{ ruleId: "volume.band", params: { muscle: "side_delts" } }, "vai giữa"],
    [{ ruleId: "calibration.first_set", params: { e1rm: 84 } }, "84 kg"],
    [{ ruleId: "pain.light", params: { pain: 4 } }, "4/10"],
    [{ ruleId: "stall.detected", params: { step: "swap" } }, "chững"],
    [{ ruleId: "stall.detected", params: { step: "reduce" } }, "chững"],
  ];
  for (const [r, text] of shapes) {
    const { bodyVi } = explain(r);
    expect(bodyVi).toContain(text);
    expect(bodyVi).not.toMatch(/[{}]|lower_a|full_b|side_delts|\bswap\b|\breduce\b|0\.8\b/);
  }
  // A param the copy cannot render drops its sentence instead of leaking a raw key.
  expect(
    explain({ ruleId: "sport.no_heavy_lower", params: { skipped: "nope", hours: 5 } }).bodyVi,
  ).not.toContain("nope");
  expect(explain({ ruleId: "volume.band", params: { muscle: "nope" } }).bodyVi).not.toContain(
    "nope",
  );
  // The recorded-pain sentence belongs to the {pain} case only, and reads true both for pain
  // logged last session (progression holds) and for "Giảm 10%" in this session.
  expect(explain({ ruleId: "pain.light", params: { muscle: "chest" } }).bodyVi).not.toContain(
    "Bạn đã ghi mức đau",
  );
  const pain = explain({ ruleId: "pain.light", params: { pain: 7 } }).bodyVi;
  expect(pain).toContain("Bạn đã ghi mức đau 7/10 ở bài này.");
  expect(pain).not.toContain("Lần trước");
  expect(pain).toContain("giữ nguyên tạ");
  expect(pain).toContain("Giảm 10%");
  expect(pain).toContain("Đổi bài");
});

it("writes numbers with the Vietnamese decimal comma", () => {
  expect(
    explain({ ruleId: "progression.double", params: { from: 60, to: 62.5 } }).bodyVi,
  ).toContain("từ 60 kg lên 62,5 kg");
  const e1rm = explain({ ruleId: "calibration.first_set", params: { e1rm: 83.3 } }).bodyVi;
  expect(e1rm).toContain("83,3 kg");
  expect(e1rm).not.toContain("83.3");
});

it("drops the hours sentence right after a match instead of saying 0 hours", () => {
  const body = (hours: number) =>
    explain({ ruleId: "sport.no_heavy_lower", params: { skipped: "lower_a", hours } }).bodyVi;
  expect(body(0)).not.toMatch(/0 giờ/);
  expect(body(0)).toContain("Thân dưới A");
  expect(body(5)).toContain("khoảng 5 giờ");
});

const PART2_RULE_IDS = [
  "energy.maintenance",
  "energy.rate",
  "energy.caps",
  "protein.target",
  "macros.split",
  "safety.limits",
  "weight.trend",
  "checkin.calibrating",
  "checkin.weekly_adjust",
  "checkin.intake",
  "checkin.recheck",
  "progress.weight_band",
  "progress.strength_range",
  "progress.e1rm_trend",
  "progress.lean_gain_range",
  "progress.cut_expectation",
  "body.measures",
  "body.waist",
] as const;

// gainer-undereats: a hold set by an "Ít hơn"/"Nhiều hơn" answer names that week as a date.
it("names the off-target week of a calibrating hold as a date, and drops it without one", () => {
  const off = explain({
    ruleId: "checkin.calibrating",
    params: { readyFrom: "2026-12-07", offWeek: "2026-11-16" },
  });
  expect(off.bodyVi).toContain("Bạn báo tuần từ thứ Hai 16/11 ăn lệch chỉ tiêu");
  expect(off.bodyEn).toContain("week from Monday, Nov 16");
  expect(
    explain({ ruleId: "checkin.calibrating", params: { readyFrom: "2026-12-07" } }).bodyVi,
  ).not.toContain("lệch chỉ tiêu");
});

it("renders the Part 2 params in Vietnamese", () => {
  expect(
    explain({ ruleId: "checkin.calibrating", params: { readyFrom: "2026-11-23" } }).bodyVi,
  ).toContain("23/11");
  const s = explain({
    ruleId: "progress.strength_range",
    params: { level: "novice", range: "2–8%" },
  }).bodyVi;
  expect(s).toContain("mới tập (dưới 1 năm)");
  expect(s).toContain("2–8%");
  expect(
    explain({ ruleId: "progress.strength_range", params: { level: "nope", range: "2–8%" } }).bodyVi,
  ).not.toContain("nope");
  expect(
    explain({ ruleId: "energy.maintenance", params: { kcal: 2801, pal: 1.6 } }).bodyVi,
  ).toContain("2.801 kcal");
  expect(
    explain({ ruleId: "checkin.weekly_adjust", params: { from: 2360, to: 2240 } }).bodyVi,
  ).toContain("từ 2.360 kcal thành 2.240 kcal");
  expect(explain({ ruleId: "checkin.weekly_adjust", params: { kept: 2170 } }).bodyVi).not.toContain(
    "thành",
  );
  // Held by the safety limits: the number Forge wanted, not "under 50 kcal".
  const capped = explain({ ruleId: "checkin.weekly_adjust", params: { wanted: 1980 } }).bodyVi;
  expect(capped).toContain("Forge muốn hạ chỉ tiêu xuống 1.980 kcal");
  expect(capped).not.toContain("50 kcal");
  // Held because a gain stalled: its own sentence, never the safety limits or "under 50 kcal".
  const gainHeld = explain({ ruleId: "checkin.weekly_adjust", params: { gainHeld: 3220 } });
  expect(gainHeld.bodyVi).toContain("không hạ calo và giữ 3.220 kcal");
  expect(gainHeld.bodyEn).toContain("won't lower your calories and keeps 3,220 kcal");
  expect(gainHeld.bodyVi).toContain("Mục tiêu là tăng cân");
  expect(gainHeld.bodyVi).not.toContain("giới hạn an toàn");
  expect(gainHeld.bodyVi).not.toContain("chưa tới 50 kcal");
  // A week the cap itself moved the target says both, and never that the old target stays.
  const drifted = explain({
    ruleId: "checkin.weekly_adjust",
    params: { from: 1550, to: 1540, wanted: 1400 },
  }).bodyVi;
  expect(drifted).toContain("từ 1.550 kcal thành 1.540 kcal");
  expect(drifted).toContain("Forge muốn hạ chỉ tiêu xuống 1.400 kcal");
  expect(drifted).not.toContain("chỉ tiêu cũ");
  // Without a direction (the API drops one the average contradicts), the weigh-ins and the
  // maintenance they gave still show.
  expect(
    explain({ ruleId: "checkin.weekly_adjust", params: { points: 14, maintenance: 2378 } }).bodyVi,
  ).toContain("Qua 14 lần cân gần nhất, Forge tính lượng calo giữ cân của bạn là 2.378 kcal.");
  // The rate is the check-in's fitted line, named as one: never as weight already gained.
  const fitted = explain({
    ruleId: "checkin.weekly_adjust",
    params: { direction: "tăng", observedKg: 0.21, points: 28 },
  });
  expect(fitted.bodyVi).toContain(
    "Theo đường thẳng Forge vẽ qua các lần cân gần đây, cân đang tăng khoảng 0,21 kg mỗi tuần (số ước tính",
  );
  expect(fitted.bodyVi).not.toContain("Cân của bạn tăng");
  expect(explain({ ruleId: "weight.trend", params: { trendKg: 79.8 } }).bodyVi).toContain(
    "79,8 kg",
  );
  // The owner's case: a 56 left out of a 68,6 average says both numbers and the real reason.
  const leftOut = explain({
    ruleId: "weight.trend",
    params: { trendKg: 68.6, excludedKg: 56 },
  }).bodyVi;
  expect(leftOut).toContain("Cân nặng trung bình của bạn hiện là 68,6 kg.");
  expect(leftOut).toContain("Lần cân 56 kg chưa được tính vào trung bình");
  expect(leftOut).not.toContain("Lần cân gần nhất");
  // A counted last weigh-in reads as the everyday swing, never as left out.
  const counted = explain({
    ruleId: "weight.trend",
    params: { trendKg: 68.6, lastKg: 68.2 },
  }).bodyVi;
  expect(counted).toContain("Lần cân gần nhất là 68,2 kg");
  expect(counted).not.toContain("chưa được tính");
  // The owner confirmed 56: the average restarted there, said in its own sentence with the day,
  // as the Tiến độ panel above the sheet says it ("Tính lại từ 56 kg vì bạn đã xác nhận số này").
  const restarted = explain({
    ruleId: "weight.trend",
    params: { trendKg: 56, restartKg: 56, restartDay: "2026-10-30" },
  }).bodyVi;
  expect(restarted).toContain("Cân nặng trung bình của bạn hiện là 56 kg.");
  expect(restarted).toContain(
    "Forge tính lại trung bình từ 56 kg vì bạn đã xác nhận số này ngày 30/10",
  );
  // A confirmed jump does move the average at once: the lead must not say it never jumps.
  expect(restarted).toContain("thường không nhảy theo từng buổi sáng");
  expect(restarted).not.toMatch(/(?<!thường )không nhảy/u);
  expect(explain({ ruleId: "checkin.intake", params: { intake: "nhiều hơn" } }).bodyVi).toContain(
    "đã ăn nhiều hơn chỉ tiêu",
  );
  expect(
    explain({
      ruleId: "checkin.recheck",
      params: { prior: 2807, low: 2386, high: 3228, edge: "dưới" },
    }).bodyVi,
  ).toContain("2.386–3.228 kcal");
  expect(
    explain({
      ruleId: "checkin.recheck",
      params: { prior: 2900, low: 2465, high: 3335, edge: "trên" },
    }).bodyVi,
  ).toContain("đang chạm giới hạn trên");
  expect(explain({ ruleId: "body.waist", params: { cm: 86.5 } }).bodyVi).toContain("86,5 cm");
  // Which way, in words: "ăn chênh 154 kcal" left the owner guessing.
  const rate = (eat: string) =>
    explain({
      ruleId: "energy.rate",
      params: { direction: "tăng", ratePct: 0.25, kgPerWeek: 0.14, eat, balance: 154 },
    }).bodyVi;
  expect(rate("nhiều hơn")).toContain(
    "mỗi ngày bạn ăn nhiều hơn lượng calo giữ cân khoảng 154 kcal",
  );
  expect(rate("ít hơn")).toContain("ăn ít hơn lượng calo giữ cân");
  // A plain multiple of the resting burn, not a bare "mức vận động là 1,6".
  expect(
    explain({ ruleId: "energy.maintenance", params: { rmr: 1749, pal: 1.6, prior: 2799 } }).bodyVi,
  ).toContain("bạn đốt khoảng 1,6 lần số đó, nên ước tính ban đầu là 2.799 kcal");
});

// The sheets the owner opens most: a plain answer plus his own numbers, the rest under "Xem chi tiết".
it("keeps the priority sheets short, with the policy edge cases folded into the details", () => {
  const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  for (const ruleId of [
    "weight.trend",
    "energy.maintenance",
    "energy.rate",
    "energy.caps",
    "protein.target",
    "macros.split",
    "checkin.calibrating",
    "checkin.weekly_adjust",
    "checkin.intake",
    "checkin.recheck",
  ] as const) {
    const card = CARDS.find((c) => c.ruleId === ruleId)!;
    // The weekly card's change, kept, wanted and gainHeld lines are alternatives: one shows.
    expect(sentences(card.bodyVi), ruleId).toBeLessThanOrEqual(
      ruleId === "checkin.weekly_adjust" ? 7 : 6,
    );
    expect(card.detailVi, ruleId).toBeTruthy();
  }
  // A typical calo-tuần-này sheet: lead + 4 lines at most once its params are filled.
  const calibrating = explain({
    ruleId: "checkin.calibrating",
    params: { readyFrom: "2026-11-23", last7: 3 },
  });
  expect(sentences(calibrating.bodyVi)).toBeLessThanOrEqual(5);
  expect(calibrating.detailVi).toContain("bỏ qua 7 ngày cân đầu");
  // Moved, not deleted: the safety numbers are still in the cards.
  const caps = explain({ ruleId: "energy.caps", params: { floor: 1500, gap: 400 } });
  for (const n of ["25%", "750 kcal", "500 kcal", "0,5%", "1.200–1.500 kcal", "18,5"])
    expect(`${caps.bodyVi} ${caps.detailVi}`).toContain(n);
});

it("counts the weigh-ins Forge could use, never 'you weighed 0 times' after a week of left-out ones", () => {
  // Seven daily weigh-ins, all far off and unconfirmed (or on days marked sick or away): last7 0.
  const c = explain({ ruleId: "checkin.calibrating", params: { last7: 0 } });
  expect(c.bodyVi).not.toMatch(/bạn cân 0 lần/);
  expect(c.bodyVi).toContain("Forge dùng được 0 lần cân của bạn");
  expect(c.bodyVi).toMatch(/chưa xác nhận.*ngày khác thường/);
  expect(c.bodyEn).toContain("Weigh-ins Forge could use in the last 7 days: 0");
  // Eight days marked in a row restart the count, as a gap does.
  expect(c.detailVi).toContain("đánh dấu ngày khác thường, quá 7 ngày liền");
  expect(c.detailEn).toContain("mark off days, for over 7 days in a row");
});

it("cites a resolvable DOI or a Forge heuristic on every Part 2 card and never says 'Tuần này'", () => {
  for (const ruleId of PART2_RULE_IDS) {
    const card = CARDS.find((c) => c.ruleId === ruleId);
    expect(card, ruleId).toBeDefined();
    const { sources, titleVi, bodyVi } = card!;
    expect(sources.length).toBeGreaterThanOrEqual(1);
    // safety.limits holds three answers' limits (kidney, pregnancy, insulin): one source each.
    expect(sources.length).toBeLessThanOrEqual(
      ruleId === "protein.target" ? 4 : ruleId === "safety.limits" ? 3 : 2,
    );
    for (const s of sources)
      expect(s.strength === "heuristic" || /^10\.\d{4,9}\//.test(s.doi ?? ""), ruleId).toBe(true);
    expect(titleVi).not.toMatch(/Tuần này/);
    expect(bodyVi).not.toMatch(/Tuần này/);
  }
});

it("explains the cut rule in the stall card", () => {
  expect(explain({ ruleId: "stall.detected", params: { step: "reduce" } }).bodyVi).toContain(
    "Khi bạn đang giảm cân",
  );
  expect(CARDS.find((c) => c.ruleId === "stall.detected")!.sources.map((s) => s.doi)).toContain(
    "10.1186/s40798-020-00260-z",
  );
  expect(explain({ ruleId: "progress.cut_expectation" }).bodyVi).toContain(
    "không giảm tạ hay đổi bài",
  );
});

it("never tells a kidney user to eat more protein (owner ruling)", () => {
  // checkin.ts passes the grams as a ceiling under the kidney limit: no "cần", no levels to reach.
  const kidney = explain({ ruleId: "protein.target", params: { gPerKg: 0.8, ceiling: 64 } });
  expect(kidney.bodyVi).toContain("Đạm tối đa hôm nay khoảng 64 g (0,8 g cho mỗi kg cân nặng).");
  expect(kidney.bodyEn).toContain("Today's protein ceiling is about 64 g (0.8 g per kg");
  for (const text of [kidney.bodyVi, kidney.detailVi])
    expect(text).not.toMatch(/cần|1,6|2,0|2,4|ăn thêm/);
  for (const text of [kidney.bodyEn, kidney.detailEn])
    expect(text).not.toMatch(/need|1\.6|2\.0|2\.4|extra protein/);
  // Everyone else still reads the amount and the levels.
  const lifter = explain({
    ruleId: "protein.target",
    params: { gPerKg: 2, grams: 160, perMeal: 32 },
  });
  expect(lifter.bodyVi).toContain("Hôm nay bạn cần khoảng 160 g đạm");
  expect(lifter.bodyVi).not.toContain("tối đa hôm nay");
  expect(lifter.detailVi).toContain("1,6 g mỗi kg");
  // Ẩn số keeps only the ceiling's mark (whyReasons): still no levels to reach.
  expect(explain({ ruleId: "protein.target", params: { ceiling: "•••" } }).detailVi).toBe("");
  // focus.ladder's "enough protein" has the kidney exception.
  const ladder = explain({ ruleId: "focus.ladder" });
  expect(ladder.detailVi).toContain("Forge không xét đạm");
  expect(ladder.detailEn).toContain("Forge doesn't count protein");
});

it("keeps the fiber line of the macros card when fat and carbs are left out (pregnancy)", () => {
  const full = explain({
    ruleId: "macros.split",
    params: { fat: 55, carb: 256, fiber: 25, fiberMin: 18 },
  });
  expect(full.bodyVi).toContain("Hôm nay: béo 55 g, tinh bột 256 g.");
  expect(full.bodyVi).toContain("Chất xơ hôm nay ít nhất 18 g, tốt nhất 25 g.");
  expect(full.bodyEn).toContain("Today: fat 55 g, carbs 256 g.");
  const fiberOnly = explain({ ruleId: "macros.split", params: { fiber: 25, fiberMin: 18 } });
  expect(fiberOnly.bodyVi).toContain("Chất xơ hôm nay ít nhất 18 g, tốt nhất 25 g.");
  expect(fiberOnly.bodyEn).toContain("Fiber today: at least 18 g, ideally 25 g.");
  expect(fiberOnly.bodyVi).not.toMatch(/Hôm nay: béo|\{/);
  expect(fiberOnly.bodyEn).not.toMatch(/Today: fat|\{/);
});

it("sets no calorie target while pregnant or breastfeeding, as NASEM 2023 says need rises", () => {
  const limits = explain({ ruleId: "safety.limits" });
  expect(limits.bodyVi).toContain(
    "Đang mang thai hoặc cho con bú: Forge không đặt chỉ tiêu calo, vì nhu cầu cao hơn mức giữ cân",
  );
  expect(limits.bodyVi).toContain("khoảng 350–460 kcal mỗi ngày khi cho con bú hoàn toàn");
  expect(limits.bodyEn).toContain("Pregnant or breastfeeding: Forge sets no calorie target");
  const rate = explain({ ruleId: "energy.rate" });
  for (const text of [limits.bodyVi, rate.bodyVi])
    expect(text).not.toMatch(
      /(mang thai|cho con bú)[^.]*(không cho ăn ít hơn mức giữ cân|bằng lượng calo giữ cân)/,
    );
  for (const text of [limits.bodyEn, rate.bodyEn])
    expect(text).not.toMatch(/(pregnant|breastfeeding)[^.]*(equals maintenance|below maintenance)/);
  expect(rate.bodyVi).toContain("Khi đang mang thai hay cho con bú, Forge không đặt chỉ tiêu calo");
  const cited = CARDS.find((c) => c.ruleId === "safety.limits")!.sources.map((s) => s.doi);
  expect(cited).toContain("10.17226/26818"); // NASEM 2023, DRI for Energy
});

it("says why loaded sets need RIR", () => {
  expect(explain({ ruleId: "rir.target", params: { rir: 2 } }).bodyVi).toContain(
    "Với bài có tạ, Forge cần bạn chọn số lần còn lại",
  );
});

// Params of each Part 2 card, from the plan's evidence table (Task 2).
const PART2_PARAMS: Record<string, string[]> = {
  "energy.maintenance": ["kcal", "prior", "rmr", "pal", "low", "high"],
  "energy.rate": ["direction", "ratePct", "kgPerWeek", "eat", "balance"],
  "energy.caps": ["floor", "gap"],
  "protein.target": ["gPerKg", "grams", "ceiling", "perMeal"],
  "macros.split": ["fat", "carb", "fiber", "fiberMin"],
  "safety.limits": [],
  "weight.trend": [
    "trendKg",
    "restartKg",
    "restartDay",
    "lastKg",
    "excludedKg",
    "direction",
    "rateKg",
  ],
  "checkin.calibrating": ["offWeek", "readyFrom", "last7", "points", "spanDays"],
  "checkin.weekly_adjust": [
    "from",
    "to",
    "kept",
    "wanted",
    "gainHeld",
    "direction",
    "observedKg",
    "points",
    "maintenance",
  ],
  "checkin.intake": ["intake"],
  "checkin.recheck": ["prior", "low", "high", "edge"],
  "progress.weight_band": ["weeks", "low", "high"],
  "progress.strength_range": ["level", "range"],
  "progress.e1rm_trend": ["exercise", "e1rm"],
  "progress.lean_gain_range": ["rate"],
  "progress.cut_expectation": ["rate"],
  "body.measures": ["bmi", "whtr"],
  "body.waist": ["cm"],
};

it("renders every Part 2 card without params, and its placeholders are exactly its params", () => {
  for (const [ruleId, params] of Object.entries(PART2_PARAMS)) {
    const card = CARDS.find((c) => c.ruleId === ruleId);
    expect(card, ruleId).toBeDefined();
    const text = `${card!.bodyVi} ${card!.detailVi ?? ""}`;
    const placeholders = new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
    expect([...placeholders].sort(), ruleId).toEqual([...params].sort());
    const { bodyVi, detailVi } = explain({ ruleId: ruleId as Reason["ruleId"] });
    expect(bodyVi.length, ruleId).toBeGreaterThan(0);
    expect(`${bodyVi} ${detailVi}`, ruleId).not.toMatch(/\{\w+\}/);
  }
});

it("has param-free cards for the Part 4 habit rules", () => {
  for (const ruleId of [
    "checkin.ai_comment",
    "habit.if_then",
    "habit.missed_once",
    "habit.never_miss_twice",
    "habit.minimum_session",
  ] as const) {
    const { bodyVi, titleVi, sources } = explain({ ruleId });
    expect(titleVi).not.toBe("Quy tắc của Forge");
    expect(bodyVi).not.toMatch(/Tuần này|\{/);
    expect(sources.length).toBeGreaterThanOrEqual(1);
  }
  expect(explain({ ruleId: "habit.if_then" }).bodyVi).not.toMatch(/gấp đôi/);
});

it("names every gate that skips the jumps, the 48 h gap and pregnancy included (spec §4.4)", () => {
  const card = explain({ ruleId: "plyo.skipped" });
  for (const words of ["48 giờ", "mang thai", "cho con bú"]) expect(card.bodyVi).toContain(words);
  for (const words of ["48 hours", "pregnant", "breastfeeding"])
    expect(card.bodyEn).toContain(words);
  // Forge cannot ask about these, so the card says it (plyometrics.txt §6-§7): a caution only.
  const vi =
    "Loãng xương đã gãy xẹp đốt sống hoặc thoái hóa khớp nặng thì hỏi bác sĩ trước khi bật nhảy.";
  const en =
    "With osteoporosis and a vertebral fracture, or severe arthritis, ask your doctor before jumping.";
  expect(card.bodyVi).toContain(vi);
  expect(card.bodyEn).toContain(en);
  // No promise for tendons, ligaments or bones (plyometrics.verify.json).
  expect(`${card.bodyVi.replace(vi, "")} ${card.bodyEn.replace(en, "")}`).not.toMatch(
    /gân|dây chằng|xương|tendon|ligament|ACL|bone/i,
  );
});

it("words the jump block for every drill it holds, with no promise past explosiveness (spec §4.6)", () => {
  const card = explain({ ruleId: "plyo.block" });
  // The prep drills run 8-50 reps and the jumps rotate every 4 weeks, not 3-5 and two weeks.
  expect(`${card.bodyVi} ${card.bodyEn}`).not.toMatch(/3–5|hai tuần|two weeks/);
  for (const words of ["làm nhẹ", "hết sức", "48 giờ", "4 tuần"])
    expect(card.bodyVi).toContain(words);
  for (const words of ["stay light", "everything", "48 hours", "4 weeks"])
    expect(card.bodyEn).toContain(words);
  expect(`${card.bodyVi} ${card.bodyEn}`).not.toMatch(
    /gân|dây chằng|xương|mỡ|tendon|ligament|ACL|bone|fat/i,
  );
  expect(card.sources.map((s) => s.pmid ?? s.strength)).toEqual([
    "31136014", // Oxfeldt 2019: adults jump higher after plyometric training
    "heuristic",
  ]);
});

it("words the upper-body drill with no benefit claim, apart from the jump week (spec §4.10)", () => {
  const card = explain({ ruleId: "plyo.upper" });
  const both = `${card.bodyVi} ${card.bodyEn}`;
  // Below the studied dose: no promise of power, speed or anything else, and no landing words.
  expect(both).not.toMatch(
    /sức bật|cải thiện|gân|dây chằng|xương|mỡ|đáp đất|48 giờ|explosive|improve|boost|tendon|ligament|bone|fat|land|48 hours/i,
  );
  // No set count: a deload or "Tập nhẹ hơn" trims the 3 sets.
  expect(both).not.toMatch(/\d hiệp|\d sets/);
  for (const words of ["vài hiệp", "dừng hiệp", "4 tuần", "không hứa"])
    expect(card.bodyVi).toContain(words);
  for (const words of ["a few short sets", "stop the set", "4 weeks", "promises no"])
    expect(card.bodyEn).toContain(words);
  expect(card.sources.map((s) => s.strength)).toEqual(["heuristic"]);
});

it("drops the Part 3 readiness rule and splits the skipped-muscle card", () => {
  expect(ALL_RULE_IDS).not.toContain("readiness.adjusted");
  expect(ALL_RULE_IDS).toHaveLength(63); // + illness.return, readiness.easy, progression.restore, the six body-analysis, four focus, pain.skip_joint, pain.return and plyo.upper cards, body.standards, programme.full_body
  // A card stored in an old session or in Dexie still opens, under the generic title.
  expect(explain({ ruleId: "readiness.adjusted" as RuleId }).titleVi).toBe("Quy tắc của Forge");
  const skip = explain({ ruleId: "pain.skip_muscle", params: { muscle: "chest" } });
  expect(skip.bodyVi).toContain("ngực");
  expect(skip.bodyVi).toContain("7 ngày");
  expect(skip.bodyVi).not.toMatch(/\{\w+\}/);
  expect(explain({ ruleId: "plyo.skipped" }).bodyVi).not.toMatch(/đèn|hồi phục/);
  // The skip sentence moved out of pain.light, which now speaks only of the logged pain level.
  const light = explain({ ruleId: "pain.light", params: { muscle: "chest" } }).bodyVi;
  expect(light).not.toContain("bỏ bài tác động chính");
  const pain = explain({ ruleId: "pain.light", params: { pain: 7 } }).bodyVi;
  expect(pain).not.toContain("bỏ bài tác động chính");
  expect(pain).toContain("Giảm 10%");
  for (const [source, pmid] of [
    [PELLAND, "41343037"],
    [ROBINSON, "38970765"],
    [HALPERIN, "34542869"],
    [HELMS, "29628895"],
    [PLOTKIN, "36199287"],
    [REYNOLDS, "16937972"],
    [BELL, "37730925"],
    [BOSQUET, "23347054"],
    [HAUGEN, "37582807"],
    [RIEBE, "26473759"],
    [SILBERNAGEL, "17307888"],
  ] as const)
    expect(source.pmid, source.citation).toBe(pmid);
});

it("PAIN: explains long-standing pain from Smith 2017 and marks the 24-hour rule as practice", () => {
  const card = CARDS.find((c) => c.ruleId === "pain.chronic")!;
  expect(card.sources.find((s) => s.doi)).toMatchObject({
    doi: "10.1136/bjsports-2016-097383",
    pmid: "28596288",
  });
  const policy = card.sources.find((s) => s.strength === "heuristic")!;
  expect(policy.citation).toMatch(/24 giờ[^;]*thực hành/u);
  const c = explain({ ruleId: "pain.chronic", params: { pain: 7 } });
  expect(c.bodyVi).toContain("7/10");
  expect(`${c.bodyVi} ${c.detailVi}`).toMatch(/giảm tạ|nhẹ đi/u);
  expect(`${c.bodyVi} ${c.detailVi}`).toContain("biên độ");
  expect(c.detailVi).toMatch(/24 giờ[^.]*kinh nghiệm thực hành/u);
  // The ceiling: from 8 the pain counts as new, and the card says that threshold is Forge's own.
  expect(c.bodyVi).toMatch(/Từ 8 trở lên[^.]*đau mới[^.]*đi khám/u);
  expect(policy.citation).toMatch(/từ 8 trở lên xem như đau mới; ngưỡng 8/u);
  // Acute pain stays on the skip card, with the advice to see a doctor or physio.
  const skip = explain({ ruleId: "pain.skip_muscle", params: { muscle: "chest" } }).bodyVi;
  expect(skip).toMatch(/đau mới/u);
  expect(skip).toMatch(/bác sĩ|vật lý trị liệu/u);
  const joint = explain({ ruleId: "pain.skip_joint", params: { joint: "shoulder" } });
  expect(joint.bodyVi).toMatch(/đau mới/iu);
  expect(joint.bodyVi).toMatch(/bác sĩ|vật lý trị liệu/u);
  expect(joint.bodyVi).toContain("báo đau ở vai");
  // A stored reason this build cannot name drops the sentence, never a raw id or placeholder.
  const odd = explain({ ruleId: "pain.skip_joint", params: { joint: "neck" } });
  expect(`${odd.bodyVi} ${odd.bodyEn}`).not.toMatch(/neck|\{\w+\}/);
});

const sentencesOf = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
const placeholders = (s: string) =>
  [...s.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[1])
    .sort()
    .join(",");

it("writes each English card sentence for sentence, with the same params in each", () => {
  // explain drops a sentence whose param is missing: both languages must drop the same ones.
  for (const c of CARDS)
    for (const [vi, en] of [
      [c.bodyVi, c.bodyEn ?? ""],
      [c.detailVi ?? "", c.detailEn ?? ""],
    ] as const)
      expect(sentencesOf(en).map(placeholders), c.ruleId).toEqual(
        sentencesOf(vi).map(placeholders),
      );
});

/** Counts a producer never sends as 1: a new top of the rep range, a break (14 days or more), the
 * activity multiplier (at least 1,4), a weekly adjustment's weigh-ins (at least 8), the 8-week band. */
const NEVER_ONE: Record<string, Record<string, number>> = {
  "progression.reps_first": { reps: 13 },
  "break.return": { days: 14 },
  "energy.maintenance": { pal: 1.4 },
  "checkin.weekly_adjust": { points: 8 },
  "progress.weight_band": { weeks: 8 },
};

it("needs no English plural after a count that can be 1", () => {
  // fill() has no one|many forms: "1 reps", "1 times" and "1 hours" must not happen.
  const found = CARDS.flatMap((c) => {
    const params = {
      ...Object.fromEntries(
        [...`${c.bodyEn} ${c.detailEn ?? ""}`.matchAll(/\{(\w+)\}/g)].map((m) => [m[1], 1]),
      ),
      ...NEVER_ONE[c.ruleId],
    };
    const { bodyEn, detailEn } = explain({ ruleId: c.ruleId, params });
    return sentencesOf(`${bodyEn} ${detailEn}`)
      .filter((s) => /\b1 (?!was\b)[A-Za-z-]+s\b/.test(s))
      .map((s) => `${c.ruleId}: ${s}`);
  });
  expect(found).toEqual([]);
});

it("words the body cards as the analysis reads them: past the MDC, either sex", () => {
  const change = explain({ ruleId: "body.scan_change" });
  // compareScans counts a change as real only strictly past its MDC95 (§14.2, §15).
  expect(change.bodyVi).toContain("cơ xương trên 1,4 kg, khối nạc và mỡ trên 2 kg");
  expect(change.bodyVi).not.toMatch(/từ 1,4|từ 2 kg|từ 2,8/);
  expect(change.bodyEn).toContain("skeletal muscle more than 1.4 kg");
  const mass = explain({ ruleId: "body.muscle_mass", params: { ffmi: 14.5, pct: 40, smi: 6 } });
  expect(mass.bodyVi).toContain("cao hơn khoảng 40% người cùng giới và tuổi");
  expect(mass.bodyVi).not.toMatch(/\bnam cùng tuổi/);
  expect(mass.bodyEn).not.toMatch(/\b(men your age|young man)\b/);
  // The pair rule can call 79 % against 75 % a lag: the card no longer calls that equal.
  expect(explain({ ruleId: "body.potential" }).detailVi).not.toContain("coi như ngang nhau");
});

it("waits on each reason's own data, and never says one input holds them all (§9)", () => {
  const gain = explain({ ruleId: "body.gain_cause" });
  expect(gain.bodyVi).not.toContain("Trước khi nêu lý do");
  expect(gain.bodyVi).toContain("hai lần đo InBody có thể thay cho các lần cân");
  expect(gain.bodyEn).toContain("two InBody scans can stand in for the weigh-ins");
});

it("explains the ladder on its own card, with §2.5's sources", () => {
  const card = CARDS.find((c) => c.ruleId === "focus.ladder");
  const cited = (card?.sources ?? []).flatMap((s) => ((s.pmid ?? s.doi) ? [s.pmid ?? s.doi] : []));
  expect(cited).toEqual([
    "32108724", // Scarpelli 2022
    "37796222", // Enes 2024
    "39665246", // Barsuhn 2025
    "10.1007/s42978-026-00387-7", // Räntilä 2026
    "26280652", // Damas 2016
    "15947721", // Hubal 2005
  ]);
  const { bodyVi, detailVi } = explain({ ruleId: "focus.ladder" });
  for (const word of ["8 tuần", "2 hiệp", "đổi sang bài khác"]) expect(bodyVi).toContain(word);
  expect(detailVi).toContain("30%");
  expect(explain({ ruleId: "focus.extra" }).detailVi).toContain("mục tiêu có thể tăng thêm 2 hiệp");
});

it("tells a return to the pre-ease load apart from an earned step", () => {
  // Bench 65 -> 72.5 kg after a sick day's eased session at 9/9/8 reps: three plates back, no top.
  const restore = explain({ ruleId: "progression.restore", params: { from: 65, to: 72.5 } });
  expect(restore.titleVi).toBe("Quay lại mức tạ cũ");
  expect(restore.bodyVi).toContain("từ 65 kg lên 72,5 kg");
  expect(restore.bodyVi).not.toMatch(
    /nấc nhỏ nhất|làm tới số lần cao nhất của bài|làm tốt mọi hiệp/,
  );
  expect(restore.bodyEn).not.toMatch(/smallest step|nailed/);
  // Both eased-session cards promise the old load back, not a fresh increase.
  for (const ruleId of ["illness.return", "readiness.easy", "break.return"] as const)
    expect(explain({ ruleId }).bodyVi).toContain("quay lại mức tạ cũ");
});

it("explains the 2- and 3-day programmes with the sets they really plan, and blames no one", () => {
  const card = explain({ ruleId: "programme.full_body" });
  // The figures the builder test holds fb2 and fb3 to at 60 minutes.
  for (const words of ["5–6 hiệp", "7–9 hiệp", "10 hiệp", "hai tuần liền", "chỉ đổi khi bạn bấm"])
    expect(card.bodyVi).toContain(words);
  for (const words of [
    "5–6 sets",
    "about 7–9",
    "10 sets",
    "two weeks in a row",
    "only when you tap",
  ])
    expect(card.bodyEn).toContain(words);
  expect(card.detailVi).toContain("không phải bạn tập thiếu");
  expect(card.detailVi).toContain("4 tuần sau");
  // The same number of sentences in both languages, so one never says more than the other.
  const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).length;
  expect(sentences(card.bodyEn)).toBe(sentences(card.bodyVi));
  expect(sentences(card.detailEn)).toBe(sentences(card.detailVi));
  expect(card.sources.map((s) => s.strength)).toEqual(["moderate", "strong", "heuristic"]);
  expect(`${card.bodyVi} ${card.detailVi}`).not.toMatch(/!|lười|bỏ bê|thất bại/);
});
