import { type ContentExercise, EQUIPMENT, EXERCISES, exerciseById } from "@forge/content";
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
  upperPlyoRoles,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import { loadEngineInputs } from "../src/training/assemble.ts";
import { authed, setupApp } from "./utils.ts";

// Spec §4.5, on the whole catalog and on the 14 plyo and core lifts E1 had: twelve weeks through the
// real path. Each Monday loadEngineInputs
// (the rotation, the keep step, the focus) feeds projectWeek (buildSession per slot); every planned
// session is then stored as done on its own day, so the next Monday reads it back as history.
// No set logs except a hand swap and, when asked, the holds and carries (spec §4.7): the skill-3
// unlock and the 48 h flexion gap are not exercised here (rotation.test.ts covers the gap).

const FULL_GYM = EQUIPMENT.map((q) => q.id);
const MONDAY = "2026-11-02";
// Calves and biceps go on any day, chest on the upper ones: the focus takes minutes from the lower
// plyo block and from the fill.
const FOCUS: Muscle[] = ["calves", "chest", "biceps"];
const LEVELS = ["novice", "intermediate", "advanced"] as const;
// The plyo and core lifts of E1, before the E2 rows (and the kettlebell swing) came in.
const E1_LIFTS = new Set([
  "cable-crunch",
  "hanging-knee-raise",
  "pallof-press",
  "reverse-crunch",
  "dead-bug",
  "crunch",
  "hanging-leg-raise",
  "cable-woodchop",
  "box-jump",
  "broad-jump",
  "lateral-bound",
  "squat-jump",
  "pogo-hops",
  "split-squat-jump",
]);
const e1Row = (e: ContentExercise) =>
  e.pattern === "core" || e.pattern === "plyometric"
    ? E1_LIFTS.has(e.id)
    : e.id !== "kettlebell-swing";
// What a carry is first logged at.
const CARRY_KG = 16;
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const isCore = (id: string) => exerciseById(id)?.pattern === "core";
const realJump = (id: string) => isRealJump(exerciseById(id));
// The jump block's drills; the upper-body days' drill (spec §4.10) is plyo too, but no jump block.
const lowerPlyo = (e: { exerciseId: string }) => isLowerPlyo(exerciseById(e.exerciseId));
const upperPlyo = (e: { role: string; exerciseId: string }) => e.role === "plyo" && !lowerPlyo(e);

type Template = "ulppl5" | "ul4" | "fb2" | "fb3";
/** The 2- and 3-day programmes: every session trains the whole body. */
const fullBody = (t: Template) => t === "fb2" || t === "fb3";
type Config = {
  template: Template;
  level: Level;
  minutes: number;
  focus: boolean;
  /** The focus muscles when `focus` is on; FOCUS by default. */
  focusMuscles?: Muscle[];
  /** A SwapSheet swap logged in week 1. */
  swap?: { itemKey: string; to: string };
  /** Only E1's plyo and core lifts in the catalog. */
  e1?: boolean;
  /** Log every planned hold and carry past the top of its range, a carry at its load or CARRY_KG. */
  logSeconds?: boolean;
  /** FULL_GYM by default. */
  equipment?: string[];
};
type Week = { plans: PlannedSession[]; deload: boolean };

async function simulate(c: Config): Promise<Week[]> {
  if (!c.e1) return run(c);
  // Every pool reads the catalog array when it is called, so trimming it in place is the E1 catalog.
  const all = [...EXERCISES];
  const rows = EXERCISES as ContentExercise[];
  rows.splice(0, rows.length, ...all.filter(e1Row));
  try {
    return await run(c);
  } finally {
    rows.splice(0, rows.length, ...all);
  }
}

