import { expect, it } from "vitest";
import { TECHNIQUE_TOPICS } from "../src/index.ts";

it("ships the 10 technique, safety and cardio topics", () => {
  expect(TECHNIQUE_TOPICS).toHaveLength(10);
  expect(TECHNIQUE_TOPICS.find((t) => t.topicId === "edu.safety.emergency_stop")!.bodyVi).toContain(
    "115",
  );
});
