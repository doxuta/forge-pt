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

it("reads insulin or a sulfonylurea as the diagnosed diabetes it means, whatever question 3 got", () => {
  const onInsulin = { ...ok, age: 60, insulinOrSulfonylurea: true };
  expect(screen({ ...onInsulin, exercisesRegularly: false }, false).status).toBe("see_doctor");
  expect(screen({ ...onInsulin, exercisesRegularly: false }, true).status).toBe("clear");
  expect(screen(onInsulin, false)).toMatchObject({
    status: "clear",
    limits: { moderateOnly: true, deficitCapMild: true },
  });
  expect(screen(onInsulin, true).limits.moderateOnly).toBe(false);
  // Question 7 also covers "the doctor said less protein": it stays a protein limit only.
  expect(screen({ ...ok, exercisesRegularly: false, kidneyDisease: true }, false)).toMatchObject({
    status: "clear",
    limits: { moderateOnly: false, noHighProtein: true },
  });
});
