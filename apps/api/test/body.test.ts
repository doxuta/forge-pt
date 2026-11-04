import { bodyMeasurements, profiles, waistLogs } from "@forge/db";
import { addDays, type ProgressView, type Site } from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { BodyView, MeasureResult } from "../src/routes/body.ts";
import type { Stats } from "../src/routes/progress.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

const START = new Date("2026-11-02T01:00:00Z"); // 08:00 in Vietnam, 2026-11-02

async function member(profile: object | null = USER_A) {
  const env = await setupApp(START);
  const u = await authed(env.app, env.db, env.clock);
  if (profile) expect((await u.put("/api/profile", profile)).status).toBe(200);
  const measure = async (entries: object[]) => {
    const res = await u.post("/api/measurements", { entries });
    expect(res.status).toBe(200);
    return ((await res.json()) as { results: MeasureResult[] }).results;
  };
  const body = async () => {
    const res = await u.get("/api/body");
    expect(res.status).toBe(200);
    return (await res.json()) as BodyView;
  };
  return { ...env, u, measure, body };
}

describe("POST /api/measurements", () => {
  it("saves a session of sites, the waist into the waist log", async () => {
    const { db, u, measure } = await member();
    expect(
      await measure([
        { site: "chest", readings: [92, 92.6] },
        { site: "waist", readings: [87] },
        { site: "arm", readings: [33, 33.4] },
        { site: "ankle", readings: [22.1] },
      ]),
    ).toEqual([
      { site: "chest", saved: true, cm: 92.3 },
      { site: "waist", saved: true, cm: 87 },
      { site: "arm", saved: true, cm: 33.2 },
      { site: "ankle", saved: true, cm: 22.1 },
    ]);
    const rows = await db.select().from(bodyMeasurements);
    expect(rows.map((r) => [r.day, r.site, r.cm])).toEqual([
      ["2026-11-02", "chest", 92.3],
      ["2026-11-02", "arm", 33.2],
      ["2026-11-02", "ankle", 22.1],
    ]);
    expect(await db.select().from(waistLogs).where(eq(waistLogs.userId, u.userId))).toMatchObject([
      { day: "2026-11-02", cm: 87 },
    ]);
    const progress = (await (await u.get("/api/progress")).json()) as ProgressView;
    expect(progress.body.waistCm).toBe(87);
  });

  it("saves and reads the shoulders, within 60–200 cm", async () => {
    const { db, u, measure, body } = await member();
    const before = await body();
    expect(before.series.shoulder).toEqual([]);
    expect(before.readings.find((r) => r.site === "shoulder")?.last).toBeNull();
    for (const cm of [59, 201]) {
      const res = await u.post("/api/measurements", {
        entries: [{ site: "shoulder", readings: [cm] }],
      });
      expect(res.status).toBe(422);
      expect(((await res.json()) as { message: string }).message).toBe(
        "Nhập Vòng vai từ 60 đến 200 cm, ví dụ 110.",
      );
    }
    expect(await db.select().from(bodyMeasurements)).toHaveLength(0);
    expect(await measure([{ site: "shoulder", readings: [110, 110.6] }])).toEqual([
      { site: "shoulder", saved: true, cm: 110.3 },
    ]);
    expect((await body()).series.shoulder).toEqual([{ day: "2026-11-02", cm: 110.3 }]);
    for (const cm of [60, 200])
      expect(await measure([{ site: "shoulder", readings: [cm], confirm: true }])).toEqual([
        { site: "shoulder", saved: true, cm },
      ]);
  });

  it("asks for a third reading when two are too far apart, then takes the median", async () => {
    const { db, measure } = await member();
    expect(await measure([{ site: "chest", readings: [90, 91.2] }])).toEqual([
      { site: "chest", saved: false, reason: "repeat", tolerance: 1 },
    ]);
    expect(await db.select().from(bodyMeasurements)).toHaveLength(0);
    expect(await measure([{ site: "chest", readings: [90, 91.2, 90.4] }])).toEqual([
      { site: "chest", saved: true, cm: 90.4 },
    ]);
  });

  it("asks before saving a jump from a recent reading, and saves it once confirmed", async () => {
    const { db, clock, measure } = await member();
    await measure([{ site: "arm", readings: [33] }]);
    clock.now = new Date("2026-11-05T01:00:00Z");
    expect(
      await measure([
        { site: "arm", readings: [35] },
        { site: "wrist", readings: [16] },
      ]),
    ).toEqual([
      { site: "arm", saved: false, reason: "jump", previous: { day: "2026-11-02", cm: 33 } },
      { site: "wrist", saved: true, cm: 16 },
    ]);
    expect(await measure([{ site: "arm", readings: [35], confirm: true }])).toEqual([
      { site: "arm", saved: true, cm: 35 },
    ]);
    // The waist still compares with the waist typed at the start.
    expect(await measure([{ site: "waist", readings: [80] }])).toEqual([
      { site: "waist", saved: false, reason: "jump", previous: { day: null, cm: 88 } },
    ]);
    expect((await db.select().from(bodyMeasurements)).map((r) => r.cm)).toEqual([33, 16, 35]);
  });

  it("replaces a site measured again the same day", async () => {
    const { db, measure } = await member();
    await measure([{ site: "neck", readings: [38] }]);
    await measure([{ site: "neck", readings: [38.5] }]);
    expect((await db.select().from(bodyMeasurements)).map((r) => r.cm)).toEqual([38.5]);
  });

  it("refuses a number out of the site's range, an unknown site and a site twice", async () => {
    const { u } = await member();
    const refused = async (entries: object[]) => {
      const res = await u.post("/api/measurements", { entries });
      expect(res.status).toBe(422);
      return ((await res.json()) as { message: string }).message;
    };
    expect(await refused([{ site: "arm", readings: [14.9] }])).toBe(
      "Nhập Bắp tay (gồng) từ 15 đến 70 cm, ví dụ 33,5.",
    );
    await refused([{ site: "belly", readings: [80] }]);
    await refused([{ site: "arm", readings: [] }]);
    await refused([{ site: "arm", readings: [33, 33, 33, 33] }]);
    await refused([
      { site: "arm", readings: [33] },
      { site: "arm", readings: [34] },
    ]);
    await refused([]);
  });

  it("keeps each user's measurements to themselves", async () => {
    const { app, db, clock, measure } = await member();
    await measure([{ site: "calf", readings: [37] }]);
    const other = await authed(app, db, clock, "Lan");
    await other.put("/api/profile", USER_A);
    const view = (await (await other.get("/api/body")).json()) as BodyView;
    expect(view.series.calf).toEqual([]);
    expect(view.lastDay).toBeNull();
  });
});

