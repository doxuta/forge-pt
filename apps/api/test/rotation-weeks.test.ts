import { EQUIPMENT, exerciseById } from "@forge/content";
import { sessions, setLogs } from "@forge/db";
import {
  addDays,
  fractionalSetsFromPlans,
  isLowerPlyo,
  isRealJump,
  type Level,
  type Muscle,
  type PlannedSession,
  projectWeek,
  TEMPLATES,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import { loadEngineInputs } from "../src/training/assemble.ts";
import { authed, setupApp } from "./utils.ts";

// Spec §4.5 on the 14 E1 lifts: twelve weeks through the real path. Each Monday loadEngineInputs
// (the rotation, the keep step, the focus) feeds projectWeek (buildSession per slot); every planned
// session is then stored as done on its own day, so the next Monday reads it back as history.
// No set logs except a hand swap: the skill-3 unlock and the 48 h flexion gap are not exercised
// here (rotation.test.ts covers the gap).

const FULL_GYM = EQUIPMENT.map((q) => q.id);
const MONDAY = "2026-11-02";
// Calves and biceps go on any day, chest on the upper ones: the focus takes minutes from the lower
// plyo block and from the fill.
const FOCUS: Muscle[] = ["calves", "chest", "biceps"];
const LEVELS = ["novice", "intermediate", "advanced"] as const;
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const isCore = (id: string) => exerciseById(id)?.pattern === "core";
const realJump = (id: string) => isRealJump(exerciseById(id));
// The jump block's drills; the upper-body days' drill (spec §4.10) is plyo too, but no jump block.
const lowerPlyo = (e: { exerciseId: string }) => isLowerPlyo(exerciseById(e.exerciseId));
const upperPlyo = (e: { role: string; exerciseId: string }) => e.role === "plyo" && !lowerPlyo(e);

type Template = "ulppl5" | "ul4";
type Config = {
  template: Template;
  level: Level;
  minutes: number;
  focus: boolean;
  /** The focus muscles when `focus` is on; FOCUS by default. */
  focusMuscles?: Muscle[];
  /** A SwapSheet swap logged in week 1. */
  swap?: { itemKey: string; to: string };
};
type Week = { plans: PlannedSession[]; deload: boolean };

async function simulate(c: Config): Promise<Week[]> {
  const { db, app, clock } = await setupApp(at(MONDAY, "07:00"));
  const u = await authed(app, db, clock);
  const profile = {
    sex: "male",
    birthYear: 2003,
    heightCm: 172.5,
    weightKg: 68.4,
    waistCm: 80,
    neckCm: null,
    jobActivity: "sedentary",
    goal: "gain",
    ratePctPerWeek: 0.25,
    level: c.level,
    daysPerWeek: c.template === "ul4" ? 4 : 5,
    minutesPerSession: c.minutes,
    preferredTime: "18:30",
    gymHasAc: true,
  };
  expect((await u.put("/api/profile", profile)).status).toBe(200);
  expect((await u.put("/api/equipment", { equipmentIds: FULL_GYM })).status).toBe(200);
  const { programId } = (await (await u.post("/api/program", {})).json()) as { programId: string };
  if (c.focus)
    expect((await u.put("/api/body/focus", { muscles: c.focusMuscles ?? FOCUS })).status).toBe(200);
  const keys = TEMPLATES[c.template].slots.map((s) => s.key);
  const weeks: Week[] = [];
  for (let w = 0; w < 12; w++) {
    const monday = addDays(MONDAY, 7 * w);
    clock.now = at(monday, "07:00");
    const { input } = await loadEngineInputs(db, u.userId, clock.now);
    expect(input.templateKey).toBe(c.template);
    expect(input.focus !== undefined).toBe(c.focus);
    const plans = projectWeek(input, keys);
    weeks.push({ plans, deload: input.deloadReason !== null });
    for (const [i, plan] of plans.entries()) {
      const id = crypto.randomUUID();
      const startedAt = at(addDays(monday, i), "18:00");
      await db.insert(sessions).values({
        id,
        userId: u.userId,
        programId,
        templateKey: c.template,
        slotKey: plan.slotKey,
        status: "done",
        plan,
        startedAt,
        finishedAt: new Date(startedAt.getTime() + 3_600_000),
        deload: plan.deload,
      });
      const from = c.swap && plan.exercises.find((e) => e.itemKey === c.swap?.itemKey);
      if (w === 0 && c.swap && from)
        await db.insert(setLogs).values({
          id: crypto.randomUUID(),
          userId: u.userId,
          sessionId: id,
          exerciseId: c.swap.to,
          setIndex: 0,
          loadKg: null,
          reps: 8,
          rir: 2,
          pain: null,
          painKind: null,
          isWarmup: false,
          completedAt: new Date(startedAt.getTime() + 60_000),
          swappedFrom: from.exerciseId,
        });
    }
  }
  return weeks;
}

/** Each plyo or core item's lift in the week. */
const liftsOf = (plans: PlannedSession[], kind: "plyo" | "core") =>
  Object.fromEntries(
    plans.flatMap((p) =>
      p.exercises
        .filter((e) => (kind === "plyo" ? lowerPlyo(e) : isCore(e.exerciseId)))
        .map((e) => [e.itemKey, e.exerciseId]),
    ),
  );
const lowerDays = (t: Template) => TEMPLATES[t].slots.filter((s) => s.lowerBody).map((s) => s.key);
const plyoDays = (plans: PlannedSession[]) => plans.filter((p) => p.exercises.some(lowerPlyo));

/** Every plyo block holds a real jump (a novice's is squat-jump), never only the prep drill. */
function expectJumps(plans: PlannedSession[], label: string) {
  for (const p of plyoDays(plans))
    expect(
      p.exercises.some((e) => lowerPlyo(e) && realJump(e.exerciseId)),
      `${label} ${p.slotKey} has a jump`,
    ).toBe(true);
}

function checkWeeks(c: Config, weeks: Week[]) {
  const name = `${c.template} ${c.level} ${c.minutes} min${c.focus ? " focus" : ""}`;
  for (const [w, { plans, deload }] of weeks.entries()) {
    const label = `${name} week ${w + 1}`;
    for (const p of plans)
      expect(p.estimatedMinutes, `${label} ${p.slotKey}`).toBeLessThanOrEqual(c.minutes);

    // Plyo on the lower-body days only.
    expectJumps(plans, label);
    const days = plyoDays(plans).map((p) => p.slotKey);
    if (c.template === "ul4" && c.minutes === 60 && c.focus && c.level !== "advanced") {
      // Spec §4.5 asks for both lower days. §4.4 puts the focus before the lower plyo block, and at
      // 60 min ul4's lower_a has no minutes left for it: one jump session must stay (§4.5).
      expect(days.length, label).toBeGreaterThanOrEqual(1);
      for (const d of days) expect(lowerDays(c.template), label).toContain(d);
    } else expect(days, `${label} plyo sessions`).toEqual(lowerDays(c.template));
    const plyo = plans.flatMap((p) => p.exercises.filter(lowerPlyo).map((e) => e.exerciseId));
    // The upper-body drill: push and pull, ul4's upper days from 75 min, first in the session.
    for (const p of plans) {
      const drills = p.exercises.filter(upperPlyo);
      if (drills.length === 0) continue;
      const day =
        c.template === "ulppl5" ? ["push", "pull"] : c.minutes >= 75 ? ["upper_a", "upper_b"] : [];
      expect(day, `${label} ${p.slotKey} upper drill`).toContain(p.slotKey);
      expect(p.exercises.indexOf(drills[0] as PlannedSession["exercises"][number]), label).toBe(0);
      expect(
        drills.map((e) => e.sets.length),
        label,
      ).toEqual([deload ? 2 : 3]);
    }
    expect(new Set(plyo).size, `${label} plyo lifts`).toBeGreaterThanOrEqual(2);
    // Skill 1 has one real jump (squat-jump): two different jumps from intermediate up.
    if (c.level !== "novice")
      expect(new Set(plyo.filter(realJump)).size, `${label} jumps`).toBeGreaterThanOrEqual(2);

    // Core: ulppl5 on lower, push (fill), pull (fill), legs. ul4 has a fill only from 75 min
    // (spec §4.4), and an advanced ul4 upper day (24 sets) is past the 22-set cap without one.
    const coreDays = plans.filter((p) => p.exercises.some((e) => isCore(e.exerciseId)));
    if (c.template === "ulppl5" || (c.minutes >= 75 && c.level !== "advanced"))
      expect(coreDays.length, `${label} core sessions`).toBeGreaterThanOrEqual(4);
    else
      expect(
        coreDays.map((p) => p.slotKey),
        `${label} core sessions`,
      ).toEqual(lowerDays(c.template));

    // The owner's case (spec §4.4): 10 to 12 abs sets scheduled without a focus, and no lifting set
    // lost to the plyo block or the fill. A deload week takes 40 % of every item on purpose.
    if (c.template === "ulppl5" && c.level === "intermediate" && !deload) {
      if (!c.focus) {
        const abs = fractionalSetsFromPlans(plans, exerciseById).abs ?? 0;
        expect(abs, `${label} abs`).toBeGreaterThanOrEqual(10);
        expect(abs, `${label} abs`).toBeLessThanOrEqual(12);
      }
      for (const p of plans) {
        const slot = TEMPLATES.ulppl5.slots.find((s) => s.key === p.slotKey);
        for (const [i, item] of slot?.items.entries() ?? [])
          expect(
            p.exercises.find((e) => e.itemKey === `${p.slotKey}:${i}`)?.sets.length,
            `${label} ${p.slotKey}:${i} sets`,
          ).toBe(item.sets.intermediate);
      }
    }
  }
  // 4-week blocks: the same lifts inside one, new ones after it (a novice's jumps cannot change).
  for (const kind of ["core", "plyo"] as const) {
    const lifts = weeks.map((wk) => liftsOf(wk.plans, kind));
    for (const b of [0, 4, 8])
      for (const w of [b + 1, b + 2, b + 3])
        expect(lifts[w], `${name} ${kind} week ${w + 1}`).toEqual(lifts[b]);
    if (kind === "plyo" && c.level === "novice") continue;
    expect(lifts[4], `${name} ${kind} week 5`).not.toEqual(lifts[0]);
    expect(lifts[8], `${name} ${kind} week 9`).not.toEqual(lifts[4]);
  }
}

describe("twelve weeks of plyo and core (spec §4.5, the 14 E1 lifts)", () => {
  for (const template of ["ulppl5", "ul4"] as const)
    for (const level of LEVELS)
      it(`${template} ${level}, focus off and on`, async () => {
        // ul4 at 75 min too: its upper days get the fill only from there.
        for (const minutes of template === "ul4" ? [60, 75] : [60])
          for (const focus of [false, true]) {
            const c = { template, level, minutes, focus };
            checkWeeks(c, await simulate(c));
          }
      }, 120_000);

  // A leg focus at 60 min wins the minutes (§4.4's order), so §4.5 asks only that one jump session
  // a week stays: on ulppl5 legs then has no block and lower keeps one jump.
  it("keeps at least one jump session a week under a leg focus at 60 min (§4.5)", async () => {
    for (const template of ["ulppl5", "ul4"] as const) {
      const legs: Muscle[] = ["quads", "glutes", "hamstrings"];
      const c: Config = {
        template,
        level: "intermediate",
        minutes: 60,
        focus: true,
        focusMuscles: legs,
      };
      for (const [w, wk] of (await simulate(c)).entries()) {
        const label = `${template} leg focus week ${w + 1}`;
        expectJumps(wk.plans, label);
        const days = plyoDays(wk.plans).map((p) => p.slotKey);
        expect(days.length, label).toBeGreaterThanOrEqual(1);
        for (const d of days) expect(lowerDays(template), label).toContain(d);
      }
    }
  }, 240_000);

  // The owner (ulppl5, intermediate, gain, 60 min, full gym) with his focus, measured: the focus and
  // the fill take push and pull to 59 min, so the 5-minute upper-body drill never fits (spec §4.10's
  // minute order, nothing cut for it). Without the focus both open on it every week, in 4-week blocks.
  it("gives the owner's push and pull the upper-body drill only in minutes truly spare (§4.10)", async () => {
    const owner = { template: "ulppl5", level: "intermediate", minutes: 60 } as const;
    const days = (wk: Week) =>
      wk.plans.filter((p) => p.exercises.some(upperPlyo)).map((p) => p.slotKey);
    const focused = await simulate({
      ...owner,
      focus: true,
      focusMuscles: ["chest", "triceps", "biceps"],
    });
    for (const [w, wk] of focused.entries()) {
      for (const p of wk.plans) expect(p.estimatedMinutes, `week ${w + 1}`).toBeLessThanOrEqual(60);
      expect(days(wk), `focus week ${w + 1}`).toEqual([]);
    }
    const plain = await simulate({ ...owner, focus: false });
    const drill = (wk: Week | undefined, slot: string) =>
      wk?.plans.find((p) => p.slotKey === slot)?.exercises.find(upperPlyo)?.exerciseId;
    for (const [w, wk] of plain.entries()) {
      expect(days(wk), `plain week ${w + 1}`).toEqual(["push", "pull"]);
      for (const p of wk.plans) expect(p.estimatedMinutes, `week ${w + 1}`).toBeLessThanOrEqual(60);
    }
    for (const slot of ["push", "pull"]) {
      expect(drill(plain[3], slot), slot).toBe(drill(plain[0], slot));
      expect(drill(plain[4], slot), slot).not.toBe(drill(plain[0], slot));
    }
  }, 240_000);

  it("keeps a hand swap over the rotation for twelve weeks", async () => {
    for (const focus of [false, true]) {
      const c = { template: "ulppl5", level: "intermediate", minutes: 60, focus } as const;
      const swap = { itemKey: "legs:5", to: "hanging-leg-raise" };
      const plain = await simulate(c);
      const swapped = await simulate({ ...c, swap });
      // Without the swap legs:5 rotates at week 5; with it, it holds every week after.
      const legs = (wk: Week | undefined) => liftsOf(wk?.plans ?? [], "core")["legs:5"];
      expect(legs(plain[4])).not.toBe(legs(plain[0]));
      expect(legs(plain[0])).not.toBe(swap.to);
      for (const [w, wk] of swapped.entries()) {
        if (w === 0) continue;
        // Reserved for its item: the rest of the week rotates around it.
        expect(
          Object.entries(liftsOf(wk.plans, "core")).filter(([, id]) => id === swap.to),
          `week ${w + 1}`,
        ).toEqual([["legs:5", swap.to]]);
      }
    }
  }, 120_000);

  it("still rotates the other jump of a block after a hand swap on one (spec §4.3)", async () => {
    const c = { template: "ulppl5", level: "intermediate", minutes: 60, focus: false } as const;
    const swap = { itemKey: "lower:plyo:0", to: "box-jump" };
    const plain = await simulate(c);
    const swapped = await simulate({ ...c, swap });
    const plyo = (wk: Week | undefined) => liftsOf(wk?.plans ?? [], "plyo");
    const away = plyo(plain[0])[swap.itemKey];
    expect(away).not.toBe(swap.to);
    for (const [w, wk] of swapped.entries()) {
      if (w === 0) continue;
      expect(plyo(wk)[swap.itemKey], `week ${w + 1}`).toBe(swap.to);
      // The jump the swap took off never comes back in the block's other item.
      expect(plyo(wk)["lower:plyo:1"], `week ${w + 1}`).not.toBe(away);
    }
    const sibling = swapped.map((wk) => plyo(wk)["lower:plyo:1"]);
    expect(sibling[4], "week 5").not.toBe(sibling[0]);
    expect(sibling[8], "week 9").not.toBe(sibling[4]);
  }, 120_000);

  it("keeps the jump, not the first plyo item, when the block steps down to one", async () => {
    // A novice who swapped lower's jump for pogo-hops: lower's block is [pogo-hops, squat-jump], and
    // the focus takes lower down to the 1x2 step (spec §4.4).
    const weeks = await simulate({
      template: "ulppl5",
      level: "novice",
      minutes: 60,
      focus: true,
      swap: { itemKey: "lower:plyo:0", to: "pogo-hops" },
    });
    for (const [w, wk] of weeks.entries()) {
      expectJumps(wk.plans, `week ${w + 1}`);
      if (w === 0 || wk.deload) continue;
      const lower = wk.plans.find((p) => p.slotKey === "lower");
      expect(
        lower?.exercises.filter((e) => e.role === "plyo").map((e) => [e.exerciseId, e.sets.length]),
        `week ${w + 1}`,
      ).toEqual([["squat-jump", 2]]);
    }
  }, 120_000);
});
