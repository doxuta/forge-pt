import { expect, it } from "vitest";
import { READ_MORE, TRAINING_TOPICS } from "../src/index.ts";

it("ships the 18 training, volume and RIR topics", () => {
  expect(TRAINING_TOPICS).toHaveLength(18);
  expect(READ_MORE.get("autoreg.adjust")).toContain("edu.rir.autoreg_evidence");
  expect(READ_MORE.get("rir.target")).toEqual(
    expect.arrayContaining(["edu.training.failure", "edu.rir.how_to_rate", "edu.rir.accuracy"]),
  );
  expect(TRAINING_TOPICS.find((t) => t.topicId === "edu.rir.accuracy")!.bodyVi).not.toMatch(
    /AMRAP/,
  );
});
