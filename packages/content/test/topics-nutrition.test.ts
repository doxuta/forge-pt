import { expect, it } from "vitest";
import { NUTRITION_TOPICS, READ_MORE } from "../src/index.ts";

it("ships the 23 nutrition, weigh-in, body and sleep topics", () => {
  expect(NUTRITION_TOPICS).toHaveLength(23);
  expect(READ_MORE.get("weight.trend")).toContain("edu.weigh.weekend");
  expect(READ_MORE.get("checkin.weekly_adjust")).toContain("edu.energy.how_learned");
  for (const t of NUTRITION_TOPICS)
    expect(`${t.titleVi} ${t.bodyVi}`, t.topicId).not.toMatch(
      /cân mỗi ngày giúp (tăng cân|tăng cơ)/i,
    );
  const sleep = NUTRITION_TOPICS.filter((t) => t.topicId.startsWith("edu.sleep."));
  expect(sleep).toHaveLength(3);
  for (const t of sleep)
    expect(`${t.titleVi} ${t.bodyVi}`, t.topicId).not.toMatch(/Forge (đo|theo dõi) giấc ngủ/);
  expect(READ_MORE.get("protein.target")).toHaveLength(5);
});

it("RECOMP: Thể trạng đẹp trains like gain and differs only in food", () => {
  const t = NUTRITION_TOPICS.find((x) => x.topicId === "edu.gain.recomp")!;
  expect(t.bodyVi).toMatch(/phần tập[^.]*giống hệt mục tiêu tăng cân/u);
  expect(t.bodyVi).toContain("10 hiệp");
  expect(t.bodyVi).toContain("còn dư 1–3 lần");
  // The food difference is calories (maintenance, not a surplus); protein is close to gain's (2.0 g/kg there).
  expect(t.bodyVi).toMatch(/khác ở số calo: giữ cân thay vì ăn dư/u);
  expect(t.bodyVi).toMatch(/Đạm gần giống mục tiêu tăng cân[^.]*1,6 g đạm/u);
  expect(t.bodyVi).not.toMatch(/ăn nhiều đạm|ít hơn một chút\./u);
  expect(t.sources.map((s) => s.doi)).toContain("10.1249/MSS.0000000000003897");
});
