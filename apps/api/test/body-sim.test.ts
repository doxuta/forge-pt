import { addDays, daysBetween, GIRTH, type ProgressView, type Site } from "@forge/engine";
import { describe, expect, it } from "vitest";
import type { BodyView, MeasureResult } from "../src/routes/body.ts";
import type { Stats } from "../src/routes/progress.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

/**
 * Six weeks of tape measurements the owner's way: weekly for three weeks, then every 3 days; the
 * arm growing, the waist shrinking, the rest flat; two readings too far apart once, a mistyped
 * number once, a value out of range once, a skipped measuring day. Each day the reminder, Hôm nay,
 * the measuring page and Tiến độ are checked against what was saved.
 */

const START = "2026-11-02";
const DAYS = 42;
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const noise = (i: number) => Math.sin(i * 7.31) * 0.999;

describe("six weeks of tape measurements", () => {
  it("keeps the reminder, the pages and the waist history in step", {
    timeout: 300_000,
  }, async () => {
    const env = await setupApp(at(START, "07:00"));
    const u = await authed(env.app, env.db, env.clock);
    const problems: string[] = [];
    const note = (day: string, msg: string) => problems.push(`${day}: ${msg}`);
    expect((await u.put("/api/profile", { ...USER_A, waistCm: 90 })).status).toBe(200);

    const measure = async (entries: unknown[]) => {
      const res = await u.post("/api/measurements", { entries });
      return { status: res.status, body: (await res.json()) as { results?: MeasureResult[] } };
    };
    const body = async () => (await (await u.get("/api/body")).json()) as BodyView;

    let lastDay: string | null = null;
    let cadence: 3 | 7 = 7;
    const saved: Partial<Record<Site, Array<{ day: string; cm: number }>>> = {};
    const keep = (site: Site, day: string, cm: number) => {
      saved[site] ??= [];
      const list = saved[site];
      const same = list.findIndex((l) => l.day === day);
      if (same >= 0) list[same] = { day, cm };
      else list.push({ day, cm });
    };

    for (let i = 0; i < DAYS; i++) {
      const day = addDays(START, i);
      env.clock.now = at(day, "07:00");
      if (i === 21) {
        // Switches to every 3 days from Hồ sơ.
        expect(
          (await u.put("/api/profile", { ...USER_A, waistCm: 90, measureCadenceDays: 3 })).status,
        ).toBe(200);
        cadence = 3;
      }
      const b = await body();
      const due = lastDay === null || daysBetween(lastDay, day) >= cadence;
      if (b.due !== due)
        note(day, `due ${b.due}, expected ${due} (last ${lastDay}, every ${cadence})`);
      if (b.cadenceDays !== cadence) note(day, `cadence ${b.cadenceDays}`);
      const stats = (await (await u.get("/api/stats")).json()) as Stats & { measureDue?: boolean };
      if (stats.measureDue !== b.due) note(day, `Hôm nay row ${stats.measureDue} != page ${b.due}`);

      // Measures when due, except one skipped measuring day (day 14).
      if (!due || i === 14) continue;
      const w = i / 7;
      const arm = Math.round((32 + 0.3 * w + 0.15 * noise(i)) * 10) / 10;
      const waist = Math.round((88 - 0.5 * w + 0.3 * noise(i + 1)) * 10) / 10;
      const wrist = Math.round((16.5 + 0.1 * noise(i + 2)) * 10) / 10;
      const chest = Math.round((92 + 0.4 * noise(i + 3)) * 10) / 10;
      const entries = [
        { site: "arm", readings: [arm, Math.round((arm + 0.2) * 10) / 10] },
        { site: "waist", readings: [waist] },
        { site: "wrist", readings: [wrist] },
        { site: "chest", readings: [chest] },
      ];
      const r = await measure(entries);
      if (r.status !== 200) {
        note(day, `measure ${r.status}`);
        continue;
      }
      for (const res of r.body.results ?? []) {
        if (res.saved) keep(res.site, day, res.cm);
        else if (res.reason === "jump") {
          // A real change bigger than a fortnight's swing: confirmed as true.
          const e = entries.find((x) => x.site === res.site)!;
          const again = await measure([{ ...e, confirm: true }]);
          const ok = again.body.results?.[0];
          if (ok?.saved) keep(res.site, day, ok.cm);
          else note(day, `${res.site} confirm did not save`);
        } else note(day, `${res.site} unexpected ${res.reason}`);
      }
      lastDay = day;

      // Day 7: the two arm readings 1 cm apart → a third is asked, then the median-ish value saves.
      if (i === 7) {
        const far = await measure([{ site: "arm", readings: [32.4, 33.4] }]);
        const res = far.body.results?.[0];
        if (res?.saved !== false || res.reason !== "repeat")
          note(day, `far readings: ${JSON.stringify(res)}`);
        const third = await measure([{ site: "arm", readings: [32.4, 33.4, 32.6] }]);
        const t = third.body.results?.[0];
        if (!t?.saved) note(day, "third reading did not save");
        else keep("arm", day, t.cm);
      }
      // Day 28: a mistyped 43 for the arm is asked again; the right number then saves.
      if (i === 28) {
        const typo = await measure([{ site: "arm", readings: [43] }]);
        const res = typo.body.results?.[0];
        if (res?.saved !== false || res.reason !== "jump")
          note(day, `typo not asked: ${JSON.stringify(res)}`);
        const fixed = await measure([{ site: "arm", readings: [arm] }]);
        if (!fixed.body.results?.[0]?.saved) note(day, "corrected arm did not save");
        else keep("arm", day, arm);
      }
      // Day 35: a wrist of 40 cm is refused with the site's range.
      if (i === 35) {
        const bad = await measure([{ site: "wrist", readings: [40] }]);
        if (bad.status !== 422) note(day, `wrist 40 -> ${bad.status}`);
      }

      // Saved values read back the same on the page, and the waist reaches Tiến độ and the targets.
      const after = await body();
      for (const site of ["arm", "waist", "wrist", "chest"] as const) {
        const want = saved[site]?.at(-1);
        const got = after.series[site].at(-1);
        if (want && (got?.day !== want.day || got.cm !== want.cm))
          note(day, `${site} page ${JSON.stringify(got)} != saved ${JSON.stringify(want)}`);
      }
      const v = (await (await u.get("/api/progress")).json()) as ProgressView;
      const lastWaist = saved.waist?.at(-1);
      if (lastWaist && (v.body.waistCm !== lastWaist.cm || v.body.waistDay !== lastWaist.day))
        note(
          day,
          `Tiến độ waist ${v.body.waistCm}/${v.body.waistDay} != ${lastWaist.cm}/${lastWaist.day}`,
        );
      if (after.lastDay !== day) note(day, `lastDay ${after.lastDay}`);
    }

    // After six weeks: arm up (≈ +1.2 cm over 4 weeks > 1 cm error), waist down (≈ -2 cm, but
    // the waist error is 2,5 cm), wrist and chest flat, never-measured sites "never".
    const end = await body();
    const state = Object.fromEntries(end.readings.map((r) => [r.site, r.state]));
    const d4w = Object.fromEntries(end.readings.map((r) => [r.site, r.d4w]));
    for (const site of ["hip", "forearm", "neck", "thigh", "calf", "ankle"] as const)
      if (state[site] !== "never") note("end", `${site} ${state[site]}`);
    if (state.arm !== "up") note("end", `arm ${state.arm} (${d4w.arm}, error ${GIRTH.arm.mdcCm})`);
    if (state.wrist !== "same") note("end", `wrist ${state.wrist} (${d4w.wrist})`);
    if (state.chest !== "same") note("end", `chest ${state.chest} (${d4w.chest})`);
    if (state.waist === "up") note("end", `waist up (${d4w.waist})`);

    expect(problems).toEqual([]);
  });
});
