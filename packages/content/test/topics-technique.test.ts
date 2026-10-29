import { expect, it } from "vitest";
import { READ_MORE, TECHNIQUE_TOPICS } from "../src/index.ts";

it("ships the 10 technique, safety and cardio topics", () => {
  expect(TECHNIQUE_TOPICS).toHaveLength(10);
  expect(TECHNIQUE_TOPICS.find((t) => t.topicId === "edu.safety.emergency_stop")!.bodyVi).toContain(
    "115",
  );
  expect(READ_MORE.get("pain.light")).toContain("edu.safety.pain_during");
  expect(READ_MORE.get("screening.see_doctor")).toContain("edu.safety.injury_risk");
  expect(READ_MORE.get("sport.no_heavy_lower")).toContain("edu.training.cardio");
});
