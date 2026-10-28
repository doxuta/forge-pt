import { ALL_RULE_IDS, type Reason } from "@forge/engine";
import { expect, it } from "vitest";
import { CARDS, explain, MUSCLE_VI } from "../src/index.ts";

it("has exactly one sourced card per rule id and fills params", () => {
  expect(new Set(CARDS.map((c) => c.ruleId)).size).toBe(ALL_RULE_IDS.length);
  for (const c of CARDS)
    for (const s of c.sources)
      expect(Boolean(s.doi || s.pmid) || s.strength === "heuristic").toBe(true);
  for (const c of CARDS) {
    expect(c.sources.length).toBeGreaterThanOrEqual(1);
    expect(c.sources.length).toBeLessThanOrEqual(2);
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
    { ruleId: "calibration.first_set" },
    { ruleId: "calibration.first_set", params: { e1rm: 84 } },
  ];
  for (const r of reasons) expect(explain(r).bodyVi).not.toMatch(/\{\w+\}/);
  expect(explain({ ruleId: "pain.light", params: { muscle: "chest" } }).bodyVi).toContain(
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
    [{ ruleId: "break.return", params: { days: 30, loadFactor: 0.8 } }, "80%"],
    [{ ruleId: "rir.target", params: { rir: 2 } }, "RIR 2"],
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
    expect(bodyVi).not.toMatch(/[{}]|lower_a|side_delts|\bswap\b|\breduce\b|0\.8\b/);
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

it("says why loaded sets need RIR", () => {
  expect(explain({ ruleId: "rir.target", params: { rir: 2 } }).bodyVi).toContain(
    "Với bài có tạ, Forge cần bạn chọn số lần còn lại",
  );
});
