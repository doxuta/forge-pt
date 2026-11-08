import { describe, expect, it } from "vitest";
import {
  addDays,
  moderateLimitLifted,
  rescreen,
  type ScreeningAnswers,
  screen,
} from "../src/index.ts";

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
});

it("reads question 7's kidney disease as the renal disease ACSM counts, whatever question 3 got", () => {
  // Riebe 2015: cardiovascular, metabolic or renal disease. Question 7 also covers "the doctor said
  // less protein"; sending that person to the doctor first errs on the safe side.
  const kidney = { ...ok, kidneyDisease: true };
  expect(screen({ ...kidney, exercisesRegularly: false }, false)).toMatchObject({
    status: "see_doctor",
    limits: { moderateOnly: true, noHighProtein: true },
  });
  expect(screen({ ...kidney, exercisesRegularly: false }, true).status).toBe("clear");
  expect(screen(kidney, false)).toMatchObject({
    status: "clear",
    limits: { moderateOnly: true, noHighProtein: true },
  });
  expect(screen(kidney, true).limits.moderateOnly).toBe(false);
});

it("reads a stored row by today's rules, its clearance from attestedAt, a bad row as stored", () => {
  // A kidney row stored before kidney disease counted as known disease said clear, no limit.
  const answers = { ...ok, exercisesRegularly: false, kidneyDisease: true };
  expect(rescreen({ answers, attestedAt: null })).toMatchObject({
    status: "see_doctor",
    limits: { moderateOnly: true, noHighProtein: true },
  });
  expect(rescreen({ answers, attestedAt: new Date("2026-11-01T00:00:00Z") })).toMatchObject({
    status: "clear",
    limits: { moderateOnly: true },
  });
  expect(rescreen({ answers: { ...answers, kidneyDisease: "yes" }, attestedAt: null })).toBeNull();
  expect(rescreen({ answers: null, attestedAt: null })).toBeNull();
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

describe("moderateLimitLifted", () => {
  const MONDAY = "2027-02-01";
  const at = (day: string) => new Date(`${day}T12:00:00+07:00`);
  /** `perWeek` sessions in each of the `weeks` whole weeks before MONDAY. */
  const log = (weeks: number, perWeek: number) =>
    Array.from({ length: weeks }, (_, w) =>
      Array.from({ length: perWeek }, (_, i) => addDays(MONDAY, -7 * (w + 1) + i * 2)),
    ).flat();
  const lifted = (sessionDays: string[], painDays: string[] = [], day = MONDAY) =>
    moderateLimitLifted({ sessionDays, painDays, at: at(day) });

  it("needs 8 of the last 12 whole weeks with 2 or more sessions", () => {
    expect(lifted(log(7, 2))).toBe(false);
    expect(lifted(log(8, 2))).toBe(true);
    expect(lifted(log(12, 1))).toBe(false);
  });
  it("does not count this week, nor weeks before the last 12", () => {
    const thisWeek = [MONDAY, addDays(MONDAY, 1)];
    expect(lifted([...log(7, 2), ...thisWeek], [], addDays(MONDAY, 2))).toBe(false);
    const old = log(20, 2).filter((d) => d < addDays(MONDAY, -7 * 12));
    expect(old.length).toBeGreaterThan(0);
    expect(lifted(old)).toBe(false);
  });
  it("holds it through 14 days after a new pain report, and not a day longer", () => {
    const pain = [addDays(MONDAY, -13)];
    expect(lifted(log(8, 2), pain)).toBe(false);
    expect(lifted(log(8, 2), [addDays(MONDAY, -14)])).toBe(true);
  });
  it("reads no pain from after the moment it is asked about", () => {
    expect(lifted(log(8, 2), [addDays(MONDAY, 1)])).toBe(true);
  });
});
