import { type GirthReading, JARGON_PATTERN, SITES, type Site } from "@forge/engine";
import { describe, expect, it } from "vitest";
import {
  dueText,
  girthChange,
  girthDetail,
  jumpText,
  MEASURE_LEAD,
  rangeText,
  repeatText,
  SITE_EXAMPLE,
  SITE_HOW_VI,
  SITE_SHORT_VI,
  SITE_VI,
} from "../src/index.ts";

const reading = (r: Partial<GirthReading> & { site: Site }): GirthReading => ({
  state: "never",
  last: null,
  now: null,
  d4w: null,
  ...r,
});
const READINGS: GirthReading[] = [
  reading({
    site: "waist",
    state: "same",
    now: 78.5,
    d4w: -1.2,
    last: { day: "2026-12-30", cm: 78 },
  }),
  reading({ site: "arm", state: "up", now: 34.2, d4w: 1.3, last: { day: "2026-12-30", cm: 34.4 } }),
  reading({
    site: "hip",
    state: "down",
    now: 93.4,
    d4w: -2.6,
    last: { day: "2026-12-30", cm: 93 },
  }),
  reading({ site: "calf", state: "new", now: 37.5, last: { day: "2026-12-30", cm: 37.5 } }),
  reading({ site: "neck", state: "skipped", last: { day: "2026-11-20", cm: 38.5 } }),
  reading({ site: "ankle" }),
];
const NUMBERS = /\d+[,.]\d|\b(?:78|34|93|37|38)\b/;

describe("body copy", () => {
  it("names and explains all eleven sites, the right side for limbs", () => {
    for (const site of SITES) {
      expect(SITE_VI[site], site).toBeTruthy();
      expect(SITE_SHORT_VI[site], site).toBeTruthy();
      expect(SITE_HOW_VI[site].length, site).toBeGreaterThan(30);
    }
    expect(SITE_VI.chest).toBe("Vòng 1 – ngực");
    expect(SITE_VI.waist).toBe("Vòng 2 – eo");
    expect(SITE_VI.hip).toBe("Vòng 3 – mông");
    expect([SITE_VI.shoulder, SITE_SHORT_VI.shoulder]).toEqual(["Vòng vai", "Vai"]);
    expect(SITE_EXAMPLE.shoulder).toBe(110);
    for (const site of ["arm", "forearm", "wrist", "thigh", "calf", "ankle"] as const)
      expect(SITE_HOW_VI[site], site).toMatch(/phải/);
  });

  it("says a change within the tape's error is no change", () => {
    const [waist] = READINGS;
    expect(girthChange(waist!, false)).toBe("Gần như giữ nguyên so với 4 tuần trước");
    expect(girthDetail(waist!, false)).toContain("gần như giữ nguyên");
    // The row's number, the newest tape, never the window's mean (78,5) as if it were measured.
    expect(girthDetail(waist!, false)).toContain("Vòng 2 – eo 78 cm,");
    expect(girthDetail(READINGS[1]!, false)).toContain("Bắp tay (gồng) 34,4 cm,");
    expect(girthDetail(waist!, false)).toContain("1,2 cm");
    expect(girthChange(READINGS[1]!, false)).toBe("Tăng 1,3 cm so với 4 tuần trước");
    expect(girthChange(READINGS[2]!, false)).toBe("Giảm 2,6 cm so với 4 tuần trước");
    expect(girthChange(READINGS[3]!, false)).toBe("Mới đo, cần thêm vài tuần để so");
    expect(girthChange(READINGS[4]!, false)).toBe("Lần trước bỏ qua, chưa có số mới để so");
    expect(girthChange(READINGS[5]!, false)).toBe("Chưa đo");
  });

  it("keeps the user's numbers out of every hidden sentence", () => {
    for (const r of READINGS) {
      expect(girthChange(r, true), r.site).not.toMatch(NUMBERS);
      expect(girthDetail(r, true), r.site).not.toMatch(NUMBERS);
    }
    expect(jumpText("arm", { day: "2026-12-01", cm: 33 }, true)).not.toMatch(/33/);
    expect(jumpText("arm", { day: "2026-12-01", cm: 33 }, false)).toContain("(33 cm)");
    expect(jumpText("waist", { day: null, cm: 90 }, false)).toContain("số đo lúc bắt đầu");
  });

  it("writes dates the way the screen's language does", () => {
    // Vietnamese by default ("30/12"); a screen in English hands in its own day ("Dec 30").
    expect(girthDetail(READINGS[3]!, false)).toContain("từ 30/12");
    const say = {
      t: (vi: string, vars?: Record<string, string | number>) =>
        vi.replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k])),
      num: String,
      day: () => "Dec 30",
    };
    expect(girthDetail(READINGS[3]!, false, say)).toContain("Dec 30");
    expect(girthDetail(READINGS[4]!, false, say)).toContain("Dec 30");
    expect(jumpText("arm", { day: "2026-12-01", cm: 33 }, true, say)).toContain("Dec 30");
  });

  it("says what to type, when to measure again and how often", () => {
    expect(rangeText("arm")).toBe("Nhập Bắp tay (gồng) từ 15 đến 70 cm, ví dụ 33,5.");
    expect(repeatText("chest", [90, 91.2])).toBe(
      "Hai lần đo lệch 1,2 cm, nhiều hơn 1 cm. Đo thêm lần 3, Forge sẽ lấy số ở giữa.",
    );
    expect(dueText(7)).toContain("mỗi tuần");
    expect(dueText(3)).toContain("mỗi 3 ngày");
  });

  it("uses plain words only", () => {
    const all = [
      MEASURE_LEAD,
      ...SITES.flatMap((s) => [SITE_VI[s], SITE_HOW_VI[s], rangeText(s), repeatText(s, [30, 32])]),
      ...READINGS.flatMap((r) =>
        [true, false].flatMap((h) => [girthChange(r, h), girthDetail(r, h)]),
      ),
      dueText(7),
      dueText(3),
    ];
    expect(all.filter((t) => JARGON_PATTERN.test(t) || /\bMDC\b|\bset\b|mép/i.test(t))).toEqual([]);
  });
});
