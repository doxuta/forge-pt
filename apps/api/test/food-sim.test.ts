import { users } from "@forge/db";
import type { FoodParse, FoodToday, ProgressView, SyncResult } from "@forge/engine";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

/**
 * A week of meals the messy way people log them: breakfast typed at 9:00 for 7:30, a late snack
 * queued at 23:50 and sent after midnight, a dish edited twice and the edit undone, one deleted,
 * a dish the store does not have read by the AI. After each step every total is checked against
 * the meals that should count.
 */

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const iso = (d: Date) => d.toISOString();

const custom = (day: string, hhmm: string, name: string, kcal: number, proteinG: number) => ({
  op: "food.log",
  id: crypto.randomUUID(),
  loggedAt: iso(at(day, hhmm)),
  day,
  foodId: null,
  name,
  size: null,
  quantity: 1,
  kcal,
  proteinG,
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a week of meals, edited and late", () => {
  it("counts every meal once, on the day it was eaten", { timeout: 120_000 }, async () => {
    const env = await setupApp(at("2026-11-02", "09:00"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    // Hôm nay opens after the profile, which sets the first day's targets.
    expect((await u.get("/api/targets/today")).status).toBe(200);
    await env.db.update(users).set({ aiEnabled: true }).where(eq(users.id, u.userId));
    const problems: string[] = [];
    const sync = async (ops: unknown[]) =>
      (await (await u.post("/api/sync", { ops })).json()) as SyncResult;
    const today = async () => (await (await u.get("/api/food/today")).json()) as FoodToday;
    const progress = async () => (await (await u.get("/api/progress")).json()) as ProgressView;
    const expectDay = async (label: string, day: string, kcal: number | null) => {
      const row = (await progress()).foodDays.find((d) => d.day === day);
      if ((row?.kcal ?? null) !== kcal)
        problems.push(`${label}: ${day} table ${row?.kcal} != ${kcal}`);
    };

    // Mon 09:00: breakfast eaten at 07:30.
    const breakfast = custom("2026-11-02", "07:30", "Xôi gà", 550, 22);
    await sync([breakfast]);
    let t = await today();
    if (t.totals.kcal !== 550) problems.push(`breakfast total ${t.totals.kcal}`);
    if (t.items[0]?.loggedAt !== breakfast.loggedAt) problems.push("breakfast time lost");

    // Lunch, then edited twice (1 → 2 servings → 1.5), then the last edit undone.
    env.clock.now = at("2026-11-02", "13:00");
    const lunch = custom("2026-11-02", "12:15", "Cơm sườn", 700, 30);
    await sync([lunch]);
    const edit1 = {
      ...lunch,
      id: crypto.randomUUID(),
      quantity: 2,
      kcal: 1400,
      proteinG: 60,
      replaces: lunch.id,
    };
    await sync([edit1]);
    const edit2 = {
      ...lunch,
      id: crypto.randomUUID(),
      quantity: 1.5,
      kcal: 1050,
      proteinG: 45,
      replaces: edit1.id,
    };
    await sync([edit2]);
    const undo = {
      ...lunch,
      id: crypto.randomUUID(),
      quantity: 2,
      kcal: 1400,
      proteinG: 60,
      replaces: edit2.id,
    };
    await sync([undo]);
    t = await today();
    if (t.items.length !== 2) problems.push(`after edits ${t.items.length} lines`);
    if (t.totals.kcal !== 550 + 1400) problems.push(`after edits total ${t.totals.kcal}`);
    // The time changed in an edit, still the same day: moved to 11:45.
    const moved = {
      ...undo,
      id: crypto.randomUUID(),
      loggedAt: iso(at("2026-11-02", "11:45")),
      replaces: undo.id,
    };
    await sync([moved]);
    t = await today();
    if (t.items.map((i) => i.name).join() !== "Xôi gà,Cơm sườn")
      problems.push("order after a time edit");

    // A dish the store does not have: the AI estimates it; logged as an estimate.
    const chat = vi.spyOn(env.deps.ai, "chat");
    chat.mockResolvedValue(
      JSON.stringify({
        items: [],
        unknown: [
          {
            name: "bánh căn",
            portion: "1 đĩa ~10 cái",
            // Every field the prompt asks for: a line missing one is dropped (spec §5.3).
            quantity: 1,
            nhom: "kho",
            parts: [
              { n: "bánh căn", g: 230 },
              { n: "mỡ hành", g: 20 },
            ],
            grams: 250,
            alcoholG: 0,
            kcal: 420,
            proteinG: 14,
            fatG: 14,
            carbG: 60,
          },
        ],
      }),
    );
    env.clock.now = at("2026-11-02", "19:30");
    const parsed = (await (
      await u.post("/api/food/parse", { text: "1 đĩa bánh căn" })
    ).json()) as FoodParse;
    const guess = parsed.estimates?.[0];
    if (!guess) problems.push(`no estimate: ${JSON.stringify(parsed)}`);
    else {
      const r = await sync([
        {
          ...custom("2026-11-02", "19:00", guess.name, guess.kcal, guess.proteinG),
          estimate: true,
        },
      ]);
      if (r.applied !== 1) problems.push(`estimate log ${JSON.stringify(r)}`);
    }
    t = await today();
    if (!t.totals.approx) problems.push("an AI estimate does not mark the day approximate");
    if (t.totals.kcal !== 550 + 1400 + 420) problems.push(`Monday total ${t.totals.kcal}`);

    // 23:50 snack queued offline, sent at 00:10 Tuesday: it stays on Monday.
    const snack = custom("2026-11-02", "23:50", "Mì gói", 350, 8);
    env.clock.now = at("2026-11-03", "00:10");
    await sync([snack]);
    t = await today();
    if (t.day !== "2026-11-03" || t.items.length !== 0)
      problems.push(`Tuesday shows ${t.items.length} lines`);
    await expectDay("snack", "2026-11-02", 550 + 1400 + 420 + 350);

    // Tuesday: a meal logged then deleted; an edit of the deleted line (a stale copy on another
    // device) revives neither it nor itself: the delete wins.
    env.clock.now = at("2026-11-03", "12:30");
    const pho = custom("2026-11-03", "12:00", "Phở", 450, 25);
    await sync([pho, { op: "food.delete", id: pho.id, at: iso(env.clock.now) }]);
    const late = { ...pho, id: crypto.randomUUID(), kcal: 500, replaces: pho.id };
    const stale = await sync([late]);
    if (stale.duplicates !== 1) problems.push(`stale edit ${JSON.stringify(stale)}`);
    t = await today();
    if (t.items.length !== 0) problems.push(`Tuesday after delete+edit ${t.totals.kcal}`);

    // An edit sent twice (a retried flush) changes nothing the second time.
    const kept = custom("2026-11-03", "12:05", "Phở", 450, 25);
    const fixed = { ...kept, id: crypto.randomUUID(), kcal: 500, replaces: kept.id };
    await sync([kept, fixed]);
    const again = await sync([fixed]);
    if (again.duplicates !== 1) problems.push(`retried edit ${JSON.stringify(again)}`);
    t = await today();
    if (t.totals.kcal !== 500) problems.push(`after retry ${t.totals.kcal}`);

    // Wednesday 08:00: Tuesday's dinner, forgotten last night, logged for Tuesday 19:30 with Ghi
    // bữa ăn's day choice: it counts on Tuesday, Bữa hôm nay's Tuesday lists it, today stays empty.
    env.clock.now = at("2026-11-04", "08:00");
    await sync([custom("2026-11-03", "19:30", "Bún chả", 600, 28)]);
    t = await today();
    if (t.day !== "2026-11-04" || t.items.length !== 0)
      problems.push(`Wednesday morning shows ${t.items.length} lines`);
    const tuesday = (await (await u.get("/api/food/day?day=2026-11-03")).json()) as FoodToday;
    if (tuesday.items.map((i) => i.name).join() !== "Phở,Bún chả" || tuesday.totals.kcal !== 1100)
      problems.push(`Tuesday's list ${JSON.stringify(tuesday.totals)}`);

    // Wednesday: nothing; Monday and Tuesday still right, Wednesday "not logged".
    env.clock.now = at("2026-11-04", "21:00");
    await expectDay("wed", "2026-11-02", 550 + 1400 + 420 + 350);
    await expectDay("wed", "2026-11-03", 500 + 600);
    await expectDay("wed", "2026-11-04", null);
    // Món quen counts the edited lunch once, not four times.
    const recent = (await (await u.get("/api/food/recent")).json()) as {
      items: { name: string }[];
    };
    if (recent.items.filter((i) => i.name === "Cơm sườn").length !== 1)
      problems.push("recent duplicates the edits");

    expect(problems).toEqual([]);
  });
});
