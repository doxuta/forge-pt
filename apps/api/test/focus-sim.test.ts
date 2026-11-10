import { EQUIPMENT } from "@forge/content";
import { profiles } from "@forge/db";
import {
  ANALYSIS,
  addDays,
  type BodyAnalysis,
  type FocusView,
  type PlannedSession,
  type ProgressView,
  type WeekOverview,
  weighGate,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import type { BodyAnalysisView } from "../src/routes/analysis.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

/**
 * Eight weeks of the owner with priority muscles (addendum §14.4), in the shape of month-sim: his
 * two InBody scans and five tape sites of 3 Nov 2026, his pick of chest, triceps and biceps on 4
 * Nov, the ankle measured in week 3, two days ill in week 4, and weeks 6 and 7 trained once each.
 * He weighs in each morning on pace, sleeps 7.5 h and eats his target with 2 g/kg protein. Each
 * day the next session's priority exercises are checked against the week's placements, each
 * Monday the week against the priority rows, and the reasons muscle is not coming yet follow the
 * gates as they open.
 */

const SCAN_DAY = new Date("2026-11-03T13:30:00Z"); // 20:30 in Vietnam
const START = "2026-11-04"; // Wednesday
const DAYS = 56;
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

/** The priority exercise of each muscle with a full gym (§14.3). */
const FOCUS_EXERCISE = {
  triceps: "overhead-cable-triceps-extension",
  biceps: "incline-dumbbell-curl",
  chest: "cable-fly",
} as Record<string, string>;
const TRAIN_WEEKDAYS = new Set([1, 2, 4, 5, 6]); // Mon Tue Thu Fri Sat
const SICK = new Set(["2026-11-24", "2026-11-25"]); // week 4
/** Weeks 6 and 7 (from 7 Dec): Monday only. */
const SKIPPING = (day: string) => day >= "2026-12-07" && day < "2026-12-21";
const ANKLE_FROM = "2026-11-17";
const OVERLOG_FROM = "2026-11-30"; // Tuesdays from week 3: ankle 21 with the arm and chest again

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const iso = (d: Date) => d.toISOString();
const noise = (i: number) => Math.sin(i * 12.9898) * 0.999;
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const rows = (f: FocusView) =>
  f.muscles.map((m) => [m.muscle, m.dose, m.target, m.planned, m.unmet] as const);

describe("eight weeks with priority muscles", () => {
  it("enforces the owner's priorities day by day and says why muscle has not come yet", {
    timeout: 600_000,
  }, async () => {
    const env = await setupApp(SCAN_DAY);
    const { db, clock } = env;
    const u = await authed(env.app, env.db, clock);
    const problems: string[] = [];
    const note = (day: string, msg: string) => problems.push(`${day}: ${msg}`);
    const get = async <T>(path: string): Promise<T> => {
      const res = await u.get(path);
      expect(res.status, path).toBe(200);
      return (await res.json()) as T;
    };
    const sync = async (day: string, ops: unknown[]) => {
      const res = await u.post("/api/sync", { ops });
      const body = (await res.json()) as { rejected: unknown[] };
      if (res.status !== 200 || body.rejected.length) note(day, `sync ${JSON.stringify(body)}`);
    };
    const putFocus = async (muscles: unknown) => {
      const res = await u.put("/api/body/focus", { muscles });
      return { status: res.status, body: (await res.json()) as { focus: FocusView } };
    };
    const stored = async () =>
      (await db.select({ m: profiles.focusMuscles, since: profiles.focusSince }).from(profiles))[0];
    const measure = async (sites: Record<string, number>) => {
      const entries = Object.entries(sites).map(([site, cm]) => ({ site, readings: [cm] }));
      expect((await u.post("/api/measurements", { entries })).status).toBe(200);
    };

    expect((await u.put("/api/profile", OWNER)).status).toBe(200);
    expect((await u.post("/api/inbody", NOV)).status).toBe(201);
    expect((await u.post("/api/inbody/history", { entries: [APRIL] })).status).toBe(201);
    await measure(TAPE);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    expect((await u.post("/api/program", {})).status).toBe(200);

    // Day 1, 06:00: the analysis of §14.2 and §15, then the choice.
    clock.now = at(START, "06:00");
    const first = (await get<BodyAnalysisView>("/api/body/analysis")).analysis;
    expect(first.gain).toMatchObject({
      status: "unclear",
      trend: "unknown",
      slope: null,
      longWindow: { days: 195, weightKg: -0.9 },
      checklist: { weight: "no", protein: "unknown", sleep: "unknown", sessions: "unknown" },
    });
    expect(first.gain.longWindow?.expectedKg).toBeCloseTo(3.9, 1);
    expect(first.gain.causes.map((c) => [c.id, c.tone, c.confidence])).toEqual([
      ["gain.energy", "act", "medium"],
    ]);
    expect(first.targets.rateAction).toMatchObject({ kind: "setRate", ratePctPerWeek: 0.5 });
    for (const [muscles, message] of [
      [["chest", "lats", "abs", "calves"], "Chọn tối đa 3 nhóm ưu tiên"],
      [["chest", "chest"], "Mỗi nhóm chỉ chọn một lần"],
      [["forearms"], "Nhóm cơ không có trong danh sách"],
    ] as const) {
      const res = await u.put("/api/body/focus", { muscles });
      expect(res.status).toBe(422);
      expect(((await res.json()) as { message: string }).message).toBe(message);
    }
    expect((await putFocus(null)).status).toBe(200);
    expect(await stored()).toEqual({ m: null, since: null });
    // Forge replays from Mondays: nothing before 2 Nov, nothing applied.
    expect((await get<BodyAnalysisView>("/api/body/analysis")).focus.muscles).toEqual([]);
    const picked = await putFocus(["chest", "triceps", "biceps"]);
    expect(picked.status).toBe(200);
    expect(await stored()).toEqual({ m: ["chest", "triceps", "biceps"], since: START });

    const lastLoad = new Map<string, number>();
    const focusLoads = new Map<string, number[]>();
    const ramps: string[] = []; // day, lift, days away, load before → eased load
    const inRamp = new Set<string>();
    const weekly = new Map<string, FocusView>(); // Monday (day 1 for the first week) → focus
    const gains = new Map<string, BodyAnalysis["gain"]>();
    const causes = new Map<string, string[]>();
    const extras = new Map<string, string[]>(); // day → the gain lines that are not causes
    const sessionsLine = new Map<string, string>(); // day → the sessions cause, as written
    const logsLine = new Map<string, string>(); // day → the logs-against-weight line, as written
    const gated = new Map<string, boolean>(); // day → the weigh-in gate, from Tiến độ's weigh-ins

    for (let i = 0; i < DAYS; i++) {
      const day = addDays(START, i);
      const wd = weekday(day);

      // 06:30 weigh-in, on pace: +0.25 %/week of 56.1 kg, ±0.1 kg.
      clock.now = at(day, "06:30");
      const kg = Math.round((56.1 + (0.0025 * 56.1 * i) / 7 + 0.1 * noise(i)) * 10) / 10;
      if ((await u.post("/api/weigh-ins", { kg })).status !== 200) note(day, `weigh-in ${kg}`);
      await u.post("/api/sleep", { bedTime: "23:15", wakeTime: "06:45" });
      if (SICK.has(day)) await u.put("/api/day-flag", { kind: "sick" });

      // Tuesdays from week 3: the ankle, with the arm and chest as every tape day.
      clock.now = at(day, "09:00");
      if (day >= ANKLE_FROM && wd === 2) await measure({ ankle: 21, arm: 31, chest: 82 });
      // Week 6: the owner drops the biceps (a new set, a new date); a new order keeps it.
      if (day === "2026-12-07") {
        await putFocus(["triceps", "chest"]);
        expect(await stored()).toEqual({ m: ["triceps", "chest"], since: day });
        clock.now = at(day, "09:05");
        await putFocus(["chest", "triceps"]);
        expect(await stored()).toEqual({ m: ["chest", "triceps"], since: day });
      }

      // 10:00: the analysis, and on Mondays (and day 1) the week against the priority rows.
      clock.now = at(day, "10:00");
      const view = await get<BodyAnalysisView>("/api/body/analysis");
      gains.set(day, view.analysis.gain);
      causes.set(
        day,
        view.analysis.gain.causes.map((c) => c.id),
      );
      extras.set(
        day,
        view.analysis.findings
          .filter((f) => f.area === "gain" && !causes.get(day)?.includes(f.id))
          .map((f) => f.id),
      );
      const line = view.analysis.gain.causes.find((c) => c.id === "gain.sessions");
      if (line) sessionsLine.set(day, line.body.vi);
      const logs = view.analysis.findings.find((f) => f.id === "gain.logs");
      if (logs) logsLine.set(day, logs.body.vi);
      const progress = await get<ProgressView>("/api/progress");
      gated.set(day, weighGate(progress.weighIns, day));
      if (wd === 1 || i === 0) {
        weekly.set(day, view.focus);
        const week = await get<WeekOverview>("/api/week");
        // ponytail: a light week halves every set, the priority ones too, while FocusView keeps the
        // full week's counts; only the targets are compared then.
        const light = (await get<{ plan: PlannedSession }>("/api/sessions/next")).plan.deload;
        for (const m of view.focus.muscles) {
          const row = week.volume.find((r) => r.muscle === m.muscle);
          if ((!light && row?.planned !== m.planned) || row?.focus?.target !== m.target)
            note(day, `week row ${JSON.stringify(row)} against ${JSON.stringify(m)}`);
        }
        for (const r of week.volume)
          if (r.focus && !view.focus.muscles.some((m) => m.muscle === r.muscle))
            note(day, `week row ${r.muscle} marked as a priority`);
        const brief = progress.analysis;
        if (
          brief?.headlineVi !== view.analysis.headline.vi ||
          brief.focus.map((m) => m.muscle).join() !== view.focus.muscles.map((m) => m.muscle).join()
        )
          note(day, `progress.analysis ${JSON.stringify(brief)}`);
      }

      // 18:00: train by the plan; its priority exercises are the week's placements for its slot.
      // Day 1 is a Wednesday: trained too, so week 1 reaches every slot with a placement.
      const trains =
        (TRAIN_WEEKDAYS.has(wd) || i === 0) && !SICK.has(day) && (!SKIPPING(day) || wd === 1);
      if (trains) {
        clock.now = at(day, "18:00");
        const focus = (await get<BodyAnalysisView>("/api/body/analysis")).focus;
        const { slotKey, plan } = await get<{ slotKey: string; plan: PlannedSession }>(
          "/api/sessions/next",
        );
        const extra = plan.exercises.filter((e) => e.itemKey.includes(":focus:"));
        const placed = focus.placements.filter((p) => p.slotKey === slotKey);
        const got = extra.map((e) => `${e.itemKey}=${e.exerciseId}×${e.sets.length}`);
        const want = placed.map(
          (p) => `${slotKey}:focus:${p.muscle}=${FOCUS_EXERCISE[p.muscle]}×${p.sets}`,
        );
        // A light week halves them (§14.3); its sets never pass the placement.
        const fits = plan.deload
          ? extra.length === placed.length &&
            extra.every((e, k) => e.sets.length >= 1 && e.sets.length <= (placed[k]?.sets ?? 0))
          : got.join() === want.join();
        if (!fits) note(day, `${slotKey}${plan.deload ? " (light)" : ""}: ${got} against ${want}`);
        for (const e of extra) {
          const row = focus.muscles.find((m) => e.itemKey.endsWith(`:${m.muscle}`));
          const r = e.reasons.find((x) => x.ruleId === "focus.extra");
          if (!row || r?.params?.sets !== row.planned || r.params.target !== row.target)
            note(day, `${e.itemKey} reason ${JSON.stringify(r)}`);
          const load = e.sets[0]?.loadKg;
          // A lift back from 14+ days away is eased until its ramp ends (break.return, then
          // progression.restore): those loads are lighter on purpose and are checked on their own.
          const back = e.reasons.find((x) => x.ruleId === "break.return");
          if (back) {
            const from = back.params?.from ?? back.params?.held;
            ramps.push(`${day} ${e.exerciseId} ${back.params?.days} ${from}→${load}`);
            if (back.params?.from !== undefined) inRamp.add(e.exerciseId);
          }
          if (e.reasons.some((x) => x.ruleId === "progression.restore"))
            inRamp.delete(e.exerciseId);
          if (load != null && !inRamp.has(e.exerciseId))
            focusLoads.set(e.exerciseId, [...(focusLoads.get(e.exerciseId) ?? []), load]);
        }
        {
          const id = crypto.randomUUID();
          const ops: unknown[] = [
            {
              op: "session.start",
              id,
              slotKey,
              templateKey: plan.templateKey,
              plan,
              startedAt: iso(at(day, "18:00")),
            },
          ];
          let minute = 1;
          for (const ex of plan.exercises)
            for (const [k, s] of ex.sets.entries()) {
              const load = s.loadKg ?? lastLoad.get(ex.exerciseId) ?? 10;
              lastLoad.set(ex.exerciseId, load);
              ops.push({
                op: "set.log",
                id: crypto.randomUUID(),
                sessionId: id,
                exerciseId: ex.exerciseId,
                setIndex: k,
                loadKg: load,
                reps: s.targetReps[1],
                rir: s.targetRir ?? 2,
                pain: null,
                isWarmup: false,
                completedAt: iso(new Date(at(day, "18:00").getTime() + minute++ * 120_000)),
                swappedFrom: null,
              });
            }
          ops.push({
            op: "session.finish",
            id,
            finishedAt: iso(at(day, "19:10")),
            srpe: 7,
            feeling: "ok",
            jointPain: false,
          });
          clock.now = at(day, "19:15");
          await sync(day, ops);
        }
      }

      // 20:30: three meals to the target, 112 g protein (2.0 g/kg). From week 5 a drink goes in
      // twice a day: the logs run 30 % over what the weight says he ate.
      clock.now = at(day, "20:30");
      const t = await get<{ targetKcal: number; sportKcal: number }>("/api/targets/today");
      const kcal = (t.targetKcal + t.sportKcal) * (day >= OVERLOG_FROM ? 1.3 : 1);
      await sync(
        day,
        [0.3, 0.35, 0.35].map((share, m) => ({
          op: "food.log",
          id: crypto.randomUUID(),
          loggedAt: iso(at(day, ["07:30", "12:00", "19:30"][m] as string)),
          day,
          foodId: null,
          name: ["Sáng", "Trưa", "Tối"][m],
          size: null,
          quantity: 1,
          kcal: Math.round(kcal * share),
          proteinG: Math.round(112 * share * 10) / 10,
        })),
      );
    }

    if (process.env.FOCUS_SIM_LOG) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(
        process.env.FOCUS_SIM_LOG,
        JSON.stringify(
          {
            weekly: [...weekly].map(([d, f]) => [d, rows(f), f.placements]),
            gains: [...gains].map(([d, g]) => [
              d,
              g.trend,
              g.checklist,
              causes.get(d),
              extras.get(d),
            ]),
            focusLoads: [...focusLoads],
            problems,
          },
          null,
          1,
        ),
      );
    }
    expect(problems).toEqual([]);

    // §14.3 week by week: the first week at 2 sets each, the full dose once each priority
    // exercise was logged, the chest first once the ankle shows it lagging, 2 sets again after
    // the days ill, and the biceps gone from the owner's new set.
    const RAMP = [
      ["triceps", 2, 14, 11.5, 0],
      ["biceps", 2, 15, 13, 0],
      ["chest", 2, 14, 12, 1],
    ];
    const FULL = [
      ["triceps", 4, 14, 13.5, 0],
      ["biceps", 4, 15, 15, 0],
      ["chest", 4, 14, 13, 1],
    ];
    const CHEST_FIRST = [
      ["chest", 4, 14, 14, 0],
      ["triceps", 4, 14, 14.5, 0],
      ["biceps", 4, 15, 15, 0],
    ];
    // From week 5 the core fills rotate off the planks onto lifts that list the triceps as a
    // secondary (shoulder taps, spec §4.6), so the triceps' base and target rise.
    const ILL = [
      ["chest", 2, 14, 12, 0],
      ["biceps", 2, 15, 13, 0],
      ["triceps", 2, 15, 12.5, 0],
    ];
    const week = (d: string) => weekly.get(d) as FocusView;
    expect(rows(week(START))).toEqual(RAMP);
    expect(rows(week("2026-11-09"))).toEqual(FULL);
    expect(week("2026-11-09").placements).toEqual([
      { slotKey: "pull", muscle: "triceps", sets: 4 },
      { slotKey: "push", muscle: "biceps", sets: 4 },
      { slotKey: "pull", muscle: "chest", sets: 3 },
    ]);
    expect(rows(week("2026-11-16"))).toEqual(FULL);
    expect(rows(week("2026-11-23"))).toEqual(CHEST_FIRST);
    expect(week("2026-11-23").placements).toEqual([
      { slotKey: "pull", muscle: "chest", sets: 4 },
      { slotKey: "pull", muscle: "triceps", sets: 3 },
      { slotKey: "lower", muscle: "triceps", sets: 2 },
      { slotKey: "push", muscle: "biceps", sets: 4 },
    ]);
    expect(rows(week("2026-11-30"))).toEqual(ILL);
    for (const d of ["2026-12-07", "2026-12-14", "2026-12-21"])
      expect(rows(week(d))).toEqual([
        ["chest", 4, 14, 14, 0],
        ["triceps", 4, 15, 14.5, 0],
      ]);
    expect(rows(week("2026-12-28"))).toEqual([
      ["chest", 4, 14, 14, 0],
      ["triceps", 4, 15, 16, 0],
    ]);
    // The priority exercises' loads only go up, but for the lifts the two thin weeks kept away for
    // 14+ days: one comes back a step lighter for a week, then on the load from before; the other's
    // step is too coarse for the cut, so it holds its load (and its earned step waits).
    for (const [id, loads] of focusLoads) {
      expect(loads, id).toEqual([...loads].sort((a, b) => a - b));
    }
    expect(ramps).toEqual([
      "2026-12-22 overhead-cable-triceps-extension 15 15→12.5",
      "2026-12-25 cable-fly 18 12.5→12.5",
    ]);
    expect([...focusLoads.values()].some((l) => (l.at(-1) ?? 0) > (l[0] ?? 0))).toBe(true);

    // Why muscle is not coming yet, as each gate opens (§5.7).
    const days = [...gains.keys()];
    const firstDay = (f: (d: string) => boolean) => days.find(f) as string;
    // The weight is read once the weigh-in gate passes, never before; on pace from then on.
    for (const d of days) expect(gains.get(d)?.trend !== "unknown", d).toBe(gated.get(d));
    const weighed = firstDay((d) => gated.get(d) === true);
    expect(days.filter((d) => d >= weighed).every((d) => gains.get(d)?.trend === "on_target")).toBe(
      true,
    );
    // Until then the long window between the scans is the reason; after it, nothing on energy.
    for (const d of days) expect(causes.get(d)?.includes("gain.energy"), d).toBe(d < weighed);
    // Food and sleep from two weeks of logs; training from two weeks into the program.
    const fed = firstDay((d) => gains.get(d)?.checklist.protein === "ok");
    expect(gains.get(fed)?.checklist.sleep).toBe("ok");
    expect(
      days.filter((d) => d < fed).every((d) => gains.get(d)?.checklist.protein === "unknown"),
    ).toBe(true);
    expect(firstDay((d) => gains.get(d)?.checklist.sessions !== "unknown")).toBe(
      addDays("2026-11-03", ANALYSIS.programDays),
    );
    // Everything in place: the "all met" line, until weeks 6 and 7 bring the sessions under 80 %:
    // weeks 5–7 (week 4 had days ill) hold 5 + 1 + 1 of 12 sessions.
    for (const d of days) {
      const met = Object.values(gains.get(d)?.checklist ?? {}).every((c) => c === "ok");
      expect(extras.get(d)?.includes("gain.ready") ?? false, d).toBe(met);
    }
    expect(firstDay((d) => gains.get(d)?.checklist.sessions === "no")).toBe("2026-12-21");
    expect(causes.get("2026-12-21")).toEqual(["gain.sessions"]);
    // Weeks 5, 6 and 7 at 5 planned each; week 4 had days ill and is left out.
    expect(sessionsLine.get("2026-12-21")).toMatch(/ 7\/15 buổi trong 3 tuần qua\.$/);
    // Four weeks of logs 30 % over what the weight allows: the logs-against-weight line, which
    // reads 23 of 28 days, so never from two weeks of logs.
    expect(
      days.filter((d) => extras.get(d)?.includes("gain.logs")).every((d) => d > OVERLOG_FROM),
    ).toBe(true);
    expect(extras.get("2026-12-29")).toContain("gain.logs");
    // Logs above what the weight says he ate: never "food missing from the logs".
    expect(logsLine.get("2026-12-29")).toContain("ghi lớn hơn thực tế");
    expect(causes.get("2026-12-29")).toEqual(["gain.sessions"]);
  });
  /**
   * §8 end to end, past week 8 (addendum §14.4, §16 row 3): a program from 10 Aug, the owner's pick
   * of lats and triceps on Monday 14 Sep, then 16 weeks with every input met, the chest and arm
   * flat on the tape every Monday and the priority exercises at the same load. The triceps sets
   * stop with 5 reps left, so their effort is never met.
   */
  it("judges the block at week 8, climbs the ladder every 4 weeks, then swaps at the cap", {
    timeout: 600_000,
  }, async () => {
    const P = "2026-08-10"; // Monday: profile, program, first weigh-in
    const S = addDays(P, 35); // Monday: the pick
    const END = addDays(S, 112);
    const env = await setupApp(at(P, "06:00"));
    const { clock } = env;
    const u = await authed(env.app, env.db, clock);
    const problems: string[] = [];
    const get = async <T>(path: string): Promise<T> => {
      const res = await u.get(path);
      expect(res.status, path).toBe(200);
      return (await res.json()) as T;
    };
    const sync = async (day: string, ops: unknown[]) => {
      const res = await u.post("/api/sync", { ops });
      const body = (await res.json()) as { rejected: unknown[] };
      if (res.status !== 200 || body.rejected.length)
        problems.push(`${day}: sync ${JSON.stringify(body)}`);
    };
    expect((await u.put("/api/profile", OWNER)).status).toBe(200);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    expect((await u.post("/api/program", {})).status).toBe(200);

    const seen = new Map<string, string[]>(); // muscle → its priority exercises, in order
    const checks = new Map<string, { view: BodyAnalysisView; week: WeekOverview }>();
    let swapPlan: PlannedSession | null = null;
    // Five days past week 16, for the first session with the swapped exercise.
    for (let day = P, i = 0; day <= addDays(END, 5); day = addDays(day, 1), i++) {
      const wd = weekday(day);
      clock.now = at(day, "06:30");
      const kg = Math.round((56.1 + (0.0025 * 56.1 * i) / 7 + 0.1 * noise(i)) * 10) / 10;
      await u.post("/api/weigh-ins", { kg });
      await u.post("/api/sleep", { bedTime: "23:15", wakeTime: "06:45" });
      if (wd === 1 && day >= addDays(S, -21)) {
        clock.now = at(day, "06:40");
        const entries = Object.entries({ chest: 82, arm: 31 }).map(([site, cm]) => ({
          site,
          readings: [cm],
        }));
        expect((await u.post("/api/measurements", { entries })).status).toBe(200);
      }
      if (day === S) {
        clock.now = at(day, "06:50");
        const res = await u.put("/api/body/focus", { muscles: ["lats", "triceps"] });
        expect(res.status).toBe(200);
      }
      if (wd === 1 && day >= addDays(S, 49)) {
        clock.now = at(day, "10:00");
        checks.set(day, {
          view: await get<BodyAnalysisView>("/api/body/analysis"),
          week: await get<WeekOverview>("/api/week"),
        });
      }
      if (TRAIN_WEEKDAYS.has(wd)) {
        clock.now = at(day, "18:00");
        const { slotKey, plan } = await get<{ slotKey: string; plan: PlannedSession }>(
          "/api/sessions/next",
        );
        if (
          day >= END &&
          !swapPlan &&
          plan.exercises.some((e) => e.itemKey.endsWith(":focus:lats"))
        )
          swapPlan = plan;
        const id = crypto.randomUUID();
        const ops: unknown[] = [
          {
            op: "session.start",
            id,
            slotKey,
            templateKey: plan.templateKey,
            plan,
            startedAt: iso(at(day, "18:00")),
          },
        ];
        let minute = 1;
        for (const ex of plan.exercises) {
          const m = /:focus:(\w+)$/.exec(ex.itemKey)?.[1];
          if (m && !seen.get(m)?.includes(ex.exerciseId))
            seen.set(m, [...(seen.get(m) ?? []), ex.exerciseId]);
          for (const [k, s] of ex.sets.entries())
            ops.push({
              op: "set.log",
              id: crypto.randomUUID(),
              sessionId: id,
              exerciseId: ex.exerciseId,
              setIndex: k,
              // The priority exercises stay at one load and rep count: their lifts are flat.
              loadKg: m ? 20 : (s.loadKg ?? 10),
              reps: m ? 10 : s.targetReps[1],
              rir: m === "triceps" ? 5 : m ? 2 : (s.targetRir ?? 2),
              pain: null,
              isWarmup: false,
              completedAt: iso(new Date(at(day, "18:00").getTime() + minute++ * 120_000)),
              swappedFrom: null,
            });
        }
        ops.push({
          op: "session.finish",
          id,
          finishedAt: iso(at(day, "19:10")),
          srpe: 7,
          feeling: "ok",
          jointPain: false,
        });
        clock.now = at(day, "19:15");
        await sync(day, ops);
      }
      clock.now = at(day, "20:30");
      const t = await get<{ targetKcal: number; sportKcal: number }>("/api/targets/today");
      await sync(
        day,
        [0.3, 0.35, 0.35].map((share, m) => ({
          op: "food.log",
          id: crypto.randomUUID(),
          loggedAt: iso(at(day, ["07:30", "12:00", "19:30"][m] as string)),
          day,
          foodId: null,
          name: ["Sáng", "Trưa", "Tối"][m],
          size: null,
          quantity: 1,
          kcal: Math.round((t.targetKcal + t.sportKcal) * share),
          proteinG: Math.round(125 * share * 10) / 10,
        })),
      );
    }
    expect(problems).toEqual([]);

    const muscle = (d: string, m: string) =>
      checks.get(d)?.view.focus.muscles.find((x) => x.muscle === m);
    const finding = (d: string, m: string) =>
      checks.get(d)?.view.analysis.findings.find((f) => f.id === `gain.focus.${m}`);
    const weekTarget = (d: string, m: string) =>
      checks.get(d)?.week.volume.find((r) => r.muscle === m)?.focus?.target;
    // clamp(B + 4, 14, 20): lats 12 + 4, triceps 9.5 + 4 → 14.
    // Week 7: too early, nothing said, nothing added.
    const w7 = addDays(S, 49);
    expect(muscle(w7, "lats")?.follow).toBeNull();
    expect(finding(w7, "lats")).toBeUndefined();
    expect(muscle(w7, "lats")?.target).toBe(16);
    // Week 8: every input met for 8 weeks, chest flat, lifts flat: +2 sets for the lats.
    const w8 = addDays(S, 56);
    expect(muscle(w8, "lats")?.follow).toMatchObject({
      judged: { verdict: "not_working" },
      ladder: { extra: 2, steps: [w8] },
      exerciseId: null,
    });
    expect([muscle(w8, "lats")?.target, weekTarget(w8, "lats")]).toEqual([18, 18]);
    expect(finding(w8, "lats")?.body.vi).toContain("Forge thêm cho xô 2 hiệp mỗi tuần");
    // The triceps sets were too easy: named, and its plan is left as it was.
    expect(muscle(w8, "triceps")?.follow).toMatchObject({
      judged: { verdict: "inputs_missing", missing: ["effort"] },
      ladder: { extra: 0 },
    });
    // By week 8 a core fill lists the triceps as a secondary (spec §4.6): its target is 15.
    expect([muscle(w8, "triceps")?.target, weekTarget(w8, "triceps")]).toEqual([15, 15]);
    expect(finding(w8, "triceps")?.body.vi).toContain(
      "Còn thiếu: hiệp ưu tiên dừng khi còn dư 1 đến 3 lần.",
    );
    // The verdict holds between boundaries; week 12 adds 2 more, up to the cap of 20.
    expect(muscle(addDays(S, 77), "lats")?.follow?.ladder.extra).toBe(2);
    const w12 = addDays(S, 84);
    expect(muscle(w12, "lats")?.follow?.ladder).toMatchObject({ extra: 4, steps: [w8, w12] });
    expect(weekTarget(w12, "lats")).toBe(20);
    // Week 16, at the cap: the next priority exercise, starting from a set to find the weight.
    const swap = muscle(END, "lats")?.follow;
    expect(swap?.ladder).toMatchObject({ extra: 4, swaps: 1, swapNow: true });
    expect(seen.get("lats")).toHaveLength(2); // the first priority exercise, then the swap
    expect(swap?.exerciseId).toBe(seen.get("lats")?.[1]);
    expect(swapPlan).not.toBeNull();
    expect(finding(END, "lats")?.body.vi).toContain("Forge đã đổi bài ưu tiên sang bài khác");
    const swapped = (swapPlan as PlannedSession | null)?.exercises.find(
      (e) => e.itemKey.endsWith(":focus:lats") && e.exerciseId === swap?.exerciseId,
    );
    expect(swapped?.sets[0]?.loadKg).toBeNull();
    expect(muscle(END, "triceps")?.follow?.ladder.extra).toBe(0);
  });
});