async function run(c: Config): Promise<Week[]> {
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
    daysPerWeek: TEMPLATES[c.template].slots.length,
    minutesPerSession: c.minutes,
    preferredTime: "18:30",
    gymHasAc: true,
  };
  expect((await u.put("/api/profile", profile)).status).toBe(200);
  expect((await u.put("/api/equipment", { equipmentIds: c.equipment ?? FULL_GYM })).status).toBe(
    200,
  );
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
      for (const e of plan.exercises) {
        const swapped = w === 0 && c.swap?.itemKey === e.itemKey;
        const ex = exerciseById(swapped ? (c.swap?.to ?? "") : e.exerciseId);
        const secs = c.logSeconds === true && ex?.measure === "seconds";
        if (!ex || !(swapped || secs)) continue;
        for (const [i, s] of (secs ? e.sets : e.sets.slice(0, 1)).entries())
          await db.insert(setLogs).values({
            id: crypto.randomUUID(),
            userId: u.userId,
            sessionId: id,
            exerciseId: ex.id,
            setIndex: i,
            // A swapped-in carry was planned for the lift it replaced: it starts at CARRY_KG.
            loadKg:
              secs && ex.loadType === "external" ? ((swapped ? null : s.loadKg) ?? CARRY_KG) : null,
            reps: secs ? ex.repRange[1] + 5 : 8,
            rir: secs ? null : 2,
            pain: null,
            painKind: null,
            isWarmup: false,
            completedAt: new Date(startedAt.getTime() + 60_000 * (i + 1)),
            swappedFrom: swapped ? e.exerciseId : null,
          });
      }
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
  const name = `${c.e1 ? "E1 " : ""}${c.template} ${c.level} ${c.minutes} min${c.focus ? " focus" : ""}`;
  for (const [w, { plans, deload }] of weeks.entries()) {
    const label = `${name} week ${w + 1}`;
    const ids = plans.flatMap((p) => p.exercises.map((e) => e.exerciseId));
    // The E1 run plans nothing E2 added (so no upper-body drill either).
    if (c.e1)
      expect(
        ids.filter((id) => !e1Row(exerciseById(id) as ContentExercise)),
        `${label} E1 lifts only`,
      ).toEqual([]);
    // dead-bug and bird-dog stay a novice's (and a swap choice): LIGHT_CORE (spec §4.4).
    if (c.level !== "novice")
      expect(
        ids.filter((id) => id === "dead-bug" || id === "bird-dog"),
        `${label} light core`,
      ).toEqual([]);
    for (const p of plans)
      expect(p.estimatedMinutes, `${label} ${p.slotKey}`).toBeLessThanOrEqual(c.minutes);

    // Plyo on the lower-body days only.
    expectJumps(plans, label);
    const days = plyoDays(plans).map((p) => p.slotKey);
    const fb = fullBody(c.template);
    // A full-body week: jumps open its first two sessions (2 a week), and each session keeps its
    // leg lift, press and pull at the template's sets, whatever the level.
    if (fb) {
      for (const p of plans) {
        const lifts = p.exercises.filter((e) => e.role !== "plyo");
        const patterns = lifts.map((e) => exerciseById(e.exerciseId)?.pattern);
        expect(lifts[0]?.role, `${label} ${p.slotKey} first lift`).toBe("main");
        expect(["squat", "hinge", "lunge"], `${label} ${p.slotKey}`).toContain(patterns[0]);
        expect(patterns, `${label} ${p.slotKey}`).toContain("horizontal_push");
        expect(
          patterns.some((x) => x === "horizontal_pull" || x === "vertical_pull"),
          `${label} ${p.slotKey} pull`,
        ).toBe(true);
      }
      // With a focus at 60 min the placements take the jump block's minutes (§4.4's order), in
      // every session they go in: no jump session need stay.
      if (c.focus) for (const d of days) expect(lowerDays(c.template).slice(0, 2)).toContain(d);
      else expect(days, `${label} plyo sessions`).toEqual(lowerDays(c.template).slice(0, 2));
    } else if (c.template === "ul4" && c.minutes === 60 && c.focus && c.level !== "advanced") {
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
        c.template === "ulppl5"
          ? ["push", "pull"]
          : c.template === "ul4" && c.minutes >= 75
            ? ["upper_a", "upper_b"]
            : [];
      expect(day, `${label} ${p.slotKey} upper drill`).toContain(p.slotKey);
      expect(p.exercises.indexOf(drills[0] as PlannedSession["exercises"][number]), label).toBe(0);
      expect(
        drills.map((e) => e.sets.length),
        label,
      ).toEqual([deload ? 2 : 3]);
    }
    if (!(fb && c.focus))
      expect(new Set(plyo).size, `${label} plyo lifts`).toBeGreaterThanOrEqual(2);
    // Skill 1 has one real jump (squat-jump): two different jumps from intermediate up.
    if (c.level !== "novice" && !(fb && c.focus))
      expect(new Set(plyo.filter(realJump)).size, `${label} jumps`).toBeGreaterThanOrEqual(2);

    // Core: ulppl5 on lower, push (fill), pull (fill), legs. ul4 has a fill only from 75 min
    // (spec §4.4), and an advanced ul4 upper day (24 sets) is past the 22-set cap without one.
    const coreDays = plans.filter((p) => p.exercises.some((e) => isCore(e.exerciseId)));
    // A full-body session has its own core item, and no fill: every session, one lift each.
    if (fb)
      expect(
        plans.map((p) => p.exercises.filter((e) => isCore(e.exerciseId)).length),
        `${label} core lifts`,
      ).toEqual(plans.map(() => 1));
    else if (c.template === "ulppl5" || (c.minutes >= 75 && c.level !== "advanced"))
      expect(coreDays.length, `${label} core sessions`).toBeGreaterThanOrEqual(4);
    else
      expect(
        coreDays.map((p) => p.slotKey),
        `${label} core sessions`,
      ).toEqual(lowerDays(c.template));

    // Spec §4.4-§4.5: 10 to 12 abs sets scheduled without a focus at 60 min, and (the owner's case)
    // no lifting set lost to the plyo block or the fill. A deload week takes 40 % of every item.
    // An advanced lifter's extra lifting sets leave 8 abs sets at 60 min (lower and legs 2 each, the
    // push fill 1, pull's 3): the lifting comes first in §4.4's minute order, and §4.4 measures the
    // 10 on an intermediate. Pinned at 8, so a further drop shows.
    if (c.template === "ulppl5" && !deload && !c.focus) {
      const abs = fractionalSetsFromPlans(plans, exerciseById).abs ?? 0;
      expect(abs, `${label} abs`).toBeGreaterThanOrEqual(c.level === "advanced" ? 8 : 10);
      expect(abs, `${label} abs`).toBeLessThanOrEqual(12);
    }
    if (((c.template === "ulppl5" && c.level === "intermediate") || fb) && !deload) {
      for (const p of plans) {
        const slot = TEMPLATES[c.template].slots.find((s) => s.key === p.slotKey);
        for (const [i, item] of slot?.items.entries() ?? [])
          expect(
            p.exercises.find((e) => e.itemKey === `${p.slotKey}:${i}`)?.sets.length,
            `${label} ${p.slotKey}:${i} sets`,
          ).toBe(item.sets[c.level]);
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
    // No jumps to rotate where the focus took the block's minutes.
    if (kind === "plyo" && Object.keys(lifts[0] ?? {}).length === 0) continue;
    expect(lifts[4], `${name} ${kind} week 5`).not.toEqual(lifts[0]);
    expect(lifts[8], `${name} ${kind} week 9`).not.toEqual(lifts[4]);
  }
}

describe("twelve weeks of plyo and core (spec §4.5)", () => {
  for (const e1 of [false, true])
    for (const template of ["ulppl5", "ul4"] as const)
      for (const level of LEVELS)
        it(`${e1 ? "E1 lifts" : "whole catalog"}: ${template} ${level}, focus off and on`, async () => {
          // ul4 at 75 min too: its upper days get the fill only from there.
          for (const minutes of template === "ul4" ? [60, 75] : [60])
            for (const focus of [false, true]) {
              const c = { template, level, minutes, focus, e1 };
              checkWeeks(c, await simulate(c));
            }
        }, 120_000);

  // The 2- and 3-day programmes through the same twelve weeks: sessions inside 60 minutes, the
  // jump block on the week's first two, one core lift a session, 4-week rotation blocks.
  for (const template of ["fb2", "fb3"] as const)
    for (const level of LEVELS)
      it(`whole catalog: ${template} ${level}, focus off and on`, async () => {
        for (const focus of [false, true]) {
          const c = { template, level, minutes: 60, focus };
          const weeks = await simulate(c);
          checkWeeks(c, weeks);
          // The focus really places: a priority muscle gets a lift of its own each week.
          if (focus)
            for (const [w, wk] of weeks.entries())
              expect(
                wk.plans.some((p) => p.exercises.some((e) => e.itemKey.includes(":focus:"))),
                `${template} ${level} week ${w + 1} focus lift`,
              ).toBe(true);
        }
      }, 240_000);

  // A leg focus at 60 min wins the minutes (§4.4's order), so §4.5 asks only that one jump session
  // a week stays: on ulppl5 legs then has no block and lower keeps one jump.
  it("keeps at least one jump session a week under a leg focus at 60 min (§4.5)", async () => {
    for (const e1 of [false, true])
      for (const template of ["ulppl5", "ul4"] as const) {
        const legs: Muscle[] = ["quads", "glutes", "hamstrings"];
        const c: Config = {
          template,
          level: "intermediate",
          minutes: 60,
          focus: true,
          focusMuscles: legs,
          e1,
        };
        for (const [w, wk] of (await simulate(c)).entries()) {
          const label = `${e1 ? "E1 " : ""}${template} leg focus week ${w + 1}`;
          expectJumps(wk.plans, label);
          const days = plyoDays(wk.plans).map((p) => p.slotKey);
          expect(days.length, label).toBeGreaterThanOrEqual(1);
          for (const d of days) expect(lowerDays(template), label).toContain(d);
        }
      }
  }, 240_000);

  // The owner (ulppl5, intermediate, gain, 60 min, his full gym: migration 0019 ticks no mini hurdle
  // or decline bench) with his focus, measured: the focus and the fill take push and pull to 59 min,
  // so the 5-minute upper-body drill never fits (spec §4.10's minute order, nothing cut for it).
  // Without the focus both open on it every week, in 4-week blocks.
  it("gives the owner's push and pull the upper-body drill only in minutes truly spare (§4.10)", async () => {
    const equipment = FULL_GYM.filter((q) => q !== "mini_hurdle" && q !== "decline_bench");
    const owner = { template: "ulppl5", level: "intermediate", minutes: 60, equipment } as const;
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

  // At 60 min ul4's upper days never have the drill's 5 minutes, so the weeks above cannot tell
  // whether the 75-minute floor (spec §4.10) is there: pin it on the rule itself.
  it("gives ul4's upper days the drill only from 75 min (§4.10)", () => {
    for (const slot of TEMPLATES.ul4.slots.filter((s) => !s.lowerBody)) {
      expect(upperPlyoRoles("ul4", slot, 60), slot.key).toEqual([]);
      expect(upperPlyoRoles("ul4", slot, 75), slot.key).toEqual(["push", "throw"]);
    }
  });

  it("keeps a hand swap over the rotation for twelve weeks", async () => {
    for (const e1 of [false, true])
      for (const focus of [false, true]) {
        const c = { template: "ulppl5", level: "intermediate", minutes: 60, focus, e1 } as const;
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

  // Spec §4.7: every hold and carry logged past the top of its range, twelve weeks. A hold plans its
  // catalog range every time, never above the top; the carry swapped onto legs:5 takes 2 kg each
  // week back on the catalog range. A deload keeps last time's load and is no "last time" itself.
  it("holds a hold at its range and steps a carry 2 kg a week (§4.7)", async () => {
    const weeks = await simulate({
      template: "ulppl5",
      level: "intermediate",
      minutes: 60,
      focus: false,
      logSeconds: true,
      swap: { itemKey: "legs:5", to: "suitcase-carry" },
    });
    // Every week's holds first, so a carry going wrong cannot hide them.
    const holds = new Set<string>();
    for (const [w, wk] of weeks.entries())
      for (const e of wk.plans.flatMap((p) => p.exercises)) {
        const ex = exerciseById(e.exerciseId);
        if (ex?.measure !== "seconds") continue;
        for (const s of e.sets)
          expect(s.targetReps, `week ${w + 1} ${e.itemKey}`).toEqual(ex.repRange);
        if (ex.loadType === "bodyweight") holds.add(ex.id);
      }
    let kg = CARRY_KG;
    for (const [w, wk] of weeks.entries()) {
      if (w === 0) continue;
      const carry = wk.plans.flatMap((p) => p.exercises).find((e) => e.itemKey === "legs:5");
      expect(carry?.exerciseId, `week ${w + 1}`).toBe("suitcase-carry");
      if (!wk.deload) kg += 2;
      expect(new Set(carry?.sets.map((s) => s.loadKg)), `week ${w + 1}`).toEqual(new Set([kg]));
    }
    expect(holds.size, "holds planned").toBeGreaterThan(0);
    expect(
      weeks.some((wk) => wk.deload),
      "a deload week",
    ).toBe(true);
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