describe("DELETE /api/measurements/:day/:site", () => {
  it("takes back a confirmed typo, so the next reading is not asked about against it", async () => {
    const { app, db, u, clock, measure, body } = await member();
    await measure([{ site: "arm", readings: [33] }]);
    clock.now = new Date("2026-11-09T01:00:00Z");
    await measure([{ site: "arm", readings: [70], confirm: true }]);
    clock.now = new Date("2026-11-10T01:00:00Z");
    expect((await u.del("/api/measurements/2026-11-09/arm", {})).status).toBe(204);
    expect(await measure([{ site: "arm", readings: [33] }])).toEqual([
      { site: "arm", saved: true, cm: 33 },
    ]);
    expect((await body()).series.arm.map((l) => l.cm)).toEqual([33, 33]);
    // The waist goes from the waist log, and only the user's own row.
    await measure([{ site: "waist", readings: [88] }]);
    const other = await authed(app, db, clock, "Lan");
    expect((await other.del("/api/measurements/2026-11-10/waist", {})).status).toBe(404);
    expect((await u.del("/api/measurements/2026-11-10/waist", {})).status).toBe(204);
    expect((await body()).series.waist).toEqual([]);
    expect((await u.del("/api/measurements/2026-11-10/waist", {})).status).toBe(404);
  });

  it("refuses a day older than the 6 days before today, or not a day", async () => {
    const { u, clock, measure } = await member();
    await measure([{ site: "calf", readings: [37] }]);
    clock.now = new Date("2026-11-09T01:00:00Z");
    for (const path of ["2026-11-02/calf", "2026-11-10/calf", "2026-02-30/calf", "x/calf"]) {
      const res = await u.del(`/api/measurements/${path}`, {});
      expect(res.status, path).toBe(422);
    }
    expect((await u.del("/api/measurements/2026-11-03/belly", {})).status).toBe(404);
  });
});

