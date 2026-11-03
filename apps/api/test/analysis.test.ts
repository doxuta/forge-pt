import { EQUIPMENT } from "@forge/content";
import { describe, expect, it } from "vitest";
import type { BodyAnalysisView } from "../src/routes/analysis.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

// The owner (addendum §14, §15): his two InBody scans and five tape sites of 3 Nov 2026, read the
// next morning.
const SCAN_DAY = new Date("2026-11-03T13:30:00Z"); // 20:30 in Vietnam
const NEXT_DAY = new Date("2026-11-04T03:00:00Z"); // 10:00
const OWNER = {
  ...USER_A,
  birthYear: 2003,
  heightCm: 172,
  weightKg: 56.1,
  waistCm: 73,
  goal: "gain",
  ratePctPerWeek: 0.25,
  daysPerWeek: 5,
};
const NOV = {
  measuredAt: "2026-11-03T20:19:00+07:00",
  device: "InBody270",
  weightKg: 56.1,
  smmKg: 28.5,
  pbf: 9.9,
  bodyFatKg: 5.6,
  totalBodyWaterL: 37.1,
  proteinKg: 10.1,
  mineralKg: 3.3,
  fatFreeKg: 50.5,
  bmrKcal: 1462,
  visceralLevel: 1,
  waistHip: 0.8,
  score: 71,
  smi: 7.4,
  lean: {
    rightArm: { kg: 2.63, pct: 98.4 },
    leftArm: { kg: 2.71, pct: 101.5 },
    trunk: { kg: 22.6, pct: 106.3 },
    rightLeg: { kg: 8.32, pct: 112.1 },
    leftLeg: { kg: 8.21, pct: 110.7 },
  },
  fat: {
    rightArm: { kg: 0.2, pct: 41.9 },
    leftArm: { kg: 0.2, pct: 35.7 },
    trunk: { kg: 1.9, pct: 46.5 },
    rightLeg: { kg: 1.1, pct: 67 },
    leftLeg: { kg: 1.1, pct: 66 },
  },
};
const APRIL = { measuredAt: "2026-04-22T16:14:00+07:00", weightKg: 57, smmKg: 29.9, pbf: 7.2 };
const TAPE = { chest: 82, waist: 73, hip: 89, arm: 31, wrist: 15 };

async function owner({ program = true, profile = true } = {}) {
  const env = await setupApp(SCAN_DAY);
  const u = await authed(env.app, env.db, env.clock);
  if (profile) {
    expect((await u.put("/api/profile", OWNER)).status).toBe(200);
    expect((await u.post("/api/inbody", NOV)).status).toBe(201);
    expect((await u.post("/api/inbody/history", { entries: [APRIL] })).status).toBe(201);
    const entries = Object.entries(TAPE).map(([site, cm]) => ({ site, readings: [cm] }));
    expect((await u.post("/api/measurements", { entries })).status).toBe(200);
  }
  if (program) {
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    const res = await u.post("/api/program", {});
    expect(((await res.json()) as { templateKey: string }).templateKey).toBe("ulppl5");
  }
  env.clock.now = NEXT_DAY;
  return { ...env, u };
}

const view = async (u: Awaited<ReturnType<typeof owner>>["u"]) => {
  const res = await u.get("/api/body/analysis");
  expect(res.status).toBe(200);
  return (await res.json()) as BodyAnalysisView;
};

describe("GET /api/body/analysis", () => {
  it("reads the owner's body as §15 does, with only suggestions for focus", async () => {
    const { u } = await owner();
    const { analysis: a, focus } = await view(u);
    expect(a.asOf).toBe("2026-11-04");
    expect(a.frame).toEqual({ wristCm: 15, ratio: 11.47, size: "small", ankleCm: null });
    expect(a.potential.find((p) => p.site === "arm")).toMatchObject({ nowCm: 31, pct: 78.9 });
    expect(a.potential.find((p) => p.site === "chest")).toMatchObject({
      pct: [72.7, 76.7],
      estimated: true,
    });
    expect(a.mass).toMatchObject({ ffmi: 17.07, ffmiPctile: 20.5, smi: 7.4, pbf: 9.9 });
    expect(a.balance).toMatchObject({ arms: 99.95, legs: 111.4, gap: 11.45 });
    expect(a.change).toMatchObject({ days: 195, verdict: "suspected", standardised: false });
    expect(a.headline.vi).not.toMatch(/\d/);
    expect(a.missing.map((m) => m.id)).toEqual([
      "missing.ankle",
      "missing.sites",
      "missing.thigh",
      "missing.scan_morning",
      "missing.weigh",
      "missing.food",
      "missing.sleep",
      "missing.rescan",
    ]);
    expect(a.missing.at(-1)?.action).toEqual({ kind: "rescan", from: "2027-01-26" });
    // The template week of ulppl5 at 60 minutes puts triceps (9.5 sets) before biceps (11).
    expect(focus.candidates.map((c) => [c.muscle, c.points])).toEqual([
      ["triceps", 1],
      ["biceps", 1],
    ]);
    expect(focus.pending).toEqual([{ muscle: "chest", needs: ["ankle"] }]);
  });

  it("still reads the body before a program, with suggestions in catalog order", async () => {
    const { u } = await owner({ program: false });
    const { analysis: a, focus } = await view(u);
    expect(a.frame?.size).toBe("small");
    // No template week: a tie on 0 planned sets, so FOCUSABLE order decides.
    expect(focus.candidates.map((c) => c.muscle)).toEqual(["biceps", "triceps"]);
  });

  it("answers 409 without a profile and 401 signed out", async () => {
    const { app, u } = await owner({ program: false, profile: false });
    expect((await u.get("/api/body/analysis")).status).toBe(409);
    expect((await app.request("/api/body/analysis")).status).toBe(401);
  });
});
