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
