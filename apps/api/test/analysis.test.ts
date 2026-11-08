import { EQUIPMENT } from "@forge/content";
import { type Db, profiles, sessions, setLogs } from "@forge/db";
import type { FocusView, PlannedSession, ProgressView, WeekOverview } from "@forge/engine";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage } from "../src/ai/gateway.ts";
import type { BodyAnalysisView } from "../src/routes/analysis.ts";
import { loadFollowHistory } from "../src/training/follow.ts";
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
    // The template week of ulppl5 at 60 minutes now gives triceps as many sets as biceps: the push
    // fill's shoulder taps add 1.5 (spec §4.6), and the tie keeps the muscle order.
    expect(focus.candidates.map((c) => [c.muscle, c.points])).toEqual([
      ["biceps", 1],
      ["triceps", 1],
    ]);
    expect(focus.pending).toEqual([{ muscle: "chest", needs: ["ankle"] }]);
    // Forge's own choice replays from Mondays only: nothing before 2 Nov, so nothing applied.
    expect(focus).toMatchObject({ mode: "auto", muscles: [], placements: [] });
  });

  it("reads no failed gain from before the goal began", async () => {
    const { u, clock, db } = await owner();
    const before = await view(u);
    expect(before.analysis.gain.causes.map((c) => c.id)).toContain("gain.energy");
    await u.put("/api/profile", { ...OWNER, goal: "lose", ratePctPerWeek: 0.5 });
    await view(u);
    clock.now = new Date("2026-11-06T03:00:00Z");
    await u.put("/api/profile", OWNER);
    const { analysis: a } = await view(u);
    expect(a.gain).toMatchObject({ trend: "unknown", longWindow: null });
    expect(a.gain.checklist.weight).toBe("unknown");
    expect(a.gain.causes.map((c) => c.id)).not.toContain("gain.energy");
    expect(a.targets.rateAction).toBeNull();
    // §8's replay reads the same day, so the ladder never counts those weeks either.
    const history = await loadFollowHistory(db, u.userId, clock.now, {
      from: "2026-11-01",
      today: "2026-11-06",
      profile: { goal: "gain", level: "novice", ratePctPerWeek: 0.25, daysPerWeek: 5 },
      programStart: "2026-11-03",
      noHighProtein: false,
      scans: [],
      girths: {},
      sessions: [],
    });
    expect(history.goalSwitch).toBe("2026-11-06");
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

const focusOf = async (u: Awaited<ReturnType<typeof owner>>["u"], muscles: unknown) => {
  const res = await u.put("/api/body/focus", { muscles });
  return { status: res.status, body: (await res.json()) as { focus: FocusView; message?: string } };
};
const stored = async (db: Db) =>
  (await db.select({ m: profiles.focusMuscles, since: profiles.focusSince }).from(profiles))[0];
const DAY_MS = 86_400_000;

/** Stores the plan /api/sessions/next offers as done at `at`, with its working sets logged. */
async function doNext(
  env: Awaited<ReturnType<typeof owner>>,
  at: Date,
  rir = 2,
  light = false, // stored as a light week's session: every set planned 4 reps short
) {
  const next = (await (await env.u.get("/api/sessions/next")).json()) as {
    slotKey: string;
    plan: PlannedSession;
  };
  const { slotKey } = next;
  const plan: PlannedSession = light
    ? {
        ...next.plan,
        deload: true,
        exercises: next.plan.exercises.map((e) => ({
          ...e,
          sets: e.sets.map((x) => ({ ...x, targetRir: 4 })),
        })),
      }
    : next.plan;
  const [program] = await env.db.query.programs.findMany();
  const id = crypto.randomUUID();
  await env.db.insert(sessions).values({
    id,
    userId: program!.userId,
    programId: program!.id,
    templateKey: plan.templateKey,
    slotKey,
    status: "done",
    plan,
    startedAt: at,
    finishedAt: new Date(at.getTime() + 3_600_000),
  });
  const logs = plan.exercises.flatMap((e) =>
    e.sets.map((x) => ({ exerciseId: e.exerciseId, loadKg: x.loadKg ?? 10, reps: 8 })),
  );
  await env.db.insert(setLogs).values(
    logs.map((l, i) => ({
      id: crypto.randomUUID(),
      userId: program!.userId,
      sessionId: id,
      setIndex: i,
      rir,
      isWarmup: false,
      completedAt: new Date(at.getTime() + (i + 1) * 60_000),
      ...l,
    })),
  );
  return { slotKey, plan };
}

describe("PUT /api/body/focus", () => {
  it("refuses four muscles, a muscle twice and one Forge cannot focus", async () => {
    const { u } = await owner();
    for (const [muscles, message] of [
      [["chest", "lats", "abs", "calves"], "Chọn tối đa 3 nhóm ưu tiên"],
      [["chest", "chest"], "Mỗi nhóm chỉ chọn một lần"],
      [["forearms"], "Nhóm cơ không có trong danh sách"],
    ] as const) {
      const res = await focusOf(u, muscles);
      expect(res.status).toBe(422);
      expect(res.body.message).toBe(message);
    }
    expect((await focusOf(u, null)).status).toBe(200);
  });

  it("stores the owner's muscles, places them by today's evidence, and dates the set", async () => {
    const env = await owner();
    const { u, db, clock } = env;
    const { status, body } = await focusOf(u, ["chest", "triceps", "biceps"]);
    expect(status).toBe(200);
    const { focus } = body;
    expect(focus.mode).toBe("owner");
    // §14.3, first week (dose 2) of [triceps, biceps, chest]: the arms lead on the InBody point.
    expect(
      focus.muscles.map((m) => [m.muscle, m.source, m.since, m.dose, m.target, m.planned, m.unmet]),
    ).toEqual([
      ["biceps", "owner", "2026-11-04", 2, 15, 13, 0],
      ["triceps", "owner", "2026-11-04", 2, 15, 13, 0],
      ["chest", "owner", "2026-11-04", 2, 14, 12, 1],
    ]);
    expect(focus.muscles.map((m) => m.points)).toEqual([1, 1, 0]);
    expect(focus.muscles[0]?.signals.map((s) => s.source)).toEqual(["inbody"]);
    expect(focus.muscles.some((m) => m.caughtUp)).toBe(false);
    expect(focus.placements).toEqual([
      { slotKey: "push", muscle: "biceps", sets: 2 },
      { slotKey: "pull", muscle: "triceps", sets: 2 },
      { slotKey: "pull", muscle: "chest", sets: 2 },
    ]);
    expect(focus.candidates).toEqual([]);
    expect(await stored(db)).toEqual({ m: ["chest", "triceps", "biceps"], since: "2026-11-04" });
    expect((await view(u)).focus).toEqual(focus);

    // The same set in another order keeps its date; another set starts a new one.
    clock.now = new Date(clock.now.getTime() + DAY_MS);
    await focusOf(u, ["biceps", "chest", "triceps"]);
    expect(await stored(db)).toEqual({ m: ["biceps", "chest", "triceps"], since: "2026-11-04" });
    await focusOf(u, ["chest", "triceps"]);
    expect(await stored(db)).toEqual({ m: ["chest", "triceps"], since: "2026-11-05" });
    // Off: nothing applied, nothing placed.
    const off = await focusOf(u, []);
    expect(off.body.focus).toMatchObject({ mode: "off", muscles: [], placements: [] });
    expect(await stored(db)).toEqual({ m: [], since: null });
    const auto = await focusOf(u, null);
    expect(auto.body.focus.mode).toBe("auto");
    expect(await stored(db)).toEqual({ m: null, since: null });
  });

  it("answers 409 without a profile, and keeps the mode before a program", async () => {
    const none = await owner({ program: false, profile: false });
    expect((await focusOf(none.u, ["chest"])).status).toBe(409);
    const { u } = await owner({ program: false });
    const { body } = await focusOf(u, ["chest"]);
    expect(body.focus).toMatchObject({ mode: "owner", muscles: [], placements: [] });
  });
});

describe("the planned sessions enforce the focus", () => {
  it("puts the focus sets into the next session, the week and the dose of later weeks", async () => {
    const env = await owner();
    const { u, clock } = env;
    await focusOf(u, ["chest", "triceps", "biceps"]);

    // Tuần: the whole week's sets with the focus placed, each focus row with its target.
    const week = (await (await u.get("/api/week")).json()) as WeekOverview;
    const row = (m: string) => week.volume.find((r) => r.muscle === m);
    expect(row("triceps")).toMatchObject({ planned: 13, focus: { target: 15 } });
    expect(row("biceps")).toMatchObject({ planned: 13, focus: { target: 15 } });
    expect(row("chest")).toMatchObject({ planned: 12, focus: { target: 14 } });
    expect(row("lats")?.focus).toBeUndefined();

    // Upper and lower carry no placement; push is next and carries the biceps' first sets.
    const upper = await doNext(env, new Date("2026-11-04T04:00:00Z"));
    expect(upper.slotKey).toBe("upper");
    expect(upper.plan.exercises.some((e) => e.itemKey.includes(":focus:"))).toBe(false);
    clock.now = new Date("2026-11-04T05:30:00Z");
    await doNext(env, new Date("2026-11-04T05:00:00Z"));
    clock.now = new Date("2026-11-05T03:00:00Z");
    const next = (await (await u.get("/api/sessions/next")).json()) as {
      slotKey: string;
      plan: PlannedSession;
    };
    expect(next.slotKey).toBe("push");
    const extra = next.plan.exercises.filter((e) => e.itemKey.includes(":focus:"));
    expect(extra.map((e) => [e.itemKey, e.exerciseId, e.role, e.sets.length])).toEqual([
      ["push:focus:biceps", "incline-dumbbell-curl", "accessory", 2],
    ]);
    expect(extra[0]?.reasons[0]).toEqual({
      ruleId: "focus.extra",
      params: { muscle: "biceps", sets: 13, target: 15 },
    });
    // It stands before the first base accessory.
    const at = next.plan.exercises.findIndex((e) => e.itemKey === "push:focus:biceps");
    expect(next.plan.exercises.findIndex((e) => e.role === "accessory")).toBe(at);
    // A session asked shorter than the profile adds none.
    const short = (await (await u.get("/api/sessions/next?minutes=25")).json()) as {
      plan: PlannedSession;
    };
    expect(short.plan.exercises.some((e) => e.itemKey.includes(":focus:"))).toBe(false);
    expect(short.plan.reasons.filter((r) => r.ruleId.startsWith("focus."))).toEqual([]);

    // Push done with its curls: from Monday the biceps get the full dose, the others still ramp.
    await doNext(env, new Date("2026-11-05T04:00:00Z"));
    clock.now = new Date("2026-11-09T03:00:00Z");
    const { focus } = await view(u);
    expect(focus.muscles.map((m) => [m.muscle, m.dose])).toEqual([
      ["biceps", 4],
      ["triceps", 2],
      ["chest", 2],
    ]);
    expect(focus.placements.filter((p) => p.muscle === "biceps")).toEqual([
      { slotKey: "push", muscle: "biceps", sets: 4 },
    ]);
  });

  it("lets Forge choose from the Monday after the tape shows a lag", async () => {
    const env = await owner();
    const { u, clock } = env;
    clock.now = SCAN_DAY;
    const entries = [{ site: "ankle", readings: [21] }];
    expect((await u.post("/api/measurements", { entries })).status).toBe(200);
    clock.now = NEXT_DAY;
    // Today the chest clearly lags (2 points), but this week's Monday saw no data.
    let { focus } = await view(u);
    expect(focus.muscles).toEqual([]);
    expect(focus.candidates.map((c) => [c.muscle, c.points])).toEqual([
      ["chest", 2],
      ["biceps", 1],
      ["triceps", 1],
    ]);
    clock.now = new Date("2026-11-10T03:00:00Z");
    ({ focus } = await view(u));
    expect(focus.mode).toBe("auto");
    expect(focus.muscles.map((m) => [m.muscle, m.source, m.since, m.dose])).toEqual([
      ["chest", "auto", "2026-11-09", 2],
    ]);
    expect(focus.placements).toEqual([{ slotKey: "pull", muscle: "chest", sets: 2 }]);
    expect(focus.candidates.map((c) => c.muscle)).toEqual(["biceps", "triceps"]);
  });
});

describe("why muscle is not coming yet, from the training logs (§5.7)", () => {
  it("counts training days by week and reads effort from the reps left", async () => {
    const env = await owner();
    // Week 2 of the program: four days, every set stopped with 5 reps left.
    for (const day of ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"]) {
      env.clock.now = new Date(`${day}T10:00:00+07:00`);
      await doNext(env, new Date(`${day}T11:00:00+07:00`), 5);
    }
    // Two weeks into the program (started 3 Nov): training is read.
    env.clock.now = new Date("2026-11-17T03:00:00Z");
    const { gain } = (await view(env.u)).analysis;
    expect(gain.checklist.sessions).toBe("ok");
    expect(gain.causes.map((c) => [c.id, c.tone])).toEqual([
      ["gain.energy", "act"],
      ["gain.effort", "watch"],
    ]);
    expect(gain.causes[1]?.body.vi).toContain("100% số hiệp còn dư từ 4 lần trở lên");
    // The day before, training is not read yet.
    env.clock.now = new Date("2026-11-16T03:00:00Z");
    expect((await view(env.u)).analysis.gain.checklist.sessions).toBe("unknown");
  });

  it("never calls the sets of a light week too easy: the plan left those reps", async () => {
    const env = await owner();
    for (const day of ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"]) {
      env.clock.now = new Date(`${day}T10:00:00+07:00`);
      await doNext(env, new Date(`${day}T11:00:00+07:00`), 4, true);
    }
    env.clock.now = new Date("2026-11-17T03:00:00Z");
    const { gain } = (await view(env.u)).analysis;
    expect(gain.checklist.sessions).toBe("ok");
    expect(gain.causes.map((c) => c.id)).toEqual(["gain.energy"]);
  });
});

describe("Tiến độ and Hỏi Forge read the analysis in brief (§11.3)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("carries the headline and the week's priorities into the progress view and the chat", async () => {
    const env = await owner();
    const { u, deps } = env;
    const progress = async () =>
      ((await (await u.get("/api/progress")).json()) as ProgressView).analysis;
    const { analysis } = await view(u);
    expect(await progress()).toEqual({
      headlineVi: analysis.headline.vi,
      headlineEn: analysis.headline.en,
      focus: [],
    });
    await focusOf(u, ["chest", "triceps", "biceps"]);
    const brief = (await progress())?.focus;
    expect(brief?.map((m) => m.muscle)).toEqual(["biceps", "triceps", "chest"]);
    expect(brief?.every((m) => m.source === "owner" && m.verdict === null)).toBe(true);

    const chat = vi
      .spyOn(deps.ai, "chat")
      .mockResolvedValue(JSON.stringify({ reply: "Vì tay sau đang được ưu tiên.", actions: [] }));
    const res = await u.post("/api/assistant", {
      messages: [{ role: "user", text: "sao tuần này tập thêm tay sau?" }],
    });
    expect(res.status).toBe(200);
    const system = (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    expect(system).toContain(`Phân tích cơ thể của Forge: ${analysis.headline.vi}`);
    expect(system).toContain(
      "Nhóm cơ ưu tiên tuần này: tay trước, tay sau, ngực. Forge thêm hiệp cho các nhóm này vào phần thời gian còn trống của buổi, các nhóm khác giữ nguyên số hiệp.",
    );
    // Why each one: who chose it and what Forge saw (§11.3 "vì sao tuần này tập thêm tay sau").
    for (const line of system.split("\n").filter((l) => l.startsWith("Vì sao ")))
      expect(line).toMatch(/^Vì sao (tay sau|tay trước|ngực): người dùng tự chọn/);
    expect(system.split("\n").filter((l) => l.startsWith("Vì sao "))).toHaveLength(3);
  });
});
