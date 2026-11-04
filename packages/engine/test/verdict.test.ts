import { describe, expect, it } from "vitest";
import {
  addDays,
  bodyVerdict,
  type EnergyContext,
  evaluateWeek,
  type GirthLog,
  type GirthReading,
  readGirths,
  type Site,
  startRecord,
  type WeighIn,
} from "../src/index.ts";

const TODAY = "2026-11-30";
/** Daily weigh-ins from 35 days back, moving `perWeek` kg a week from 55. */
const trend = (perWeek: number): WeighIn[] =>
  Array.from({ length: 36 }, (_, i) => ({
    day: addDays(TODAY, i - 35),
    kg: Math.round((55 + (perWeek * i) / 7) * 100) / 100,
    status: "ok",
  }));
const girth = (
  site: Site,
  state: GirthReading["state"],
  d4w: number | null = null,
  cm = 30,
): GirthReading => ({
  site,
  state,
  last: { day: TODAY, cm },
  now: cm,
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
const gain = {
  goal: "gain" as const,
  ratePctPerWeek: 0.25,
  weightKg: 55,
  heightCm: 170,
  today: TODAY,
};
/** A waist past half of gain's 170 cm: fat above its healthy level. */
const HIGH_WAIST_CM = 90;

describe("bodyVerdict", () => {
  it("says nothing before three weeks of weigh-ins", () => {
    const short = trend(0.2).slice(-14);
    expect(bodyVerdict({ ...gain, weighIns: short, girths: [], lifts: [] }).kind).toBe("unclear");
  });

  it("reads a gain with a steady waist and a stronger bench as muscle", () => {
    const v = bodyVerdict({
      ...gain,
      weighIns: trend(0.15),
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

  it("reads a gain with a growing waist above healthy and nothing stronger as mostly fat", () => {
    const v = bodyVerdict({
      ...gain,
      weighIns: trend(0.4),
      girths: [girth("waist", "up", 3, HIGH_WAIST_CM)],
      lifts: [lift("Đẩy ngực", 60, 60.5)],
    });
    expect(v.kind).toBe("fat_gain");
  });

  it("calls a gain with both a growing waist above healthy and a stronger lift mixed", () => {
    const v = bodyVerdict({
      ...gain,
      weighIns: trend(0.3),
      girths: [girth("waist", "up", 2.6, HIGH_WAIST_CM)],
      lifts: [lift("Squat", 80, 84)],
    });
    expect(v.kind).toBe("mixed_gain");
  });

  it("does not guess muscle or fat from weight alone", () => {
    expect(bodyVerdict({ ...gain, weighIns: trend(0.2), girths: [], lifts: [] }).kind).toBe(
      "gain_unknown",
    );
  });

  it("says a flat weight on a gain goal is not gaining, whatever else moved", () => {
    const v = bodyVerdict({
      ...gain,
      weighIns: trend(0),
      girths: [],
      lifts: [lift("Squat", 80, 84)],
    });
    expect(v.kind).toBe("not_gaining");
  });

  it("warns of lost muscle when weight falls with a main lift down 5 %", () => {
    const lose = { ...gain, goal: "lose" as const, ratePctPerWeek: 0.5, weightKg: 70 };
    expect(
      bodyVerdict({ ...lose, weighIns: trend(-0.4), girths: [], lifts: [lift("Squat", 100, 94)] })
        .kind,
    ).toBe("muscle_risk");
    expect(
      bodyVerdict({ ...lose, weighIns: trend(-0.4), girths: [], lifts: [lift("Squat", 100, 99)] })
        .kind,
    ).toBe("fat_loss");
    expect(bodyVerdict({ ...lose, weighIns: trend(0), girths: [], lifts: [] }).kind).toBe(
      "not_losing",
    );
  });

  it("never reads a session lightened on purpose as lost strength", () => {
    const lose = { ...gain, goal: "lose" as const, ratePctPerWeek: 0.5, weightKg: 70 };
    // Back after a break at 0.9 of the load and RIR 3: the only squat of the last two weeks.
    const points = [
      { day: addDays(TODAY, -35), e1rm: 58.5 },
      { day: addDays(TODAY, -28), e1rm: 61.5 },
      { day: addDays(TODAY, -5), e1rm: 54.7, eased: true },
    ];
    const v = bodyVerdict({
      ...lose,
      weighIns: trend(-0.4),
      girths: [],
      lifts: [{ nameVi: "Squat", points }],
    });
    expect(v).toMatchObject({ kind: "fat_loss", liftsDown: [], liftsUp: [] });
    // The same point lifted as planned is a real drop.
    const real = points.map(({ day, e1rm }) => ({ day, e1rm }));
    expect(
      bodyVerdict({
        ...lose,
        weighIns: trend(-0.4),
        girths: [],
        lifts: [{ nameVi: "Squat", points: real }],
      }),
    ).toMatchObject({ kind: "muscle_risk", liftsDown: ["Squat"] });
    // An eased point in the earlier span is no baseline either: no rise read off it.
    const easedBefore = [
      { day: addDays(TODAY, -30), e1rm: 50, eased: true },
      { day: addDays(TODAY, -6), e1rm: 60 },
    ];
    expect(
      bodyVerdict({
        ...gain,
        weighIns: trend(0.2),
        girths: [],
        lifts: [{ nameVi: "Squat", points: easedBefore }],
      }).liftsUp,
    ).toEqual([]);
  });

  it("reads a recomp by the waist and muscle signs, not by the weight", () => {
    const recomp = { ...gain, goal: "recomp" as const, ratePctPerWeek: 0, weightKg: 70 };
    expect(
      bodyVerdict({ ...recomp, weighIns: trend(0), girths: [girth("arm", "up", 1)], lifts: [] })
        .kind,
    ).toBe("recomp_on_track");
    expect(
      bodyVerdict({
        ...recomp,
        weighIns: trend(0),
        girths: [girth("waist", "up", 3, HIGH_WAIST_CM)],
        lifts: [],
      }).kind,
    ).toBe("recomp_fat");
    expect(bodyVerdict({ ...recomp, weighIns: trend(0), girths: [], lifts: [] }).kind).toBe(
      "recomp_slow",
    );
  });

  it("measures from a restart, not across a confirmed jump", () => {
    const t = trend(0.2);
    // A confirmed jump 10 days ago: only 10 days of the new line, too short to read.
    t[25] = { ...t[25]!, kg: 58, status: "confirmed" };
    for (let i = 26; i < t.length; i++) t[i] = { ...t[i]!, kg: 58 };
    expect(bodyVerdict({ ...gain, weighIns: t, girths: [], lifts: [] }).kind).toBe("unclear");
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
  const v = bodyVerdict({ ...gain, weighIns: trend(0.15), girths: [], lifts: [firstMonth] });
  expect(v.liftsUp).toEqual(["Kéo xô"]);
});

// Owner ruling 2026-11-04 (scratchpad sim/s3.ts): four weeks up 1,2 kg (twice the plan) on 170 cm,
// the bench 40 → 45 kg. Fat is raised only when the waist rises with its level above healthy
// (waist / height from 0,5), never for a rise alone.
describe("a rising waist is fat only above its healthy level", () => {
  const weighIns = Array.from({ length: 29 }, (_, i) => ({
    day: addDays("2026-11-02", i),
    kg: 55.5 + (1.2 * i) / 28,
    status: "ok" as const,
  }));
  const bench = {
    nameVi: "Đẩy ngực tạ đòn",
    points: [
      { day: "2026-11-04", e1rm: 40 },
      { day: "2026-11-25", e1rm: 45 },
    ],
  };
  const read = (
    series: Partial<Record<Site, GirthLog[]>>,
    over: Partial<Parameters<typeof bodyVerdict>[0]> = {},
  ) =>
    bodyVerdict({
      ...gain,
      weightKg: 56.7,
      weighIns,
      girths: readGirths(series, gain.today),
      lifts: [bench],
      ...over,
    });
  /** The waist on 01/11 and on 29/11, four weeks apart. */
  const waist = (before: number, now: number) => ({
    waist: [
      { day: "2026-11-01", cm: before },
      { day: "2026-11-29", cm: now },
    ],
  });
  const healthy = waist(73.3, 74.8); // +1,5 cm (under the tape's error), 74,8 / 170 = 0,44
  const high = waist(86.9, 88.4); // +1,5 cm at 0,52
  const healthyUp3 = waist(71.8, 74.8); // +3 cm, past the tape's error, still 0,44
  const noLift = { lifts: [] };
  const recomp = { goal: "recomp" as const, ratePctPerWeek: 0 };

  it("calls a gain with a stronger bench lean, or mixed once the waist rises above 0,5", () => {
    expect(read(healthy)).toMatchObject({ kind: "lean_gain", waistChange: 1.5 });
    expect(read(healthyUp3)).toMatchObject({ kind: "lean_gain", waistChange: 3 });
    expect(read(high)).toMatchObject({ kind: "mixed_gain", waistChange: 1.5 });
    // Exactly half the height is already above healthy.
    expect(read(waist(83.5, 85)).kind).toBe("mixed_gain");
  });

  it("calls a gain with no muscle sign fat only when the waist rises above 0,5", () => {
    expect(read(healthy, noLift).kind).toBe("gain_unknown");
    expect(read(healthyUp3, noLift).kind).toBe("gain_unknown");
    expect(read(high, noLift).kind).toBe("fat_gain");
    // Above healthy but going down: no fat raised.
    expect(read(waist(88.4, 86.9), noLift).kind).toBe("gain_unknown");
  });

  it("calls a gain with a stronger bench lean when the waist says nothing", () => {
    expect(read({})).toMatchObject({
      kind: "lean_gain",
      waistChange: null,
      liftsUp: ["Đẩy ngực tạ đòn"],
    });
    // One reading this week ("new"), above healthy: no rise to read.
    expect(read({ waist: [{ day: "2026-11-29", cm: HIGH_WAIST_CM }] }).kind).toBe("lean_gain");
    // Left out of the latest measuring ("skipped").
    expect(
      read({
        waist: [{ day: "2026-10-20", cm: HIGH_WAIST_CM }],
        arm: [{ day: "2026-11-29", cm: 30 }],
      }).kind,
    ).toBe("lean_gain");
    // No height: the level is not known, so it is not high.
    expect(read(high, { heightCm: null }).kind).toBe("lean_gain");
  });

  it("does not read a recomp's waist rise as fat at a healthy level", () => {
    expect(read(healthy, recomp).kind).toBe("recomp_on_track");
    expect(read(healthyUp3, recomp).kind).toBe("recomp_on_track");
    expect(read(healthyUp3, { ...recomp, ...noLift }).kind).toBe("recomp_slow");
    expect(read(high, recomp).kind).toBe("recomp_fat");
  });
});

// gainer-steady: "chững, giảm tạ" on Tuần beside "Sức nâng tăng" on Tiến độ: up over the month, flat
// since its last step.
it("does not count a lift Tuần calls stalled as stronger", () => {
  const squat = { ...lift("Squat", 60, 63), stalled: true };
  const v = bodyVerdict({ ...gain, weighIns: trend(0.15), girths: [], lifts: [squat] });
  expect(v.liftsUp).toEqual([]);
});

describe("after a goal switch", () => {
  it("reads no weeks before it: unclear until three weeks past its settling week", () => {
    // Five weeks of losing, now read by a gain goal.
    const cut = trend(-0.4);
    expect(bodyVerdict({ ...gain, weighIns: cut, girths: [], lifts: [] }).kind).toBe("not_gaining");
    const since = (days: number) =>
      bodyVerdict({ ...gain, weighIns: cut, girths: [], lifts: [], since: addDays(TODAY, -days) });
    expect(since(27)).toMatchObject({ kind: "unclear", weightChange: null });
    // Day 28: the change since the settling week only, first week against last.
    expect(since(28).weightChange).toBe(-0.9);
  });

  // goal-switch W10: tissue +0.4 kg, water +1.1 kg. The verdict said +1.3 kg against +0.7 the same
  // morning the check-in, which skips this week, raised the target for a weight barely rising.
  it("leaves the settling week's water out of the weight, as the check-in does", () => {
    const refill = trend(0.1).map((w, i) => {
      const day = i - 35; // days from today
      return { ...w, kg: w.kg + (day < -28 ? 0 : day < -21 ? (1 * (day + 28)) / 7 : 1) };
    });
    const v = bodyVerdict({
      ...gain,
      weighIns: refill,
      girths: [],
      lifts: [],
      since: addDays(TODAY, -28),
    });
    expect(v.weightChange).toBe(0.2);
    expect(v.kind).toBe("gain_unknown");
  });

  it("still compares lifts from the switch day itself: strength has no water week", () => {
    const squat = {
      nameVi: "Squat",
      points: [
        { day: addDays(TODAY, -25), e1rm: 80 },
        { day: addDays(TODAY, -4), e1rm: 84 },
      ],
    };
    const v = bodyVerdict({
      ...gain,
      weighIns: trend(0.15),
      girths: [],
      lifts: [squat],
      since: addDays(TODAY, -26),
    });
    expect(v).toMatchObject({ kind: "unclear", liftsUp: ["Squat"] });
  });

  it("compares lifts only from it on", () => {
    const squat = lift("Squat", 80, 84);
    const v = (since?: string) =>
      bodyVerdict({ ...gain, weighIns: trend(0.15), girths: [], lifts: [squat], since });
    expect(v().liftsUp).toEqual(["Squat"]);
    expect(v(addDays(TODAY, -10)).liftsUp).toEqual([]);
  });
});

it("reads no four-week change across a month without weigh-ins (scratchpad sim/gap.ts)", () => {
  const before = Array.from({ length: 60 }, (_, i) => ({
    day: addDays("2026-05-04", i),
    kg: Math.round((80 - (0.5 / 7) * i) * 10) / 10,
    status: "ok" as const,
  }));
  const back = { day: addDays("2026-05-04", 59 + 32), kg: 78, status: "ok" as const };
  const t = [...before, back];
  const lose = {
    ...gain,
    goal: "lose" as const,
    ratePctPerWeek: 0.5,
    weightKg: 77,
    today: back.day,
  };
  expect(bodyVerdict({ ...lose, weighIns: t, girths: [], lifts: [] })).toMatchObject({
    kind: "unclear",
    weightChange: null,
  });
});

// inconsistent 30/11: a skipped week after 12 days of data read "losing fat, on track" from
// weigh-ins 11 days old, and moved with no new weigh-in, while Tuần said none came that week.
describe("reads no change from old or short weigh-ins", () => {
  const lose = { ...gain, goal: "lose" as const, ratePctPerWeek: 0.5, weightKg: 69.8 };
  const series = (entries: ReadonlyArray<[string, number]>): WeighIn[] =>
    entries.map(([day, kg]) => ({ day, kg, status: "ok" }));
  const read = (weighIns: WeighIn[], today: string) =>
    bodyVerdict({ ...lose, today, weighIns, girths: [], lifts: [] });
  const stale = series([
    ["2026-11-02", 70.4],
    ["2026-11-04", 70.1],
    ["2026-11-07", 70.4],
    ["2026-11-10", 69],
    ["2026-11-13", 69.6],
    ["2026-11-16", 70.3],
    ["2026-11-19", 69.2],
  ]);

  it("says nothing while the newest weigh-in sits over a week old", () => {
    for (const today of ["2026-11-27", "2026-11-30", "2026-12-06", "2026-12-12"])
      expect(read(stale, today), today).toMatchObject({ kind: "unclear", weightChange: null });
  });

  it("says nothing of 12 days of weigh-ins, however recent", () => {
    const recent = stale.map((w) => ({ ...w, day: addDays(w.day, 11) }));
    expect(read(recent, "2026-11-30")).toMatchObject({ kind: "unclear", weightChange: null });
  });

  it("reads three weeks of weigh-ins until the newest is over a week old", () => {
    const steady = trend(-0.4);
    const stopped = steady.filter((w) => w.day <= addDays(TODAY, -7));
    expect(read(stopped, TODAY).weightChange).toBe(-1.3);
    const longer = steady.filter((w) => w.day <= addDays(TODAY, -8));
    expect(read(longer, TODAY)).toMatchObject({ kind: "unclear", weightChange: null });
  });

  it("keeps reading someone who weighs in once a week, on any day of it", () => {
    const weekly = trend(-0.4).filter((_, i) => i % 7 === 0);
    for (let d = 0; d < 7; d++)
      expect(read(weekly, addDays(TODAY, d)).weightChange, `+${d}`).not.toBeNull();
  });
});

// gainer-undereats W10: Calo tuần này read the weight rising 0.18 kg/week while Tiến độ, from the
// smoothed average still carrying a week of high readings before the window, said "Cân chưa lên".
it("reads a weight the calorie check-in reads as rising as rising, despite one high week", () => {
  const m = "2027-01-04";
  const ctx: EnergyContext = {
    sex: "female",
    age: 25,
    heightCm: 160,
    weightKg: 58.6,
    waistCm: 70,
    jobActivity: "sedentary",
    daysPerWeek: 3,
    minutesPerSession: 60,
    goal: "gain",
    ratePctPerWeek: 0.25,
    level: "novice",
    limits: { noCalorieDeficit: false, deficitCapMild: false, noHighProtein: false },
  };
  // Eight weeks, the body rising 0.125 kg a week, the readings of the week before the window high.
  const weighIns: WeighIn[] = Array.from({ length: 56 }, (_, i) => {
    const day = addDays(m, i - 56);
    const high = day >= addDays(m, -35) && day < addDays(m, -28) ? 0.6 : 0;
    const noise = [0.3, -0.2, 0.1, -0.3, 0.2, 0, -0.1][i % 7]!;
    return {
      day,
      kg: Math.round((57.6 + (0.125 * i) / 7 + high + noise) * 100) / 100,
      status: "ok",
    };
  });
  const row = evaluateWeek({
    monday: m,
    records: [startRecord(ctx, addDays(m, -63))],
    weighIns,
    ctx,
  });
  const weekly = Number(row.inputs.slopeKgPerWeek);
  const v = bodyVerdict({ ...gain, ...ctx, today: m, weighIns, girths: [], lifts: [] });
  expect(weekly).toBeGreaterThan(0);
  expect(v.weightChange).toBe(0.4);
  expect(v.kind).not.toBe("not_gaining");
});

// cutter-woman: on pace at 0.45 kg/week, a line through 28 days read "Cân mới giảm một chút." one
// week in three or four, and its figure moved 1.7 kg in a week. Same-phase weeks cancel the wave.
it("from 5 weeks on, never reads a steady cut through a water wave as behind plan, at any phase", () => {
  const water = (cycleDay: number) =>
    cycleDay >= 21 ? 0.15 * (cycleDay - 20) : ([0.8, 0.5, 0.2][cycleDay] ?? 0);
  const lose = { ...gain, goal: "lose" as const, ratePctPerWeek: 1, weightKg: 60 };
  for (let phase = 0; phase < 28; phase++) {
    const all = Array.from(
      { length: 140 },
      (_, i): WeighIn => ({
        day: addDays("2026-11-02", i),
        kg: 63 - (0.45 * i) / 7 + water((i + phase) % 28),
        status: "ok",
      }),
    );
    let prev: number | null = null;
    // From 5 weeks on: 34 days hold two same-phase weeks.
    for (let i = 34; i < all.length; i += 7) {
      const v = bodyVerdict({
        ...lose,
        today: all[i]!.day,
        weighIns: all.slice(0, i + 1),
        girths: [],
        lifts: [],
      });
      expect(v.kind, `phase ${phase} day ${i}`).toBe("fat_loss");
      if (prev !== null) expect(Math.abs(v.weightChange! - prev)).toBeLessThan(0.5);
      prev = v.weightChange;
    }
  }
});

it("reads no four-week change once the weigh-ins stopped: never a 6-day span called four weeks", () => {
  // Daily from 09-28 to 10-25, 0.1 kg a day down, then nothing; opened on later Mondays.
  const weighIns: WeighIn[] = Array.from({ length: 28 }, (_, i) => ({
    day: addDays("2026-09-28", i),
    kg: Math.round((75 - 0.1 * i) * 10) / 10,
    status: "ok",
  }));
  const lose = { ...gain, goal: "lose" as const, ratePctPerWeek: 0.5, weightKg: 72 };
  const at = (today: string) => bodyVerdict({ ...lose, today, weighIns, girths: [], lifts: [] });
  expect(at("2026-10-26").kind).toBe("fat_loss"); // the day after: still now
  for (const today of ["2026-11-02", "2026-11-09", "2026-11-16"])
    expect(at(today)).toMatchObject({ kind: "unclear", weightChange: null });
});
it("reads no four-week change from under three weeks of weigh-ins, though the first is 21 days back", () => {
  const weighIns = trend(-0.5).slice(14, 33); // TODAY − 21 … TODAY − 3: an 18-day span
  const lose = { ...gain, goal: "lose" as const, ratePctPerWeek: 0.5, weightKg: 54 };
  expect(bodyVerdict({ ...lose, weighIns, girths: [], lifts: [] })).toMatchObject({
    kind: "unclear",
    weightChange: null,
  });
});

describe("a goal held at maintenance", () => {
  it("is not judged by a direction the target does not aim for", () => {
    for (const goal of ["lose", "gain"] as const) {
      const v = bodyVerdict({
        ...gain,
        goal,
        ratePctPerWeek: 0,
        weighIns: trend(0),
        girths: [],
        lifts: [],
      });
      expect(v.kind).toBe("held");
      expect(v.expectedChange).toBeCloseTo(0);
    }
  });
  it("still says when there are too few weeks to read", () => {
    const v = bodyVerdict({
      ...gain,
      goal: "lose",
      ratePctPerWeek: 0,
      weighIns: trend(0).slice(-5),
      girths: [],
      lifts: [],
    });
    expect(v.kind).toBe("unclear");
  });
});
