import { expect, it } from "vitest";
import { type ScreeningAnswers, screen } from "../src/index.ts";

const ok: ScreeningAnswers = {
  age: 23,
  exercisesRegularly: true,
  knownDisease: false,
  symptoms: false,
  pregnantOrBreastfeeding: false,
  insulinOrSulfonylurea: false,
  kidneyDisease: false,
};

it("applies the ACSM-style screening rules", () => {
  expect(screen({ ...ok, age: 17 }, false).status).toBe("blocked");
  expect(screen({ ...ok, symptoms: true }, false).status).toBe("see_doctor");
  expect(screen({ ...ok, knownDisease: true, exercisesRegularly: false }, false).status).toBe(
    "see_doctor",
  );
  expect(screen({ ...ok, symptoms: true }, true).status).toBe("clear");
  expect(screen({ ...ok, pregnantOrBreastfeeding: true }, false).limits.noCalorieDeficit).toBe(
    true,
  );
  expect(screen({ ...ok, kidneyDisease: true }, false).limits.noHighProtein).toBe(true);
  expect(screen({ ...ok, knownDisease: true }, false)).toMatchObject({
    status: "clear",
    limits: { moderateOnly: true },
  });
  expect(screen({ ...ok, knownDisease: true }, true).limits.moderateOnly).toBe(false);
  expect(screen({ ...ok, exercisesRegularly: false }, false).limits.startNovice).toBe(true);
});

it("keeps minors blocked, clears a healthy regular exerciser and caps the deficit on insulin", () => {
  expect(screen({ ...ok, age: 17 }, true).status).toBe("blocked");
  expect(screen({ ...ok, age: Number.NaN }, false).status).toBe("blocked");
  expect(screen(ok, false)).toEqual({
    status: "clear",
    limits: {
      noCalorieDeficit: false,
      deficitCapMild: false,
      noHighProtein: false,
      moderateOnly: false,
      startNovice: false,
    },
  });
  expect(screen({ ...ok, insulinOrSulfonylurea: true }, false).limits.deficitCapMild).toBe(true);
  expect(screen({ ...ok, insulinOrSulfonylurea: true }, true).limits.deficitCapMild).toBe(false);
});

it("starts a cleared non-exerciser who needed the doctor at moderate, as ACSM says", () => {
  const notRegular = { ...ok, exercisesRegularly: false };
  for (const answers of [
    { ...notRegular, knownDisease: true },
    { ...notRegular, symptoms: true },
    { ...notRegular, knownDisease: true, symptoms: true },
  ]) {
    expect(screen(answers, false)).toMatchObject({
      status: "see_doctor",
      limits: { moderateOnly: true },
    });
    expect(screen(answers, true)).toMatchObject({
      status: "clear",
      limits: { moderateOnly: true },
    });
  }
  // Nothing sent them to the doctor: no limit here, and a regular exerciser's clearance still lifts it.
  expect(screen(notRegular, false).limits.moderateOnly).toBe(false);
  expect(screen({ ...ok, symptoms: true }, true).limits.moderateOnly).toBe(false);
  expect(screen({ ...ok, knownDisease: true, symptoms: true }, true).limits.moderateOnly).toBe(
    false,
  );
});