describe("GET /api/body", () => {
  it("lets a 4-week change go stale once nothing was taped lately", async () => {
    const { db, u, clock, body } = await member();
    await db.insert(waistLogs).values([
      { userId: u.userId, day: "2026-10-01", cm: 84 },
      { userId: u.userId, day: "2026-10-29", cm: 80 },
    ]);
    clock.now = new Date("2026-11-04T01:00:00Z");
    expect((await body()).readings.find((r) => r.site === "waist")).toMatchObject({
      state: "down",
      d4w: -4,
    });
    // Three weeks without a tape: the old 4 cm is no "4 weeks" change any more.
    clock.now = new Date("2026-11-20T01:00:00Z");
    expect((await body()).readings.find((r) => r.site === "waist")).toMatchObject({
      state: "skipped",
      d4w: null,
    });
    const progress = (await (await u.get("/api/progress")).json()) as ProgressView;
    expect(progress.verdict.waistChange).toBeNull();
  });

  it("is due with nothing measured, every site never measured", async () => {
    const { body } = await member();
    const view = await body();
    expect(view).toMatchObject({ today: "2026-11-02", cadenceDays: 7, due: true, lastDay: null });
    expect(view.readings.every((r) => r.state === "never")).toBe(true);
  });

  it("reads six weeks of sessions against the tape's error", async () => {
    const { clock, measure, body } = await member({ ...USER_A, waistCm: null });
    const weeks: Array<Partial<Record<Site, number>>> = [
      { waist: 88, arm: 33 },
      { waist: 87.8, arm: 33.1 },
      { waist: 87.5, arm: 33.4 },
      { waist: 86.8, arm: 33.6 },
      { waist: 86.4, arm: 33.9 },
      { waist: 85.9, arm: 34.3 },
    ];
    for (const [i, week] of weeks.entries()) {
      clock.now = new Date(START.getTime() + i * 7 * 86_400_000);
      await measure(
        Object.entries(week).map(([site, cm]) => ({ site, readings: [cm], confirm: true })),
      );
    }
    const view = await body();
    expect(view.lastDay).toBe(addDays("2026-11-02", 35));
    expect(view.due).toBe(false);
    expect(view.series.waist).toHaveLength(6);
    const waist = view.readings.find((r) => r.site === "waist");
    const arm = view.readings.find((r) => r.site === "arm");
    // Latest 14 days (weeks 5–6) against weeks 1–2: the waist -1.75 (within 2.5), the arm +1.05.
    expect(waist).toMatchObject({ state: "same", now: 86.2, d4w: -1.8 });
    expect(arm).toMatchObject({ state: "up", now: 34.1 });
    clock.now = new Date(START.getTime() + 42 * 86_400_000);
    expect((await body()).due).toBe(true);
  });

  it("follows the cadence chosen in the profile", async () => {
    const { clock, u, measure, body } = await member();
    await measure([{ site: "arm", readings: [33] }]);
    expect((await u.put("/api/profile", { ...USER_A, measureCadenceDays: 3 })).status).toBe(200);
    clock.now = new Date("2026-11-04T01:00:00Z");
    expect(await body()).toMatchObject({ cadenceDays: 3, due: false });
    clock.now = new Date("2026-11-05T01:00:00Z");
    expect(await body()).toMatchObject({ cadenceDays: 3, due: true });
  });

  it("needs a profile", async () => {
    const { u } = await member(null);
    expect((await u.get("/api/body")).status).toBe(409);
  });
});

describe("measuring cadence in the profile", () => {
  it("takes 3 or 7, refuses anything else, and keeps it when a form leaves it out", async () => {
    const { db, u } = await member();
    const cadence = async () =>
      (await db.select().from(profiles).where(eq(profiles.userId, u.userId)))[0]!
        .measureCadenceDays;
    expect(await cadence()).toBe(7);
    expect((await u.put("/api/profile", { ...USER_A, measureCadenceDays: 3 })).status).toBe(200);
    expect(await cadence()).toBe(3);
    expect((await u.put("/api/profile", { ...USER_A, measureCadenceDays: 5 })).status).toBe(422);
    // Onboarding's body step and any other form without the field keep the stored cadence.
    expect((await u.put("/api/profile", USER_A)).status).toBe(200);
    expect(await cadence()).toBe(3);
    const res = await u.get("/api/profile");
    expect(
      ((await res.json()) as { profile: { measureCadenceDays: number } }).profile
        .measureCadenceDays,
    ).toBe(3);
  });
});

describe("GET /api/stats measureDue", () => {
  it("is due before the first measurement, not right after one", async () => {
    const { u, measure } = await member();
    const due = async () => ((await (await u.get("/api/stats")).json()) as Stats).measureDue;
    expect(await due()).toBe(true);
    await measure([{ site: "hip", readings: [95] }]);
    expect(await due()).toBe(false);
  });
});
