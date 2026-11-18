import { writeFileSync } from "node:fs";
import { EQUIPMENT } from "@forge/content";
import {
  addDays,
  ENERGY,
  type PlannedSession,
  type ProgressView,
  type TodayTargets,
  type WeekOverview,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import type { Stats } from "../src/routes/progress.ts";
import { authed, setupApp } from "./utils.ts";

/**
 * A month of daily use, the owner's way: weigh in each morning, log sleep and three meals, train
 * five days a week by the plan, football on Sundays, a weekly step count, two days ill, a week of
 * eating short and sleeping little. After each day every screen's data is read and checked
 * against what was logged. Each broken invariant is collected with its day.
 */

const START = "2026-11-02"; // Monday
const DAYS = 30;
const OWNER = {
  sex: "male",
  birthYear: 2002,
  heightCm: 173,
  weightKg: 55.5,
  waistCm: null,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "gain",
  ratePctPerWeek: 0.25,
  level: "intermediate",
  daysPerWeek: 5,
  minutesPerSession: 60,
  preferredTime: null,
  gymHasAc: null,
};

/** Vietnam local time `hh:mm` on `day` as an ISO instant. */
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const iso = (d: Date) => d.toISOString();
// Deterministic noise in [-1, 1].
const noise = (i: number) => Math.sin(i * 12.9898) * 0.999;

const TRAIN_WEEKDAYS = new Set([1, 2, 4, 5, 6]); // Mon Tue Thu Fri Sat
const SICK = new Set([addDays(START, 16), addDays(START, 17)]); // Wed–Thu of week 3
const SHORT_WEEK = (i: number) => i >= 14 && i < 21; // week 3: eat 78 %, sleep ~5 h

describe("a month of daily use", () => {
  it("keeps every screen consistent with what was logged", { timeout: 300_000 }, async () => {
    const env = await setupApp(at(START, "06:00"));
    const u = await authed(env.app, env.db, env.clock);
    const problems: string[] = [];
    const log: string[] = [];
    const note = (day: string, msg: string) => problems.push(`${day}: ${msg}`);

    const get = async <T>(day: string, path: string): Promise<T | null> => {
      const res = await u.get(path);
      if (res.status !== 200) {
        note(day, `GET ${path} -> ${res.status} ${(await res.text()).slice(0, 120)}`);
        return null;
      }
      return (await res.json()) as T;
    };
    const sync = async (day: string, ops: unknown[]) => {
      const res = await u.post("/api/sync", { ops });
      const body = (await res.json()) as { rejected: Array<{ op: string; error: string }> };
      if (res.status !== 200 || body.rejected.length)
        note(day, `sync ${res.status} rejected ${JSON.stringify(body.rejected).slice(0, 200)}`);
    };

    expect((await u.put("/api/profile", OWNER)).status).toBe(200);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    expect((await u.post("/api/program", {})).status).toBe(200);

    // What was logged, by day, to check the screens against.
    const ate = new Map<string, { kcal: number; protein: number }>();
    const slept = new Map<string, number>();
    const trained = new Set<string>();
    const lastLoad = new Map<string, number>();
    let prevWeekTarget: { week: string; kcal: number } | null = null;

    for (let i = 0; i < DAYS; i++) {
      const day = addDays(START, i);
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      const sick = SICK.has(day);
      const short = SHORT_WEEK(i);

      // 06:30 weigh-in: +0.25 %/week drift, ±0.4 kg water noise; skipped twice.
      env.clock.now = at(day, "06:30");
      if (i !== 9 && i !== 10) {
        const kg = Math.round((55.5 + (0.14 * i) / 7 + 0.4 * noise(i)) * 10) / 10;
        const res = await u.post("/api/weigh-ins", { kg });
        if (res.status !== 200) note(day, `weigh-in ${kg} -> ${res.status}`);
      }
      // Last night's sleep.
      const [bed, wake, minutes] = short ? ["01:00", "06:00", 300] : ["23:15", "06:45", 450];
      if (i % 9 !== 4) {
        await u.post("/api/sleep", { bedTime: bed, wakeTime: wake });
        slept.set(day, minutes);
      }
      if (sick) await u.put("/api/day-flag", { kind: "sick" });
      if (weekday === 1)
        await u.post("/api/steps", { steps: short ? 3500 : 8000 + Math.round(500 * noise(i)) });

      // Today's targets, before eating.
      env.clock.now = at(day, "07:00");
      const t = await get<TodayTargets>(day, "/api/targets/today");
      if (!t) continue;
      const target = t.targetKcal + t.sportKcal;
      if (t.targetKcal < ENERGY.floorKcal.male) note(day, `target ${t.targetKcal} under the floor`);
      if (!Number.isFinite(t.targetKcal) || !Number.isFinite(t.macros.proteinG))
        note(day, "target not finite");
      if (t.day !== day) note(day, `targets.day ${t.day}`);
      if (t.dayFlag !== (sick ? "sick" : null)) note(day, `dayFlag ${t.dayFlag}`);
      const week = addDays(day, -((weekday + 6) % 7));
      if (prevWeekTarget && prevWeekTarget.week !== week) {
        const step = Math.abs(t.targetKcal - prevWeekTarget.kcal);
        if (step > 150 && t.status !== "paused_screening")
          note(day, `weekly change ${prevWeekTarget.kcal} -> ${t.targetKcal} over 150 kcal`);
      }
      if (weekday === 1)
        log.push(
          `  check-in ${day}: ${JSON.stringify(t.reasons.filter((r) => r.ruleId.startsWith("checkin.") || r.ruleId.startsWith("energy.")))}`,
        );
      if (!prevWeekTarget || prevWeekTarget.week !== week)
        prevWeekTarget = { week, kcal: t.targetKcal };

      // Train by the plan.
      if (TRAIN_WEEKDAYS.has(weekday) && !sick) {
        env.clock.now = at(day, "18:00");
        const next = await get<{
          slotKey: string;
          plan: PlannedSession;
          readiness: { reason: string; minutes?: number } | null;
        }>(day, "/api/sessions/next");
        // A night under 6 h offers a lighter session; a usual night does not.
        const shortNight = (slept.get(day) ?? 999) < 360;
        if (next && (next.readiness?.reason === "short_sleep") !== shortNight)
          note(day, `readiness ${JSON.stringify(next.readiness)} after ${slept.get(day)} min`);
        if (next?.readiness) {
          const easy = await get<{ plan: PlannedSession }>(day, "/api/sessions/next?easy=1");
          const total = (p: PlannedSession) => p.exercises.reduce((n, e) => n + e.sets.length, 0);
          if (easy && total(easy.plan) >= total(next.plan))
            note(day, `easy plan has ${total(easy.plan)} sets, normal ${total(next.plan)}`);
          for (const e of easy?.plan.exercises ?? []) {
            const normal = next.plan.exercises.find((x) => x.itemKey === e.itemKey);
            const a = e.sets[0]?.loadKg;
            const b = normal?.sets[0]?.loadKg;
            if (a != null && b != null && a > b) note(day, `easy ${e.exerciseId} ${a} > ${b}`);
          }
        }
        if (next) {
          const p = next.plan;
          const afterSick =
            [...SICK].some((s) => s < day) &&
            ![...trained].some((d) => d > [...SICK].sort().at(-1)!);
          const eased = p.reasons.some((r) => r.ruleId === "illness.return");
          if (afterSick !== eased) note(day, `illness.return ${eased}, expected ${afterSick}`);
          log.push(
            `  ${next.slotKey}: ${p.exercises
              .filter((e) => e.role === "main")
              .map(
                (e) =>
                  `${e.exerciseId} ${e.sets[0]?.loadKg ?? "?"}x${e.sets[0]?.targetReps.join("-")}@${e.sets[0]?.targetRir} [${e.reasons.map((r) => r.ruleId + (r.params ? JSON.stringify(r.params) : "")).join(" ")}]`,
              )
              .join(", ")}${p.deload ? " DELOAD" : ""} ${p.reasons.map((r) => r.ruleId).join(",")}`,
          );
          const id = crypto.randomUUID();
          const ops: unknown[] = [
            {
              op: "session.start",
              id,
              slotKey: next.slotKey,
              templateKey: p.templateKey,
              plan: p,
              startedAt: iso(at(day, "18:00")),
            },
          ];
          let minute = 1;
          for (const ex of p.exercises) {
            for (const [k, s] of ex.sets.entries()) {
              if (s.loadKg !== null && (!Number.isFinite(s.loadKg) || s.loadKg <= 0))
                note(day, `${ex.exerciseId} load ${s.loadKg}`);
              const load = s.loadKg ?? lastLoad.get(ex.exerciseId) ?? 20;
              // Hits the top of the range with the planned reps in reserve; a bit short when tired.
              const reps = short ? s.targetReps[0] : s.targetReps[1];
              ops.push({
                op: "set.log",
                id: crypto.randomUUID(),
                sessionId: id,
                exerciseId: ex.exerciseId,
                setIndex: k,
                loadKg: load,
                reps,
                rir: s.targetRir ?? 2,
                pain: null,
                isWarmup: false,
                completedAt: iso(new Date(at(day, "18:00").getTime() + minute++ * 120_000)),
                swappedFrom: null,
              });
              lastLoad.set(ex.exerciseId, load);
            }
          }
          ops.push({
            op: "session.finish",
            id,
            finishedAt: iso(at(day, "19:10")),
            srpe: short ? 8 : 7,
            feeling: "ok",
            jointPain: false,
          });
          env.clock.now = at(day, "19:15");
          await sync(day, ops);
          trained.add(day);
        }
      }

      // Sunday football.
      if (weekday === 0 && !sick) {
        env.clock.now = at(day, "19:00");
        await sync(day, [
          {
            op: "sport.log",
            id: crypto.randomUUID(),
            kind: "football",
            startedAt: iso(at(day, "17:00")),
            durationMin: 90,
            srpe: 6,
            outdoor: true,
          },
        ]);
      }

      // Three meals toward today's target (78 % in the short week), protein ~1.9 g/kg.
      env.clock.now = at(day, "20:30");
      const t2 = await get<TodayTargets>(day, "/api/targets/today");
      const dayTarget = t2 ? t2.targetKcal + t2.sportKcal : target;
      if (weekday === 0 && t2 && t2.sportKcal <= 0) note(day, "football added no kcal");
      if (weekday !== 0 && t2 && t2.sportKcal !== 0)
        note(day, `sportKcal ${t2.sportKcal} on a non-sport day`);
      if (i % 11 !== 6) {
        const kcal = Math.round(dayTarget * (short ? 0.78 : 1) * (1 + 0.03 * noise(i + 3)));
        const protein = Math.round((short ? 70 : 105) * 10) / 10;
        const meals = [0.3, 0.35, 0.35].map((share, m) => ({
          op: "food.log",
          id: crypto.randomUUID(),
          loggedAt: iso(at(day, ["07:30", "12:00", "19:30"][m]!)),
          day,
          foodId: null,
          name: ["Sáng", "Trưa", "Tối"][m]!,
          size: null,
          quantity: 1,
          kcal: Math.round(kcal * share),
          proteinG: Math.round(protein * share * 10) / 10,
        }));
        await sync(day, meals);
        ate.set(day, {
          kcal: meals.reduce((s, m) => s + m.kcal, 0),
          protein: meals.reduce((s, m) => s + m.proteinG, 0),
        });
      }

      // Read the screens at 21:00 and check them against the logs.
      env.clock.now = at(day, "21:00");
      const [v, stats, food] = await Promise.all([
        get<ProgressView>(day, "/api/progress"),
        get<Stats>(day, "/api/stats"),
        get<{ day: string; totals: { kcal: number } }>(day, "/api/food/today"),
      ]);
      for (const path of ["/api/week", "/api/food/recent", "/api/sessions/today", "/api/records"])
        await get(day, path);
      if (food && food.totals.kcal !== (ate.get(day)?.kcal ?? 0))
        note(day, `food today ${food.totals.kcal} != logged ${ate.get(day)?.kcal ?? 0}`);
      if (v) {
        const row = v.foodDays.find((d) => d.day === day);
        if (!row) note(day, "no foodDays row for today");
        else {
          if (row.kcal !== (ate.get(day)?.kcal ?? null)) note(day, `foodDays kcal ${row.kcal}`);
          if (t2 && row.targetKcal !== t2.targetKcal + t2.sportKcal)
            note(day, `foodDays target ${row.targetKcal} != card ${t2.targetKcal + t2.sportKcal}`);
        }
        const from = addDays(day, -7);
        const inWeek = (d: string) => d >= from && d < day;
        const fed = [...ate.keys()].filter(inWeek);
        if (v.weekCheck.foodDaysLogged !== fed.length)
          note(day, `weekCheck food days ${v.weekCheck.foodDaysLogged} != ${fed.length}`);
        const nights = [...slept.keys()].filter(inWeek).length;
        if (v.weekCheck.sleep.nights !== nights)
          note(day, `weekCheck nights ${v.weekCheck.sleep.nights} != ${nights}`);
        const days = [...trained].filter(inWeek).length;
        if (v.weekCheck.sessions.done !== days)
          note(day, `weekCheck trained days ${v.weekCheck.sessions.done} != ${days}`);
        if (v.weekCheck.flaggedDays !== [...SICK].filter(inWeek).length)
          note(day, `flaggedDays ${v.weekCheck.flaggedDays}`);
        for (const d of v.foodDays)
          if (!Number.isFinite(d.targetKcal) || d.targetKcal < ENERGY.floorKcal.male)
            note(day, `foodDays ${d.day} target ${d.targetKcal}`);
      }
      if (stats?.habit && sick && stats.habit.expectedToday)
        note(day, "habit expects training on a sick day");

      log.push(
        [
          day,
          `target ${t.targetKcal}${t.sportKcal ? `+${t.sportKcal}` : ""}`,
          t.status,
          `trend ${t.trendKg ?? "-"}`,
          `miss ${stats?.habit?.missState ?? "-"}`,
          v
            ? `kcal ${v.weekCheck.kcal.mark} sleep ${v.weekCheck.sleep.mark} steps ${v.weekCheck.steps.avg ?? "-"}`
            : "",
          trained.has(day) ? "trained" : sick ? "sick" : "",
        ].join(" | "),
      );
    }

    // The lifts moved: the main lifts' loads went up over the month.
    const end = await get<ProgressView>("end", "/api/progress");
    const lifts = end?.lifts.map((l) => `${l.exerciseId}`) ?? [];
    log.push(`lifts tracked: ${lifts.length}`);
    // A month of weigh-ins is enough to read the direction, and the loads that went up show.
    // This month's simulated weight rose ~0.2 kg against 0.5 expected: "not gaining", which the
    // weekly check-in answered with more kcal.
    if (end?.verdict.kind !== "not_gaining" || end.verdict.liftsUp.length === 0)
      note("end", `verdict ${JSON.stringify(end?.verdict)}`);
    log.push(`verdict: ${JSON.stringify(end?.verdict)}`);

    if (process.env.MONTH_SIM_LOG)
      writeFileSync(
        process.env.MONTH_SIM_LOG,
        `${log.join("\n")}\n${problems.length ? `PROBLEMS:\n${problems.join("\n")}` : "PROBLEMS: none"}\n`,
      );
    expect(problems).toEqual([]);
  });
});

/**
 * The 2- and 3-day programmes for five weeks by the plan, as the owner would train them after
 * taking the offer: each session through /api/sessions/next and /api/sync, every screen read after.
 */
describe("five weeks on a full-body programme", () => {
  it.each([
    [2, [1, 4], ["full_a", "full_b"]], // Mon Thu
    [3, [1, 3, 5], ["full_a", "full_b", "full_c"]], // Mon Wed Fri
  ] as const)(
    "%i days a week: sessions rotate, fit 60 minutes and progress",
    {
      timeout: 300_000,
    },
    async (days, weekdays, slots) => {
      const env = await setupApp(at(START, "06:00"));
      const u = await authed(env.app, env.db, env.clock);
      const problems: string[] = [];
      const note = (day: string, msg: string) => problems.push(`${day}: ${msg}`);
      const get = async <T>(day: string, path: string): Promise<T | null> => {
        const res = await u.get(path);
        if (res.status !== 200) {
          note(day, `GET ${path} -> ${res.status} ${(await res.text()).slice(0, 120)}`);
          return null;
        }
        return (await res.json()) as T;
      };

      expect((await u.put("/api/profile", { ...OWNER, daysPerWeek: days })).status).toBe(200);
      await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
      expect((await u.post("/api/program", {})).status).toBe(200);

      // Each main lift's planned loads, in the order it was trained.
      const mains = new Map<string, number[]>();
      const lastLoad = new Map<string, number>();
      let done = 0;
      for (let i = 0; i < 35; i++) {
        const day = addDays(START, i);
        const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
        if ((weekdays as readonly number[]).includes(weekday)) {
          env.clock.now = at(day, "18:00");
          const next = await get<{ slotKey: string; plan: PlannedSession }>(
            day,
            "/api/sessions/next",
          );
          if (!next) continue;
          const p = next.plan;
          if (next.slotKey !== slots[done % slots.length])
            note(day, `slot ${next.slotKey}, expected ${slots[done % slots.length]}`);
          if (p.estimatedMinutes > 60) note(day, `${p.estimatedMinutes} minutes`);
          if (p.deload) note(day, "a deload inside five weeks");
          // Nothing reports a muscle as cut, a lift as stalled or a session as eased.
          const said = [...p.reasons, ...p.exercises.flatMap((e) => e.reasons)].map(
            (r) => r.ruleId,
          );
          for (const rule of ["volume.band", "stall.detected", "break.return", "focus.no_time"])
            if (said.includes(rule as (typeof said)[number])) note(day, `plan says ${rule}`);
          const id = crypto.randomUUID();
          const ops: unknown[] = [
            {
              op: "session.start",
              id,
              slotKey: next.slotKey,
              templateKey: p.templateKey,
              plan: p,
              startedAt: iso(at(day, "18:00")),
            },
          ];
          let minute = 1;
          for (const ex of p.exercises) {
            if (ex.role === "main" && ex.sets[0]?.loadKg != null)
              mains.set(ex.exerciseId, [...(mains.get(ex.exerciseId) ?? []), ex.sets[0].loadKg]);
            for (const [k, s] of ex.sets.entries()) {
              // 40 kg where nothing is planned yet (a calibration set): a step up is then under 10 %
              // of the load, so the lift progresses by load, not by reps first.
              const load = s.loadKg ?? lastLoad.get(ex.exerciseId) ?? 40;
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
              lastLoad.set(ex.exerciseId, load);
            }
          }
          ops.push({
            op: "session.finish",
            id,
            finishedAt: iso(at(day, "19:05")),
            srpe: 7,
            feeling: "ok",
            jointPain: false,
          });
          env.clock.now = at(day, "19:10");
          const res = await u.post("/api/sync", { ops });
          const body = (await res.json()) as { rejected: unknown[] };
          if (res.status !== 200 || body.rejected.length)
            note(day, `sync ${res.status} ${JSON.stringify(body.rejected).slice(0, 200)}`);
          done++;
        }

        // The screens at 21:00.
        env.clock.now = at(day, "21:00");
        const [week, stats] = await Promise.all([
          get<WeekOverview>(day, "/api/week"),
          get<Stats>(day, "/api/stats"),
        ]);
        await get(day, "/api/progress");
        if (week) {
          if (week.templateSlots !== days || week.weekTarget !== days - 1)
            note(day, `week asks ${week.weekTarget} of ${week.templateSlots}`);
          // A plan trained in full is never offered a smaller one.
          if (week.programme) note(day, `offer ${JSON.stringify(week.programme)}`);
          const count = week.sessions.filter((s) => s.status !== "abandoned").length;
          if (count > days) note(day, `${count} sessions listed in a ${days}-day week`);
        }
        // Trained by the plan, no day is ever a miss.
        if (stats?.habit && stats.habit.missState !== "none")
          note(day, `habit ${stats.habit.missState}`);
      }

      expect(done).toBe(days * 5);
      // Every main lift came round at least 4 times with a load, never lighter, heavier at the end.
      expect(mains.size).toBe(days);
      for (const [id, loads] of mains) {
        expect(loads.length, id).toBeGreaterThanOrEqual(4);
        expect(
          [...loads].sort((a, b) => a - b),
          id,
        ).toEqual(loads);
        expect(loads.at(-1), id).toBeGreaterThan(loads[0] as number);
      }
      // The analysis has no cause that faults the plan for its sets (gain.plan_low).
      const body = await get<{ analysis: { gain: { causes: Array<{ id: string }> } } }>(
        "end",
        "/api/body/analysis",
      );
      expect(body?.analysis.gain.causes.map((c) => c.id)).not.toContain("gain.plan_low");
      expect(problems).toEqual([]);
    },
  );
});
