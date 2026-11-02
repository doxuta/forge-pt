import { describe, expect, it } from "vitest";
import {
  addDays,
  bodyVerdict,
  type GirthReading,
  type Site,
  type TrendPoint,
} from "../src/index.ts";

const TODAY = "2026-11-30";
/** Daily trend from 35 days back, moving `perWeek` kg a week from 55. */
const trend = (perWeek: number): TrendPoint[] =>
  Array.from({ length: 36 }, (_, i) => ({
    day: addDays(TODAY, i - 35),
    kg: Math.round((55 + (perWeek * i) / 7) * 100) / 100,
  }));
const girth = (
  site: Site,
  state: GirthReading["state"],
  d4w: number | null = null,
): GirthReading => ({
  site,
  state,
  last: { day: TODAY, cm: 30 },
  now: 30,
  d4w,
});
/** A lift whose estimated max went from `before` to `now` over four weeks. */
const lift = (nameVi: string, before: number, now: number) => ({
  nameVi,
  points: [
    { day: addDays(TODAY, -35), e1rm: before },
    { day: addDays(TODAY, -30), e1rm: before },
    { day: addDays(TODAY, -6), e1rm: now },
    { day: addDays(TODAY, -2), e1rm: now },
  ],
});
const gain = { goal: "gain" as const, ratePctPerWeek: 0.25, weightKg: 55, today: TODAY };

describe("bodyVerdict", () => {
  it("says nothing before three weeks of weigh-ins", () => {
    const short = trend(0.2).slice(-14);
    expect(bodyVerdict({ ...gain, trend: short, girths: [], lifts: [] }).kind).toBe("unclear");
  });

  it("reads a gain with a steady waist and a stronger bench as muscle", () => {
    const v = bodyVerdict({
      ...gain,
      trend: trend(0.15),
      girths: [girth("waist", "same", 0.5), girth("arm", "up", 1.2)],
      lifts: [lift("Đẩy ngực", 60, 63)],
    });
    expect(v).toMatchObject({
      kind: "lean_gain",
      weightChange: 0.6,
      expectedChange: 0.6,
      sitesUp: ["arm"],
      liftsUp: ["Đẩy ngực"],
    });
  });

  it("reads a gain with a growing waist and nothing stronger as mostly fat", () => {
    const v = bodyVerdict({
      ...gain,
      trend: trend(0.4),
      girths: [girth("waist", "up", 3)],
      lifts: [lift("Đẩy ngực", 60, 60.5)],
    });
    expect(v.kind).toBe("fat_gain");
  });

  it("calls a gain with both a growing waist and a stronger lift mixed", () => {
    const v = bodyVerdict({
      ...gain,
      trend: trend(0.3),
      girths: [girth("waist", "up", 2.6)],
      lifts: [lift("Squat", 80, 84)],
    });
    expect(v.kind).toBe("mixed_gain");
  });

  it("does not guess muscle or fat from weight alone", () => {
    expect(bodyVerdict({ ...gain, trend: trend(0.2), girths: [], lifts: [] }).kind).toBe(
      "gain_unknown",
    );
  });

  it("says a flat weight on a gain goal is not gaining, whatever else moved", () => {
    const v = bodyVerdict({ ...gain, trend: trend(0), girths: [], lifts: [lift("Squat", 80, 84)] });
    expect(v.kind).toBe("not_gaining");
  });

  it("warns of lost muscle when weight falls with a main lift down 5 %", () => {
    const lose = { goal: "lose" as const, ratePctPerWeek: 0.5, weightKg: 70, today: TODAY };
    expect(
      bodyVerdict({ ...lose, trend: trend(-0.4), girths: [], lifts: [lift("Squat", 100, 94)] })
        .kind,
    ).toBe("muscle_risk");
    expect(
      bodyVerdict({ ...lose, trend: trend(-0.4), girths: [], lifts: [lift("Squat", 100, 99)] })
        .kind,
    ).toBe("fat_loss");
    expect(bodyVerdict({ ...lose, trend: trend(0), girths: [], lifts: [] }).kind).toBe(
      "not_losing",
    );
  });

  it("reads a recomp by the waist and muscle signs, not by the weight", () => {
    const recomp = { goal: "recomp" as const, ratePctPerWeek: 0, weightKg: 70, today: TODAY };
    expect(
      bodyVerdict({ ...recomp, trend: trend(0), girths: [girth("arm", "up", 1)], lifts: [] }).kind,
    ).toBe("recomp_on_track");
    expect(
      bodyVerdict({ ...recomp, trend: trend(0), girths: [girth("waist", "up", 3)], lifts: [] })
        .kind,
    ).toBe("recomp_fat");
    expect(bodyVerdict({ ...recomp, trend: trend(0), girths: [], lifts: [] }).kind).toBe(
      "recomp_slow",
    );
  });

  it("measures from a restart, not across a confirmed jump", () => {
    const t = trend(0.2);
    // A confirmed jump 10 days ago: only 10 days of the new line, too short to read.
    t[25] = { ...t[25]!, kg: 58, restart: true };
    for (let i = 26; i < t.length; i++) t[i] = { ...t[i]!, kg: 58 };
    expect(bodyVerdict({ ...gain, trend: t, girths: [], lifts: [] }).kind).toBe("unclear");
  });
});

it("compares a first month's lifts with its first weeks", () => {
  const firstMonth = {
    nameVi: "Kéo xô",
    points: [
      { day: addDays(TODAY, -25), e1rm: 28 },
      { day: addDays(TODAY, -4), e1rm: 35 },
    ],
  };
  const v = bodyVerdict({ ...gain, trend: trend(0.15), girths: [], lifts: [firstMonth] });
  expect(v.liftsUp).toEqual(["Kéo xô"]);
});
